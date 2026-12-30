function uuid() {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += hex[Math.floor(Math.random() * 16)];
    if (i === 7 || i === 11 || i === 15 || i === 19) out += '-';
  }
  return out;
}

function nowIso() {
  return new Date().toISOString();
}

// PocketBase 返回 "2026-12-30 10:00:00.123Z"，iOS 下需先转换为 ISO 格式
function parseTime(value) {
  if (!value || typeof value !== 'string') return 0;
  const normalized = value.replace(' ', 'T');
  const ts = Date.parse(normalized);
  return isNaN(ts) ? 0 : ts;
}

function formatDate(value) {
  const ts = parseTime(value);
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return (
    d.getFullYear() +
    '-' +
    p(d.getMonth() + 1) +
    '-' +
    p(d.getDate()) +
    ' ' +
    p(d.getHours()) +
    ':' +
    p(d.getMinutes())
  );
}

function escapeFilter(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// 部分新 emoji 在 Windows/部分安卓字体中缺字，显示为方框，统一降级为通用图标
const ICON_FALLBACKS = {
  '🪪': '💳',
  '🗂': '📁',
  '🗂️': '📁',
  '👨‍👩‍👧': '👪',
  '🏵️': '🌼',
};

function normalizeIcon(icon) {
  if (!icon) return '';
  return ICON_FALLBACKS[icon] || icon;
}

function toast(message, icon) {
  wx.showToast({
    title: message || '操作完成',
    icon: icon || 'none',
    duration: 2000,
  });
}

function confirm(content, title) {
  return new Promise((resolve) => {
    wx.showModal({
      title: title || '提示',
      content: content,
      success(res) {
        resolve(!!res.confirm);
      },
      fail() {
        resolve(false);
      },
    });
  });
}

module.exports = {
  uuid,
  nowIso,
  parseTime,
  formatDate,
  escapeFilter,
  normalizeIcon,
  toast,
  confirm,
};
