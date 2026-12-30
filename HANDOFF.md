# 物品管家 · 微信小程序端交接文档

> 交接日期：2026-12-30
> 适用对象：接手微信小程序端开发/联调/发布的开发者或 AI
> 关联文档：`MINIPROGRAM.md`（配置速查）、`pocketbase/README.md`（后端集合与 Hook）、`ARCHITECTURE.md` / `PROJECT_SUMMARY.md`（Flutter App 侧）

---

## 1. 项目概况

「物品管家」原为 Flutter Android 应用（`wuping_guanjia`，`pubspec.yaml` 版本 `1.7.0+29`，约 6590 行 Dart），本次新增**原生微信小程序端**，放在 `miniprogram/`。

- **Flutter 侧（`lib/`、`android/`）**：本次零改动，继续维护原有 APK 与 WebDAV 备份功能。
- **小程序侧（`miniprogram/`、`project.config.json`）**：原生小程序 JS（CommonJS，无 TypeScript 编译插件、无第三方 npm 依赖），导入微信开发者工具即可编译。
- **共用后端**：直接使用已有的 PocketBase（HTTPS 域名），账号、家庭、邀请码、物品、位置、分类、广告全部互通；服务端集合与 `pb_hooks` **未改动**。

---

## 2. 目录与文件职责

### 根目录

| 文件 | 说明 |
|---|---|
| `project.config.json` | 小程序工程配置，`miniprogramRoot: "miniprogram/"`，`appid` 为占位 `YOUR_APPID` |
| `MINIPROGRAM.md` | 配置两处占位、合法域名、发布步骤与已知兼容点 |
| `HANDOFF.md` | 本交接文档 |

### `miniprogram/`（共 32 个 JS/JSON 文件 + 对应 WXML/WXSS）

| 路径 | 职责 |
|---|---|
| `app.js` / `app.json` / `app.wxss` | 启动恢复 token 并静默 `authRefresh`；两个 Tab（首页、设置）；全局样式变量 |
| `config.js` | `POCKETBASE_URL`（占位 `https://YOUR_POCKETBASE_DOMAIN`）、广告缓存时长 |
| `sitemap.json` | 允许全部页面被索引 |
| `utils/constants.js` | 预设 7 个位置、10 个分类（与 Flutter 端 `item_category.dart` 一致） |
| `utils/util.js` | `uuid`、`nowIso`、`parseTime`（兼容 PocketBase 的空格日期格式）、`escapeFilter`、toast/confirm |
| `services/storage.js` | `wx.Storage` 封装，key 统一 `findit_` 前缀；缓存 auth、familyId、boundFamilyId、locations、categories、items、photoMap、ads |
| `services/pb.js` | PocketBase REST 封装：`request`（自动带 `Authorization`、401 自动 refresh 重试）、`list`（分页拉全量）、`create`、`update`（PATCH）、`remove`、`uploadFile`、`downloadFile`、`authWithPassword`、`createUser`、`authRefresh`、`customPost`、中文错误映射 |
| `services/sync.js` | 核心同步：`pushDirty`（先 locations/categories 后 items）、`pull`（分页拉取并按 `sync_id` 合并）、`syncAll`（并发锁） |
| `services/repository.js` | 业务读写：过滤/搜索/统计、`ensureDefaults`、位置/分类/物品 CRUD、照片 URL 解析 |
| `services/image.js` | `wx.chooseMedia` + `wx.compressImage`（quality 70）+ `fs.saveFile` 持久化；Protected 照片下载缓存 |
| `services/ad.js` | 拉取 `ads` 集合，按 placement / 时间窗 / priority 选优，30 分钟缓存 + 24 小时兜底 |
| `components/ad-banner/` | 广告横幅（点击弹窗展示并复制 HTTPS 外链，避免业务域名配置门槛） |
| `components/item-card/` | 物品卡片（缩略图、名称、位置、分类） |
| `components/empty-state/` | 空状态 |
| `pages/index/` | 首页：登录引导、搜索入口、广告、位置横向筛选、分类 chips、物品列表、悬浮加号、下拉刷新 |
| `pages/item-edit/` | 添加/编辑：名称、位置/分类 picker、备注、最多 9 张照片、删除 |
| `pages/item-detail/` | 详情：照片 swiper 预览、位置/分类/备注/创建时间、编辑/删除 |
| `pages/search/` | 关键词 + 分类筛选搜索 |
| `pages/settings/` | 统计卡片、管理中心/家庭同步入口、云端域名（点击复制）、广告位 |
| `pages/management/` | 立即同步、位置/分类增删改、导出本地 JSON 到剪贴板、清缓存重拉 |
| `pages/family/` | 登录/注册、创建家庭、邀请码加入、家庭信息/成员数/复制邀请码/退出 |

