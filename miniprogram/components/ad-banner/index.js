const util = require('../../utils/util');
const adService = require('../../services/ad');

Component({
  properties: {
    ad: { type: Object, value: null },
  },
  data: {
    imageUrl: '',
  },
  observers: {
    ad(value) {
      this.setData({ imageUrl: adService.adImageUrl(value) });
    },
  },
  methods: {
    onImageError() {
      this.setData({ imageUrl: '' });
    },
    onTap() {
      const ad = this.properties.ad;
      if (!ad) return;
      const url = ad.target_url || '';
      if (/^https:\/\//i.test(url)) {
        wx.showModal({
          title: ad.title || '详情',
          content: (ad.subtitle ? ad.subtitle + '\n\n' : '') + url,
          confirmText: '复制链接',
          cancelText: '关闭',
          success(res) {
            if (res.confirm) {
              wx.setClipboardData({ data: url });
            }
          },
        });
      } else {
        util.toast(ad.title || '广告');
      }
    },
  },
});
