const image = require('../../services/image');
const repo = require('../../services/repository');
const util = require('../../utils/util');

Page({
  data: {
    syncId: '',
    name: '',
    notes: '',
    locationIndex: 0,
    categoryIndex: 0,
    locationNames: ['请选择位置'],
    categoryNames: ['请选择分类'],
    photos: [],
    photoUrls: [],
    localPhotos: [],
    remoteSnapshot: [],
    locations: [],
    categories: [],
    saving: false,
  },

  onLoad(options) {
    const syncId = options.syncId || '';
    const locations = repo.activeLocations();
    const categories = repo.activeCategories();
    const payload = {
      syncId: syncId,
      locations: locations,
      categories: categories,
      locationNames: ['请选择位置'].concat(locations.map((l) => l.name)),
      categoryNames: ['请选择分类'].concat(categories.map((c) => c.name)),
    };
    if (syncId) {
      const item = repo.getItem(syncId);
      if (!item) {
        util.toast('物品不存在');
        wx.navigateBack();
        return;
      }
      let locIdx = 0;
      locations.forEach((l, i) => {
        if (l.sync_id === item.location) locIdx = i + 1;
      });
      let catIdx = 0;
      categories.forEach((c, i) => {
        if (c.sync_id === item.category) catIdx = i + 1;
      });
      payload.name = item.name;
      payload.notes = item.notes || '';
      payload.locationIndex = locIdx;
      payload.categoryIndex = catIdx;
      payload.photos = (item.photos || []).slice();
      payload.photoUrls = payload.photos.map(() => '');
      payload.localPhotos = (item.localPhotos || []).slice();
      payload.remoteSnapshot = (item.remoteSnapshot || item.photos || []).slice();
      wx.setNavigationBarTitle({ title: '编辑物品' });
    } else {
      wx.setNavigationBarTitle({ title: '添加物品' });
    }
    this.setData(payload);
    if (syncId) {
      const current = repo.getItem(syncId);
      if (current) {
        repo.resolvePhotoUrls(current).then((paths) => {
          this.setData({ photoUrls: paths.slice(0, this.data.photos.length) });
        });
      }
    }
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value });
  },

  onNotesInput(e) {
    this.setData({ notes: e.detail.value });
  },

  onLocationChange(e) {
    this.setData({ locationIndex: Number(e.detail.value) });
  },

  onCategoryChange(e) {
    this.setData({ categoryIndex: Number(e.detail.value) });
  },

  onAddPhoto() {
    const total = this.data.photos.length + this.data.localPhotos.length;
    if (total >= 9) {
      util.toast('最多添加 9 张照片');
      return;
    }
    wx.showActionSheet({
      itemList: ['拍照', '从相册选择'],
      success: (res) => {
        const isCamera = res.tapIndex === 0;
        image
          .chooseAndCompress(isCamera ? 1 : 9 - total, isCamera ? ['camera'] : ['album'])
          .then((paths) => {
            if (paths.length) {
              this.setData({
                localPhotos: this.data.localPhotos.concat(paths),
              });
            }
          })
          .catch((err) => util.toast(err.message));
      },
    });
  },

  onRemovePhoto(e) {
    const type = e.currentTarget.dataset.type;
    const index = Number(e.currentTarget.dataset.index);
    const key = type === 'remote' ? 'photos' : 'localPhotos';
    const list = this.data[key].slice();
    const removed = list.splice(index, 1)[0];
    const update = { [key]: list };
    if (type === 'remote') {
      const urls = this.data.photoUrls.slice();
      urls.splice(index, 1);
      update.photoUrls = urls;
    }
    this.setData(update);
    if (type === 'local' && removed) image.removeLocal(removed);
  },

  onPreview(e) {
    const type = e.currentTarget.dataset.type;
    const index = Number(e.currentTarget.dataset.index);
    const urls = this.data.photoUrls
      .filter((u) => !!u)
      .concat(this.data.localPhotos);
    if (urls.length) {
      wx.previewImage({ urls: urls, current: urls[index] || urls[0] });
    }
  },

  onSave() {
    if (this.data.saving) return;
    const locations = this.data.locations;
    const categories = this.data.categories;
    const loc = locations[this.data.locationIndex - 1];
    const cat =
      this.data.categoryIndex > 0 ? categories[this.data.categoryIndex - 1] : null;
    if (!loc) {
      util.toast('请选择位置');
      return;
    }
    this.setData({ saving: true });
    repo
      .saveItem({
        sync_id: this.data.syncId || undefined,
        name: this.data.name,
        location: loc.sync_id,
        category: cat ? cat.sync_id : '',
        notes: this.data.notes,
        photos: this.data.photos,
        localPhotos: this.data.localPhotos,
        remoteSnapshot: this.data.remoteSnapshot,
      })
      .then((res) => {
        util.toast(res && res.ok === false ? '已保存，联网后同步' : '保存成功', 'success');
        setTimeout(() => wx.navigateBack(), 400);
      })
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ saving: false }));
  },

  onDelete() {
    if (!this.data.syncId) return;
    util.confirm('确定要删除这件物品吗？', '删除物品').then((yes) => {
      if (!yes) return;
      repo
        .deleteItem(this.data.syncId)
        .then(() => {
          util.toast('已删除', 'success');
          setTimeout(() => wx.navigateBack(), 400);
        })
        .catch((err) => util.toast(err.message));
    });
  },
});
