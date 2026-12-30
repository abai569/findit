Component({
  properties: {
    icon: { type: String, value: '📭', observer: 'syncIcon' },
    title: { type: String, value: '暂无数据' },
    subtitle: { type: String, value: '' },
  },
  data: {
    iconImage: '',
  },
  observers: {
    icon(value) {
      this.setData({ iconImage: value.indexOf('/') === 0 ? value : '' });
    },
  },
  methods: {
    syncIcon(value) {
      this.setData({ iconImage: value.indexOf('/') === 0 ? value : '' });
    },
  },
});
