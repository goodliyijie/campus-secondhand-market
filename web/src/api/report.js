import { http } from './http.js';

const unwrap = (res) => res.data;

export const createReport = (payload) => http.post('/reports', payload).then(unwrap);
export const listMyReports = (params) => http.get('/me/reports', { params }).then(unwrap);
export const listReportQueue = (params) => http.get('/admin/reports', { params }).then(unwrap);
export const handleReport = (id, payload) => http.patch(`/admin/reports/${id}/handle`, payload).then(unwrap);

export const REPORT_REASONS = [
  { value: 'fake', label: '虚假描述', hint: '图文不符、隐瞒瑕疵' },
  { value: 'prohibited', label: '违禁物品', hint: '违规或危险物品' },
  { value: 'fraud', label: '欺诈行为', hint: '收款不发货、诱导私下交易' },
  { value: 'harassment', label: '骚扰辱骂', hint: '言语攻击、纠缠' },
  { value: 'privacy', label: '泄露隐私', hint: '公开他人信息' },
  { value: 'irrelevant', label: '信息无关', hint: '广告、无关内容' },
  { value: 'other', label: '其他', hint: '以上都不是' }
];

export const REPORT_STATUS_LABELS = {
  pending: '待处理',
  accepted: '已成立',
  rejected: '已驳回'
};

export const TARGET_TYPE_LABELS = {
  item: '商品',
  user: '用户',
  review: '评价'
};
