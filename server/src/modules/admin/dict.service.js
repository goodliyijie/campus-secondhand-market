// [AI-GENERATED] deleteCategory 及分类删除校验由 AI 生成。
import { query, queryOne, withTransaction } from '../../db/pool.js';
import { AppError, CODES } from '../../utils/errors.js';

const trim = (value) => (typeof value === 'string' ? value.trim() : '');

async function writeAudit(conn, { adminId, targetType, targetId, action, before, after, remark, ip }) {
  await conn.query(
    `INSERT INTO audit_log (admin_id, target_type, target_id, action, before_value, after_value, remark, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [adminId, targetType, targetId, action, before ?? null, after ?? null, remark ?? null, ip ?? null]
  );
}

// ---------------- 分类 ----------------

export async function listCategories() {
  const rows = await query(
    `SELECT id, parent_id, name, sort, status, is_system FROM category ORDER BY sort, id`
  );
  return {
    list: rows.map((row) => ({
      id: row.id,
      parentId: row.parent_id,
      name: row.name,
      sort: row.sort,
      status: row.status,
      isSystem: !!row.is_system
    }))
  };
}

export async function createCategory({ adminId, name, parentId, sort, ip }) {
  const value = trim(name);
  if (!value || value.length > 30) throw new AppError(400, CODES.INVALID_PARAMS, '分类名需为 1–30 个字符');
  if (parentId) {
    const parent = await queryOne('SELECT id, parent_id FROM category WHERE id = ?', [parentId]);
    if (!parent) throw new AppError(404, CODES.NOT_FOUND, '上级分类不存在');
    if (parent.parent_id) throw new AppError(422, CODES.INVALID_PARAMS, '只支持两级分类');
  }

  return withTransaction(async (conn) => {
    const [result] = await conn.query(
      'INSERT INTO category (parent_id, name, sort, status) VALUES (?, ?, ?, \'active\')',
      [parentId || null, value, Number(sort) || 0]
    );
    await writeAudit(conn, {
      adminId,
      targetType: 'category',
      targetId: result.insertId,
      action: 'create',
      after: value,
      remark: '新增分类',
      ip
    });
    return { categoryId: result.insertId };
  });
}

export async function updateCategory({ adminId, categoryId, name, sort, status, ip }) {
  const row = await queryOne('SELECT id, name, sort, status, is_system FROM category WHERE id = ?', [categoryId]);
  if (!row) throw new AppError(404, CODES.NOT_FOUND, '分类不存在');

  const nextName = name === undefined ? row.name : trim(name);
  if (!nextName || nextName.length > 30) throw new AppError(400, CODES.INVALID_PARAMS, '分类名需为 1–30 个字符');

  if (status && status !== row.status) {
    if (!['active', 'disabled'].includes(status)) {
      throw new AppError(400, CODES.INVALID_PARAMS, '状态只能是 active 或 disabled');
    }
    if (row.is_system) throw new AppError(422, CODES.FORBIDDEN, '「其他」兜底分类不可停用');
    if (status === 'disabled') {
      const used = await queryOne(
        `SELECT COUNT(*) AS total FROM item WHERE category_id = ? AND status <> 'offline'`,
        [categoryId]
      );
      if (Number(used?.total) > 0) {
        throw new AppError(422, CODES.INVALID_PARAMS, '该分类下还有在售商品，先迁移再停用');
      }
    }
  }

  await withTransaction(async (conn) => {
    await conn.query('UPDATE category SET name = ?, sort = ? WHERE id = ?', [
      nextName,
      sort === undefined ? row.sort : Number(sort) || 0,
      categoryId
    ]);
    if (status && status !== row.status) {
      await conn.query('UPDATE category SET status = ? WHERE id = ?', [status, categoryId]);
    }
    await writeAudit(conn, {
      adminId,
      targetType: 'category',
      targetId: categoryId,
      action: 'update',
      before: `${row.name}/${row.status}`,
      after: `${nextName}/${status || row.status}`,
      remark: '修改分类',
      ip
    });
  });

  return { categoryId, name: nextName, status: status || row.status };
}

// [AI-GENERATED] 分类删除与安全校验
export async function deleteCategory({ adminId, categoryId, ip }) {
  const row = await queryOne('SELECT id, name, is_system FROM category WHERE id = ?', [categoryId]);
  if (!row) throw new AppError(404, CODES.NOT_FOUND, '分类不存在');
  if (row.is_system) throw new AppError(422, CODES.FORBIDDEN, '「其他」兜底分类不可删除');

  const children = await query(`SELECT id FROM category WHERE parent_id = ? LIMIT 1`, [categoryId]);
  if (children.length) throw new AppError(422, CODES.INVALID_PARAMS, '请先删除或迁移子分类');

  const used = await query(`SELECT id FROM item WHERE category_id = ? LIMIT 1`, [categoryId]);
  if (used.length) throw new AppError(422, CODES.INVALID_PARAMS, '该分类下还有商品，请先迁移商品');

  await withTransaction(async (conn) => {
    await conn.query('DELETE FROM category WHERE id = ?', [categoryId]);
    await writeAudit(conn, {
      adminId,
      targetType: 'category',
      targetId: categoryId,
      action: 'delete',
      before: row.name,
      remark: '删除分类',
      ip
    });
  });

  return { categoryId, deleted: true };
}

// ---------------- 标签 ----------------

export async function listTags(scope = '') {
  const args = [];
  let where = '1 = 1';
  if (['item', 'review'].includes(scope)) {
    where = 'scope = ?';
    args.push(scope);
  }
  const rows = await query(
    `SELECT id, name, scope, status, sort, deleted_at FROM tag WHERE ${where} ORDER BY scope, sort, id`,
    args
  );
  return {
    list: rows.map((row) => ({
      id: row.id,
      name: row.name,
      scope: row.scope,
      status: row.status,
      sort: row.sort,
      deletedAt: row.deleted_at
    }))
  };
}

export async function createTag({ adminId, name, scope, sort, ip }) {
  const value = trim(name);
  if (!value || value.length > 20) throw new AppError(400, CODES.INVALID_PARAMS, '标签名需为 1–20 个字符');
  if (!['item', 'review'].includes(scope)) throw new AppError(400, CODES.INVALID_PARAMS, '标签域不合法');

  const exists = await queryOne('SELECT id, status FROM tag WHERE scope = ? AND name = ?', [scope, value]);
  if (exists && exists.status !== 'deleted') {
    throw new AppError(409, CODES.INVALID_PARAMS, '同域下已有同名标签');
  }

  return withTransaction(async (conn) => {
    if (exists) {
      // 软删过的同名标签直接恢复，避免唯一键冲突
      await conn.query("UPDATE tag SET status = 'active', deleted_at = NULL WHERE id = ?", [exists.id]);
      await writeAudit(conn, {
        adminId,
        targetType: 'tag',
        targetId: exists.id,
        action: 'restore',
        after: value,
        remark: '恢复同标签',
        ip
      });
      return { tagId: exists.id };
    }
    const [result] = await conn.query("INSERT INTO tag (name, scope, sort, status) VALUES (?, ?, ?, 'active')", [
      value,
      scope,
      Number(sort) || 0
    ]);
    await writeAudit(conn, {
      adminId,
      targetType: 'tag',
      targetId: result.insertId,
      action: 'create',
      after: `${scope}/${value}`,
      remark: '新增标签',
      ip
    });
    return { tagId: result.insertId };
  });
}

export async function updateTag({ adminId, tagId, name, sort, status, ip }) {
  const row = await queryOne('SELECT id, name, scope, status, sort FROM tag WHERE id = ?', [tagId]);
  if (!row) throw new AppError(404, CODES.NOT_FOUND, '标签不存在');

  const allowed = ['active', 'disabled', 'deleted'];
  if (status && !allowed.includes(status)) {
    throw new AppError(400, CODES.INVALID_PARAMS, '状态不合法');
  }
  const nextName = name === undefined ? row.name : trim(name);
  if (!nextName || nextName.length > 20) throw new AppError(400, CODES.INVALID_PARAMS, '标签名需为 1–20 个字符');

  await withTransaction(async (conn) => {
    await conn.query('UPDATE tag SET name = ?, sort = ?, status = ?, deleted_at = ? WHERE id = ?', [
      nextName,
      sort === undefined ? row.sort : Number(sort) || 0,
      status || row.status,
      status === 'deleted' ? new Date() : null,
      tagId
    ]);
    await writeAudit(conn, {
      adminId,
      targetType: 'tag',
      targetId: tagId,
      action: 'update',
      before: `${row.name}/${row.status}`,
      after: `${nextName}/${status || row.status}`,
      remark: '修改标签',
      ip
    });
  });

  return { tagId, name: nextName, status: status || row.status };
}

// ---------------- 点位 ----------------

export async function listLocations(type = '') {
  const args = [];
  let where = '1 = 1';
  if (['pickup', 'meet'].includes(type)) {
    where = 'type = ?';
    args.push(type);
  }
  const rows = await query(
    `SELECT id, name, type, building, detail, open_hours, status, sort FROM location WHERE ${where} ORDER BY type, sort, id`,
    args
  );
  return {
    list: rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      building: row.building,
      detail: row.detail,
      openHours: row.open_hours,
      status: row.status,
      sort: row.sort
    }))
  };
}

export async function createLocation({ adminId, name, type, building, detail, openHours, sort, ip }) {
  const value = trim(name);
  if (!value || value.length > 50) throw new AppError(400, CODES.INVALID_PARAMS, '点位名需为 1–50 个字符');
  if (!['pickup', 'meet'].includes(type)) throw new AppError(400, CODES.INVALID_PARAMS, '点位类型不合法');

  return withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO location (name, type, building, detail, open_hours, status, sort)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [value, type, trim(building) || null, trim(detail) || null, trim(openHours) || null, Number(sort) || 0]
    );
    await writeAudit(conn, {
      adminId,
      targetType: 'location',
      targetId: result.insertId,
      action: 'create',
      after: `${type}/${value}`,
      remark: '新增点位',
      ip
    });
    return { locationId: result.insertId };
  });
}

export async function updateLocation({ adminId, locationId, name, building, detail, openHours, sort, status, ip }) {
  const row = await queryOne('SELECT * FROM location WHERE id = ?', [locationId]);
  if (!row) throw new AppError(404, CODES.NOT_FOUND, '点位不存在');
  if (status && !['active', 'disabled'].includes(status)) {
    throw new AppError(400, CODES.INVALID_PARAMS, '状态不合法');
  }

  const nextName = name === undefined ? row.name : trim(name);
  if (!nextName || nextName.length > 50) throw new AppError(400, CODES.INVALID_PARAMS, '点位名需为 1–50 个字符');

  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE location SET name = ?, building = ?, detail = ?, open_hours = ?, sort = ?, status = ? WHERE id = ?`,
      [
        nextName,
        building === undefined ? row.building : trim(building) || null,
        detail === undefined ? row.detail : trim(detail) || null,
        openHours === undefined ? row.open_hours : trim(openHours) || null,
        sort === undefined ? row.sort : Number(sort) || 0,
        status || row.status,
        locationId
      ]
    );
    await writeAudit(conn, {
      adminId,
      targetType: 'location',
      targetId: locationId,
      action: 'update',
      before: `${row.name}/${row.status}`,
      after: `${nextName}/${status || row.status}`,
      remark: '修改点位',
      ip
    });
  });

  return { locationId, name: nextName, status: status || row.status };
}
