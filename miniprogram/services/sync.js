const pb = require('./pb');
const store = require('./storage');
const util = require('../utils/util');

let running = null;

function findBySyncId(rows, syncId) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].sync_id === syncId) return rows[i];
  }
  return null;
}

// 同名位置/分类只保留最早创建的一条，防止不同 sync_id 造成重复
function uniqueByName(rows) {
  const byName = {};
  (rows || []).forEach((r) => {
    if (r.is_deleted || !r.name) return;
    const prev = byName[r.name];
    if (!prev || String(r.created || '') < String(prev.created || '')) {
      byName[r.name] = r;
    }
  });
  return Object.keys(byName).map((name) => byName[name]);
}

function pushStructure(type, row, familyId) {
  const body = {
    family: familyId,
    sync_id: row.sync_id,
    name: row.name,
    sort_order: row.sort_order || 0,
    is_deleted: !!row.is_deleted,
  };
  if (type === 'categories') {
    body.icon = row.icon || '📦';
    body.color = row.color || '#607D8B';
  } else {
    body.parent = '';
  }
  return (row.id ? pb.update(type, row.id, body) : pb.create(type, body)).then(
    (record) => {
      row.id = record.id;
      row.updated = record.updated;
      row.dirty = false;
      return row;
    }
  );
}

function pushItem(row, familyId, locations, categories) {
  const loc = findBySyncId(locations, row.location) ||
    locations.filter((l) => l.id === row.location)[0];
  if (!loc || !loc.id) throw new Error('物品关联的位置尚未同步');
  const cat =
    findBySyncId(categories, row.category) ||
    categories.filter((c) => c.id === row.category)[0];

  const keepPhotos = row.photos || [];
  const snapshot = row.remoteSnapshot || [];
  const removePhotos = snapshot.filter((name) => keepPhotos.indexOf(name) < 0);

  const body = {
    family: familyId,
    sync_id: row.sync_id,
    name: row.name,
    location: loc.id,
    category: cat && cat.id ? cat.id : '',
    notes: row.notes || '',
    item_created_at: row.item_created_at || util.nowIso(),
    is_deleted: !!row.is_deleted,
  };
  if (removePhotos.length) body['photos-'] = removePhotos;

  let created;
  return (row.id
    ? pb.update('items', row.id, body)
    : pb.create('items', body)
  )
    .then((record) => {
      created = record;
      row.id = record.id;
      const localPhotos = row.localPhotos || [];
      let chain = Promise.resolve();
      for (let i = 0; i < localPhotos.length; i++) {
        const filePath = localPhotos[i];
        chain = chain.then(() =>
          pb.uploadFile({
            path: '/api/collections/items/records/' + row.id,
            filePath: filePath,
            name: '+photos',
            method: 'PATCH',
            formData: {},
          })
        );
      }
      return chain.then(() => pb.getOne('items', row.id));
    })
    .then((record) => {
      const allNames = record.photos || [];
      const added = allNames.filter((name) => keepPhotos.indexOf(name) < 0);
      const locals = row.localPhotos || [];
      const map = store.getPhotoMap();
      added.forEach((name, idx) => {
        if (locals[idx]) map['items:' + row.id + ':' + name] = locals[idx];
      });
      keepPhotos.forEach((name) => {
        if (allNames.indexOf(name) < 0) {
          const key = 'items:' + row.id + ':' + name;
          const oldPath = map[key];
          if (oldPath) {
            try {
              wx.getFileSystemManager().unlink({ filePath: oldPath });
            } catch (e) {}
            delete map[key];
          }
        }
      });
      store.setPhotoMap(map);
      row.photos = allNames;
      row.remoteSnapshot = allNames.slice();
      row.localPhotos = [];
      row.updated = record.updated || (created && created.updated);
      row.dirty = false;
      return row;
    });
}

function indexRemote(rows) {
  const sorted = (rows || []).slice().sort((a, b) => {
    const ta = String(a.created || '');
    const tb = String(b.created || '');
    if (ta < tb) return -1;
    if (ta > tb) return 1;
    return 0;
  });
  const byId = {};
  const byName = {};
  const bySyncId = {};
  sorted.forEach((r) => {
    byId[r.id] = r;
    if (r.is_deleted || !r.name) return;
    if (!byName[r.name]) byName[r.name] = r;
    if (!bySyncId[r.sync_id]) bySyncId[r.sync_id] = r;
  });
  return { byId: byId, byName: byName, bySyncId: bySyncId };
}

