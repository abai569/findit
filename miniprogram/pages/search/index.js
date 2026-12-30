const repo = require('../../services/repository');

Page({
  data: {
    keyword: '',
    selectedCategory: '',
    categories: [],
    items: [],
  },

  onShow() {
    this.setData({ categories: repo.activeCategories() });
    this.refresh();
  },

  onInput(e) {
    this.setData({ keyword: e.detail.value });
    this.refresh();
  },

  onClear() {
    this.setData({ keyword: '' });
    this.refresh();
  },

  onCategoryTap(e) {
    const sync = e.currentTarget.dataset.sync || '';
    this.setData({
      selectedCategory: this.data.selectedCategory === sync ? '' : sync,
    });
    this.refresh();
  },

  refresh() {
    const options = {
      keyword: this.data.keyword,
      category: this.data.selectedCategory,
    };
    const rawItems = repo.activeItems(options);
    const catMap = {};
    repo.activeCategories().forEach((c) => {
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
    this.setData({ items: items });
    items.forEach((vm, index) => {
      repo.resolvePhotoUrls(vm._item).then((paths) => {
        if (paths.length) {
          this.setData({ ['items[' + index + '].photo']: paths[0] });
        }
      });
    });
  },

  onItemTap(e) {
    wx.navigateTo({
      url: '/pages/item-detail/index?syncId=' + e.detail.syncId,
    });
  },
});
