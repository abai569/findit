const config = require('../config');
const store = require('./storage');
const util = require('../utils/util');

let auth = null;
let refreshPromise = null;
let fileToken = null;
let fileTokenTs = 0;
const FILE_TOKEN_TTL = 5 * 60 * 1000;

function setAuth(value) {
  auth = value && value.token ? value : null;
  fileToken = null;
  fileTokenTs = 0;
  store.setAuth(auth);
}

function getAuth() {
  return auth;
}

function isLoggedIn() {
  return !!(auth && auth.token);
}

function clearAuth() {
  auth = null;
  fileToken = null;
  fileTokenTs = 0;
  store.remove(store.KEYS.AUTH);
}

function api(path) {
  return config.POCKETBASE_URL + path;
}

function friendlyError(status, body, fallback) {
  let raw = '';
  try {
    raw = JSON.stringify(body || {});
  } catch (e) {}
  raw = raw.toLowerCase();
  if (status === 0) return '无法连接 PocketBase，请检查网络、域名与合法域名配置';
  if (status === 401) return '登录已过期，请重新登录';
  if (raw.indexOf('already_belongs_to_family') >= 0) return '该账号已经加入家庭';
  if (raw.indexOf('invalid_invite_code') >= 0) return '邀请码无效，请检查后重试';
  if (raw.indexOf('invalid_family_name') >= 0) return '请输入有效的家庭名称';
  if (raw.indexOf('email') >= 0 && raw.indexOf('unique') >= 0) {
    return '该邮箱已经注册，请直接登录';
  }
  if (raw.indexOf('password') >= 0) return '密码不符合要求，请至少输入 8 位';
  if (raw.indexOf('email') >= 0) return '邮箱地址无效或暂时无法使用';
  if (body && body.message) return body.message;
  return fallback || '请求失败，请稍后重试';
}

function request(options) {
  const opts = options || {};
  const method = opts.method || 'GET';
  const header = Object.assign({}, opts.header || {});
  if (auth && auth.token && !header.Authorization) {
    header.Authorization = auth.token;
  }
  if (opts.data && method !== 'GET' && !header['Content-Type']) {
    header['Content-Type'] = 'application/json';
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: api(opts.path),
      method: method,
      data: opts.data,
      header: header,
      timeout: opts.timeout || 15000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
          return;
        }
        reject(
          Object.assign(
            new Error(friendlyError(res.statusCode, res.data)),
            { status: res.statusCode, body: res.data }
          )
        );
      },
      fail(err) {
        reject(new Error(friendlyError(0, null, err.errMsg)));
      },
    });
  });
}

function withAuthRetry(options) {
  return request(options).catch((err) => {
    if (err.status !== 401 || !auth || options._retried) throw err;
    return authRefresh()
      .catch(() => {
        clearAuth();
        throw new Error('登录已过期，请重新登录');
      })
      .then(() =>
        request(Object.assign({}, options, { _retried: true }))
      );
  });
}

function authWithPassword(email, password) {
  return request({
    path: '/api/collections/users/auth-with-password',
    method: 'POST',
    data: { identity: email.trim(), password: password },
  }).then((data) => {
    setAuth({ token: data.token, record: data.record });
    return data;
  });
}

function createUser(email, password) {
  return request({
    path: '/api/collections/users/records',
    method: 'POST',
    data: {
      email: email.trim(),
      password: password,
      passwordConfirm: password,
    },
  });
}

