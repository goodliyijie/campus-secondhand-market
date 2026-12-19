// [AI-GENERATED] 本文件中商品软删除、删除接口和 deleted_at 过滤逻辑由 AI 生成，相关代码块已标注。
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';

const PAGE_MAX = 50;

/** SET 列：数组转 'pickup,meet' */
const toSetString = (arr) => (Array.isArray(arr) && arr.length ? arr.join(',') : null);

/** 统一出参：把数据库行转成前端需要的驼峰结构 */
function toItem(row, extra = {}) {
  if (!row) return null;
  const images = typeof row.images === 'string' ? safeJson(row.images) : row.images || [];
  return {
    id: row.id,
    sellerId: row.seller_id,
    categoryId: row.category_id,
    categoryName: row.category_name || null,
    title: row.title,
    description: row.description || '',
    price: Number(row.price),
    originalPrice: row.original_price === null ? null : Number(row.original_price),
    conditionLevel: row.condition_level,
    images,
    cover: images[0] || null,
    building: row.building,
    deliveryMode: row.delivery_mode ? String(row.delivery_mode).split(',').filter(Boolean) : [],
    meetSlots: row.meet_slots ? String(row.meet_slots).split(',').filter(Boolean) : [],
    isBulky: !!row.is_bulky,
    saleType: row.sale_type,
    status: row.status,
    rejectReason: row.reject_reason || null,
    offlineReason: row.offline_reason || null,
    // [AI-GENERATED] 商品软删除状态
    deletedAt: row.deleted_at || null,
    viewCount: row.view_count,
    favoriteCount: row.favorite_count,
    createdAt: row.created_at,
    soldAt: row.sold_at,
    ...extra
  };
}

function safeJson(text) {
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** 校验分类与标签是否可用（字典必须 active，标签必须属于 item 域） */
async function assertDictionary(payload, tagIds) {
  const category = await queryOne(
    `SELECT id, name FROM category WHERE id = ? AND status = 'active'`,
    [payload.categoryId]
  );
  if (!category) {
    throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '分类不存在或已停用', { field: 'categoryId' });
  }

  if (tagIds?.length) {
    const rows = await query(
      `SELECT id FROM tag WHERE id IN (${tagIds.map(() => '?').join(',')}) AND scope = 'item' AND status = 'active'`,
      tagIds
    );
    if (rows.length !== tagIds.length) {
      throw new AppError(422, CODES.ITEM_TAG_LIMIT, '包含不可用的标签', { field: 'tagIds' });
    }
  }
  return category;
}

/** 发布：进 pending，等审核（文档 3.2） */
export async function createItem(userId, payload) {
  const tagIds = payload.tagIds || [];
  const category = await assertDictionary(payload, tagIds);

  const itemId = await withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO item
         (seller_id, category_id, title, description, price, original_price, condition_level,
          images, building, delivery_mode, meet_slots, is_bulky, sale_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        userId,
        payload.categoryId,
        payload.title,
        payload.description || null,
        payload.price,
        payload.originalPrice ?? null,
        payload.conditionLevel,
        JSON.stringify(payload.images),
        payload.building,
        toSetString(payload.deliveryMode),
        toSetString(payload.meetSlots),
        payload.isBulky ?? 0,
        payload.saleType || 'normal'
      ]
    );

    if (tagIds.length) {
      const values = tagIds.map(() => '(?, ?)').join(',');
      const params = tagIds.flatMap((tagId) => [result.insertId, tagId]);
      await conn.query(`INSERT INTO item_tag (item_id, tag_id) VALUES ${values}`, params);
    }
    return result.insertId;
  });

  return { itemId, status: 'pending', categoryName: category.name };
}

const EDITABLE_STATUS = ['pending', 'on_sale', 'offline', 'rejected'];

