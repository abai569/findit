const PREFIX = 'findit_';

const KEYS = {
  AUTH: PREFIX + 'auth',
  FAMILY_ID: PREFIX + 'family_id',
  BOUND_FAMILY_ID: PREFIX + 'bound_family_id',
  LOCATIONS: PREFIX + 'locations',
  CATEGORIES: PREFIX + 'categories',
  ITEMS: PREFIX + 'items',
  PHOTO_MAP: PREFIX + 'photo_map',
  ADS: PREFIX + 'ads',
  FAMILY_COUNT: PREFIX + 'family_count',
};

function get(key, fallback) {
  try {
    const val = wx.getStorageSync(key);
    if (val === '' || val === null || val === undefined) return fallback;
    return val;
  } catch (e) {
    return fallback;
  }
}

function set(key, value) {
  try {
    wx.setStorageSync(key, value);
    return true;
  } catch (e) {
    return false;
  }
}

function remove(key) {
  try {
    wx.removeStorageSync(key);
  } catch (e) {}
}

module.exports = {
  KEYS,
  get,
  set,
  remove,
  getAuth: () => get(KEYS.AUTH, null),
  setAuth: (v) => set(KEYS.AUTH, v),
  getFamilyId: () => get(KEYS.FAMILY_ID, ''),
  setFamilyId: (v) => set(KEYS.FAMILY_ID, v),
  getBoundFamilyId: () => get(KEYS.BOUND_FAMILY_ID, ''),
  setBoundFamilyId: (v) => set(KEYS.BOUND_FAMILY_ID, v),
  getLocations: () => get(KEYS.LOCATIONS, []),
  setLocations: (v) => set(KEYS.LOCATIONS, v),
  getCategories: () => get(KEYS.CATEGORIES, []),
  setCategories: (v) => set(KEYS.CATEGORIES, v),
  getItems: () => get(KEYS.ITEMS, []),
  setItems: (v) => set(KEYS.ITEMS, v),
  getPhotoMap: () => get(KEYS.PHOTO_MAP, {}),
  setPhotoMap: (v) => set(KEYS.PHOTO_MAP, v),
  getAds: () => get(KEYS.ADS, {}),
  setAds: (v) => set(KEYS.ADS, v),
  getFamilyCount: () => get(KEYS.FAMILY_COUNT, 0),
  setFamilyCount: (v) => set(KEYS.FAMILY_COUNT, v),
  clearBusinessData() {
    [
      KEYS.LOCATIONS,
      KEYS.CATEGORIES,
      KEYS.ITEMS,
      KEYS.PHOTO_MAP,
      KEYS.FAMILY_ID,
      KEYS.FAMILY_COUNT,
    ].forEach(remove);
  },
};