function authRefresh() {
  if (!auth || !auth.token) return Promise.resolve(null);
  if (!refreshPromise) {
    refreshPromise = request({
      path: '/api/collections/users/auth-refresh',
      method: 'POST',
    })
      .then((data) => {
        setAuth({ token: data.token, record: data.record });
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function customPost(path, body) {
  return withAuthRetry({ path: path, method: 'POST', data: body || {} });
}

function getOne(collection, id) {
  return withAuthRetry({
    path: '/api/collections/' + collection + '/records/' + id,
    method: 'GET',
  });
}

function create(collection, body) {
  return withAuthRetry({
    path: '/api/collections/' + collection + '/records',
    method: 'POST',
    data: body,
  });
}

function update(collection, id, body) {
  return withAuthRetry({
    path: '/api/collections/' + collection + '/records/' + id,
    method: 'PATCH',
    data: body,
  });
}

function remove(collection, id) {
  return withAuthRetry({
    path: '/api/collections/' + collection + '/records/' + id,
    method: 'DELETE',
  });
}

function list(collection, options) {
  const opts = options || {};
  const filter = opts.filter || '';
  const sort = opts.sort || '';
  const perPage = opts.perPage || 200;
  const maxPages = opts.maxPages || 20;
  const all = [];

  function fetchPage(page) {
    const params = ['page=' + page, 'perPage=' + perPage];
    if (filter) params.push('filter=' + encodeURIComponent(filter));
    if (sort) params.push('sort=' + encodeURIComponent(sort));
    return withAuthRetry({
      path: '/api/collections/' + collection + '/records?' + params.join('&'),
      method: 'GET',
    }).then((data) => {
      const items = (data && data.items) || [];
      all.push.apply(all, items);
      const totalPages = data && data.totalPages ? data.totalPages : 1;
      if (page < totalPages && page < maxPages) return fetchPage(page + 1);
      return all;
    });
  }

  return fetchPage(1);
}

// wx.uploadFile 固定发 POST 且忽略 method，PocketBase 更新只接受 PATCH。
// 这里手工拼 multipart 并用 wx.request 发送，以兼容 PATCH +photos。
function encodeUtf8(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
      bytes.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function buildMultipart(boundary, fields, fileData, fieldName, fileName) {
  const chunks = [];
  Object.keys(fields).forEach(function (key) {
    chunks.push(
      encodeUtf8(
        '--' + boundary + '\r\n' +
          'Content-Disposition: form-data; name="' + key + '"\r\n\r\n' +
          fields[key] + '\r\n'
      )
    );
  });
  chunks.push(
    encodeUtf8(
      '--' + boundary + '\r\n' +
        'Content-Disposition: form-data; name="' + fieldName +
        '"; filename="' + fileName + '"\r\n' +
        'Content-Type: application/octet-stream\r\n\r\n'
    )
  );
  chunks.push(new Uint8Array(fileData));
  chunks.push(encodeUtf8('\r\n--' + boundary + '--\r\n'));
  let total = 0;
  chunks.forEach(function (chunk) {
    total += chunk.length;
  });
  const body = new Uint8Array(total);
  let offset = 0;
  chunks.forEach(function (chunk) {
    body.set(chunk, offset);
    offset += chunk.length;
  });
  return body.buffer;
}

function uploadFile(options, retried) {
  const opts = options || {};
  const fields = Object.assign({}, opts.formData || {});
  const fileName = (opts.filePath || 'upload.jpg').split('/').pop() || 'upload.jpg';
  const boundary = '----FinditMpBoundary' + Date.now();
  const header = { 'Content-Type': 'multipart/form-data; boundary=' + boundary };
  if (auth && auth.token) header.Authorization = auth.token;

  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath: opts.filePath,
      success(fileRes) {
        const body = buildMultipart(
          boundary, fields, fileRes.data, opts.name || 'photos', fileName
        );
        wx.request({
          url: api(opts.path),
          method: opts.method || 'PATCH',
          data: body,
          header: header,
          timeout: 60000,
          success(res) {
            let data = res.data;
            if (typeof data === 'string') {
              try {
                data = JSON.parse(data);
              } catch (e) {}
            }
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(data);
              return;
            }
            if (res.statusCode === 401 && auth && !retried) {
              authRefresh()
                .then(() => uploadFile(options, true))
                .then(resolve, reject);
              return;
            }
            reject(new Error(friendlyError(res.statusCode, data)));
          },
          fail(err) {
            reject(new Error(friendlyError(0, null, err.errMsg)));
          },
        });
      },
      fail(err) {
        reject(new Error(friendlyError(0, null, err.errMsg || '读取本地图片失败')));
      },
    });
  });
}

// 受保护 collections 的照片需先用 POST /api/files/token 换取短期文件令牌
function getFileToken(force) {
  if (!auth || !auth.token) return Promise.resolve('');
  if (!force && fileToken && Date.now() - fileTokenTs < FILE_TOKEN_TTL) {
    return Promise.resolve(fileToken);
  }
  return withAuthRetry({ path: '/api/files/token', method: 'POST' })
    .then((data) => {
      fileToken = data && data.token ? data.token : '';
      fileTokenTs = Date.now();
      return fileToken;
    })
    .catch(() => '');
}

function downloadFile(url, extraHeader) {
  const header = Object.assign({}, extraHeader || {});
  if (auth && auth.token && !header.Authorization) {
    header.Authorization = auth.token;
  }
  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url: url,
      header: header,
      timeout: 30000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.tempFilePath) {
          resolve(res.tempFilePath);
        } else {
          reject(new Error('文件下载失败：HTTP ' + res.statusCode));
        }
      },
      fail(err) {
        reject(new Error(friendlyError(0, null, err.errMsg)));
      },
    });
  });
}

module.exports = {
  api,
  setAuth,
  getAuth,
  isLoggedIn,
  clearAuth,
  authWithPassword,
  createUser,
  authRefresh,
  customPost,
  getOne,
  create,
  update,
  remove,
  list,
  uploadFile,
  downloadFile,
  getFileToken,
};
