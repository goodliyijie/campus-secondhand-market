/**
 * 商品字段校验（对应文档 3.2.5 / 4.3.2）
 * 返回 { payload, errors }：errors 按字段名给出中文提示，前端逐项标红。
 */

const CONDITIONS = ['new', 'like_new', 'good', 'fair'];
const SALE_TYPES = ['normal', 'bundle', 'giveaway'];
const DELIVERY_MODES = ['pickup', 'meet'];
const MEET_SLOTS = ['weekday_pm', 'weekend_day', 'weekend_pm'];

const trim = (value) => (typeof value === 'string' ? value.trim() : value);
const isBlank = (value) => value === undefined || value === null || value === '';

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return [value];
}

/**
 * @param {object} body 请求体
 * @param {{ partial?: boolean }} options partial=true 时用于编辑，未提供的字段跳过校验
 */
export function validateItemInput(body = {}, { partial = false } = {}) {
  const errors = {};
  const payload = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (has('title') || !partial) {
    const title = trim(body.title);
    if (typeof title !== 'string' || title.length < 4 || title.length > 60) {
      errors.title = '标题需为 4–60 个字符';
    } else {
      payload.title = title;
    }
  }

  if (has('categoryId') || !partial) {
    const id = Number(body.categoryId);
    if (!Number.isInteger(id) || id <= 0) errors.categoryId = '请选择商品分类';
    else payload.categoryId = id;
  }

  if (has('price') || !partial) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 99999) {
      errors.price = '价格需在 0–99999 之间';
    } else if (Math.round(price * 100) !== Number((price * 100).toFixed(0))) {
      errors.price = '价格最多两位小数';
    } else {
      payload.price = Number(price.toFixed(2));
    }
  }

  if (has('originalPrice') && !isBlank(body.originalPrice)) {
    const original = Number(body.originalPrice);
    if (!Number.isFinite(original) || original < 0 || original > 99999) {
      errors.originalPrice = '原价需在 0–99999 之间';
    } else if (payload.price !== undefined && original < payload.price) {
      errors.originalPrice = '原价不能低于现价';
    } else {
      payload.originalPrice = Number(original.toFixed(2));
    }
  }

  if (has('conditionLevel') || !partial) {
    const level = trim(body.conditionLevel) || 'good';
    if (!CONDITIONS.includes(level)) errors.conditionLevel = '成色取值不合法';
    else payload.conditionLevel = level;
  }

  if (has('images') || !partial) {
    const images = toArray(body.images).map(trim).filter((url) => typeof url === 'string' && url.length > 0);
    if (images.length < 1 || images.length > 6) errors.images = '图片需 1–6 张';
    else payload.images = images;
  }

  if (has('building') || !partial) {
    const building = trim(body.building);
    if (typeof building !== 'string' || building.length < 1 || building.length > 30) {
      errors.building = '请选择或填写所在楼栋（30 字以内）';
    } else {
      payload.building = building;
    }
  }

  if (has('deliveryMode') || !partial) {
    const modes = toArray(body.deliveryMode).map(trim).filter(Boolean);
    const invalid = modes.filter((item) => !DELIVERY_MODES.includes(item));
    if (invalid.length) errors.deliveryMode = '交割方式取值不合法';
    else if (!modes.length) errors.deliveryMode = '请至少选择一种交割方式';
    else payload.deliveryMode = [...new Set(modes)];
  }

  const modesForCheck = payload.deliveryMode ?? toArray(body.deliveryMode);
  if (modesForCheck.includes('meet') || has('meetSlots')) {
    const slots = toArray(body.meetSlots).map(trim).filter(Boolean);
    const invalid = slots.filter((item) => !MEET_SLOTS.includes(item));
    if (invalid.length) errors.meetSlots = '面交时段取值不合法';
    else if (modesForCheck.includes('meet') && !slots.length) errors.meetSlots = '开启面交需至少选择一个时段';
    else payload.meetSlots = slots;
  }

  const isBulky = body.isBulky === true || body.isBulky === 1 || body.isBulky === '1';
  if (has('isBulky') || !partial) {
    payload.isBulky = isBulky ? 1 : 0;
  }
  const effectiveBulky = payload.isBulky ?? (isBulky ? 1 : 0);
  if (
    effectiveBulky === 1 &&
    Array.isArray(modesForCheck) &&
    modesForCheck.length &&
    !modesForCheck.includes('meet')
  ) {
    errors.deliveryMode = '大件商品需支持当面交付（自提点无法搬运）';
  }

  if (has('saleType') || !partial) {
    const saleType = trim(body.saleType) || 'normal';
    if (!SALE_TYPES.includes(saleType)) errors.saleType = '出售类型不合法';
    else payload.saleType = saleType;
  }

  if (has('tagIds')) {
    const tagIds = toArray(body.tagIds)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);
    if (tagIds.length > 3) errors.tagIds = '最多选择 3 个标签';
    else payload.tagIds = [...new Set(tagIds)];
  }

  if (has('description')) {
    const description = trim(body.description) || '';
    if (description.length > 500) errors.description = '描述不超过 500 字';
    else payload.description = description;
  }

  return { payload, errors };
}

/** 列表查询参数：宽松处理，非法值回退默认 */
export function parseListQuery(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 12));
  const sortRaw = String(query.sort || 'default');
  const sort = ['default', 'newest', 'credit'].includes(sortRaw) ? sortRaw : 'default';

  return {
    page,
    pageSize,
    sort,
    keyword: (query.keyword || '').trim().slice(0, 40),
    categoryId: Number(query.categoryId) || null,
    building: (query.building || '').trim().slice(0, 30),
    minPrice: query.minPrice === undefined || query.minPrice === '' ? null : Number(query.minPrice),
    maxPrice: query.maxPrice === undefined || query.maxPrice === '' ? null : Number(query.maxPrice),
    tagIds: toArray(query.tagIds)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
    selfPickup: query.selfPickup === '1' || query.selfPickup === true,
    saleType: SALE_TYPES.includes(query.saleType) ? query.saleType : null
  };
}
