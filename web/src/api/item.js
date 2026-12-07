import { http } from './http.js';

/** 拦截器返回的是 { code, message, data, traceId }，统一取 data */
const unwrap = (res) => res.data;

// ---------------- 字典 ----------------
export const listCategories = () => http.get('/categories').then(unwrap);
export const listTags = (scope = 'item') => http.get('/tags', { params: { scope } }).then(unwrap);
export const listLocations = (type = 'pickup') => http.get('/locations', { params: { type } }).then(unwrap);

// ---------------- 商品 ----------------
export const listItems = (params) => http.get('/items', { params }).then(unwrap);
export const getItem = (id) => http.get(`/items/${id}`).then(unwrap);
export const createItem = (payload) => http.post('/items', payload).then(unwrap);
export const updateItem = (id, payload) => http.put(`/items/${id}`, payload).then(unwrap);
export const changeItemStatus = (id, action) => http.patch(`/items/${id}/status`, { action }).then(unwrap);
export const listMyItems = (params) => http.get('/me/items', { params }).then(unwrap);

// ---------------- 审核（审核员 / 管理员） ----------------
export const listAuditQueue = (params) => http.get('/admin/items', { params }).then(unwrap);
export const auditItem = (id, payload) => http.patch(`/admin/items/${id}/audit`, payload).then(unwrap);

/** 成色 / 出售类型的展示文案 */
export const CONDITION_LABELS = {
  new: '全新',
  like_new: '九成新',
  good: '八成新',
  fair: '有使用痕迹'
};

export const SALE_TYPE_LABELS = {
  normal: '普通出售',
  bundle: '打包出售',
  giveaway: '免费赠送'
};

export const STATUS_LABELS = {
  pending: '待审核',
  on_sale: '在售',
  reserved: '已预订',
  sold: '已售出',
  offline: '已下架',
  rejected: '已驳回'
};
