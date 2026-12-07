import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './review.controller.js';

/** 评价（挂载到 /api/orders，路径 /:orderId/review） */
export const orderReviewRouter = Router();
orderReviewRouter.post('/:orderId/review', requireAuth, controller.create);

/** 某个用户的公开评价（挂载到 /api/users） */
export const userReviewRouter = Router();
userReviewRouter.get('/:id/reviews', controller.listByUser);

/** 我的信用分与流水（挂载到 /api/me/credit） */
export const creditRouter = Router();
creditRouter.get('/', requireAuth, controller.myCredit);
