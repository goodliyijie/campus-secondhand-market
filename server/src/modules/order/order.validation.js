/**
 * 订单校验（对应文档 3.4 / 4.4.1）
 */

const DELIVERY_MODES = ['pickup', 'meet'];

const trim = (value) => (typeof value === 'string' ? value.trim() : value);

export function validateCreateOrder(body = {}) {
  const errors = {};
  const payload = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  const itemId = Number(body.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) errors.itemId = '商品不存在';
  else payload.itemId = itemId;

  const mode = trim(body.deliveryMode);
  if (!DELIVERY_MODES.includes(mode)) errors.deliveryMode = '请选择交割方式';
  else payload.deliveryMode = mode;

  const locationId = Number(body.locationId);
  if (!Number.isInteger(locationId) || locationId <= 0) errors.locationId = '请选择自提点或面交地点';
  else payload.locationId = locationId;

  if (has('meetTimeStart') && body.meetTimeStart) {
    payload.meetTimeStart = trim(body.meetTimeStart);
  }
  if (has('meetTimeEnd') && body.meetTimeEnd) {
    payload.meetTimeEnd = trim(body.meetTimeEnd);
  }

  const remark = trim(body.remark) || '';
  if (remark.length > 200) errors.remark = '备注不超过 200 字';
  else payload.remark = remark;

  return { payload, errors };
}

export function parseOrderListQuery(query = {}) {
  const role = query.role === 'seller' ? 'seller' : 'buyer';
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 12));
  const status = String(query.status || 'all');
  return { role, page, pageSize, status };
}
