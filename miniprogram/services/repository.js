const constants = require('../utils/constants');
const util = require('../utils/util');
const image = require('./image');
const pb = require('./pb');
const store = require('./storage');
const sync = require('./sync');

function activeLocations() {
  return store
    .getLocations()
    .filter((r) => !r.is_deleted)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
}

function activeCategories() {
  return store
    .getCategories()
    .filter((r) => !r.is_deleted)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((c) => Object.assign({}, c, { icon: util.normalizeIcon(c.icon) }));
}

function activeItems(options) {
  const opts = options || {};
  const locMap = {};
  activeLocations().forEach((l) => {
    locMap[l.sync_id] = l;
  });
  const catMap = {};
  activeCategories().forEach((c) => {
    catMap[c.sync_id] = c;
  });

  return store
    .getItems()
    .filter((r) => !r.is_deleted)
    .filter((r) => {
      if (opts.location && r.location !== opts.location) return false;
      if (opts.category && r.category !== opts.category) return false;
      if (opts.keyword) {
        const kw = String(opts.keyword).trim().toLowerCase();
        if (kw) {
          const locName = locMap[r.location] ? locMap[r.location].name : '';
          const catName = catMap[r.category] ? catMap[r.category].name : '';
          const text = (r.name + ' ' + (r.notes || '') + ' ' + locName + ' ' + catName).toLowerCase();
          if (text.indexOf(kw) < 0) return false;
        }
      }
      return true;
    })
    .sort((a, b) => util.parseTime(b.updated) - util.parseTime(a.updated));
}

function getItem(syncId) {
  const items = store.getItems();
  for (let i = 0; i < items.length; i++) {
    if (items[i].sync_id === syncId && !items[i].is_deleted) return items[i];
  }
  return null;
}

function upsert(list, row) {
  let found = false;
  for (let i = 0; i < list.length; i++) {
    if (list[i].sync_id === row.sync_id) {
      list[i] = row;
      found = true;
      break;
    }
  }
  if (!found) list.unshift(row);
  return list;
}

function trySync() {
  return sync
    .syncAll()
    .then(() => ({ ok: true }))
    .catch(() => ({ ok: false }));
}

function buildDefaults(remoteLocations, remoteCategories) {
  const locations = store.getLocations();
  const categories = store.getCategories();
  const familyId = store.getFamilyId();
  const ts = util.nowIso();
  if (!locations.length) {
    store.setLocations(
      constants.DEFAULT_LOCATIONS.map((name, idx) => {
        const hit = (remoteLocations || []).filter((r) => r.name === name)[0];
        return hit
          ? {
              id: hit.id,
              sync_id: hit.sync_id,
              family: familyId,
              name: hit.name,
              parent: '',
              sort_order: hit.sort_order || idx,
              is_deleted: false,
              updated: hit.updated,
              dirty: false,
            }
          : {
              id: '',
              sync_id: util.uuid(),
              family: familyId,
              name: name,
              parent: '',
              sort_order: idx,
              is_deleted: false,
              updated: ts,
              dirty: true,
            };
      })
    );
  }
  if (!categories.length) {
    store.setCategories(
      constants.DEFAULT_CATEGORIES.map((c, idx) => {
        const hit = (remoteCategories || []).filter((r) => r.name === c.name)[0];
        return hit
          ? {
              id: hit.id,
              sync_id: hit.sync_id,
              family: familyId,
              name: hit.name,
              icon: hit.icon || c.icon,
              color: hit.color || c.color,
              sort_order: hit.sort_order || idx,
              is_deleted: false,
              updated: hit.updated,
              dirty: false,
            }
          : {
              id: '',
              sync_id: util.uuid(),
              family: familyId,
              name: c.name,
              icon: c.icon,
              color: c.color,
              sort_order: idx,
              is_deleted: false,
              updated: ts,
              dirty: true,
            };
      })
    );
  }
}

function ensureDefaults() {
  if (!pb.isLoggedIn() || !store.getFamilyId()) return Promise.resolve();
  if (store.getLocations().length && store.getCategories().length) {
    return Promise.resolve();
  }
  const familyId = store.getFamilyId();
  const filter = "family = '" + util.escapeFilter(familyId) + "'";
  // 先查云端同名记录并复用 sync_id，避免清缓存/换设备后重复生成默认分类和位置
  return Promise.all([
    pb.list('locations', { filter: filter, perPage: 200 }),
    pb.list('categories', { filter: filter, perPage: 200 }),
  ])
    .then((res) => {
      buildDefaults(
        (res[0] || []).filter((r) => !r.is_deleted),
        (res[1] || []).filter((r) => !r.is_deleted)
      );
      return trySync();
    })
    .catch(() => {
      buildDefaults([], []);
      return trySync();
    });
}

function saveLocation(name, syncId) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return Promise.reject(new Error('请输入位置名称'));
  const list = store.getLocations();
  const existing = syncId ? sync.findBySyncId(list, syncId) : null;
  const row = existing || {
    id: '',
    sync_id: util.uuid(),
    family: store.getFamilyId(),
    sort_order: list.length,
    is_deleted: false,
  };
  row.name = trimmed;
  row.updated = util.nowIso();
  row.dirty = true;
  store.setLocations(upsert(list, row));
  return trySync();
}

