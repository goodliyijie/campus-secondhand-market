import axios from 'axios';

export const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000
});

/** 统一的业务错误：字段名与后端响应体保持一致，页面可直接分支 */
export class ApiError extends Error {
  constructor({ status = 0, code = 0, message = '请求失败', data = null, traceId = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
    this.traceId = traceId;
  }
}

let tokenProvider = () => null;
export function setTokenProvider(fn) {
  tokenProvider = fn;
}

http.interceptors.request.use((config) => {
  const token = tokenProvider();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * 单飞刷新：并发 401 只会触发一次 /auth/refresh（文档 3.1.6）
 */
let refreshing = null;
export function refreshSessionOnce() {
  if (!refreshing) {
    refreshing = axios
      .post('/api/auth/refresh', null, { withCredentials: true })
      .then((res) => res.data.data)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

http.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const status = error.response?.status ?? 0;
    const body = error.response?.data;
    const config = error.config ?? {};
    const url = String(config.url ?? '');

    const normalized = new ApiError({
      status,
      code: body?.code ?? 0,
      message:
        body?.message ||
        (status ? '请求失败，请稍后再试' : '网络异常，请确认后端服务已启动'),
      data: body?.data ?? null,
      traceId: body?.traceId ?? null
    });

    const isAuthEntry = ['/auth/login', '/auth/refresh', '/auth/register'].some((path) =>
      url.includes(path)
    );

    // access 过期：拦截器单飞刷新后重放原请求；刷新失败才清状态并跳登录
    if (status === 401 && !config._retried && !isAuthEntry) {
      try {
        const data = await refreshSessionOnce();
        const { useAuthStore } = await import('../stores/auth.js');
        useAuthStore().applySession(data);
        config._retried = true;
        config.headers = { ...(config.headers ?? {}), Authorization: `Bearer ${data.accessToken}` };
        return http.request(config);
      } catch {
        const { useAuthStore } = await import('../stores/auth.js');
        useAuthStore().clearSession();
        const current = `${window.location.pathname}${window.location.search}`;
        if (!window.location.pathname.startsWith('/login')) {
          window.location.replace(
            `/login?redirect=${encodeURIComponent(current)}&expired=1`
          );
        }
        throw normalized;
      }
    }

    throw normalized;
  }
);
