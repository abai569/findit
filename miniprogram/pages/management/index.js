const repo = require('../../services/repository');
const store = require('../../services/storage');
const util = require('../../utils/util');

Page({
  data: {
    tab: 'locations',
    locations: [],
    categories: [],
    newLocation: '',
    newCategory: '',
    newCategoryIcon: '📦',
    busy: false,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    this.setData({
      locations: repo.activeLocations(),
      categories: repo.activeCategories(),
    });
  },

  onTabChange(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  onNewLocationInput(e) {
    this.setData({ newLocation: e.detail.value });
  },

  onNewCategoryInput(e) {
    this.setData({ newCategory: e.detail.value });
  },

  onNewCategoryIconInput(e) {
    this.setData({ newCategoryIcon: e.detail.value });
  },

  onSyncTap() {
    this.setData({ busy: true });
    repo
      .syncAll()
      .then(() => {
        util.toast('同步完成', 'success');
        this.refresh();
      })
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  onAddLocation() {
    repo
      .saveLocation(this.data.newLocation)
      .then(() => {
        this.setData({ newLocation: '' });
        this.refresh();
        util.toast('已添加', 'success');
      })
      .catch((err) => util.toast(err.message));
  },

  onDeleteLocation(e) {
    const syncId = e.currentTarget.dataset.sync;
    const name = e.currentTarget.dataset.name;
    util.confirm('确定删除位置「' + name + '」吗？', '删除位置').then((yes) => {
      if (!yes) return;
      repo
        .deleteLocation(syncId)
        .then(() => {
          this.refresh();
          util.toast('已删除', 'success');
        })
        .catch((err) => util.toast(err.message));
    });
  },

  onAddCategory() {
    repo
      .saveCategory({ name: this.data.newCategory, icon: this.data.newCategoryIcon })
      .then(() => {
        this.setData({ newCategory: '' });
        this.refresh();
        util.toast('已添加', 'success');
      })
      .catch((err) => util.toast(err.message));
  },

  onDeleteCategory(e) {
    const syncId = e.currentTarget.dataset.sync;
    const name = e.currentTarget.dataset.name;
    util.confirm('确定删除分类「' + name + '」吗？', '删除分类').then((yes) => {
      if (!yes) return;
      repo
        .deleteCategory(syncId)
        .then(() => {
          this.refresh();
          util.toast('已删除', 'success');
        })
        .catch((err) => util.toast(err.message));
    });
  },

  onExportTap() {
    const payload = {
      exported_at: util.nowIso(),
      locations: store.getLocations(),
      categories: store.getCategories(),
      items: store.getItems(),
    };
    wx.setClipboardData({
      data: JSON.stringify(payload),
      success() {
        util.toast('已复制 JSON 到剪贴板');
      },
    });
  },

  onResetCacheTap() {
    util.confirm('将清除本机缓存并从 PocketBase 重新拉取，确定继续吗？', '重置本地缓存').then(
      (yes) => {
        if (!yes) return;
        store.clearBusinessData();
        repo
          .syncAll()
          .then(() => {
            this.refresh();
            util.toast('已重新拉取', 'success');
          })
          .catch((err) => util.toast(err.message));
      }
    );
  },
});
