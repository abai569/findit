const ad = require('../../services/ad');
const pb = require('../../services/pb');
const repo = require('../../services/repository');
const store = require('../../services/storage');
const util = require('../../utils/util');

Page({
  data: {
    ad: null,
    stats: { items: 0, locations: 0, categories: 0, family: 0 },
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
        family: 0,
      },
      syncText: pb.isLoggedIn() ? '已登录' : '未登录',
    });
    this.loadFamilyCount();
  },

  loadFamilyCount() {
    const familyId = store.getFamilyId();
    if (!pb.isLoggedIn() || !familyId) {
      this.setData({ 'stats.family': 0 });
      return;
    }
    pb.list('family_members', {
      filter: "family = '" + util.escapeFilter(familyId) + "'",
      perPage: 200,
    })
      .then((rows) => this.setData({ 'stats.family': (rows || []).length }))
      .catch(() => this.setData({ 'stats.family': 0 }));
  },

  onStatTap(e) {
    const routes = {
      items: '/pages/search/index',
      locations: '/pages/location-manage/index',
      categories: '/pages/category-manage/index',
      family: '/pages/family/index',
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
