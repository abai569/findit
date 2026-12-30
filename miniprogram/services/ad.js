const config = require('../config');
const pb = require('./pb');
const store = require('./storage');
const util = require('../utils/util');

function pickBest(records, placement, now) {
  let best = null;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (r.placement !== placement || r.enabled === false || !r.image) continue;
    const start = r.starts_at ? util.parseTime(r.starts_at) : 0;
    const end = r.ends_at ? util.parseTime(r.ends_at) : 0;
    if (start && now < start) continue;
    if (end && now > end) continue;
    if (!best || (r.priority || 0) > (best.priority || 0)) best = r;
  }
  return best;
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
    return Promise.resolve(entry.ad);
  }

  return pb
    .list('ads', {
      filter: 'enabled = true',
      sort: '-priority',
      perPage: 100,
    })
    .then((records) => {
      const ad = pickBest(records, placement, now);
      const next = store.getAds();
      next[placement] = { ad: ad, ts: now };
      store.setAds(next);
      return ad;
    })
    .catch(() => {
      if (entry && entry.ts && now - entry.ts < config.AD_STALE_MS) {
        return entry.ad;
      }
      return null;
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

module.exports = { getAd, adImageUrl };