function deleteLocation(syncId) {
  const items = activeItems({ location: syncId });
  if (items.length) {
    return Promise.reject(new Error('该位置下还有 ' + items.length + ' 件物品，请先移动物品'));
  }
  const list = store.getLocations();
  const row = sync.findBySyncId(list, syncId);
  if (!row) return Promise.resolve({ ok: true });
  row.is_deleted = true;
  row.updated = util.nowIso();
  row.dirty = true;
  store.setLocations(upsert(list, row));
  return trySync();
}

function saveCategory(data, syncId) {
  const trimmed = String((data && data.name) || '').trim();
  if (!trimmed) return Promise.reject(new Error('请输入分类名称'));
  const list = store.getCategories();
  const existing = syncId ? sync.findBySyncId(list, syncId) : null;
  const row = existing || {
    id: '',
    sync_id: util.uuid(),
    family: store.getFamilyId(),
    sort_order: list.length,
    is_deleted: false,
  };
  row.name = trimmed;
  row.icon = (data && data.icon) || '📦';
  row.color = (data && data.color) || '#607D8B';
  row.updated = util.nowIso();
  row.dirty = true;
  store.setCategories(upsert(list, row));
  return trySync();
}

function deleteCategory(syncId) {
  const items = activeItems({ category: syncId });
  if (items.length) {
    return Promise.reject(new Error('该分类下还有 ' + items.length + ' 件物品，请先修改分类'));
  }
  const list = store.getCategories();
  const row = sync.findBySyncId(list, syncId);
  if (!row) return Promise.resolve({ ok: true });
  row.is_deleted = true;
  row.updated = util.nowIso();
  row.dirty = true;
  store.setCategories(upsert(list, row));
  return trySync();
}

function saveItem(input) {
  const name = String((input && input.name) || '').trim();
  if (!name) return Promise.reject(new Error('请输入物品名称'));
  if (!input.location) return Promise.reject(new Error('请选择位置'));

  const list = store.getItems();
  const existing = input.sync_id ? sync.findBySyncId(list, input.sync_id) : null;
  const row = existing || {
    id: '',
    sync_id: util.uuid(),
    family: store.getFamilyId(),
    item_created_at: util.nowIso(),
    is_deleted: false,
    photos: [],
    localPhotos: [],
    remoteSnapshot: [],
  };
  row.name = name;
  row.location = input.location;
  row.category = input.category || '';
  row.notes = input.notes || '';
  row.photos = (input.photos || []).slice();
  row.localPhotos = (input.localPhotos || []).slice();
  row.remoteSnapshot = (
    input.remoteSnapshot ||
    (existing && existing.remoteSnapshot) ||
    row.photos
  ).slice();
  row.updated = util.nowIso();
  row.dirty = true;
  store.setItems(upsert(list, row));
  return trySync();
}

function deleteItem(syncId) {
  const list = store.getItems();
  const row = sync.findBySyncId(list, syncId);
  if (!row) return Promise.resolve({ ok: true });
  row.is_deleted = true;
  row.updated = util.nowIso();
  row.dirty = true;
  store.setItems(upsert(list, row));
  return trySync();
}

// 按顺序解析物品照片：已上传的远端文件名优先用本地缓存，否则按需下载
function resolvePhotoUrls(item) {
  if (!item) return Promise.resolve([]);
  const remotes = item.photos || [];
  const locals = item.localPhotos || [];
  const tasks = [];
  remotes.forEach((name) => {
    tasks.push(image.fetchRemotePhoto('items', item.id, name));
  });
  locals.forEach((path) => tasks.push(Promise.resolve(path)));
  return Promise.all(tasks).then((paths) => paths.filter((p) => !!p));
}

function locationName(syncId) {
  const loc = sync.findBySyncId(activeLocations(), syncId);
  return loc ? loc.name : '未分类位置';
}

function categoryInfo(syncId) {
  const cat = sync.findBySyncId(activeCategories(), syncId);
  return cat || null;
}

function reorderStructure(key, orderedSyncIds) {
  const rows = key === 'locations' ? store.getLocations() : store.getCategories();
  const order = {};
  (orderedSyncIds || []).forEach((id, idx) => {
    order[id] = idx;
  });
  const ts = util.nowIso();
  rows.forEach((r) => {
    if (r.is_deleted || order[r.sync_id] === undefined) return;
    if (r.sort_order !== order[r.sync_id]) {
      r.sort_order = order[r.sync_id];
      r.updated = ts;
      r.dirty = true;
    }
  });
  if (key === 'locations') store.setLocations(rows);
  else store.setCategories(rows);
  return trySync();
}

function reorderLocations(orderedSyncIds) {
  return reorderStructure('locations', orderedSyncIds);
}

function reorderCategories(orderedSyncIds) {
  return reorderStructure('categories', orderedSyncIds);
}

module.exports = {
  activeLocations,
  activeCategories,
  activeItems,
  getItem,
  ensureDefaults,
  saveLocation,
  deleteLocation,
  reorderLocations,
  saveCategory,
  deleteCategory,
  reorderCategories,
  saveItem,
  deleteItem,
  resolvePhotoUrls,
  locationName,
  categoryInfo,
  syncAll: sync.syncAll,
};
