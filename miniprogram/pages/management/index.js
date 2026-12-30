Page({
  onCategoryManageTap() {
    wx.navigateTo({ url: '/pages/category-manage/index' });
  },

  onLocationManageTap() {
    wx.navigateTo({ url: '/pages/location-manage/index' });
  },

  onWebdavHint() {
    wx.showModal({
      title: '尚未配置 WebDAV',
      content: '小程序端不支持 WebDAV 备份与恢复，请在 App 端「管理中心 → 同步设置」中配置使用。',
      showCancel: false,
      confirmText: '知道了',
    });
  },
});
