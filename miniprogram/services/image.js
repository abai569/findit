const config = require('../config');
const pb = require('./pb');
const store = require('./storage');

const fs = wx.getFileSystemManager();

function persistTemp(tempPath) {
  return new Promise((resolve, reject) => {
    fs.saveFile({
      tempFilePath: tempPath,
      success(res) {
        resolve(res.savedFilePath);
      },
      fail(err) {
        reject(new Error(err.errMsg || '图片保存失败'));
      },
    });
  });
}

function compress(tempPath) {
  return new Promise((resolve) => {
    wx.compressImage({
      src: tempPath,
      quality: 70,
      success(res) {
        resolve(res.tempFilePath || tempPath);
      },
      fail() {
        resolve(tempPath);
      },
    });
  });
}

function chooseAndCompress(maxCount, sourceType) {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: maxCount || 9,
      mediaType: ['image'],
      sourceType: sourceType || ['camera', 'album'],
      sizeType: ['compressed'],
      success(res) {
        const files = res.tempFiles || [];
        Promise.all(
          files.map((f) =>
            compress(f.tempFilePath).then((compressed) =>
              persistTemp(compressed)
            )
          )
        )
          .then(resolve)
          .catch(reject);
      },
      fail(err) {
        if (err.errMsg && err.errMsg.indexOf('cancel') >= 0) {
          resolve([]);
        } else {
          reject(new Error('选择图片失败'));
        }
      },
    });
  });
}

function remotePhotoUrl(collection, recordId, filename, fileToken) {
  return (
    config.POCKETBASE_URL +
    '/api/files/' +
    collection +
    '/' +
    recordId +
    '/' +
    encodeURIComponent(filename) +
    (fileToken ? '?token=' + encodeURIComponent(fileToken) : '')
  );
}

// 按文件名下载并持久化 Protected 照片，返回本地路径
function fetchRemotePhoto(collection, recordId, filename) {
  const map = store.getPhotoMap();
  const key = collection + ':' + recordId + ':' + filename;
  if (map[key]) return Promise.resolve(map[key]);

  return pb
    .getFileToken()
    .then((token) =>
      pb
        .downloadFile(remotePhotoUrl(collection, recordId, filename, token))
        .catch(() =>
          pb
            .getFileToken(true)
            .then((fresh) =>
              pb.downloadFile(
                remotePhotoUrl(collection, recordId, filename, fresh)
              )
            )
        )
    )
    .then(persistTemp)
    .then((savedPath) => {
      const next = store.getPhotoMap();
      next[key] = savedPath;
      store.setPhotoMap(next);
      return savedPath;
    })
    .catch(() => null);
}

function removeLocal(path) {
  if (!path) return;
  try {
    fs.unlink({ filePath: path });
  } catch (e) {}
}

module.exports = {
  chooseAndCompress,
  persistTemp,
  remotePhotoUrl,
  fetchRemotePhoto,
  removeLocal,
};
