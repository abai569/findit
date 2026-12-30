const pb = require('../../services/pb');
const repo = require('../../services/repository');
const store = require('../../services/storage');
const util = require('../../utils/util');

Page({
  data: {
    mode: 'login',
    email: '',
    password: '',
    familyName: '',
    inviteCode: '',
    familyInfo: null,
    memberCount: 0,
    busy: false,
  },

  onShow() {
    const loggedIn = pb.isLoggedIn();
    const familyId = store.getFamilyId();
    if (!loggedIn) {
      this.setData({ mode: 'login', familyInfo: null });
    } else if (familyId) {
      this.setData({ mode: 'info' });
      this.loadFamilyInfo();
    } else {
      this.setData({ mode: 'create', familyInfo: null });
    }
  },

  loadFamilyInfo() {
    const familyId = store.getFamilyId();
    if (!familyId) return;
    Promise.all([
      pb.getOne('families', familyId),
      pb.list('family_members', {
        filter: "family = '" + util.escapeFilter(familyId) + "'",
        perPage: 100,
      }),
    ])
      .then((res) => {
        this.setData({ familyInfo: res[0], memberCount: res[1].length });
      })
      .catch(() => {
        this.setData({ familyInfo: null });
      });
  },

  onEmailInput(e) {
    this.setData({ email: e.detail.value });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value });
  },

  onFamilyNameInput(e) {
    this.setData({ familyName: e.detail.value });
  },

  onInviteCodeInput(e) {
    this.setData({ inviteCode: e.detail.value });
  },

  onModeTap(e) {
    this.setData({ mode: e.currentTarget.dataset.mode });
  },

  onLogin() {
    const email = this.data.email.trim();
    const password = this.data.password;
    if (!email || !password) {
      util.toast('请输入邮箱和密码');
      return;
    }
    this.setData({ busy: true });
    pb.authWithPassword(email, password)
      .then(() => this.afterLogin())
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  onRegister() {
    const email = this.data.email.trim();
    const password = this.data.password;
    if (!email || password.length < 8) {
      util.toast('请输入邮箱和至少 8 位密码');
      return;
    }
    this.setData({ busy: true });
    pb.createUser(email, password)
      .then(() => pb.authWithPassword(email, password))
      .then(() => this.afterLogin())
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  afterLogin() {
    const auth = pb.getAuth();
    if (!auth || !auth.record) return Promise.resolve();
    return pb
      .list('family_members', {
        filter: "user = '" + util.escapeFilter(auth.record.id) + "'",
        perPage: 1,
      })
      .then((rows) => {
        const familyId = rows.length ? rows[0].family : '';
        const bound = store.getBoundFamilyId();
        if (bound && bound !== familyId) {
          pb.clearAuth();
          throw new Error('本机数据已绑定其他家庭，不能切换家庭账号');
        }
        if (familyId) {
          store.setFamilyId(familyId);
          if (!bound) store.setBoundFamilyId(familyId);
          return repo.ensureDefaults().then(() => repo.syncAll());
        }
        store.clearBusinessData();
        return repo.ensureDefaults();
      })
      .then(() => {
        this.onShow();
        util.toast('登录成功', 'success');
      });
  },

  onCreateFamily() {
    const name = this.data.familyName.trim();
    if (!name) {
      util.toast('请输入家庭名称');
      return;
    }
    this.setData({ busy: true });
    pb.customPost('/api/findit/create-family', { name: name })
      .then((data) => {
        store.setFamilyId(data.family_id);
        store.setBoundFamilyId(data.family_id);
        return repo.ensureDefaults().then(() => {
          wx.showModal({
            title: '家庭创建成功',
            content: '邀请码：' + data.invite_code + '\n\n把邀请码发给家人，登录后输入即可加入同一家庭。',
            showCancel: false,
            success: () => this.onShow(),
          });
        });
      })
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  onJoinFamily() {
    const code = this.data.inviteCode.trim().toUpperCase();
    if (!code) {
      util.toast('请输入邀请码');
      return;
    }
    this.setData({ busy: true });
    pb.customPost('/api/findit/join-family', { invite_code: code })
      .then((data) => {
        store.clearBusinessData();
        store.setFamilyId(data.family_id);
        store.setBoundFamilyId(data.family_id);
        return repo.syncAll();
      })
      .then(() => {
        this.onShow();
        util.toast('已加入家庭', 'success');
      })
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  onCopyInvite() {
    const code = this.data.familyInfo && this.data.familyInfo.invite_code;
    if (code) wx.setClipboardData({ data: code });
  },

  onSyncTap() {
    this.setData({ busy: true });
    repo
      .syncAll()
      .then(() => util.toast('同步完成', 'success'))
      .catch((err) => util.toast(err.message))
      .finally(() => this.setData({ busy: false }));
  },

  onSignOutTap() {
    util.confirm('退出后将清空本机缓存，确定退出吗？', '退出登录').then((yes) => {
      if (!yes) return;
      pb.clearAuth();
      store.clearBusinessData();
      store.remove(store.KEYS.BOUND_FAMILY_ID);
      this.setData({ mode: 'login', familyInfo: null, password: '' });
      util.toast('已退出');
    });
  },
});
