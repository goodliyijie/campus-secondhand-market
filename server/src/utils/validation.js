/** 校验工具：返回字段级错误，供前端逐项标红（文档 3.1.6） */

const STUDENT_NO_RE = /^\d{10,12}$/;
const PASSWORD_RE = /^[\x21-\x7e]{8,20}$/; // 8–20 位可见 ASCII
const HAS_LETTER_RE = /[A-Za-z]/;
const HAS_DIGIT_RE = /\d/;
const NAME_RE = /^[\u4e00-\u9fa5A-Za-z·\s]{2,30}$/;

export function validateStudentNo(value) {
  if (typeof value !== 'string' || !STUDENT_NO_RE.test(value.trim())) {
    return '学号需为 10–12 位数字';
  }
  return null;
}

export function validateLoginPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 20) {
    return '密码需为 8–20 位';
  }
  if (!PASSWORD_RE.test(value)) {
    return '密码只能包含可见字符（不含空格）';
  }
  return null;
}

/** 注册 / 改密使用：8–20 位且同时包含字母与数字（文档 4.2.3） */
export function validateStrongPassword(value) {
  const basic = validateLoginPassword(value);
  if (basic) return basic;
  if (!HAS_LETTER_RE.test(value) || !HAS_DIGIT_RE.test(value)) {
    return '密码需同时包含字母与数字';
  }
  return null;
}

export function validateRealName(value) {
  if (typeof value !== 'string' || !NAME_RE.test(value.trim())) {
    return '真实姓名需为 2–30 位中文或字母，且与学籍一致';
  }
  return null;
}

export function validateNickname(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 30) {
    return '昵称不超过 30 个字符';
  }
  return null;
}

export function validateBuilding(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > 30) {
    return '楼栋不超过 30 个字符';
  }
  return null;
}

/** 学号前四位推导入学年份（schema.sql user.enrollment_year 注释） */
export function enrollmentYearFromStudentNo(studentNo) {
  const year = Number(studentNo.slice(0, 4));
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null;
}
