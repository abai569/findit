const repo = require('../../services/repository');
const util = require('../../utils/util');

Page({
  data: {
    categories: [],
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const items = repo.activeItems();
    const categories = repo.activeCategories().map((c) =>
      Object.assign({}, c, {
        count: items.filter((i) => i.category === c.sync_id).length,
      })
    );
    this.setData({ categories });
  },

  promptCategory(title, initial, syncId) {
    const self = this;
    wx.showModal({
      title: title,
      editable: true,
      placeholderText: '分类名称',
      content: initial || '',
      success(res) {
        if (!res.confirm) return;
        const name = (res.content || '').trim();
        if (!name) return;
        const existing = syncId
          ? self.data.categories.find((c) => c.sync_id === syncId)
          : null;
        repo
          .saveCategory({ name: name, icon: (existing && existing.icon) || '📦' }, syncId)
          .then(() => {
            self.refresh();
            util.toast('已保存', 'success');
          })
          .catch((err) => util.toast(err.message));
      },
    });
  },

  onAdd() {
    this.promptCategory('新增分类', '', '');
  },

  onEdit(e) {
    const ds = e.currentTarget.dataset;
    this.promptCategory('编辑分类', ds.name, ds.sync);
  },

  onDelete(e) {
    const ds = e.currentTarget.dataset;
    util
      .confirm('删除「' + ds.name + '」后，关联物品将变为未分类。', '删除分类')
      .then((yes) => {
        if (!yes) return;
        repo
          .deleteCategory(ds.sync)
          .then(() => {
            this.refresh();
            util.toast('已删除', 'success');
          })
          .catch((err) => util.toast(err.message));
      });
  },
});
