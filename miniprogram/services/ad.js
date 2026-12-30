const config = require('../config');
const pb = require('./pb');
const store = require('./storage');
const util = require('../utils/util');

const MAX_ADS_PER_PLACEMENT = 5;

function activeAds(records, placement, now) {
  const list = (records || []).filter((r) => {
    if (r.placement !== placement || r.enabled === false || !r.image) return false;
    const start = r.starts_at ? util.parseTime(r.starts_at) : 0;
    const end = r.ends_at ? util.parseTime(r.ends_at) : 0;
    if (start && now < start) return false;
    if (end && now > end) return false;
    return true;
  });
  list.sort((a, b) => {
    const diff = (b.priority || 0) - (a.priority || 0);
    if (diff !== 0) return diff;
    const ua = String(b.updated || '');
    const ub = String(a.updated || '');
    if (ua < ub) return -1;
    if (ua > ub) return 1;
    return 0;
  });
  return list.slice(0, MAX_ADS_PER_PLACEMENT);
}

function pickBest(records, placement, now) {
  return activeAds(records, placement, now)[0] || null;
}

function fetchAds(records, placement, now, cacheKey, field) {
  const ads = field === 'ads'
    ? activeAds(records, placement, now)
    : [pickBest(records, placement, now)].filter((r) => !!r);
  const next = store.getAds();
  if (!ads.length) delete next[cacheKey];
  else next[cacheKey] = { [field]: ads, ts: now };
  store.setAds(next);
  return field === 'ads' ? ads : ads[0] || null;
}

function getAd(placement, forceRefresh) {
  const now = Date.now();
  const cached = store.getAds();
  const entry = cached[placement];
  if (
    !forceRefresh &&
    entry &&
    entry.ts &&
    now - entry.ts < config.AD_CACHE_MS
  ) {
    return Promise.resolve(entry.ad || null);
  }

  return pb
    .list('ads', {
      filter: 'enabled = true',
      sort: '-priority,-updated',
      perPage: 100,
    })
    .then((records) => fetchAds(records, placement, now, placement, 'ad'))
    .catch(() => {
      if (entry && entry.ts && now - entry.ts < config.AD_STALE_MS) {
        return entry.ad || null;
      }
      return null;
    });
}

// 与 App 端首页轮播一致：同一广告位最多取 5 条有效广告
function getAds(placement, forceRefresh) {
  const now = Date.now();
  const cacheKey = 'list:' + placement;
  const cached = store.getAds();
  const entry = cached[cacheKey];
  if (
    !forceRefresh &&
    entry &&
    entry.ts &&
    now - entry.ts < config.AD_CACHE_MS
  ) {
    return Promise.resolve(entry.ads || []);
  }

  return pb
    .list('ads', {
      filter: 'enabled = true',
      sort: '-priority,-updated',
      perPage: 100,
    })
    .then((records) => fetchAds(records, placement, now, cacheKey, 'ads'))
    .catch(() => {
      if (entry && entry.ts && now - entry.ts < config.AD_STALE_MS) {
        return entry.ads || [];
      }
      return [];
    });
}

function adImageUrl(ad) {
  if (!ad || !ad.image) return '';
  return (
    config.POCKETBASE_URL +
    '/api/files/ads/' +
    ad.id +
    '/' +
    encodeURIComponent(ad.image)
  );
}

module.exports = { getAd, getAds, adImageUrl };
