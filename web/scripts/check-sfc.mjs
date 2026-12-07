/**
 * SFC 深度检查：语法解析 + script 编译 + template 编译
 * 不依赖 vite/esbuild，用 @vue/compiler-sfc 直接编译，能发现模板表达式错误
 * 用法：node scripts/check-sfc.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';

const dir = path.resolve('src');
const files = [];

function walk(current) {
  for (const name of fs.readdirSync(current)) {
    const full = path.join(current, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full);
    else if (full.endsWith('.vue')) files.push(full);
  }
}

walk(dir);
let bad = 0;

for (const file of files) {
  const rel = path.relative(dir, file);
  const source = fs.readFileSync(file, 'utf8');
  const problems = [];

  const { descriptor, errors } = parse(source, { filename: file });
  for (const error of errors) problems.push(`语法：${error.message}`);

  let bindingMetadata;
  if (descriptor.scriptSetup || descriptor.script) {
    try {
      const compiled = compileScript(descriptor, { id: rel });
      bindingMetadata = compiled.bindings;
    } catch (error) {
      problems.push(`script：${error.message}`);
    }
  }

  if (descriptor.template) {
    try {
      const result = compileTemplate({
        source: descriptor.template.content,
        filename: file,
        id: rel,
        compilerOptions: { bindingMetadata }
      });
      for (const error of result.errors || []) {
        problems.push(`template：${typeof error === 'string' ? error : error.message}`);
      }
    } catch (error) {
      problems.push(`template：${error.message}`);
    }
  }

  if (problems.length) {
    bad += 1;
    console.log(`✖ ${rel}`);
    for (const problem of problems) console.log(`    ${problem}`);
  } else {
    console.log(`✔ ${rel}`);
  }
}

console.log(`\n共 ${files.length} 个 SFC，失败 ${bad} 个`);
process.exit(bad ? 1 : 0);
