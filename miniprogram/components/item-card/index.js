Component({
  properties: {
    item: { type: Object, value: {} },
    photo: { type: String, value: '' },
    locationName: { type: String, value: '' },
    categoryName: { type: String, value: '' },
    categoryIcon: { type: String, value: '' },
    categoryColor: { type: String, value: '#1976D2' },
  },
  methods: {
    onTap() {
      this.triggerEvent('tap', { syncId: this.properties.item.sync_id });
    },
  },
});
