const image = require('../../services/image');
const repo = require('../../services/repository');
const util = require('../../utils/util');

Page({
  data: {
    syncId: '',
    item: null,
    photos: [],
    locationName: '',
    categoryText: '',
    createdText: '',
  },

  onLoad(options) {
    this.setData({ syncId: options.syncId || '' });
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const item = repo.getItem(this.data.syncId);
    if (!item) {
      this.setData({ item: null });
      return;
    }
    const cat = repo.categoryInfo(item.category);
    this.setData({
      item: item,
      locationName: repo.locationName(item.location),
      categoryText: cat ? cat.icon + ' ' + cat.name : '未分类',
      createdText: util.formatDate(item.item_created_at),
      photos: [],
    });
    repo.resolvePhotoUrls(item).then((paths) => this.setData({ photos: paths }));
  },

  onPreview(e) {
    if (!this.data.photos.length) return;
    wx.previewImage({
      urls: this.data.photos,
      current: this.data.photos[Number(e.currentTarget.dataset.index) || 0],
    });
  },

  onEdit() {
    wx.navigateTo({ url: '/pages/item-edit/index?syncId=' + this.data.syncId });
  },

  onDelete() {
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
