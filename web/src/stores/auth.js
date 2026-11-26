import { defineStore } from 'pinia';
import axios from 'axios';
import { authApi } from '../api/auth.js';

const ROLE_HOME = {
  student: '/',
  auditor: '/admin/reports',
  admin: '/admin/dashboard'
};

const ROLE_LABEL = {
  student: '学生',
  auditor: '审核员',
  admin: '管理员'
};

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: null,
    user: null,
    /** 是否已完成一次「静默恢复」尝试 */
    ready: false,
    bootstrapping: null,
    sessionExpired: false
  }),

  getters: {
    isAuthenticated: (state) => Boolean(state.accessToken && state.user),
    role: (state) => state.user?.role ?? null,
    roleLabel: (state) => ROLE_LABEL[state.user?.role] ?? '',
    homePath: (state) => ROLE_HOME[state.user?.role] ?? '/',
    displayName: (state) => state.user?.nickname || state.user?.realName || '同学',
    mustChangePassword: (state) => Boolean(state.user?.mustChangePassword)
  },

  actions: {
    applySession({ accessToken, user }) {
      this.accessToken = accessToken;
      this.user = user;
      this.ready = true;
      this.sessionExpired = false;
    },

    clearSession() {
      this.accessToken = null;
      this.user = null;
      this.ready = true;
    },

    async login(payload) {
      const res = await authApi.login(payload);
      this.applySession(res.data);
      return res.data;
    },

    /**
     * 刷新页面后凭 httpOnly Cookie 静默恢复登录态。
     * 并发调用共用同一个 Promise。
     */
    async bootstrap() {
      if (this.ready) return this.isAuthenticated;
      if (this.bootstrapping) return this.bootstrapping;

      this.bootstrapping = (async () => {
        try {
          const res = await axios.post('/api/auth/refresh', null, { withCredentials: true });
          const data = res.data?.data;
          if (!data?.accessToken) throw new Error('empty session');
          this.applySession(data);
          return true;
        } catch {
          this.clearSession();
          return false;
        } finally {
          this.bootstrapping = null;
        }
      })();

      return this.bootstrapping;
    },

    async logout() {
      try {
        await authApi.logout();
      } catch {
        // 后端不可达也允许本地退出
      }
      this.clearSession();
    },

    async changePassword(payload) {
      const res = await authApi.changePassword(payload);
      this.clearSession();
      return res;
    }
  }
});
