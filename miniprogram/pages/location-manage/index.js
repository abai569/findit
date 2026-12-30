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

  onSort(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const list = this.data.locations;
    if (list.length < 2) return;
    const options = idx === 0 ? ['下移'] : idx === list.length - 1 ? ['上移'] : ['上移', '下移'];
    wx.showActionSheet({
      itemList: options,
      success: (res) => {
        const to = options[res.tapIndex] === '上移' ? idx - 1 : idx + 1;
        if (to < 0 || to >= list.length) return;
        const ids = list.map((l) => l.sync_id);
        const tmp = ids[idx];
        ids[idx] = ids[to];
        ids[to] = tmp;
        repo
          .reorderLocations(ids)
          .then(() => {
            this.refresh();
            util.toast('顺序已保存');
          })
          .catch((err) => util.toast(err.message));
      },
    });
  },
});
