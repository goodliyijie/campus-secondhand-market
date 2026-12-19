// [AI-GENERATED] 分类删除 API 由 AI 生成。
import { http } from './http.js';

const unwrap = (res) => res.data;

export const getDashboard = (days = 30) => http.get('/admin/dashboard', { params: { days } }).then(unwrap);
export const getDashboardSummary = () => http.get('/admin/dashboard/summary').then(unwrap);

// 用户管理
export const listUsers = (params) => http.get('/admin/users', { params }).then(unwrap);
export const setUserStatus = (id, status) => http.patch(`/admin/users/${id}/status`, { status }).then(unwrap);
export const setUserRole = (id, role) => http.patch(`/admin/users/${id}/role`, { role }).then(unwrap);
export const resetUserPassword = (id) => http.post(`/admin/users/${id}/reset-password`).then(unwrap);

export const ROLE_LABELS = {
  student: '学生',
  auditor: '审核员',
  admin: '管理员'
};

// 字典维护
export const listDictCategories = () => http.get('/admin/dict/categories').then(unwrap);
export const createDictCategory = (payload) => http.post('/admin/dict/categories', payload).then(unwrap);
export const updateDictCategory = (id, payload) => http.patch(`/admin/dict/categories/${id}`, payload).then(unwrap);
// [AI-GENERATED] 分类删除 API
export const deleteDictCategory = (id) => http.delete(`/admin/dict/categories/${id}`).then(unwrap);

export const listDictTags = (scope = '') => http.get('/admin/dict/tags', { params: { scope } }).then(unwrap);
export const createDictTag = (payload) => http.post('/admin/dict/tags', payload).then(unwrap);
export const updateDictTag = (id, payload) => http.patch(`/admin/dict/tags/${id}`, payload).then(unwrap);

export const listDictLocations = (type = '') => http.get('/admin/dict/locations', { params: { type } }).then(unwrap);
export const createDictLocation = (payload) => http.post('/admin/dict/locations', payload).then(unwrap);
export const updateDictLocation = (id, payload) => http.patch(`/admin/dict/locations/${id}`, payload).then(unwrap);

export const TAG_STATUS_LABELS = {
  active: '启用',
  disabled: '停用',
  deleted: '已删除'
};

export const ITEM_STATUS_LABELS = {
  pending: '待审核',
  on_sale: '在售',
  reserved: '已预订',
  sold: '已售出',
  offline: '已下架',
  rejected: '已驳回'
};
