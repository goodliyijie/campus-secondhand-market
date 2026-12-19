// [AI-GENERATED] 演示图片目录切换到 server/uploads 由 AI 生成。
/**
 * 演示数据：4 条已上架商品 + 本地占位图
 * 用法：node scripts/seed-demo.js
 * 幂等：每次先删除标题带「【演示】」前缀的旧数据再插入
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: true
});

const MARK = '【演示】';

// ---------- 1. 生成占位图（SVG，无需图片库） ----------
// [AI-GENERATED] 演示图片改存到后端上传目录
const uploadDir = path.resolve(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const images = [
  { file: 'demo-book.svg', label: '高等数学 教材', from: '#1f6f5c', to: '#3f9c82' },
  { file: 'demo-lamp.svg', label: '护眼台灯', from: '#d99a2b', to: '#e8be6a' },
  { file: 'demo-desk.svg', label: '折叠书桌', from: '#55645e', to: '#8a9a93' },
  { file: 'demo-hanger.svg', label: '衣架 10 个', from: '#c0473b', to: '#d97b70' }
];

function svg({ label, from, to }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="600" height="450" fill="url(#g)"/>
  <circle cx="500" cy="90" r="120" fill="#ffffff" opacity="0.10"/>
  <circle cx="90" cy="380" r="90" fill="#ffffff" opacity="0.08"/>
  <text x="300" y="238" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="34"
        fill="#ffffff" text-anchor="middle" font-weight="600">${label}</text>
  <text x="300" y="282" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="16"
        fill="#ffffff" opacity="0.75" text-anchor="middle">楼里清 · 演示图片</text>
</svg>
`;
}

for (const image of images) {
  fs.writeFileSync(path.join(uploadDir, image.file), svg(image), 'utf8');
}
console.log(`占位图已生成：${images.length} 张 → ${uploadDir}`);

// ---------- 2. 准备账号与字典 ----------
const [[seller]] = await conn.query('SELECT id FROM user WHERE student_no = ?', ['20261201001']);
if (!seller) {
  console.error('缺少演示卖家账号 20261201001，请先运行 init-db.js');
  process.exit(1);
}
const [[admin]] = await conn.query('SELECT id FROM user WHERE student_no = ?', ['20261209998']);
const auditorId = admin?.id || seller.id;

const [categories] = await conn.query(
  `SELECT id, name, parent_id FROM category WHERE status = 'active' ORDER BY parent_id IS NULL DESC, id`
);
const leaves = categories.filter((c) => c.parent_id);
if (!leaves.length) {
  console.error('缺少二级分类，请先运行 init-db.js');
  process.exit(1);
}

/** 先按二级分类名精确匹配；找不到则用同名一级下的第一个子类，最后兜底 */
const pickCategory = (keyword) => {
  const exact = categories.find((c) => c.name === keyword);
  if (exact) return exact.id;
  const top = categories.find((c) => !c.parent_id && c.name.includes(keyword));
  const child = top && categories.find((c) => c.parent_id === top.id);
  return (child || top || leaves[0]).id;
};

// ---------- 3. 清理旧演示数据 ----------
const [oldItems] = await conn.query(`SELECT id FROM item WHERE title LIKE ?`, [`${MARK}%`]);
if (oldItems.length) {
  let removed = 0;
  let kept = 0;
  for (const row of oldItems) {
    // 已被订单引用的演示商品保留（例如已售出的样本），只清理没成交的
    const [[ref]] = await conn.query('SELECT id FROM trade_order WHERE item_id = ? LIMIT 1', [row.id]);
    if (ref) {
      kept += 1;
      continue;
    }
    await conn.query('DELETE FROM item_tag WHERE item_id = ?', [row.id]);
    await conn.query('DELETE FROM item WHERE id = ?', [row.id]);
    removed += 1;
  }
  console.log(`旧演示商品：清理 ${removed} 条，保留成交过的 ${kept} 条`);
}

