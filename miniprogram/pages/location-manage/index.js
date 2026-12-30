const repo = require('../../services/repository');
const util = require('../../utils/util');

Page({
  data: {
    locations: [],
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const items = repo.activeItems();
    const locations = repo.activeLocations().map((l) =>
      Object.assign({}, l, {
        count: items.filter((i) => i.location === l.sync_id).length,
      })
    );
    this.setData({ locations });
  },

  promptLocation(title, initial, syncId) {
    wx.showModal({
      title: title,
      editable: true,
      placeholderText: '位置名称',
      content: initial || '',
      success: (res) => {
        if (!res.confirm) return;
        const name = (res.content || '').trim();
        if (!name) return;
        repo
          .saveLocation(name, syncId)
          .then(() => {
            this.refresh();
            util.toast('已保存', 'success');
          })
          .catch((err) => util.toast(err.message));
      },
    });
  },

  onAdd() {
    this.promptLocation('新增位置', '', '');
  },

  onEdit(e) {
    const ds = e.currentTarget.dataset;
    this.promptLocation('重命名位置', ds.name, ds.sync);
  },

  onDelete(e) {
    const ds = e.currentTarget.dataset;
    util
      .confirm('确定删除「' + ds.name + '」吗？', '删除位置')
      .then((yes) => {
        if (!yes) return;
        repo
          .deleteLocation(ds.sync)
          .then(() => {
            this.refresh();
            util.toast('已删除', 'success');
          })
          .catch((err) => util.toast(err.message));
      });
  },
});