function applyRemoteRow(type, row, remote, familyId) {
  row.id = remote.id;
  row.sync_id = remote.sync_id;
  row.family = familyId;
  row.name = remote.name;
  row.sort_order = remote.sort_order || 0;
  row.updated = remote.updated;
  row.is_deleted = false;
  row.dirty = false;
  if (type === 'categories') {
    row.icon = remote.icon || '📦';
    row.color = remote.color || '#607D8B';
  } else {
    row.parent = '';
  }
}

// 云端已有同名分类/位置：跳过上传，本地直接复用云端记录，并合并本地重复项
function adoptRemoteRow(type, row, remote, familyId, allRows, items) {
  const oldSyncId = row.sync_id;
  const oldId = row.id;
  const targetSyncId = remote.sync_id;
  const field = type === 'locations' ? 'location' : 'category';
  if (oldSyncId !== targetSyncId) {
    items.forEach((it) => {
      if (it[field] === oldSyncId || (oldId && it[field] === oldId)) {
        it[field] = targetSyncId;
      }
    });
  }
  const duplicate = allRows.filter(
    (r) => r !== row && r.sync_id === targetSyncId
  )[0];
  if (duplicate) {
    applyRemoteRow(type, duplicate, remote, familyId);
    const idx = allRows.indexOf(row);
    if (idx >= 0) allRows.splice(idx, 1);
    return;
  }
  applyRemoteRow(type, row, remote, familyId);
}

function pushDirty() {
  const familyId = store.getFamilyId();
  if (!pb.isLoggedIn() || !familyId) return Promise.resolve(false);

  const locations = store.getLocations();
  const categories = store.getCategories();
  const items = store.getItems();

  const dirtyLocations = uniqueByName(locations.filter((r) => r.dirty));
  const dirtyCategories = uniqueByName(categories.filter((r) => r.dirty));
  const dirtyItems = items.filter((r) => r.dirty);
  if (!dirtyLocations.length && !dirtyCategories.length && !dirtyItems.length) {
    return Promise.resolve(false);
  }

  const filter = "family = '" + util.escapeFilter(familyId) + "'";
  // 同步前先查云端已有分类/位置；碰到同名直接跳过该条的上传，避免先同步再合并产生冗余
  return Promise.all([
    pb.list('locations', { filter: filter, sort: 'created' }),
    pb.list('categories', { filter: filter, sort: 'created' }),
  ]).then((remoteResults) => {
    const remote = {
      locations: indexRemote(remoteResults[0]),
      categories: indexRemote(remoteResults[1]),
    };

    function prepare(type, allRows) {
      const pending = uniqueByName(allRows.filter((r) => r.dirty));
      const toPush = [];
      pending.forEach((row) => {
        const existing = row.id ? remote[type].byId[row.id] : null;
        const sameName = row.name ? remote[type].byName[row.name] : null;
        if (sameName && (!existing || sameName.id !== existing.id)) {
          adoptRemoteRow(type, row, sameName, familyId, allRows, items);
          return;
        }
        toPush.push(row);
        if (row.id) remote[type].byId[row.id] = row;
        if (!row.is_deleted && row.name) remote[type].byName[row.name] = row;
        remote[type].bySyncId[row.sync_id] = row;
      });
      return toPush;
    }

    const readyLocations = prepare('locations', locations);
    const readyCategories = prepare('categories', categories);

    let chain = Promise.resolve();
    readyLocations.forEach((row) => {
      chain = chain.then(() => pushStructure('locations', row, familyId));
    });
    readyCategories.forEach((row) => {
      chain = chain.then(() => pushStructure('categories', row, familyId));
    });
    chain = chain.then(() => {
      const pendingItems = items.filter((r) => r.dirty);
      let itemChain = Promise.resolve();
      pendingItems.forEach((row) => {
        itemChain = itemChain.then(() =>
          pushItem(row, familyId, locations, categories)
        );
      });
      return itemChain;
    });

    return chain
      .then(() => {
        store.setLocations(locations);
        store.setCategories(categories);
        store.setItems(items);
        return true;
      })
      .catch((err) => {
        // 保留 dirty 标记，下次联网再试
        store.setLocations(locations);
        store.setCategories(categories);
        store.setItems(items);
        throw err;
      });
  });
}

