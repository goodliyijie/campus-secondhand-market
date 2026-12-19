// [AI-GENERATED] 全新库自动建表、审核员演示账号创建和初始化日志由 AI 生成。
/**
 * 一键初始化数据库
 *   npm run init-db -- --reset   重建全部表（会丢数据，仅开发环境用）
 *   npm run init-db              全新库自动建表；已有库保留数据，只补字典和管理员
 *
 * 依次执行 schema.sql / seed.sql / admin_account.sql，再用 bcrypt 生成演示学生与审核员。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { config } from '../src/config/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const RESET = process.argv.includes('--reset');

const DEMO_STUDENTS = [
  {
    studentNo: '20261201001',
    realName: '张三',
    college: '信息学院',
    className: '软件一班',
    building: '东区 6 号楼',
    password: 'student@123'
  }
];

const DEMO_AUDITOR = {
  studentNo: '20261209999',
  realName: '测试审核员',
  password: 'auditor@12345'
};

/** 注册演示用的名单（学生账号本身不预建，便于验证注册闸门） */
const DEMO_ROSTER = [
  ...DEMO_STUDENTS,
  { studentNo: '20261201002', realName: '李四', college: '信息学院', className: '软件一班' },
  { studentNo: '20261201003', realName: '王五', college: '机电学院', className: '机电二班' }
];

async function runSqlFile(conn, file) {
  const sql = await fs.readFile(path.join(ROOT, file), 'utf8');
  await conn.query(sql);
  console.log(`  ✓ ${file}`);
}

async function main() {
  console.log(`连接 MySQL ${config.db.host}:${config.db.port} …`);
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
    charset: 'utf8mb4'
  });

  try {
    if (RESET) {
      console.log('重建表结构（--reset）');
      await runSqlFile(conn, 'schema.sql');
      await runSqlFile(conn, 'seed.sql');
    } else {
      console.log('未加 --reset：保留已有数据，补齐缺失的表结构和字典');
      await conn.query(
        'CREATE DATABASE IF NOT EXISTS `loulqing` DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci'
      );
      await conn.query('USE `loulqing`');
      // [AI-GENERATED] 全新数据库自动建表
      const [tables] = await conn.query("SHOW TABLES LIKE 'user'");
      if (!tables.length) {
        console.log('未检测到表结构，自动执行 schema.sql');
        await runSqlFile(conn, 'schema.sql');
      } else {
        console.log('检测到已有表结构，跳过 schema.sql');
      }
      await runSqlFile(conn, 'seed.sql');
    }

    await runSqlFile(conn, 'admin_account.sql');

    console.log('写入演示名单、演示学生与审核员');
    for (const row of DEMO_ROSTER) {
      await conn.query(
        `INSERT IGNORE INTO student_roster
           (student_no, real_name, college, class_name, enrollment_year, batch_no)
         VALUES (?, ?, ?, ?, ?, 'demo')`,
        [
          row.studentNo,
          row.realName,
          row.college,
          row.className,
          Number(row.studentNo.slice(0, 4))
        ]
      );
    }

    for (const student of DEMO_STUDENTS) {
      const hash = await bcrypt.hash(student.password, 10);
      await conn.query(
        `INSERT INTO user
           (student_no, password_hash, must_change_password, real_name, college, class_name,
            enrollment_year, building, nickname, role, status, credit_score)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, 'student', 'active', 100)
         ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
        [
          student.studentNo,
          hash,
          student.realName,
          student.college,
          student.className,
          Number(student.studentNo.slice(0, 4)),
          student.building,
          student.realName
        ]
      );
    }

    // [AI-GENERATED] 自动创建审核员演示账号
    const auditorHash = await bcrypt.hash(DEMO_AUDITOR.password, 10);
    await conn.query(
      `INSERT INTO user
         (student_no, password_hash, must_change_password, real_name, nickname, role, status, credit_score)
       VALUES (?, ?, 0, ?, ?, 'auditor', 'active', 100)
       ON DUPLICATE KEY UPDATE
         password_hash = VALUES(password_hash), real_name = VALUES(real_name),
         nickname = VALUES(nickname), role = 'auditor', status = 'active',
         must_change_password = 0`,
      [DEMO_AUDITOR.studentNo, auditorHash, DEMO_AUDITOR.realName, DEMO_AUDITOR.realName]
    );

    const [users] = await conn.query(
      'SELECT student_no, real_name, role, status, must_change_password FROM user ORDER BY id'
    );
    console.log('\n当前账号：');
    for (const u of users) {
      console.log(
        `  ${u.student_no}  ${u.real_name}  ${u.role}  ${u.status}  must_change_password=${u.must_change_password}`
      );
    }
    console.log('\n管理员 20261201041 / admin@12345（首次登录强制改密）');
    console.log('审核员 20261209999 / auditor@12345');
    console.log('演示学生 20261201001 / student@123');
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error('初始化失败：', error.message);
  process.exit(1);
});
