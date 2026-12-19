/**
 * [AI-GENERATED] 本文件由 AI 生成，负责生成 100 件商品及配套订单/评价/举报数据。
 *
 * 100 件商品批量演示数据。
 *
 * 覆盖：
 * - 100 件商品：在售 70、待审核 6、已驳回 4、已下架 4、已预订 6、已售出 10
 * - 订单：6 笔进行中、10 笔已完成、7 笔历史取消/退款
 * - 评价：10 笔完成订单全部评价
 * - 举报：4 待处理、2 成立、2 驳回
 * - 用户：补充 8 个演示学生，其中 1 个禁用账号
 *
 * 用法：
 *   node scripts/seed-demo-100.js
 *   node scripts/seed-demo-100.js --reset
 *
 * 数据以 server/uploads/batch-demo-*.svg 作为每件商品的独立占位图。
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { settleOrderCompleted, recalcRating } from '../src/modules/review/review.service.js';
import { applyCredit } from '../src/utils/credit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.resolve(__dirname, '..', 'uploads');
const MARK = '【百件演示】';
const RESET = process.argv.includes('--reset');
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'loulqing',
  allowPublicKeyRetrieval: true
});

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261219);
const randomInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
const randomPick = (list) => list[Math.floor(rng() * list.length)];
const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const now = new Date();

function escapeXml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function makeSvg(label, index, from, to) {
  const no = String(index + 1).padStart(3, '0');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="600" height="450" fill="url(#g)"/>
  <circle cx="500" cy="90" r="120" fill="#ffffff" opacity="0.12"/>
  <circle cx="90" cy="380" r="90" fill="#ffffff" opacity="0.09"/>
  <text x="300" y="232" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="34"
        fill="#ffffff" text-anchor="middle" font-weight="600">${escapeXml(label)}</text>
  <text x="300" y="278" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="16"
        fill="#ffffff" opacity="0.78" text-anchor="middle">楼里清 · 演示商品 ${no}</text>
</svg>
`;
}

function formatNow(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}:${pad(date.getSeconds())}`;
}

// ---------------------------------------------------------------------------
// 模板与用户
// ---------------------------------------------------------------------------

const NEW_STUDENTS = [
  { no: '20261201101', name: '陈晨', college: '信息学院', className: '软件二班', building: '东区6号楼', status: 'active' },
  { no: '20261201102', name: '林悦', college: '信息学院', className: '软件二班', building: '西区3号楼', status: 'active' },
  { no: '20261201103', name: '周航', college: '机电学院', className: '机电一班', building: '南区1号楼', status: 'active' },
  { no: '20261201104', name: '赵敏', college: '信息学院', className: '软件一班', building: '东区2号楼', status: 'active' },
  { no: '20261201105', name: '孙浩', college: '机电学院', className: '机电二班', building: '西区5号楼', status: 'active' },
  { no: '20261201106', name: '吴桐', college: '信息学院', className: '软件二班', building: '南区2号楼', status: 'active' },
  { no: '20261201107', name: '郑凯', college: '机电学院', className: '机电一班', building: '东区6号楼', status: 'active' },
  { no: '20261201108', name: '何雨', college: '信息学院', className: '软件一班', building: '西区3号楼', status: 'disabled' }
];

const PRODUCTS = [
  { title: '考研数学复习全书（含笔记）', category: '数学', price: 36, original: 78, label: '考研数学', desc: '复习全书，内页有少量铅笔笔记。' },
  { title: '考研英语真题 2010-2025', category: '英语', price: 30, original: 65, label: '英语真题', desc: '真题册和配套解析，基本没怎么翻。' },
  { title: '考研政治 1000 题', category: '政治', price: 25, original: 58, label: '考研政治', desc: '刷题册，答案册完整。' },
  { title: '408 计算机综合笔记', category: '专业课', price: 45, original: 98, label: '408 笔记', desc: '数据结构、操作系统、计网和组成原理的手写整理。' },
  { title: '高等数学 第七版 上下册', category: '公共课教材', price: 28, original: 89, label: '高等数学', desc: '同济第七版上下册，适合大一复习。' },
  { title: '大学英语精读教材', category: '公共课教材', price: 20, original: 49, label: '大学英语', desc: '大学英语精读教材，课文有少量划重点。' },
  { title: 'C 语言程序设计教材', category: '专业课教材', price: 22, original: 45, label: 'C 语言', desc: 'C 语言教材，零基础也能看。' },
  { title: '软件工程导论教材', category: '专业课教材', price: 24, original: 52, label: '软件工程', desc: '软件工程导论，课程参考书。' },
  { title: '罗技无线鼠标', category: '电脑配件', price: 45, original: 129, label: '无线鼠标', desc: '罗技无线鼠标，换新后闲置。' },
  { title: '机械键盘 87 键', category: '电脑配件', price: 120, original: 299, label: '机械键盘', desc: '87 键机械键盘，键帽和轴体都正常。' },
  { title: '蓝牙降噪耳机', category: '手机周边', price: 80, original: 199, label: '蓝牙耳机', desc: '蓝牙降噪耳机，续航和连接正常。' },
  { title: '20000mAh 充电宝', category: '手机周边', price: 55, original: 149, label: '充电宝', desc: '大容量充电宝，支持双向快充。' },
  { title: '桌面小音箱', category: '影音设备', price: 60, original: 159, label: '桌面音箱', desc: '桌面小音箱，宿舍听歌、看剧都够用。' },
  { title: '平板电脑支架', category: '影音设备', price: 25, original: 59, label: '平板支架', desc: '可调节角度的平板支架。' },
  { title: '宿舍遮光床帘', category: '床上用品', price: 35, original: 79, label: '遮光床帘', desc: '遮光床帘，接口完好，适合下铺。' },
  { title: '加厚棉被', category: '床上用品', price: 70, original: 169, label: '加厚棉被', desc: '冬季加厚棉被，已清洗晾晒。' },
  { title: '折叠收纳箱', category: '收纳整理', price: 18, original: 45, label: '收纳箱', desc: '可折叠收纳箱，搬宿舍很方便。' },
  { title: '宿舍衣架 10 个', category: '收纳整理', price: 0, original: 15, label: '衣架', desc: '多出来的衣架，打包免费送。', giveaway: true, modes: 'pickup' },
  { title: '护眼台灯', category: '小家电', price: 35, original: 99, label: '护眼台灯', desc: '三档调光护眼台灯，USB 供电。' },
  { title: '迷你电饭煲', category: '小家电', price: 80, original: 199, label: '电饭煲', desc: '1-2 人用迷你电饭煲，功能正常。' },
  { title: '宿舍小风扇', category: '小家电', price: 30, original: 69, label: '小风扇', desc: '静音小风扇，可放桌面或床上。' },
  { title: '篮球 7 号', category: '球类', price: 45, original: 120, label: '篮球', desc: '7 号篮球，打过几次，气足。' },
  { title: '羽毛球拍一对', category: '球类', price: 55, original: 129, label: '羽毛球拍', desc: '羽毛球拍一对，送几个旧球。' },
  { title: '瑜伽垫', category: '健身器材', price: 25, original: 69, label: '瑜伽垫', desc: '加厚防滑瑜伽垫，适合宿舍健身。' },
  { title: '可调哑铃', category: '健身器材', price: 70, original: 159, label: '可调哑铃', desc: '可调重量哑铃，表面无破损。' },
  { title: '折叠书桌 80×50', category: '收纳整理', price: 80, original: 199, label: '折叠书桌', desc: '可折叠书桌，大件需当面搬运。', bulky: true },
  { title: '山地自行车', category: '其他', price: 260, original: 699, label: '山地自行车', desc: '通勤山地车，刹车和变速正常。', bulky: true },
  { title: '双肩背包', category: '其他', price: 50, original: 139, label: '双肩背包', desc: '大容量双肩包，电脑隔层完好。' },
  { title: '保温杯', category: '其他', price: 30, original: 89, label: '保温杯', desc: '保温杯，密封圈完好，未漏水。' },
  { title: '长柄雨伞', category: '其他', price: 0, original: 25, label: '长柄雨伞', desc: '多出来一把雨伞，免费送。', giveaway: true, modes: 'pickup' }
];

const CATEGORY_COLORS = {
  数学: ['#2f9e84', '#72c6b2'],
  英语: ['#337f9e', '#72b8d2'],
  政治: ['#a95d4c', '#da8c7b'],
  专业课: ['#4f7c6b', '#94b9ab'],
  公共课教材: ['#8c6a35', '#cda873'],
  专业课教材: ['#5f6f7a', '#a4b4be'],
  电脑配件: ['#3c5a73', '#80a4bd'],
  手机周边: ['#5a6470', '#9ba7b3'],
  影音设备: ['#6f5a7b', '#ad91bc'],
  床上用品: ['#9c7b6b', '#cfb1a2'],
  收纳整理: ['#7d7866', '#b9b39d'],
  小家电: ['#b17a2f', '#e2b66b'],
  球类: ['#a3563f', '#d68e75'],
  健身器材: ['#4f6b57', '#92b298'],
  其他: ['#6f7469', '#adb3a4']
};

const pickupLocationIds = [];
const meetLocationIds = [];

// ---------------------------------------------------------------------------
// 数据库准备
// ---------------------------------------------------------------------------

async function ensureUsers() {
  const hash = await bcrypt.hash('student@123', 10);
  for (const student of NEW_STUDENTS) {
    await conn.query(
      `INSERT IGNORE INTO student_roster
         (student_no, real_name, college, class_name, enrollment_year, batch_no)
       VALUES (?, ?, ?, ?, ?, 'demo-100')`,
      [student.no, student.name, student.college, student.className, Number(student.no.slice(0, 4))]
    );
    await conn.query(
      `INSERT IGNORE INTO user
         (student_no, password_hash, must_change_password, real_name, college, class_name,
          enrollment_year, building, nickname, role, status, credit_score, last_active_at, last_login_at)
       VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, 'student', ?, 100, IF(?='active', NOW(), NULL), IF(?='active', NOW(), NULL))`,
      [
        student.no,
        hash,
        student.name,
        student.college,
        student.className,
        Number(student.no.slice(0, 4)),
        student.building,
        student.name,
        student.status,
        student.status,
        student.status
      ]
    );
  }
  await conn.query(
    `UPDATE user SET last_active_at = NOW(), last_login_at = COALESCE(last_login_at, NOW())
      WHERE role = 'student' AND status = 'active'`
  );
}

async function loadContext() {
  const [students] = await conn.query(
    `SELECT id, student_no, real_name, nickname, building, role, status
       FROM user WHERE role = 'student' AND status = 'active' ORDER BY id`
  );
  if (students.length < 2) throw new Error('活跃学生账号不足');
  const [admins] = await conn.query(
    `SELECT id FROM user WHERE role = 'admin' AND status = 'active' ORDER BY id LIMIT 1`
  );
  const [auditors] = await conn.query(
    `SELECT id FROM user WHERE role = 'auditor' AND status = 'active' ORDER BY id LIMIT 1`
  );
  const [categoryRows] = await conn.query(
    `SELECT id, name FROM category
      WHERE status = 'active' AND (parent_id IS NOT NULL OR is_system = 1)`
  );
  const [itemTags] = await conn.query(
    `SELECT id FROM tag WHERE scope = 'item' AND status = 'active' ORDER BY id`
  );
  const [reviewTags] = await conn.query(
    `SELECT id FROM tag WHERE scope = 'review' AND status = 'active' ORDER BY id`
  );
  const [locations] = await conn.query(
    `SELECT id, type FROM location WHERE status = 'active' ORDER BY id`
  );
  for (const loc of locations) {
    if (loc.type === 'pickup') pickupLocationIds.push(loc.id);
    else meetLocationIds.push(loc.id);
  }
  if (!pickupLocationIds.length || !meetLocationIds.length) throw new Error('缺少自提点或面交地标');

  const categoryIdByName = new Map(categoryRows.map((row) => [row.name, row.id]));
  if (!categoryIdByName.has('其他')) throw new Error('缺少“其他”分类');

  const demoUser = students.find((student) => student.student_no === '20261201001') || students[0];
  return {
    students,
    demoUser,
    adminId: admins[0]?.id || students[0].id,
    auditorId: auditors[0]?.id || admins[0]?.id || students[0].id,
    categoryIdByName,
    itemTagIds: itemTags.map((row) => row.id),
    reviewTagIds: reviewTags.map((row) => row.id)
  };
}

// ---------------------------------------------------------------------------
// 商品
// ---------------------------------------------------------------------------

function buildItemSpecs(context) {
  const statuses = shuffle([
    ...Array(70).fill('on_sale'),
    ...Array(6).fill('pending'),
    ...Array(4).fill('rejected'),
    ...Array(4).fill('offline'),
    ...Array(6).fill('reserved'),
    ...Array(10).fill('sold')
  ]);
  const sellers = context.students;
  const specs = [];

  for (let i = 0; i < 100; i += 1) {
    const product = PRODUCTS[i % PRODUCTS.length];
    const variant = Math.floor(i / PRODUCTS.length);
    const variantPrefix = ['', '九成新 ', '自用 ', '毕业出 '][variant] || '';
    const status = statuses[i];
    const seller = sellers[i % sellers.length];
    const categoryId = context.categoryIdByName.get(product.category) || context.categoryIdByName.get('其他');
    const colors = CATEGORY_COLORS[product.category] || CATEGORY_COLORS['其他'];
    const isBulky = Boolean(product.bulky);
    const isGiveaway = Boolean(product.giveaway);

    let conditionLevel;
    if (variant === 1) conditionLevel = 'like_new';
    else if (variant === 2) conditionLevel = randomPick(['good', 'like_new']);
    else if (variant === 3) conditionLevel = randomPick(['fair', 'good']);
    else conditionLevel = randomPick(['new', 'like_new', 'good', 'fair']);

    let deliveryModes;
    if (isBulky) deliveryModes = ['meet'];
    else if (product.modes) deliveryModes = product.modes.split(',');
    else if (isGiveaway) deliveryModes = ['pickup'];
    else {
      const roll = rng();
      deliveryModes = roll < 0.28 ? ['pickup'] : roll < 0.44 ? ['meet'] : ['pickup', 'meet'];
    }
    const meetSlots =
      deliveryModes.includes('meet')
        ? shuffle(['weekday_pm', 'weekend_day', 'weekend_pm']).slice(0, 2).join(',')
        : null;

    let createdAt;
    if (status === 'sold') createdAt = new Date(now.getTime() - randomInt(15, 30) * DAY - randomInt(0, 20) * HOUR);
    else if (status === 'reserved') createdAt = new Date(now.getTime() - randomInt(2, 10) * DAY - randomInt(0, 20) * HOUR);
    else if (status === 'pending') createdAt = new Date(now.getTime() - randomInt(0, 2) * DAY - randomInt(0, 20) * HOUR);
    else if (status === 'rejected' || status === 'offline') {
      createdAt = new Date(now.getTime() - randomInt(4, 35) * DAY - randomInt(0, 20) * HOUR);
    } else createdAt = new Date(now.getTime() - randomInt(0, 28) * DAY - randomInt(0, 20) * HOUR);

    const auditedAt = new Date(createdAt.getTime() + randomInt(1, 8) * HOUR);
    const price = isGiveaway ? 0 : Math.max(1, Math.round(product.price * (0.65 + rng() * 0.55)));
    const originalPrice = Math.max(price + 5, Math.round(product.original * (0.82 + rng() * 0.32)));
    const tagCount = isGiveaway ? 0 : randomInt(0, 2);
    const tagIds = shuffle([...context.itemTagIds]).slice(0, tagCount);
    const title = `${MARK}${variantPrefix}${product.title}`;
    const label = product.label || product.title.slice(0, 8);

    specs.push({
      index: i,
      title,
      label,
      status,
      seller,
      sellerId: seller.id,
      categoryId,
      colors,
      description: `${product.desc}${variantPrefix ? `（${variantPrefix.trim()}）` : ''} 校内自提/面交，支持先看后买。`,
      price,
      originalPrice,
      conditionLevel,
      images: [],
      building: (seller.building || '校内宿舍').replace(/\s+/g, ''),
      deliveryMode: deliveryModes.join(','),
      meetSlots,
      isBulky: isBulky ? 1 : 0,
      saleType: isGiveaway ? 'giveaway' : 'normal',
      rejectReason: status === 'rejected' ? randomPick(['图片不清晰，请补充实物照片', '描述不完整，请补充商品信息']) : null,
      offlineReason:
        status === 'offline' ? randomPick(['seller_offline', 'seller_inactive', 'manual']) : null,
      auditedBy: status === 'pending' ? null : context.auditorId,
      auditedAt: status === 'pending' ? null : auditedAt,
      viewCount: randomInt(0, 190),
      favoriteCount: randomInt(0, 18),
      tagIds,
      createdAt,
      imageFile: `batch-demo-${String(i + 1).padStart(3, '0')}.svg`,
      imageUrl: `/uploads/batch-demo-${String(i + 1).padStart(3, '0')}.svg`
    });
  }

  // 让当前演示账号“张三”在“我的发布”里能看到各种状态
  const demo = context.demoUser;
  for (const status of ['pending', 'rejected', 'offline', 'reserved', 'sold']) {
    const item = specs.find((row) => row.status === status);
    if (item) {
      item.seller = demo;
      item.sellerId = demo.id;
      item.building = (demo.building || '校内宿舍').replace(/\s+/g, '');
    }
  }
  if (!specs.some((row) => row.status === 'on_sale' && row.sellerId === demo.id)) {
    const item = specs.find((row) => row.status === 'on_sale');
    if (item) {
      item.seller = demo;
      item.sellerId = demo.id;
      item.building = (demo.building || '校内宿舍').replace(/\s+/g, '');
    }
  }

  return specs;
}

function writeItemImages(specs) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  for (const spec of specs) {
    const svg = makeSvg(spec.label, spec.index, spec.colors[0], spec.colors[1]);
    fs.writeFileSync(path.join(UPLOAD_DIR, spec.imageFile), svg, 'utf8');
    spec.images = [spec.imageUrl];
  }
}

async function insertItems(specs) {
  for (const spec of specs) {
    const [result] = await conn.query(
      `INSERT INTO item
         (seller_id, category_id, title, description, price, original_price, condition_level,
          images, building, delivery_mode, meet_slots, is_bulky, sale_type, status,
          reject_reason, offline_reason, audited_by, audited_at, view_count, favorite_count,
          created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        spec.sellerId,
        spec.categoryId,
        spec.title,
        spec.description,
        spec.price,
        spec.originalPrice,
        spec.conditionLevel,
        JSON.stringify(spec.images),
        spec.building,
        spec.deliveryMode,
        spec.meetSlots,
        spec.isBulky,
        spec.saleType,
        spec.status,
        spec.rejectReason,
        spec.offlineReason,
        spec.auditedBy,
        spec.auditedAt,
        spec.viewCount,
        spec.favoriteCount,
        spec.createdAt,
        spec.createdAt
      ]
    );
    spec.id = result.insertId;
    if (spec.tagIds.length) {
      const values = spec.tagIds.map(() => '(?, ?)').join(',');
      const params = spec.tagIds.flatMap((tagId) => [spec.id, tagId]);
      await conn.query(`INSERT INTO item_tag (item_id, tag_id) VALUES ${values}`, params);
    }
  }
}

// ---------------------------------------------------------------------------
// 订单
// ---------------------------------------------------------------------------

let orderSequence = 0;
const orderStamp = Date.now();
function makeOrderNo() {
  orderSequence += 1;
  return `${orderStamp}${String(orderSequence).padStart(5, '0')}`;
}

function makeTradeCode() {
  return String(randomInt(100000, 999999));
}

function hashTradeCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function pickBuyer(seller, candidates, context, preferDemo) {
  const available = candidates.filter((student) => student.id !== seller.id);
  if (!available.length) throw new Error('没有可用买家');
  if (preferDemo && seller.id !== context.demoUser.id && context.demoBuyerCount < 4) {
    context.demoBuyerCount += 1;
    return context.demoUser;
  }
  const others = available.filter((student) => student.id !== context.demoUser.id);
  return randomPick(others.length ? others : available);
}

function pickDeliveryMode(item) {
  const modes = item.deliveryMode.split(',');
  return modes.length === 1 ? modes[0] : randomPick(modes);
}

async function insertOrder({ item, status, buyer, context, createdAt, mode }) {
  const seller = item.seller;
  const deliveryMode = mode || pickDeliveryMode(item);
  const locationId = deliveryMode === 'pickup' ? randomPick(pickupLocationIds) : randomPick(meetLocationIds);
  const code = ['confirmed', 'delivered', 'completed'].includes(status) ? makeTradeCode() : null;
  // 待支付订单不要把 15 分钟倒计时设成马上到期，避免演示时被自动关闭
  const payDeadline =
    status === 'unpaid'
      ? new Date(now.getTime() + 2 * HOUR)
      : new Date(createdAt.getTime() + 15 * MINUTE);
  const paidAt = ['paid', 'confirmed', 'delivered', 'completed', 'refunded'].includes(status)
    ? new Date(createdAt.getTime() + randomInt(3, 10) * MINUTE)
    : null;
  const confirmedAt = ['confirmed', 'delivered', 'completed', 'refunded'].includes(status)
    ? new Date((paidAt || createdAt).getTime() + randomInt(10, 55) * MINUTE)
    : null;
  const deliveredAt = ['delivered', 'completed'].includes(status) && deliveryMode === 'pickup'
    ? new Date((confirmedAt || paidAt || createdAt).getTime() + randomInt(1, 6) * HOUR)
    : null;
  const pickupDeadline = deliveredAt ? new Date(deliveredAt.getTime() + 48 * HOUR) : null;
  const completedAt =
    status === 'completed'
      ? deliveryMode === 'pickup'
        ? new Date((deliveredAt || confirmedAt).getTime() + randomInt(1, 6) * HOUR)
        : new Date((confirmedAt || paidAt || createdAt).getTime() + randomInt(1, 5) * HOUR)
      : null;
  const refundedAt =
    status === 'refunded'
      ? new Date((confirmedAt || paidAt || createdAt).getTime() + randomInt(1, 8) * HOUR)
      : null;
  const cancelReason =
    status === 'cancelled'
      ? randomPick(['买家取消订单', '超过支付时间自动关闭', '卖家暂时无法交割'])
      : status === 'refunded'
        ? randomPick(['买家取消订单', '卖家取消订单', '面交超时，系统退款'])
        : null;
  const cancelBy =
    status === 'cancelled' || status === 'refunded' ? (status === 'cancelled' ? buyer.id : seller.id) : null;
  const refundReason =
    status === 'refunded' ? randomPick(['buyer_cancel', 'seller_cancel', 'meet_timeout']) : null;

  let meetTimeStart = null;
  let meetTimeEnd = null;
  if (deliveryMode === 'meet') {
    meetTimeStart = new Date(createdAt.getTime() + (1 + randomInt(0, 3)) * DAY);
    meetTimeStart.setHours(14 + randomInt(0, 3), 0, 0, 0);
    meetTimeEnd = new Date(meetTimeStart.getTime() + 2 * HOUR);
  }

  const [result] = await conn.query(
    `INSERT INTO trade_order
       (order_no, item_id, buyer_id, seller_id, delivery_mode, location_id, meet_time_start,
        meet_time_end, amount, status, pay_deadline, trade_code_hash, trade_code,
        trade_code_attempts, pay_channel, pay_trade_no, paid_at, confirmed_at, delivered_at,
        delivered_photo, pickup_deadline, completed_at, refunded_at, refund_reason, cancel_by,
        cancel_reason, remark, buyer_student_no, buyer_name, seller_student_no, seller_name,
        created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      makeOrderNo(),
      item.id,
      buyer.id,
      seller.id,
      deliveryMode,
      locationId,
      meetTimeStart,
      meetTimeEnd,
      item.price,
      status,
      payDeadline,
      code ? hashTradeCode(code) : null,
      code,
      paidAt ? randomPick(['wechat', 'alipay']) : null,
      paidAt ? `MOCK${Date.now()}${randomInt(1000, 9999)}` : null,
      paidAt,
      confirmedAt,
      deliveredAt,
      null,
      pickupDeadline,
      completedAt,
      refundedAt,
      refundReason,
      cancelBy,
      cancelReason,
      deliveryMode === 'meet' ? '面交时段：周末白天' : '寄存在自提点，凭码取件',
      buyer.student_no,
      buyer.real_name,
      seller.student_no,
      seller.real_name,
      createdAt,
      completedAt || refundedAt || confirmedAt || paidAt || createdAt
    ]
  );

  const order = {
    id: result.insertId,
    itemId: item.id,
    buyer,
    seller,
    status,
    deliveryMode,
    createdAt,
    completedAt,
    amount: item.price
  };

  if (status === 'completed') {
    await conn.query(
      `UPDATE item SET status = 'sold', sold_at = ?, reserved_until = NULL, updated_at = NOW() WHERE id = ?`,
      [completedAt || now, item.id]
    );
    await settleOrderCompleted(conn, {
      id: order.id,
      buyer_id: buyer.id,
      seller_id: seller.id
    });
  } else if (['unpaid', 'paid', 'confirmed', 'delivered'].includes(status)) {
    await conn.query(
      `UPDATE item SET status = 'reserved', reserved_until = ?, updated_at = NOW() WHERE id = ?`,
      [status === 'unpaid' ? payDeadline : new Date(now.getTime() + DAY), item.id]
    );
  }

  return order;
}

async function createOrders(specs, context) {
  const sold = specs.filter((item) => item.status === 'sold');
  const reserved = specs.filter((item) => item.status === 'reserved');
  const onSale = specs.filter((item) => item.status === 'on_sale');
  const completedOrders = [];
  const activeOrders = [];
  const historyOrders = [];

  for (const item of sold) {
    const buyer = pickBuyer(item.seller, context.students, context, completedOrders.length < 3);
    const createdAt = new Date(now.getTime() - randomInt(2, 12) * DAY - randomInt(0, 20) * HOUR);
    const order = await insertOrder({ item, status: 'completed', buyer, context, createdAt });
    completedOrders.push(order);
  }

  const activeStatuses = ['unpaid', 'paid', 'paid', 'confirmed', 'delivered', 'delivered'];
  for (let i = 0; i < reserved.length; i += 1) {
    const item = reserved[i];
    const status = activeStatuses[i] || 'paid';
    const buyer = pickBuyer(item.seller, context.students, context, activeOrders.length < 2);
    const createdAt =
      status === 'unpaid'
        ? new Date(now.getTime() - 8 * MINUTE)
        : new Date(now.getTime() - randomInt(2, 10) * HOUR);
    const order = await insertOrder({ item, status, buyer, context, createdAt });
    activeOrders.push(order);
  }

  const historyStatuses = ['cancelled', 'cancelled', 'cancelled', 'cancelled', 'refunded', 'refunded', 'refunded'];
  const oldOnSale = onSale.filter((item) => item.createdAt.getTime() < now.getTime() - 4 * DAY);
  shuffle(oldOnSale);
  for (let i = 0; i < historyStatuses.length; i += 1) {
    const item = oldOnSale[i];
    if (!item) continue;
    const buyer = pickBuyer(item.seller, context.students, context, historyOrders.length < 1);
    let createdAt = new Date(now.getTime() - randomInt(4, 18) * DAY - randomInt(0, 20) * HOUR);
    const earliest = new Date(item.createdAt.getTime() + DAY);
    if (createdAt < earliest) {
      createdAt = new Date(
        Math.min(now.getTime() - HOUR, earliest.getTime() + randomInt(0, 20) * HOUR)
      );
    }
    const order = await insertOrder({ item, status: historyStatuses[i], buyer, context, createdAt });
    historyOrders.push(order);
  }

  return { completedOrders, activeOrders, historyOrders };
}

// ---------------------------------------------------------------------------
// 评价与举报
// ---------------------------------------------------------------------------

const REVIEW_CONTENTS = [
  '东西和描述一致，沟通很顺利。',
  '卖家很守时，交付也很快。',
  '成色比预期好，整体很满意。',
  '价格合适，自提点位置也方便。',
  '有小瑕疵但提前说明了，不算坑。',
  '同学很nice，推荐。'
];

async function createReviews(orders, context) {
  const sellers = new Set();
  for (const order of orders.completedOrders) {
    const rating = rng() < 0.75 ? 5 : 4;
    const [result] = await conn.query(
      `INSERT INTO review (order_id, from_user_id, to_user_id, rating, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        order.buyer.id,
        order.seller.id,
        rating,
        randomPick(REVIEW_CONTENTS),
        new Date((order.completedAt || now).getTime() + randomInt(1, 6) * HOUR)
      ]
    );
    const tagCount = Math.min(2, context.reviewTagIds.length);
    const tagIds = shuffle([...context.reviewTagIds]).slice(0, randomInt(1, tagCount));
    if (tagIds.length) {
      const values = tagIds.map(() => '(?, ?)').join(',');
      const params = tagIds.flatMap((tagId) => [result.insertId, tagId]);
      await conn.query(`INSERT INTO review_tag (review_id, tag_id) VALUES ${values}`, params);
    }
    sellers.add(order.seller.id);
  }
  for (const sellerId of sellers) await recalcRating(conn, sellerId);
}

const REPORT_REASONS = ['fake', 'prohibited', 'fraud', 'harassment', 'privacy', 'irrelevant', 'other'];
const REPORT_DESCRIPTIONS = [
  '商品描述和实物差异较大，建议核实。',
  '卖家要求站外先付款，存在交易风险。',
  '图片疑似盗用，商品信息不真实。',
  '商品分类错误，和发布内容不符。',
  '疑似发布违禁物品，请审核处理。'
];

async function createReports(specs, context) {
  const onSale = specs.filter((item) => item.status === 'on_sale');
  const offline = specs.filter((item) => item.status === 'offline');
  const pendingTargets = shuffle([...onSale]).slice(0, 4);
  const rejectedTargets = shuffle(onSale.filter((item) => !pendingTargets.includes(item))).slice(0, 2);
  const acceptedTargets = shuffle([...offline]).slice(0, 2);
  const statusPlan = [
    ...pendingTargets.map((item) => ({ item, status: 'pending' })),
    ...acceptedTargets.map((item) => ({ item, status: 'accepted' })),
    ...rejectedTargets.map((item) => ({ item, status: 'rejected' }))
  ];

  for (const { item, status } of statusPlan) {
    const reporters = context.students.filter((student) => student.id !== item.sellerId);
    const reporter = randomPick(reporters);
    const createdAt = new Date(now.getTime() - randomInt(1, 6) * DAY - randomInt(0, 20) * HOUR);
    const handledAt = status === 'pending' ? null : new Date(now.getTime() - randomInt(1, 24) * HOUR);
    const [result] = await conn.query(
      `INSERT INTO report
         (target_type, target_id, reporter_id, reason_type, description, status, handled_by,
          handle_remark, handled_at, created_at)
       VALUES ('item', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        reporter.id,
        randomPick(REPORT_REASONS),
        randomPick(REPORT_DESCRIPTIONS),
        status,
        status === 'pending' ? null : context.auditorId,
        status === 'accepted'
          ? '举报成立，商品已下架，卖家信用 -10'
          : status === 'rejected'
            ? '证据不足，举报驳回'
            : null,
        handledAt,
        createdAt
      ]
    );
    if (status === 'accepted') {
      await conn.query(`UPDATE item SET offline_reason = 'reported', updated_at = NOW() WHERE id = ?`, [item.id]);
      await applyCredit(conn, {
        userId: item.sellerId,
        delta: -10,
        reason: 'report_upheld',
        refType: 'report',
        refId: result.insertId,
        remark: '举报成立'
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 清空 / 统计
// ---------------------------------------------------------------------------

async function cleanupImages() {
  if (!fs.existsSync(UPLOAD_DIR)) return;
  for (const file of fs.readdirSync(UPLOAD_DIR)) {
    if (/^batch-demo-\d+\.svg$/.test(file)) fs.unlinkSync(path.join(UPLOAD_DIR, file));
  }
}

async function cleanupBatch() {
  const [items] = await conn.query(`SELECT id FROM item WHERE title LIKE ?`, [`${MARK}%`]);
  const itemIds = items.map((row) => row.id);
  let orderIds = [];
  let reportIds = [];
  let reviewIds = [];

  if (itemIds.length) {
    const placeholders = itemIds.map(() => '?').join(',');
    const [orders] = await conn.query(`SELECT id FROM trade_order WHERE item_id IN (${placeholders})`, itemIds);
    orderIds = orders.map((row) => row.id);
    const [reports] = await conn.query(
      `SELECT id FROM report WHERE target_type = 'item' AND target_id IN (${placeholders})`,
      itemIds
    );
    reportIds = reports.map((row) => row.id);
    if (orderIds.length) {
      const orderPlaceholders = orderIds.map(() => '?').join(',');
      const [reviews] = await conn.query(
        `SELECT id FROM review WHERE order_id IN (${orderPlaceholders})`,
        orderIds
      );
      reviewIds = reviews.map((row) => row.id);
    }
  }

  await conn.beginTransaction();
  try {
    if (reviewIds.length) {
      const placeholders = reviewIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM review_tag WHERE review_id IN (${placeholders})`, reviewIds);
      await conn.query(`DELETE FROM review WHERE id IN (${placeholders})`, reviewIds);
    }
    if (orderIds.length) {
      const placeholders = orderIds.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM credit_log WHERE ref_type = 'order' AND ref_id IN (${placeholders})`,
        orderIds
      );
    }
    if (reportIds.length) {
      const placeholders = reportIds.map(() => '?').join(',');
      await conn.query(
        `DELETE FROM credit_log WHERE ref_type = 'report' AND ref_id IN (${placeholders})`,
        reportIds
      );
    }
    if (itemIds.length) {
      const placeholders = itemIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM report WHERE target_type = 'item' AND target_id IN (${placeholders})`, itemIds);
      await conn.query(`DELETE FROM favorite WHERE item_id IN (${placeholders})`, itemIds);
      await conn.query(`DELETE FROM item_tag WHERE item_id IN (${placeholders})`, itemIds);
      await conn.query(`DELETE FROM trade_order WHERE item_id IN (${placeholders})`, itemIds);
      await conn.query(`DELETE FROM item WHERE id IN (${placeholders})`, itemIds);
    }

    await conn.query(
      `UPDATE user u
          SET completed_orders = (
            SELECT COUNT(*) FROM trade_order o
             WHERE o.status = 'completed' AND (o.buyer_id = u.id OR o.seller_id = u.id)
          )`
    );
    await conn.query(
      `UPDATE user u
          SET credit_score = LEAST(120, GREATEST(0, 100 + COALESCE((
            SELECT SUM(c.delta) FROM credit_log c WHERE c.user_id = u.id
          ), 0)))`
    );
    const [students] = await conn.query(`SELECT id FROM user WHERE role = 'student'`);
    for (const student of students) await recalcRating(conn, student.id);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  }
  await cleanupImages();
}

async function printSummary() {
  const results = {};
  for (const table of ['item', 'trade_order', 'review', 'report', 'user', 'credit_log']) {
    const [[row]] = await conn.query(`SELECT COUNT(*) AS total FROM \`${table}\``);
    results[table] = Number(row.total);
  }
  const [itemStatus] = await conn.query(`SELECT status, COUNT(*) AS total FROM item GROUP BY status ORDER BY status`);
  const [orderStatus] = await conn.query(`SELECT status, COUNT(*) AS total FROM trade_order GROUP BY status ORDER BY status`);
  console.log('\n当前数据库：', results);
  console.log('商品状态：', itemStatus.map((row) => `${row.status}=${row.total}`).join('，'));
  console.log('订单状态：', orderStatus.map((row) => `${row.status}=${row.total}`).join('，'));

  const demo = await conn.query('SELECT id FROM user WHERE student_no = ?', ['20261201001']);
  const demoId = demo[0][0]?.id;
  if (demoId) {
    const [mine] = await conn.query(
      `SELECT status, COUNT(*) AS total FROM item WHERE seller_id = ? AND deleted_at IS NULL GROUP BY status ORDER BY status`,
      [demoId]
    );
    const [[orders]] = await conn.query(
      `SELECT COUNT(*) AS total FROM trade_order WHERE buyer_id = ? OR seller_id = ?`,
      [demoId, demoId]
    );
    console.log(`演示账号张三：我的发布 ${mine.map((row) => `${row.status}=${row.total}`).join('，') || '无'}；我的订单 ${orders.total} 笔`);
  }
  console.log(`\n生成时间：${formatNow()}`);
}

async function main() {
  const [[existing]] = await conn.query(`SELECT COUNT(*) AS total FROM item WHERE title LIKE ?`, [`${MARK}%`]);
  const batchTotal = Number(existing.total);

  if (batchTotal && !RESET) {
    console.log(`已存在 ${batchTotal} 条${MARK}商品。需要重建请执行：npm --prefix server run seed:demo100 -- --reset`);
    await printSummary();
    return;
  }

  if (RESET) {
    console.log(`清理旧批次（${batchTotal} 件商品）…`);
    await cleanupBatch();
  }

  console.log('准备演示学生账号…');
  await ensureUsers();
  const context = await loadContext();
  context.demoBuyerCount = 0;

  const specs = buildItemSpecs(context);
  writeItemImages(specs);

  await conn.beginTransaction();
  try {
    console.log('写入 100 件商品…');
    await insertItems(specs);
    console.log('写入订单…');
    const orders = await createOrders(specs, context);
    console.log('写入评价…');
    await createReviews(orders, context);
    console.log('写入举报…');
    await createReports(specs, context);
    for (const student of context.students) await recalcRating(conn, student.id);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    await cleanupImages();
    throw error;
  }

  console.log('\n100 件批量演示数据生成完成。');
  await printSummary();
}

try {
  await main();
} catch (error) {
  console.error('生成失败：', error);
  process.exitCode = 1;
} finally {
  await conn.end();
}