/** 编辑：本人 + 允许的状态；改完回到 pending 重新审核 */
export async function updateItem(userId, itemId, payload) {
  const row = await queryOne('SELECT * FROM item WHERE id = ?', [itemId]);
  // [AI-GENERATED] 已删除商品不可编辑
  if (!row || row.deleted_at) throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在或已删除');
  if (row.seller_id !== userId) throw new AppError(403, CODES.ITEM_FORBIDDEN, '只能修改自己发布的商品');
  if (!EDITABLE_STATUS.includes(row.status)) {
    throw new AppError(409, CODES.ITEM_STATUS_CONFLICT, '当前状态不允许修改', { status: row.status });
  }

  const merged = {
    categoryId: payload.categoryId ?? row.category_id,
    price: payload.price ?? Number(row.price),
    isBulky: payload.isBulky ?? row.is_bulky,
    deliveryMode: payload.deliveryMode ?? (row.delivery_mode ? String(row.delivery_mode).split(',') : [])
  };
  await assertDictionary(merged, payload.tagIds);

  await withTransaction(async (conn) => {
    const fields = [];
    const params = [];
    const set = (column, value) => {
      fields.push(`${column} = ?`);
      params.push(value);
    };

    if (payload.title !== undefined) set('title', payload.title);
    if (payload.categoryId !== undefined) set('category_id', payload.categoryId);
    if (payload.description !== undefined) set('description', payload.description || null);
    if (payload.price !== undefined) set('price', payload.price);
    if (payload.originalPrice !== undefined) set('original_price', payload.originalPrice);
    if (payload.conditionLevel !== undefined) set('condition_level', payload.conditionLevel);
    if (payload.images !== undefined) set('images', JSON.stringify(payload.images));
    if (payload.building !== undefined) set('building', payload.building);
    if (payload.deliveryMode !== undefined) set('delivery_mode', toSetString(payload.deliveryMode));
    if (payload.meetSlots !== undefined) set('meet_slots', toSetString(payload.meetSlots));
    if (payload.isBulky !== undefined) set('is_bulky', payload.isBulky);
    if (payload.saleType !== undefined) set('sale_type', payload.saleType);

    // 修改后进入待审核（文档 3.2.5）
    fields.push(`status = 'pending'`, 'reject_reason = NULL', 'audited_by = NULL', 'audited_at = NULL');

    if (fields.length) {
      params.push(itemId);
      await conn.query(`UPDATE item SET ${fields.join(', ')} WHERE id = ?`, params);
    }

    if (payload.tagIds !== undefined) {
      await conn.query('DELETE FROM item_tag WHERE item_id = ?', [itemId]);
      if (payload.tagIds.length) {
        const values = payload.tagIds.map(() => '(?, ?)').join(',');
        const tagParams = payload.tagIds.flatMap((tagId) => [itemId, tagId]);
        await conn.query(`INSERT INTO item_tag (item_id, tag_id) VALUES ${values}`, tagParams);
      }
    }
  });

  return { itemId, status: 'pending' };
}

/** 下架 / 重新上架（文档 3.2.5：有在途订单禁止下架） */
export async function changeStatus(userId, itemId, action) {
  const row = await queryOne('SELECT id, seller_id, status, deleted_at FROM item WHERE id = ?', [itemId]);
  // [AI-GENERATED] 已删除商品不可上下架或重新上架
  if (!row || row.deleted_at) throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在或已删除');
  if (row.seller_id !== userId) throw new AppError(403, CODES.ITEM_FORBIDDEN, '只能操作自己发布的商品');

  if (action === 'offline') {
    if (row.status !== 'on_sale') {
      throw new AppError(409, CODES.ITEM_STATUS_CONFLICT, '只有在售商品可以下架', { status: row.status });
    }
    const active = await queryOne(
      `SELECT id FROM trade_order
        WHERE item_id = ? AND status IN ('unpaid','paid','confirmed','delivered') LIMIT 1`,
      [itemId]
    );
    if (active) {
      throw new AppError(409, CODES.ITEM_HAS_ORDER, '该商品有进行中的订单，暂不能下架');
    }
    await query(`UPDATE item SET status = 'offline', offline_reason = 'seller_offline' WHERE id = ?`, [itemId]);
    return { itemId, status: 'offline' };
  }

  if (action === 'relist') {
    if (!['offline', 'rejected'].includes(row.status)) {
      throw new AppError(409, CODES.ITEM_STATUS_CONFLICT, '只有已下架或被驳回的商品可以重新上架', {
        status: row.status
      });
    }
    // 重新上架需再次审核（文档 3.2.5）
    await query(
      `UPDATE item SET status = 'pending', offline_reason = NULL, reject_reason = NULL WHERE id = ?`,
      [itemId]
    );
    return { itemId, status: 'pending' };
  }

  throw new AppError(400, CODES.INVALID_PARAMS, 'action 只能是 offline 或 relist');
}

