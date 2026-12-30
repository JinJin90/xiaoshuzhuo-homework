import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const planPath = path.join(repositoryRoot, 'docs', 'TECHNICAL_DESIGN.md');
const productPath = path.join(repositoryRoot, 'PRODUCT_DESIGN.md');

test('技术方案位于 docs 目录并关联产品设计文档', async () => {
  const content = await readFile(planPath, 'utf8');

  assert.match(content, /\[产品设计文档\]\(\.\.\/PRODUCT_DESIGN\.md\)/);
  await access(path.join(repositoryRoot, 'PRODUCT_DESIGN.md'));
});

test('技术方案保持当前确认的 MVP 技术边界', async () => {
  const content = await readFile(planPath, 'utf8');

  assert.match(content, /Web \+ PWA/);
  assert.match(content, /React \+ TypeScript/);
  assert.match(content, /IndexedDB \+ Dexie/);
  assert.match(content, /设备之间不自动同步/);
  assert.match(content, /不建设后端服务/);
  assert.match(content, /\*\*Electron\*\*：无法覆盖手机和平板/);
});

test('技术方案覆盖数据、离线和交付验证方案', async () => {
  const content = await readFile(planPath, 'utf8');

  for (const requiredTopic of [
    '## 4. 数据模型',
    '## 6. 本地存储与 PWA',
    '## 7. 多端与交互适配',
    '## 8. 测试与验收策略',
    '## 9. 部署方案',
  ]) {
    assert.ok(
      content.includes(requiredTopic),
      `缺少必要章节：${requiredTopic}`,
    );
  }
});

test('产品与技术方案包含本地截图识别能力并保持隐私边界', async () => {
  const [productContent, planContent] = await Promise.all([
    readFile(productPath, 'utf8'),
    readFile(planPath, 'utf8'),
  ]);

  assert.match(productContent, /### 5\.6 作业截图识别/);
  assert.match(productContent, /图片只在本机内存中临时处理，不上传/);
  assert.match(planContent, /Tesseract\.js \+ 本地 `chi_sim` \/ `eng` 语言包/);
  assert.match(planContent, /### 5\.4 作业截图识别/);
  assert.match(planContent, /原图只在当前页面内存中处理，不上传到远端/);
  assert.match(planContent, /截图本身不进入缓存/);
});

test('产品与技术方案覆盖多任务、优先级、排序和订正返修', async () => {
  const [productContent, planContent] = await Promise.all([
    readFile(productPath, 'utf8'),
    readFile(planPath, 'utf8'),
  ]);

  assert.match(productContent, /优先级提供“优先、普通、稍后”/);
  assert.match(productContent, /左右收起和展开/);
  assert.match(productContent, /作业卡片支持上下拖动排序/);
  assert.match(productContent, /标记待订正/);
  assert.match(planContent, /revisionCount: number/);
  assert.match(planContent, /\[dateKey\+position\]/);
  assert.match(planContent, /Dexie 当前 schema 版本为 v2/);
});
