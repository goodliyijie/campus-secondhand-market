import { http } from './http.js';

/** 拦截器返回 { code, message, data, traceId }，统一取 data */
const unwrap = (res) => res.data;

export const createOrder = (payload) => http.post('/orders', payload).then(unwrap);
export const getOrder = (id) => http.get(`/orders/${id}`).then(unwrap);
export const listMyOrders = (params) => http.get('/me/orders', { params }).then(unwrap);
export const payOrder = (id, channel) => http.post(`/orders/${id}/pay`, { channel }).then(unwrap);
export const cancelOrder = (id, reason) => http.patch(`/orders/${id}/cancel`, { reason }).then(unwrap);

// F5 履约
export const confirmOrder = (id) => http.patch(`/orders/${id}/confirm`).then(unwrap);
export const deliverOrder = (id, payload = {}) => http.patch(`/orders/${id}/deliver`, payload).then(unwrap);
export const completeOrder = (id, tradeCode) => http.patch(`/orders/${id}/complete`, { tradeCode }).then(unwrap);

/**
 * 模拟支付网关回调。
 * 真实环境由网关服务端调用，前端不应参与；这里为了演示链路把回调放在前端触发。
 */
export const mockPayCallback = (payload) => http.post('/pay/callback', payload).then(unwrap);

export const ORDER_STATUS_LABELS = {
  unpaid: '待支付',
  paid: '已支付 · 待确认',
  confirmed: '待交割',
  delivered: '待取件',
  completed: '已完成',
  refunded: '已退款',
  cancelled: '已关闭'
};

export const REFUND_REASON_LABELS = {
  seller_reject: '卖家拒绝接单',
  confirm_timeout: '卖家超时未确认',
  pay_timeout: '支付超时',
  pickup_timeout: '取件超时',
  meet_timeout: '面交超时',
  buyer_cancel: '买家取消',
  seller_cancel: '卖家取消'
};

export const DELIVERY_LABELS = {
  pickup: '自提点交付',
  meet: '当面交付'
};

export const MEET_SLOT_LABELS = {
  weekday_pm: '工作日晚上',
  weekend_day: '周末白天',
  weekend_pm: '周末晚上'
};