---

## 3. PocketBase 后端契约（不要随意改字段）

完整定义见 `pocketbase/README.md`（适用于 PocketBase v0.39.7）。关键点：

- 集合：`users`、`families`、`family_members`、`locations`、`categories`、`items`、`ads`
- 自定义认证接口：`POST /api/findit/create-family {"name":"..."}` → 返回 `family_id`、`invite_code`；`POST /api/findit/join-family {"invite_code":"..."}`
- 业务记录通过 `sync_id` 做跨端去重，唯一索引：`families(invite_code)`、`family_members(family,user)`、`family_members(user)`、`locations(sync_id)`、`categories(sync_id)`、`items(sync_id)`
- `items.photos`：Protected 多文件字段（≤20 个，单文件 ≤10MB，jpeg/png/webp）；`ads.image`：公开单文件
- 业务集合 API Rule 要求 `@request.auth.id != "" && family.family_members_via_family.user ?= @request.auth.id`

---

## 4. 小程序端核心设计（接手必读）

### 4.1 数据模型约定

本地缓存中的 `locations` / `categories` / `items` 均为「PocketBase 记录风格的扩展对象」：

- `sync_id`：**本地主键**，跨端合并唯一键；所有业务引用（`item.location`、`item.category`）都存 `sync_id`，避免 record id 与本地 id 的映射复杂化。
- `id`：PocketBase record id；未上传的新记录为 `''`。
- `dirty`：本地待同步标记；`updated`：ISO 时间。
- `items.photos`：要保留的**远端文件名数组**；`items.localPhotos`：待上传的**本地永久文件路径数组**；`items.remoteSnapshot`：本次编辑前的远端文件名快照，用于计算 `photos-` 删除列表。
- `photoMap`：key 为 `items:<recordId>:<filename>`，value 为本地永久路径，避免重复下载。

**`pull()` 中必须把远端 `location`/`category` 的 record id 反查成 `sync_id`**（`sync.js` 的 `mergeRemote` 已实现），否则首页位置筛选与显示会失效。

### 4.2 同步流程

`repository` 写操作 = 先写本地缓存（生成 `sync_id` + `dirty: true`）→ 立即 `sync.syncAll()`；失败不清 `dirty`，保留待下次重试，UI 提示「已保存，联网后同步」。

`syncAll()`（带模块内并发锁）：
1. `pushDirty()`：顺序处理 dirty locations → categories → items
   - 结构表：`POST`/`PATCH` 写 `family`、`sync_id`、`name`、`sort_order`、`is_deleted`（categories 另带 `icon`/`color`，locations 带 `parent: ''`）
   - items：先写基础字段与 `photos-`（删除已移除的旧照片），再对每张 `localPhotos` 逐次 `wx.uploadFile` 以 **`name: '+photos'` + `method: 'PATCH'`** 追加文件（`+photos` 是 PocketBase 的追加修饰符，否则单次 multipart 会覆盖已有照片），最后 `getOne` 回填 `photos` 与 `photoMap`
2. `pull()`：分页 `GET` 三个集合（`filter: family = '<familyId>'`），以 `sync_id` 合并；本地 `dirty` 项优先，远端 `is_deleted` 跳过

### 4.3 认证与家庭

