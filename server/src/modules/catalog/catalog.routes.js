import { Router } from 'express';
import { query } from '../../db/pool.js';
import { ok } from '../../utils/response.js';

/**
 * 字典类只读接口（文档 4.2 / 4.3）：分类、标签、地点
 * 前台一律从接口拉取渲染，不在前端硬编码（文档 5.5）。
 */

/** 分类：两级树（只返回 active） */
export const categoryRouter = Router();

categoryRouter.get('/', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT id, parent_id, name, sort, is_system
         FROM category
        WHERE status = 'active'
        ORDER BY sort, id`
    );

    const nodes = new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          parentId: row.parent_id,
          name: row.name,
          sort: row.sort,
          isSystem: !!row.is_system,
          children: []
        }
      ])
    );

    const tree = [];
    for (const node of nodes.values()) {
      const parent = node.parentId ? nodes.get(node.parentId) : null;
      if (parent) parent.children.push(node);
      else tree.push(node);
    }

    return ok(res, {
      tree,
      total: rows.length,
      flat: rows.map((row) => ({ id: row.id, parentId: row.parent_id, name: row.name }))
    });
  } catch (error) {
    next(error);
  }
});

/** 标签：按域返回可用标签（item / review） */
export const tagRouter = Router();

tagRouter.get('/', async (req, res, next) => {
  try {
    const scope = req.query.scope === 'review' ? 'review' : 'item';
    const rows = await query(
      `SELECT id, name, scope, sort
         FROM tag
        WHERE scope = ? AND status = 'active'
        ORDER BY sort, id`,
      [scope]
    );
    return ok(res, { list: rows, total: rows.length });
  } catch (error) {
    next(error);
  }
});

/** 地点：自提点 / 面交地标（地点字典化，禁止自由文本，文档 5.1） */
export const locationRouter = Router();

locationRouter.get('/', async (req, res, next) => {
  try {
    const type = req.query.type === 'meet' ? 'meet' : 'pickup';
    const rows = await query(
      `SELECT id, name, type, building, detail, open_hours, sort
         FROM location
        WHERE type = ? AND status = 'active'
        ORDER BY sort, id`,
      [type]
    );
    return ok(res, {
      list: rows.map((row) => ({
        id: row.id,
        name: row.name,
        type: row.type,
        building: row.building,
        detail: row.detail,
        openHours: row.open_hours
      })),
      total: rows.length
    });
  } catch (error) {
    next(error);
  }
});