// ---------- 4. 插入演示商品 ----------
const items = [
  {
    title: `${MARK}高等数学 第七版 上下册（含笔记）`,
    categoryId: pickCategory('公共课教材'),
    price: 25,
    originalPrice: 89,
    condition: 'like_new',
    image: '/uploads/demo-book.svg',
    building: '东区6号楼',
    deliveryMode: 'pickup,meet',
    meetSlots: 'weekend_day,weekend_pm',
    isBulky: 0,
    saleType: 'normal',
    hoursAgo: 2,
    description:
      '大一用过的教材，同济第七版上下册，书内有少量铅笔笔记，可擦除。期末复习够用，介意勿拍。\n东区6号楼自提，周末也可以约在图书馆门口当面交易。'
  },
  {
    title: `${MARK}护眼台灯 三档调光 USB 供电`,
    categoryId: pickCategory('小家电'),
    price: 45,
    originalPrice: 129,
    condition: 'good',
    image: '/uploads/demo-lamp.svg',
    building: '西区3号楼',
    deliveryMode: 'pickup',
    meetSlots: null,
    isBulky: 0,
    saleType: 'normal',
    hoursAgo: 8,
    description:
      '用了两个学期，三档亮度都能用，USB 供电不需要专用电源。灯管有点使用痕迹，不影响照明。\n放到西区3号楼下的自提点，拍下后 24 小时内投递。'
  },
  {
    title: `${MARK}折叠书桌 80×50 可调速（大件）`,
    categoryId: pickCategory('收纳整理'),
    price: 80,
    originalPrice: 199,
    condition: 'good',
    image: '/uploads/demo-desk.svg',
    building: '南区1号楼',
    deliveryMode: 'meet',
    meetSlots: 'weekend_day',
    isBulky: 1,
    saleType: 'normal',
    hoursAgo: 20,
    description:
      '宿舍用的折叠桌，桌面 80×50，高度可调，收起来不占地方。搬宿舍带不走，低价出。\n大件无法自提，需要周末白天在南区1号楼楼下当面取，我可以帮忙搬到楼下。'
  },
  {
    title: `${MARK}衣架 10 个 免费送`,
    categoryId: pickCategory('收纳整理'),
    price: 0,
    originalPrice: 15,
    condition: 'fair',
    image: '/uploads/demo-hanger.svg',
    building: '东区6号楼',
    deliveryMode: 'pickup',
    meetSlots: null,
    isBulky: 0,
    saleType: 'giveaway',
    hoursAgo: 30,
    description: '搬宿舍多出来的衣架，10 个一起送，能用就行。东区6号楼自提点自取，先到先得。'
  }
];

const tagRows = await conn.query(`SELECT id, name FROM tag WHERE scope = 'item' AND status = 'active' LIMIT 6`);
const tagList = tagRows[0];

for (const item of items) {
  const [result] = await conn.query(
    `INSERT INTO item
       (seller_id, category_id, title, description, price, original_price, condition_level, images,
        building, delivery_mode, meet_slots, is_bulky, sale_type, status, audited_by, audited_at,
        view_count, favorite_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'on_sale', ?, NOW(), ?, ?, DATE_SUB(NOW(), INTERVAL ? HOUR))`,
    [
      seller.id,
      item.categoryId,
      item.title,
      item.description,
      item.price,
      item.originalPrice,
      item.condition,
      JSON.stringify([item.image]),
      item.building,
      item.deliveryMode,
      item.meetSlots,
      item.isBulky,
      item.saleType,
      auditorId,
      Math.floor(Math.random() * 60) + 10,
      Math.floor(Math.random() * 6),
      item.hoursAgo
    ]
  );

  // 给前两条挂标签
  if (tagList.length && item.price > 0) {
    const tagId = tagList[Math.floor(Math.random() * tagList.length)].id;
    await conn.query('INSERT IGNORE INTO item_tag (item_id, tag_id) VALUES (?, ?)', [result.insertId, tagId]);
  }
  console.log(`插入：${item.title}（¥${item.price}）`);
}

const [[count]] = await conn.query(`SELECT COUNT(*) AS total FROM item WHERE status = 'on_sale'`);
console.log(`\n完成。当前在售商品：${count.total} 件`);
await conn.end();
