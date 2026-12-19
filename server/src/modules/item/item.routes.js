// [AI-GENERATED] DELETE /items/:id 路由由 AI 生成。
import { Router } from 'express';
import { requireAuth, requireRole, optionalAuth } from '../../middleware/auth.js';
import * as controller from './item.controller.js';

const router = Router();

router.get('/', optionalAuth, controller.list);
router.get('/:id', optionalAuth, controller.detail);
router.post('/', requireAuth, controller.create);
router.put('/:id', requireAuth, controller.update);
// [AI-GENERATED] 商品软删除接口
router.delete('/:id', requireAuth, controller.remove);
router.patch('/:id/status', requireAuth, controller.changeStatus);

export default router;

/** 我发布的（挂载到 /api/me/items） */
export const meItemRouter = Router();
meItemRouter.get('/', requireAuth, controller.myItems);

/** 审核队列（挂载到 /api/admin/items，文档 3.2） */
export const adminItemRouter = Router();
adminItemRouter.get('/', requireAuth, requireRole('auditor', 'admin'), controller.auditList);
adminItemRouter.patch('/:id/audit', requireAuth, requireRole('auditor', 'admin'), controller.audit);
