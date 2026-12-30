# 物品管家 · 微信小程序

与现有 Flutter Android App 共用同一套 PocketBase 账号、家庭和数据，可两边同时登录同一家庭。

## 使用前只需改两处

1. `project.config.json` 的 `appid`：换成你自己的小程序 AppID。
2. `miniprogram/config.js` 的 `POCKETBASE_URL`：换成你的 PocketBase HTTPS 域名（不带末尾 `/`）。

同时在微信公众平台「开发管理 → 开发设置 → 服务器域名」把该域名加入
`request`、`uploadFile`、`downloadFile` 合法域名，并填好「用户隐私保护指引」。

## 本地运行

用微信开发者工具「导入项目」，目录选本仓库根目录（已配置 `miniprogramRoot`），
填入 AppID 即可预览、真机调试、上传审核。

## 与 App 端的差异

- 数据以 PocketBase 为主库，小程序本地 Storage 做缓存与离线队列；离线可增删改，联网后自动同步。
- 照片存 PocketBase `items.photos`（Protected），本地按文件名缓存，按需下载。
- 小程序端不含 WebDAV 备份恢复（微信不支持 `PROPFIND`），数据备份由 PocketBase 云端承担；
  Android App 的 WebDAV 功能原样保留。
- 家庭同步、邀请码、广告位直接复用现有 PocketBase 集合与 `pb_hooks`，服务端无需改动。

## 已知兼容点

PocketBase 更新记录使用 `PATCH` 方法（`wx.request` / `wx.uploadFile` 在多数微信版本支持）。
若个别安卓真机报方法不支持，可在 PocketBase 前的反向代理（Caddy/Nginx）把
`POST /api/mp-patch/...` 重写为 `PATCH /api/collections/...`，或在 `pb_hooks` 增加一个
POST→PATCH 转发路由，并在 `miniprogram/config.js` 中切换对应前缀。
