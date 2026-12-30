const ad = require('../../services/ad');
const pb = require('../../services/pb');
const repo = require('../../services/repository');
const store = require('../../services/storage');

Page({
  data: {
    ad: null,
    stats: { items: 0, locations: 0, categories: 0, backups: 0 },
    syncText: '未登录',
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    ad.getAd('settings_top').then((banner) => this.setData({ ad: banner }));
    this.setData({
      stats: {
        items: repo.activeItems().length,
        locations: repo.activeLocations().length,
        categories: repo.activeCategories().length,
        backups: 0,
      },
      syncText: pb.isLoggedIn() ? '已登录' : '未登录',
    });
  },

  onStatTap(e) {
    const routes = {
      items: '/pages/search/index',
      locations: '/pages/location-manage/index',
      categories: '/pages/category-manage/index',
      backups: '/pages/management/index',
    };
    const url = routes[e.currentTarget.dataset.target];
    if (url) wx.navigateTo({ url });
  },

  onManagementTap() {
    wx.navigateTo({ url: '/pages/management/index' });
  },

  onFamilyTap() {
    wx.navigateTo({ url: '/pages/family/index' });
  },

  onAboutTap() {
    wx.navigateTo({ url: '/pages/about/index' });
  },
});
