// 只需把这里换成你的 PocketBase HTTPS 域名（不要带末尾斜杠）
const POCKETBASE_URL = 'https://pb.abai.eu.org';

module.exports = {
  POCKETBASE_URL: POCKETBASE_URL.replace(/\/+$/, ''),
  APP_NAME: '物品管家',
  AD_CACHE_MS: 30 * 60 * 1000,
  AD_STALE_MS: 24 * 60 * 60 * 1000,
};