/**
 * [AI-GENERATED] 卖家软删除商品功能。
 * 卖家删除商品：软删除，保留订单和审计引用。
 * 有在途订单（含已被预订）时禁止删除；删除后公开列表、详情、审核队列均不再展示。
 */
export async function deleteItem(userId, itemId) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT id, seller_id, status, deleted_at FROM item WHERE id = ? FOR UPDATE',
      [itemId]
    );
    const row = rows[0];
    if (!row || row.deleted_at) {
      throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在或已删除');
    }
    if (row.seller_id !== userId) {
      throw new AppError(403, CODES.ITEM_FORBIDDEN, '只能删除自己发布的商品');
    }
    if (row.status === 'reserved') {
      throw new AppError(409, CODES.ITEM_HAS_ORDER, '该商品已被预订，暂不能删除');
    }

    const [activeOrders] = await conn.query(
      `SELECT id FROM trade_order
        WHERE item_id = ? AND status IN ('unpaid','paid','confirmed','delivered') LIMIT 1`,
      [itemId]
    );
    if (activeOrders.length) {
      throw new AppError(409, CODES.ITEM_HAS_ORDER, '该商品有进行中的订单，暂不能删除');
    }

    if (row.status === 'on_sale') {
      await conn.query(
        `UPDATE item SET deleted_at = NOW(), status = 'offline', offline_reason = 'manual' WHERE id = ?`,
        [itemId]
      );
    } else {
      await conn.query('UPDATE item SET deleted_at = NOW() WHERE id = ?', [itemId]);
    }
    // 删除商品后清掉收藏关系，避免隐藏商品继续出现在收藏数据里
    await conn.query('DELETE FROM favorite WHERE item_id = ?', [itemId]);
    return { itemId, deleted: true };
  });
}

/** 详情：浏览数 +1，返回卖家摘要与能否预约 */
export async function getItemDetail(itemId, viewer = null) {
  const row = await queryOne(
    `SELECT i.*, c.name AS category_name,
            u.nickname AS seller_nickname, u.student_no AS seller_student_no,
            u.credit_score AS seller_credit, u.rating_bayes AS seller_rating,
            u.rating_count AS seller_rating_count, u.completed_orders AS seller_completed,
            u.last_active_at AS seller_last_active, u.status AS seller_status
       FROM item i
       JOIN category c ON c.id = i.category_id
       JOIN user u ON u.id = i.seller_id
      WHERE i.id = ? AND i.deleted_at IS NULL`, // [AI-GENERATED] 详情页排除软删除商品
    [itemId]
  );
  if (!row) throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在或已删除');

  query('UPDATE item SET view_count = view_count + 1 WHERE id = ?', [itemId]).catch(() => {});

  const tags = await query(
    `SELECT t.id, t.name FROM item_tag it JOIN tag t ON t.id = it.tag_id WHERE it.item_id = ?`,
    [itemId]
  );

  let isFavorited = false;
  if (viewer) {
    const fav = await queryOne('SELECT 1 AS ok FROM favorite WHERE user_id = ? AND item_id = ?', [viewer.id, itemId]);
    isFavorited = !!fav;
  }

  const sellerInactiveDays = row.seller_last_active
    ? Math.floor((Date.now() - new Date(row.seller_last_active).getTime()) / 86400000)
    : null;

  let blockReason = null;
  if (row.status === 'sold') blockReason = '该商品已售出';
  else if (row.status !== 'on_sale') blockReason = '该商品当前不可预约';
  else if (viewer && viewer.id === row.seller_id) blockReason = '这是你发布的商品';
  else if (sellerInactiveDays !== null && sellerInactiveDays >= 7) blockReason = '卖家近期未上线，暂不可预约';
  else if (row.seller_status === 'disabled') blockReason = '卖家账号已被禁用';

  return toItem(row, {
    tags,
    isFavorited,
    seller: {
      id: row.seller_id,
      nickname: row.seller_nickname,
      studentNo: maskStudentNo(row.seller_student_no),
      creditScore: row.seller_credit,
      rating: Number(row.seller_rating),
      ratingCount: row.seller_rating_count,
      completedOrders: row.seller_completed,
      inactiveDays: sellerInactiveDays
    },
    canBook: blockReason === null,
    blockReason
  });
}