function mergeRemote(
  type,
  localRows,
  remoteRows,
  locSyncByRecordId,
  catSyncByRecordId
) {
  const result = [];
  const localMap = {};
  localRows.forEach((r) => {
    localMap[r.sync_id] = r;
  });
  const seen = {};

  remoteRows.forEach((remote) => {
    if (remote.is_deleted) return;
    const local = localMap[remote.sync_id];
    seen[remote.sync_id] = true;
    if (local && local.dirty) {
      result.push(local);
      return;
    }
    const row = {
      id: remote.id,
      sync_id: remote.sync_id,
      family: remote.family,
      name: remote.name,
      sort_order: remote.sort_order || 0,
      is_deleted: false,
      updated: remote.updated,
      dirty: false,
    };
    if (type === 'categories') {
      row.icon = remote.icon || '📦';
      row.color = remote.color || '#607D8B';
    }
    if (type === 'items') {
      row.location =
        (locSyncByRecordId && locSyncByRecordId[remote.location]) ||
        remote.location;
      row.category = remote.category
        ? (catSyncByRecordId && catSyncByRecordId[remote.category]) ||
          remote.category
        : '';
      row.notes = remote.notes || '';
      row.photos = remote.photos || [];
      row.remoteSnapshot = (remote.photos || []).slice();
      row.localPhotos = [];
      row.item_created_at = remote.item_created_at || remote.created;
    }
    result.push(row);
  });

  localRows.forEach((local) => {
    if (!seen[local.sync_id] && local.dirty && !local.is_deleted) {
      result.push(local);
    }
  });

  return type === 'items' ? result : uniqueByName(result);
}

function pull() {
  const familyId = store.getFamilyId();
  if (!pb.isLoggedIn() || !familyId) return Promise.resolve();
  const filter = "family = '" + util.escapeFilter(familyId) + "'";
  return Promise.all([
    pb.list('locations', { filter: filter, sort: 'sort_order' }),
    pb.list('categories', { filter: filter, sort: 'sort_order' }),
    pb.list('items', { filter: filter, sort: '-updated' }),
  ]).then((results) => {
    const uniqLocations = uniqueByName(results[0]);
    const uniqCategories = uniqueByName(results[1]);
    store.setLocations(
      mergeRemote('locations', store.getLocations(), uniqLocations)
    );
    store.setCategories(
      mergeRemote('categories', store.getCategories(), uniqCategories)
    );
    const locSyncByRecordId = {};
    const catSyncByRecordId = {};
    uniqLocations.forEach((r) => {
      locSyncByRecordId[r.id] = r.sync_id;
    });
    uniqCategories.forEach((r) => {
      catSyncByRecordId[r.id] = r.sync_id;
    });
    const map = store.getPhotoMap();
    let mapChanged = false;
    const remotePhotoNames = {};
    results[2].forEach((r) => {
      remotePhotoNames[r.id] = r.photos || [];
    });
    Object.keys(map).forEach((key) => {
      const m = key.match(/^items:([^:]+):(.+)$/);
      if (!m) return;
      const names = remotePhotoNames[m[1]];
      if (!names || names.indexOf(m[2]) < 0) {
        try {
          wx.getFileSystemManager().unlink({ filePath: map[key] });
        } catch (e) {}
        delete map[key];
        mapChanged = true;
      }
    });
    if (mapChanged) store.setPhotoMap(map);
    store.setItems(
      mergeRemote(
        'items',
        store.getItems(),
        results[2],
        locSyncByRecordId,
        catSyncByRecordId
      )
    );
  });
}

function syncAll() {
  if (running) return running;
  running = pushDirty()
    .then(() => pull())
    .finally(() => {
      running = null;
    });
  return running;
}

module.exports = { pushDirty, pull, syncAll, findBySyncId };
