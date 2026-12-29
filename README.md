# 小书桌 · 小学生作业打卡器

面向小学生家庭的本地作业清单与打卡工具。家长在同一台设备上录入当天的作业，孩子逐项完成并打卡，历史记录按日期自动归档。

本项目按照 [产品设计文档](./PRODUCT_DESIGN.md) 与 [技术方案](./docs/TECHNICAL_DESIGN.md) 实现，采用 React、TypeScript、Vite、Dexie 与 PWA。

## 已实现功能

- 今日作业：按“语文、数学、英语、其他”四个科目添加作业，支持修改与删除。
- 截图识别：在作业内容旁选择 PNG、JPG、WebP 或 BMP 截图，在本机识别中英文文字并自动填入；已有内容时安全追加，识别失败可重试。
- 作业打卡：一次点击完成或撤销，自动记录并在本地转换为完成时间。
- 今日进度：实时显示完成数量、作业总数、百分比和进度条，区分空状态、进行中与全部完成。
- 历史记录：按日期倒序展示每天完成情况，可进入单日详情查看每项作业和完成时间。
- 本地持久化：作业与打卡状态保存在当前浏览器的 IndexedDB 中，刷新或重新打开后仍然保留。
- 错误恢复：读取或写入失败时显示明确错误，保留未提交内容并提供重试入口。
- PWA 与离线：首次加载后可离线打开、添加作业与打卡；Service Worker 只缓存静态应用壳。
- 多视口适配：针对手机、平板和桌面布局进行适配，主要操作区域不小于 44 × 44 CSS 像素。

## 本地运行

```bash
npm install
npm run dev
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

## 测试与检查

```bash
# 代码检查、类型检查、单元/组件/文档测试、生产构建与 PWA 产物检查
npm run verify

# 在手机、平板和桌面视口下运行 Playwright 端到端测试
npm run test:e2e

# 上述全部检查
npm run verify:all
```

测试覆盖以下内容：

- `tests/unit`：本地日期、表单校验、进度规则、打卡状态、哈希路由、Repository 事务、重新连接、schema 升级与历史排序。
- `tests/unit` 还覆盖 OCR 文本清理和科目识别。
- `tests/components`：今日作业增删改、完成与撤销、空状态、全部完成反馈、截图识别进度/追加/重试、读取/写入失败重试和历史详情。
- `tests/e2e`：390 × 844、768 × 1024、1440 × 900 三种视口下的完整流程、刷新持久化、离线使用、历史回顾和断网本地 OCR。
- `scripts/check-pwa.mjs`：校验构建产物中的 manifest、图标、Service Worker、应用脚本及 OCR 离线资源预缓存。

## 数据与部署

- 数据只保存在当前浏览器的 IndexedDB 数据库 `homework-checkin` 中，不上传、不跨设备同步。
- 作业截图只在本机内存中临时处理，不上传，不写入作业数据库或 Cache Storage。
- 截图识别使用本地托管的 Tesseract.js、WASM 内核和中英文语言包；`npm run dev` / `npm run build` 会自动从依赖复制离线 OCR 资源。
- 清理当前站点的浏览器数据会同时删除作业记录；更换域名也会看到一份新的本地数据。
- `dist/` 是可部署的纯静态产物，可发布到任意支持 HTTPS 的静态托管服务。
- 部署时保持域名稳定，并把环境变量与业务数据库保持为空；PWA 安装和离线能力需要 HTTPS（本机 `localhost` 除外）。

## 目录结构

```text
src/
  app/          应用入口、日期路由与今日日期订阅
  components/   通用进度条、对话框、错误提示和图标
  data/         Dexie 数据库、TaskRepository 与实时查询 hook
  domain/       Task 模型、校验、进度、历史分组与日期服务
  services/     本地截图 OCR、图片预处理与错误处理
  features/
    today/      今日作业录入、修改、打卡与进度
    history/    历史日期列表与单日详情
  styles/       全局 CSS 变量与响应式基础样式
public/         PWA 图标与 favicon
scripts/        图标生成与 PWA 构建产物检查
tests/          单元、组件、端到端测试与测试辅助工具
```

