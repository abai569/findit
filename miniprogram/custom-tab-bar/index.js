Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: '/pages/index/index',
        text: '首页',
        icon: '/assets/icons/home_outlined_grey.png',
        selectedIcon: '/assets/icons/home_dark.png'
      },
      {
        pagePath: '/pages/settings/index',
        text: '设置',
        icon: '/assets/icons/settings_outlined_grey.png',
        selectedIcon: '/assets/icons/settings_dark.png'
      }
    ]
  },
  methods: {
    onSwitch(e) {
      const { path, index } = e.currentTarget.dataset;
      if (this.data.selected === Number(index)) return;
      wx.switchTab({ url: path });
    }
  }
});
