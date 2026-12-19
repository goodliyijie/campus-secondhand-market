// [AI-GENERATED] /publish/:id? 与 /me/items 路由由 AI 生成。
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { title: '登录', guestOnly: true }
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('../views/RegisterView.vue'),
    meta: { title: '注册', guestOnly: true }
  },
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
    meta: { title: '首页', requiresAuth: true }
  },
  {
    path: '/items/:id',
    name: 'item-detail',
    component: () => import('../views/ItemDetailView.vue'),
    meta: { title: '商品详情', requiresAuth: true }
  },
  // [AI-GENERATED] 发布页同时支持编辑已有商品
  {
    path: '/publish/:id?',
    name: 'publish',
    component: () => import('../views/PublishView.vue'),
    meta: { title: '发布闲置', requiresAuth: true }
  },
  {
    path: '/pay/:id',
    name: 'checkout',
    component: () => import('../views/CheckoutView.vue'),
    meta: { title: '确认支付', requiresAuth: true }
  },
  {
    path: '/orders/:id',
    name: 'order-detail',
    component: () => import('../views/OrderDetailView.vue'),
    meta: { title: '订单详情', requiresAuth: true }
  },
  // [AI-GENERATED] 我的发布页面路由
  {
    path: '/me/items',
    name: 'my-items',
    component: () => import('../views/MyItemsView.vue'),
    meta: { title: '我的发布', requiresAuth: true }
  },
  {
    path: '/me/orders',
    name: 'my-orders',
    component: () => import('../views/MyOrdersView.vue'),
    meta: { title: '我的订单', requiresAuth: true }
  },
  {
    path: '/me/credit',
    name: 'my-credit',
    component: () => import('../views/MyCreditView.vue'),
    meta: { title: '我的信用', requiresAuth: true }
  },
  {
    path: '/change-password',
    name: 'change-password',
    component: () => import('../views/ChangePasswordView.vue'),
    meta: { title: '修改密码', requiresAuth: true, skipMustChangeCheck: true }
  },
  {
    path: '/admin/items',
    name: 'admin-items',
    component: () => import('../views/admin/ItemAuditView.vue'),
    meta: { title: '商品审核', requiresAuth: true, roles: ['auditor', 'admin'] }
  },
  {
    path: '/admin/dashboard',
    name: 'admin-dashboard',
    component: () => import('../views/admin/DashboardView.vue'),
    meta: { title: '数据看板', requiresAuth: true, roles: ['admin'] }
  },
  {
    path: '/admin/users',
    name: 'admin-users',
    component: () => import('../views/admin/UserManageView.vue'),
    meta: { title: '用户管理', requiresAuth: true, roles: ['admin'] }
  },
  {
    path: '/admin/dict',
    name: 'admin-dict',
    component: () => import('../views/admin/DictView.vue'),
    meta: { title: '字典维护', requiresAuth: true, roles: ['admin'] }
  },
  {
    path: '/admin/reports',
    name: 'admin-reports',
    component: () => import('../views/admin/ReportsView.vue'),
    meta: {
      title: '举报处置',
      requiresAuth: true,
      roles: ['auditor', 'admin']
    }
  },
  {
    path: '/403',
    name: 'forbidden',
    component: () => import('../views/ForbiddenView.vue'),
    meta: { title: '无访问权限' }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('../views/NotFoundView.vue'),
    meta: { title: '页面不存在' }
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.ready) await auth.bootstrap();

  if (to.meta.guestOnly && auth.isAuthenticated) {
    const redirect = typeof to.query.redirect === 'string' ? to.query.redirect : null;
    return redirect || auth.homePath;
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath, expired: to.query.expired } };
  }

  if (to.meta.roles && !to.meta.roles.includes(auth.role)) {
    return { path: '/403' };
  }

  // 管理员重置初始密码后，登录即强制改密（schema.sql must_change_password）
  if (auth.mustChangePassword && !to.meta.skipMustChangeCheck && to.path !== '/change-password') {
    return { path: '/change-password', query: { forced: '1' } };
  }

  return true;
});

router.afterEach((to) => {
  document.title = `${to.meta.title ? `${to.meta.title} · ` : ''}楼里清`;
});

export default router;
