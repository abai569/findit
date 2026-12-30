const pb = require('./services/pb');
const store = require('./services/storage');

App({
  onLaunch() {
    const auth = store.getAuth();
    if (auth && auth.token) {
      pb.setAuth(auth);
      // 静默刷新 token，失败不影响离线使用
      pb.authRefresh().catch(() => {});
    }
  },
});