function maskStudentNo(studentNo) {
  if (!studentNo || studentNo.length < 8) return studentNo || '';
  return `${studentNo.slice(0, 4)}****${studentNo.slice(-2)}`;
}

/** 列表：只返回在售，支持筛选与三种排序（文档 3.3 / 5.4） */
export async function listItems(params, viewer = null) {
  // [AI-GENERATED] 公开列表排除软删除商品
  const where = [`i.status = 'on_sale'`, 'i.deleted_at IS NULL'];
  const args = [];

  if (params.keyword) {
    where.push('(i.title LIKE ? OR i.description LIKE ?)');
    args.push(`%${params.keyword}%`, `%${params.keyword}%`);
  }
  if (params.categoryId) {
    // 一级分类时包含其子分类
    where.push(
      `(i.category_id = ? OR i.category_id IN (SELECT id FROM category WHERE parent_id = ?))`
    );
    args.push(params.categoryId, params.categoryId);
  }
  if (params.building) {
    where.push('i.building = ?');
    args.push(params.building);
  }
  if (params.minPrice !== null && Number.isFinite(params.minPrice)) {
    where.push('i.price >= ?');
    args.push(params.minPrice);
  }
  if (params.maxPrice !== null && Number.isFinite(params.maxPrice)) {
    where.push('i.price <= ?');
    args.push(params.maxPrice);
  }
  if (params.selfPickup) {
    where.push(`i.is_bulky = 0 AND FIND_IN_SET('pickup', i.delivery_mode)`);
  }
  if (params.saleType) {
    where.push('i.sale_type = ?');
    args.push(params.saleType);
  }
  if (params.tagIds?.length) {
    where.push(`EXISTS (SELECT 1 FROM item_tag it WHERE it.item_id = i.id AND it.tag_id IN (${params.tagIds
      .map(() => '?')
      .join(',')}))`);
    args.push(...params.tagIds);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const sameBuilding = viewer?.building || '';

  const scoreSql = `(
      0.35 * LEAST(GREATEST((u.credit_score - 40) / 80, 0), 1)
    + 0.30 * LEAST(GREATEST((u.rating_bayes - 3) / 2, 0), 1)
    + 0.25 * POW(0.5, TIMESTAMPDIFF(HOUR, i.created_at, NOW()) / 96)
    + 0.10 * (CASE WHEN i.building = ? AND ? <> '' THEN 1 ELSE 0 END)
  )`;

  const orderSql =
    params.sort === 'newest'
      ? 'ORDER BY i.created_at DESC, i.id DESC'
      : params.sort === 'credit'
        ? 'ORDER BY u.credit_score DESC, i.created_at DESC'
        : 'ORDER BY score DESC, i.created_at DESC';

  const selectScore = params.sort === 'default' ? `, ${scoreSql} AS score` : '';
  const offset = (params.page - 1) * params.pageSize;

  const listParams = params.sort === 'default' ? [sameBuilding, sameBuilding, ...args] : [...args];
  listParams.push(params.pageSize, offset);

  const rows = await query(
    `SELECT i.id, i.title, i.price, i.original_price, i.images, i.building, i.delivery_mode,
            i.is_bulky, i.sale_type, i.status, i.view_count, i.favorite_count, i.created_at,
            c.name AS category_name,
            u.nickname AS seller_nickname, u.credit_score AS seller_credit,
            u.rating_bayes AS seller_rating, u.rating_count AS seller_rating_count
            ${selectScore}
       FROM item i
       JOIN category c ON c.id = i.category_id
       JOIN user u ON u.id = i.seller_id
       ${whereSql}
      ${orderSql}
      LIMIT ? OFFSET ?`,
    listParams
  );

  const [{ total }] = await query(
    `SELECT COUNT(*) AS total
       FROM item i
       JOIN user u ON u.id = i.seller_id
       ${whereSql}`,
    args
  );

  return {
    list: rows.map((row) =>
      toItem(row, {
        seller: {
          nickname: row.seller_nickname,
          creditScore: row.seller_credit,
          rating: Number(row.seller_rating),
          ratingCount: row.seller_rating_count
        }
      })
    ),
    total: Number(total),
    page: params.page,
    pageSize: params.pageSize
  };
}

/** 我发布的（含各状态） */
export async function listMyItems(userId, { status = 'all', page = 1, pageSize = PAGE_MAX } = {}) {
  // [AI-GENERATED] “我的发布”排除软删除商品
  const where = ['i.seller_id = ?', 'i.deleted_at IS NULL'];
  const args = [userId];
  if (status && status !== 'all') {
    where.push('i.status = ?');
    args.push(status);
  }

  const rows = await query(
    `SELECT i.*, c.name AS category_name
       FROM item i JOIN category c ON c.id = i.category_id
      WHERE ${where.join(' AND ')}
      ORDER BY i.created_at DESC
      LIMIT ? OFFSET ?`,
    [...args, pageSize, (page - 1) * pageSize]
  );
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM item i WHERE ${where.join(' AND ')}`, args);

  return { list: rows.map((row) => toItem(row)), total: Number(total), page, pageSize };
}

/** 审核队列 / 后台商品检索：status='all' 时返回全状态（文档 3.2 R2 回避仍生效） */
export async function listForAudit(auditorId, { status = 'pending', keyword = '', page = 1, pageSize = 20 } = {}) {
  // [AI-GENERATED] 审核队列排除软删除商品
  const where = ['i.seller_id <> ?', 'i.deleted_at IS NULL'];
  const args = [auditorId];

  if (status && status !== 'all') {
    where.push('i.status = ?');
    args.push(status);
  }
  if (keyword) {
    where.push('(i.title LIKE ? OR i.building LIKE ? OR CAST(i.id AS CHAR) = ?)');
    args.push(`%${keyword}%`, `%${keyword}%`, keyword);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const rows = await query(
    `SELECT i.*, c.name AS category_name, u.nickname AS seller_nickname, u.student_no AS seller_student_no
       FROM item i
       JOIN category c ON c.id = i.category_id
       JOIN user u ON u.id = i.seller_id
       ${whereSql}
      ORDER BY i.created_at DESC
      LIMIT ? OFFSET ?`,
    [...args, pageSize, (page - 1) * pageSize]
  );
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM item i ${whereSql}`, args);

  // 自己发布的待审商品会被回避规则挡掉，单独计数供前端提示
  const [{ total: selfPending }] = await query(
    `SELECT COUNT(*) AS total FROM item WHERE status = 'pending' AND seller_id = ? AND deleted_at IS NULL`, // [AI-GENERATED] 排除软删除商品
    [auditorId]
  );

  return {
    list: rows.map((row) =>
      toItem(row, { seller: { nickname: row.seller_nickname, studentNo: maskStudentNo(row.seller_student_no) } })
    ),
    total: Number(total),
    selfPending: Number(selfPending),
    page,
    pageSize
  };
}

