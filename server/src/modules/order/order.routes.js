import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './order.controller.js';

const router = Router();

router.post('/', requireAuth, controller.create);
router.get('/:id', requireAuth, controller.detail);
router.post('/:id/pay', requireAuth, controller.pay);
router.patch('/:id/cancel', requireAuth, controller.cancel);
// F5 履约：卖家确认 → 卖家投递 → 核销交割码
router.patch('/:id/confirm', requireAuth, controller.confirm);
router.patch('/:id/deliver', requireAuth, controller.deliver);
router.patch('/:id/complete', requireAuth, controller.complete);

export default router;

/** 我的订单（挂载到 /api/me/orders） */
export const meOrderRouter = Router();
meOrderRouter.get('/', requireAuth, controller.myOrders);

/** 支付回调独立挂载（/api/pay/callback） */
export const payRouter = Router();
payRouter.post('/callback', controller.callback);