- 邮箱密码登录/注册复用 App 端账号；token 存 `findit_auth`，启动时恢复并静默 `authRefresh`。
- `bound_family_id` 防止本机误切家庭；小程序端**退出登录时会清空 `bound_family_id` 与业务缓存**（比 App 端宽松，便于换账号；与 App 端行为差异需知晓）。
- 首次进入已登录且有家庭时调用 `ensureDefaults()`，按预设创建 7 位置 + 10 分类并同步。

### 4.4 图片链路

选择/拍照 → `wx.compressImage(70)` → `fs.saveFile`（`USER_DATA_PATH` 永久保存）→ 同步时 `wx.uploadFile` 以 `+photos` 追加到 PocketBase `items.photos`。
显示时 `repository.resolvePhotoUrls()`：远端文件名查 `photoMap`，未命中则 `wx.downloadFile` 带 `Authorization: <token>` 下载并 `saveFile` 缓存，失败返回 `null` 并显示占位。

---

## 5. 未完成项与已知风险（优先处理）

1. **两处占位未填**：`project.config.json` 的 `appid`、`miniprogram/config.js` 的 `POCKETBASE_URL`。未填无法真实联调。
2. **未做真机/开发者工具编译验证**：目前仅通过静态检查（32 个 JS/JSON `node --check`、JSON 解析、页面/组件/模块引用路径校验，全部通过）。
3. **PATCH 方法兼容性（最高技术风险）**：核对过 PocketBase v0.39.7 `apis/record_crud.go`，更新记录**只注册 `PATCH /{id}`**，不支持 PUT；而微信 `wx.request` / `wx.uploadFile` 官方文档的 method 合法值未列出 PATCH。多数真机实测可透传，若个别安卓机型失败，需在 PocketBase 前反代做 `POST /api/mp-patch/... → PATCH /api/collections/...` 重写，或在 `pb_hooks` 加 POST→PATCH 转发路由并在 `config.js` 切换前缀。
4. **合法域名与隐私**：`request` / `uploadFile` / `downloadFile` 均需填入 HTTPS、已 ICP 备案、无端口的 PocketBase 域名；提交审核前需填写「用户隐私保护指引」。
5. **小程序端无 WebDAV 备份恢复**：微信不支持 `PROPFIND` 等 WebDAV 方法；备份由 PocketBase 云端承担，Android App 的 WebDAV 原样保留。
6. **广告外链**：`ad-banner` 仅弹窗展示并复制 `target_url`，未使用 `web-view`（避免业务域名门槛）。
7. **可优化细节**：`pb.uploadFile` 尚无 401 自动重试；删除照片时本地缓存文件未主动 `unlink`；多条 `toast` 文案可能超过 7 字截断；`wx.showToast` 成功图标与离线文案可再打磨；主包 Storage 容量上限（10MB）下大量离线条目的清理策略未实现。
8. **工作区现状**：`android/.gradle/*`、`nul` 的未跟踪/改动为历史遗留，与本交接无关；勿误清理或提交。

---

## 6. 建议的接手验证顺序

1. 填 `appid` 与 `POCKETBASE_URL`；在微信公众平台配置合法域名与隐私指引。
2. 微信开发者工具导入仓库根目录 → 编译检查 → 模拟器登录/注册 → 创建家庭并复制邀请码。
3. 添加物品（含 1 张和多张照片）→ 验证 PocketBase 后台 `items.photos` 与 Android App 端可见且一致。
4. 修改照片（删除旧图/追加新图）、删除物品、位置与分类增删，确认 `photos-` 与 `+photos` 行为正确。
5. 真机调试重点验证 `PATCH`（含 `wx.uploadFile` 的 `+photos`）；若失败按 5.3 兜底。
6. 断网增删改 → 联网自动同步，确认 `dirty` 清零、无重复记录。
7. 提测、上传、提交审核（类目建议「工具 → 效率」）。

---

## 7. 项目流程约束

见 `~/.dsh/AGENTS.md`：先分析回答、改动先确认、改完总结、打包/发布/安装前再次确认；发布正式版先提交并打 `版本号/构建号` tag。未经明确同意，不要擅自执行构建、上传、部署或提交。