/** 审核：通过 / 驳回（驳回必填理由） */
export async function auditItem(auditorId, itemId, { action, reason }) {
  const row = await queryOne('SELECT id, status, seller_id, deleted_at FROM item WHERE id = ?', [itemId]);
  // [AI-GENERATED] 已删除商品不可审核
  if (!row || row.deleted_at) throw new AppError(404, CODES.ITEM_NOT_FOUND, '商品不存在或已删除');
  if (row.seller_id === auditorId) {
    throw new AppError(403, CODES.ITEM_FORBIDDEN, '不能审核自己发布的商品');
  }
  if (row.status !== 'pending') {
    throw new AppError(409, CODES.ITEM_AUDIT_CONFLICT, '该商品已被处理', { status: row.status });
  }
  if (action !== 'approve' && action !== 'reject') {
    throw new AppError(400, CODES.INVALID_PARAMS, 'action 只能是 approve 或 reject');
  }

  if (action === 'approve') {
    await query(
      `UPDATE item SET status = 'on_sale', reject_reason = NULL, audited_by = ?, audited_at = NOW() WHERE id = ?`,
      [auditorId, itemId]
    );
    return { itemId, status: 'on_sale' };
  }

  const text = String(reason || '').trim();
  if (!text) throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '驳回必须填写理由', { field: 'reason' });
  if (text.length > 200) throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '驳回理由不超过 200 字', { field: 'reason' });

  await query(
    `UPDATE item SET status = 'rejected', reject_reason = ?, audited_by = ?, audited_at = NOW() WHERE id = ?`,
    [text, auditorId, itemId]
  );
  return { itemId, status: 'rejected', reason: text };
}
