const util = require('../../utils/util');
const adService = require('../../services/ad');

Component({
  properties: {
    ad: { type: Object, value: null },
    ads: { type: Array, value: [] },
  },
  data: {
    list: [],
    imageUrls: [],
    failed: [],
    current: 0,
  },
  observers: {
    'ad, ads': function (ad, ads) {
      const list = ads && ads.length ? ads : ad ? [ad] : [];
      this.setData({
        list: list,
        imageUrls: list.map((item) => adService.adImageUrl(item)),
        failed: list.map(() => false),
        current: 0,
      });
    },
  },
  methods: {
    onImageError(e) {
      const idx = Number((e.currentTarget.dataset || {}).index || 0);
      const failed = this.data.failed.slice();
      failed[idx] = true;
      this.setData({ failed: failed });
    },
    onSwiperChange(e) {
      this.setData({ current: Number(e.detail.current || 0) });
    },
    onTap(e) {
      const idx = Number((e.currentTarget.dataset || {}).index || 0);
      const ad = this.data.list[idx];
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
