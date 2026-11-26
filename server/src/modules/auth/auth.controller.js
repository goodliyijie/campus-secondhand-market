import { config } from '../../config/index.js';
import { ok } from '../../utils/response.js';
import { setRefreshCookie, clearRefreshCookie } from './session.js';
import * as authService from './auth.service.js';

const clientMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || ''
});

export async function login(req, res, next) {
  try {
    const result = await authService.login({
      studentNo: req.body?.studentNo,
      password: req.body?.password,
      ...clientMeta(req)
    });
    setRefreshCookie(res, result.refreshToken);
    const { refreshToken, ...payload } = result;
    return ok(res, payload, '登录成功');
  } catch (error) {
    next(error);
  }
}

export async function register(req, res, next) {
  try {
    const result = await authService.register({
      studentNo: req.body?.studentNo,
      realName: req.body?.realName,
      password: req.body?.password,
      building: req.body?.building,
      nickname: req.body?.nickname
    });
    return ok(res, result, '注册成功，请登录');
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const cookieName = config.refresh.cookieName;
    const result = await authService.refresh({
      refreshToken: req.cookies?.[cookieName],
      ...clientMeta(req)
    });
    setRefreshCookie(res, result.refreshToken);
    const { refreshToken, ...payload } = result;
    return ok(res, payload, '已续期');
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const cookieName = config.refresh.cookieName;
    const result = await authService.logout({ refreshToken: req.cookies?.[cookieName] });
    clearRefreshCookie(res);
    return ok(res, result, '已退出登录');
  } catch (error) {
    next(error);
  }
}

export async function me(req, res, next) {
  try {
    const profile = await authService.me(req.user.id);
    return ok(res, { user: profile, homePath: config.roleHome[profile.role] || '/' });
  } catch (error) {
    next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const result = await authService.changePassword({
      userId: req.user.id,
      oldPassword: req.body?.oldPassword,
      newPassword: req.body?.newPassword
    });
    clearRefreshCookie(res);
    return ok(res, result, '密码已修改，请重新登录');
  } catch (error) {
    next(error);
  }
}
