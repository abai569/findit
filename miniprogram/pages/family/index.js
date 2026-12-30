const pb = require('../../services/pb');
const repo = require('../../services/repository');
const store = require('../../services/storage');
const util = require('../../utils/util');

const TITLES = {
  login: '登录账号',
  register: '注册账号',
  create: '创建家庭',
  join: '加入家庭',
  account: '账号信息',
  familyInfo: '家庭信息',
  members: '家庭成员',
};

Page({
  data: {
    mode: 'signedOut',
    dialog: '',
    dialogTitle: '',
    email: '',
    password: '',
    familyName: '',
    inviteCode: '',
    familyInfo: null,
    members: [],
    memberCount: 0,
    busy: false,
    syncing: false,
    message: '',
    messageError: false,
  },

  onShow() {
    const loggedIn = pb.isLoggedIn();
    const familyId = store.getFamilyId();
    const auth = pb.getAuth();
    const email = (auth && auth.record && auth.record.email) || '';
    if (!loggedIn) {
      this.setData({ mode: 'signedOut', dialog: '', familyInfo: null, email: '' });
    } else if (familyId) {
      this.setData({ mode: 'joined', email: email });
      this.loadFamilyInfo();
    } else {
      this.setData({ mode: 'noFamily', dialog: '', familyInfo: null, email: email });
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
        this.setData({
          familyInfo: res[0],
          members: res[1] || [],
          memberCount: (res[1] || []).length,
        });
      })
      .catch(() => {
        this.setData({ familyInfo: null, members: [], memberCount: 0 });
      });
  },

  onOpenDialog(e) {
    const type = e.currentTarget.dataset.dialog;
    this.setData({ dialog: type, dialogTitle: TITLES[type] || '', message: '' });
  },

  onCloseDialog() {
    this.setData({ dialog: '' });
  },

  noop() {},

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

  onLogin() {
    if (this.data.busy) return;
    const email = this.data.email.trim();
    const password = this.data.password;
    if (!email || !password) {
      util.toast('请输入邮箱和密码');
      return;
    }
    this.setData({ busy: true, message: '' });
    pb.authWithPassword(email, password)
      .then(() => this.afterLogin())
      .catch((err) => this.setData({ message: err.message || '登录失败', messageError: true }))
      .finally(() => this.setData({ busy: false }));
  },

  onRegister() {
    if (this.data.busy) return;
    const email = this.data.email.trim();
    const password = this.data.password;
    if (!email || password.length < 8) {
      util.toast('请输入邮箱和至少 8 位密码');
      return;
    }
    this.setData({ busy: true, message: '' });
    pb.createUser(email, password)
      .then(() => pb.authWithPassword(email, password))
      .then(() => this.afterLogin())
      .catch((err) => this.setData({ message: err.message || '注册失败', messageError: true }))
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
        this.setData({
          dialog: '',
          password: '',
          message: '登录成功',
          messageError: false,
        });
        this.onShow();
      });
  },

  onCreateFamily() {
    if (this.data.busy) return;
    const name = this.data.familyName.trim();
    if (!name) {
      util.toast('请输入家庭名称');
      return;
    }
    this.setData({ busy: true, message: '' });
    pb.customPost('/api/findit/create-family', { name: name })
      .then((data) => {
        store.setFamilyId(data.family_id);
        store.setBoundFamilyId(data.family_id);
        return repo.ensureDefaults().then(() => {
          wx.showModal({
            title: '家庭创建成功',
            content: '邀请码：' + data.invite_code + '\n\n把邀请码发给家人，登录后输入即可加入同一家庭。',
            showCancel: false,
            success: () => {
              this.setData({ dialog: '' });
              this.onShow();
            },
          });
        });
      })
      .catch((err) => this.setData({ message: err.message || '创建失败', messageError: true }))
      .finally(() => this.setData({ busy: false }));
  },

  onJoinFamily() {
    if (this.data.busy) return;
    const code = this.data.inviteCode.trim().toUpperCase();
    if (!code) {
      util.toast('请输入邀请码');
      return;
    }
    this.setData({ busy: true, message: '' });
    pb.customPost('/api/findit/join-family', { invite_code: code })
      .then((data) => {
        store.clearBusinessData();
        store.setFamilyId(data.family_id);
        store.setBoundFamilyId(data.family_id);
        return repo.syncAll();
      })
      .then(() => {
        this.setData({ dialog: '', message: '已加入家庭', messageError: false });
        this.onShow();
      })
      .catch((err) => this.setData({ message: err.message || '加入失败', messageError: true }))
      .finally(() => this.setData({ busy: false }));
  },

  onCopyInvite() {
    const code = this.data.familyInfo && this.data.familyInfo.invite_code;
    if (code) {
      wx.setClipboardData({ data: code });
      util.toast('已复制邀请码');
    }
  },

  onSyncTap() {
    if (this.data.busy) return;
    this.setData({ busy: true, syncing: true, message: '' });
    repo
      .syncAll()
      .then(() => {
        this.setData({ message: '家庭数据同步完成', messageError: false });
        this.loadFamilyInfo();
      })
      .catch((err) => {
        this.setData({
          message: '同步失败：' + ((err && err.message) || '请稍后重试'),
          messageError: true,
        });
      })
      .finally(() => this.setData({ busy: false, syncing: false }));
  },

  onSignOutTap() {
    util.confirm('退出后将清空本机缓存，确定退出吗？', '退出登录').then((yes) => {
      if (!yes) return;
      pb.clearAuth();
      store.clearBusinessData();
      store.remove(store.KEYS.BOUND_FAMILY_ID);
      this.setData({
        mode: 'signedOut',
        dialog: '',
        familyInfo: null,
        members: [],
        memberCount: 0,
        email: '',
        password: '',
        message: '已退出账号',
        messageError: false,
      });
    });
  },
});
