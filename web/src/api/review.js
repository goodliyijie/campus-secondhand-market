import { http } from './http.js';

const unwrap = (res) => res.data;

export const createReview = (orderId, payload) => http.post(`/orders/${orderId}/review`, payload).then(unwrap);
export const listUserReviews = (userId, params) => http.get(`/users/${userId}/reviews`, { params }).then(unwrap);
export const getMyCredit = (params) => http.get('/me/credit', { params }).then(unwrap);

export const CREDIT_REASON_LABELS = {
  trade_completed: '完成交易',
  milestone_10: '完成 10 单奖励',
  pickup_no_show: '自提爽约',
  seller_cancel: '卖家取消',
  buyer_cancel: '买家取消',
  report_upheld: '举报成立',
  appeal_revert: '申诉撤销'
};

export const CREDIT_LEVEL_STYLES = {
  excellent: { label: '优秀', type: 'success' },
  normal: { label: '正常', type: 'primary' },
  warning: { label: '警示', type: 'warning' },
  limited: { label: '受限', type: 'danger' },
  low: { label: '极低', type: 'danger' }
};
