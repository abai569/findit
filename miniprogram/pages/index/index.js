const ad = require('../../services/ad');
const pb = require('../../services/pb');
const repo = require('../../services/repository');
const store = require('../../services/storage');
const util = require('../../utils/util');

Page({
  data: {
    loggedIn: false,
    hasFamily: false,
    ads: [],
    locations: [],
    categories: [],
    selectedLocation: '',
    selectedCategory: '',
    items: [],
    loading: false,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
    }
    const loggedIn = pb.isLoggedIn();
    const hasFamily = !!store.getFamilyId();
    this.setData({ loggedIn: loggedIn, hasFamily: hasFamily });
    if (!loggedIn || !hasFamily) return;

    this.setData({ loading: true });
    Promise.resolve()
      .then(() => repo.ensureDefaults())
      .then(() => repo.syncAll())
      .catch(() => {})
      .then(() => this.refresh())
      .finally(() => this.setData({ loading: false }));
  },

  onPullDownRefresh() {
    if (!pb.isLoggedIn() || !store.getFamilyId()) {
      wx.stopPullDownRefresh();
      return;
    }
    repo
      .syncAll()
      .catch(() => {})
      .then(() => this.refresh())
      .finally(() => wx.stopPullDownRefresh());
  },

  refresh() {
    ad.getAds('home_top').then((banners) => this.setData({ ads: banners }));

    const locations = [{ sync_id: '', name: '全部', icon: '' }].concat(
      repo.activeLocations()
    );
    const categories = repo.activeCategories();
    const options = {};
    if (this.data.selectedLocation) options.location = this.data.selectedLocation;
    if (this.data.selectedCategory) options.category = this.data.selectedCategory;
    const rawItems = repo.activeItems(options);
    const catMap = {};
    categories.forEach((c) => {
      catMap[c.sync_id] = c;
    });

    const items = rawItems.map((item) => {
      const cat = catMap[item.category] || null;
      return {
        sync_id: item.sync_id,
        name: item.name,
        photo: '',
        locationName: repo.locationName(item.location),
        categoryIcon: cat ? cat.icon : '',
        categoryName: cat ? cat.name : '',
        categoryColor: cat ? cat.color : '#1976D2',
        _item: item,
      };
    });
    this.setData({
      locations: locations,
      categories: categories,
      items: items.slice(0, 10),
    });

    items.forEach((vm, index) => {
      repo.resolvePhotoUrls(vm._item).then((paths) => {
        if (paths.length) {
          this.setData({ ['items[' + index + '].photo']: paths[0] });
        }
      });
    });
  },

  onLoginTap() {
    wx.navigateTo({ url: '/pages/family/index' });
  },

  onSearchTap() {
    wx.navigateTo({ url: '/pages/search/index' });
  },

  onAddTap() {
    wx.navigateTo({ url: '/pages/item-edit/index' });
  },

  onLocationTap(e) {
    this.setData({ selectedLocation: e.currentTarget.dataset.sync || '' });
    this.refresh();
  },

  onCategoryTap(e) {
    const sync = e.currentTarget.dataset.sync || '';
    this.setData({
      selectedCategory: this.data.selectedCategory === sync ? '' : sync,
    });
    this.refresh();
  },

  onItemTap(e) {
    wx.navigateTo({
      url: '/pages/item-detail/index?syncId=' + e.detail.syncId,
    });
  },
});
