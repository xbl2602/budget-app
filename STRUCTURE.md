# 记账软件 · 项目结构地图

> 本文件供开发者 / AI Agent 快速理解代码库结构。编辑源文件在 `src/`，编辑后运行 `bash build.sh` 生成可部署的 `index.html`。

> **⚠️ 修改前必读：** 本项目的全部代码由 AI Agent 生成。在开始任何修改之前，请先阅读 [`docs/ai/README.md`](./docs/ai/README.md) 了解 AI 编程规范和开发工作流。

---

## 构建说明

```bash
bash build.sh   # 将 src/ 下所有文件拼合为根目录的 index.html
```

- **源文件**: `src/index.html`（HTML 骨架，含 `<!--build:css-->` / `<!--build:js-->` 标记）
- **构建产物**: `index.html`（可直接在浏览器打开，用于 GitHub Pages 部署）
- **CSS 源文件**: `src/css/*.css`（按编号顺序拼接）
- **JS 源文件**: `src/js/*.js`（按编号顺序拼接，每个文件包裹在 IIFE 中，显式 window.* 导出）

---

## 目录结构

```
├── build.sh                    # 构建脚本
├── index.html                  # 构建产物（不手动编辑）
├── src/
│   ├── index.html              # HTML 骨架
│   ├── css/                    # 16 个 CSS 文件
│   └── js/                     # 30 个 JS 文件
├── supabase/migrations/        # 云端同步的服务器定义（私有 schema + RLS + 5 个 RPC）
├── tests/                      # jsdom 测试套件（见「测试」章节）
├── features/                   # 功能文档（v2.0.0 时期快照，仅供参考，勿当现状）
│   └── budget-app-feature-catalog.md  # 见文件顶部的时效性说明
├── logs/                       # 开发日志
├── technical/                  # 技术日志
└── user/                       # 用户变更日志
```

---

## CSS 文件（`src/css/`）

| 文件 | 内容 | 关键类/选择器 |
|------|------|--------------|
| `01-base.css` | CSS 变量、暗色模式、reset、滚动条、工具类 | `:root`, `[data-theme="dark"]`, `.flex`, `.grid-*`, `.text-*` |
| `02-layout.css` | 布局 | `#app`, `.sidebar`, `.main-content`, `.top-header`, `.bottom-nav`, `.page-section` |
| `03-components.css` | 通用组件（含记账页日期栏 `.add-date-row` / `.add-date-step` / `.add-date-offday`） | `.card`, `.btn`, `.input-field`, `.modal-overlay`, `.toast`, `.badge`, `.empty-state` |
| `04-animations.css` | 所有动画 | `@keyframes shake`, `slideInLeft`, `pageEnter`, `modalScale`, `toastSlide` 等 |
| `05-records.css` | 流水记录 | `.record-card`, `.compact-*`, `.view-toggle-btn` |
| `06-categories.css` | 分类手风琴 + 分类页手机布局（≤600px 每行拆成两行：名称在上、预算/操作在下，限定 `#page-categories` 以免影响共用 `.cat-header` 的选分类弹窗） | `.cat-item`, `.cat-header`, `.cat-arrow`, `.cat-budget`, `.cat-breadcrumb` |
| `07-heatmap.css` | 日历热力图 | `.heatmap-grid`, `.heatmap-day`, `.heatmap-legend` |
| `08-budget.css` | 预算进度切换 | `.budget-view-toggle`, `.bvt-slider`, `.budget-bar-fill` |
| `09-whatif.css` | 假设分析 | `.whatif-*`, `.savings-bar-*`, `.whatif-compare-*` |
| `10-bills.css` | 月账单中心 | `.bills-*`, `.picker-bill-item`, `.bill-toggle`, `.percent-base-group` |
| `11-print.css` | 打印样式 | `@media print` |
| `12-responsive.css` | 响应式 + 图表弹窗 | `@media (min-width: 1024px)`, `.chart-expand-*`, `.settings-nav-card` |
| `13-guides.css` | 页面引导 | `.guide-btn`, `.guide-section`, `.guide-feature-grid`, `.guide-tip`, `.guide-mode-toggle` |
| `14-split.css` | 分摊收款 | `.split-form`, `.split-person-row`, `.split-contact-card`, `.split-paid-toggle`, `.split-partial-chip`, `.split-pay-list`, `.split-pay-row` |
| `15-plans.css` | 大额分期计划 | `.plan-card`, `.plan-mode-btn`, `.plan-emoji-grid`, `.plan-month-picker`, `.plan-month-quick`, `.plan-span` |
| `16-cloudsync.css` | 云端同步（状态胶囊 / 设置卡片 / 恢复码 / 历史 / 冲突） | `.cloud-pill(-ok/-busy/-warn/-bad)`, `.cloud-status(-*)`, `.cloud-dot`, `.cloud-code`, `.cloud-points`, `.cloud-error`, `.cloud-summary`, `.cloud-history-row`, `.cloud-conflicts`, `.cloud-conflict-row`（只用主题变量，深浅色自动适配） |
| `17-changelog.css` | 版本公告弹窗 | `.cl-title`, `.cl-meta`, `.cl-banner`, `.cl-body`, `.cl-arrow`, `.cl-content`, `.cl-item`, `.cl-counter`, `.cl-foot` |

---

## JS 文件（`src/js/`）

### 加载顺序 = 编号顺序（IIFE 内局部作用域，通过 window.* 跨文件访问，必须按此顺序）

> 每个文件包裹在 IIFE 中（详见"全局共享状态"）。函数/变量默认是 IIFE 局部，需要被 HTML `onclick` 或其他文件引用的符号通过 `window.*` 显式导出。所有文件通过构建脚本拼接到同一个 `<script>` 中。

---

### 1. `01-constants.js` — 常量和工具函数

| 符号 | 类型 | 说明 |
|------|------|------|
| `COLORS` | `const Array` | 14 种预设颜色 |
| `escHtml(str)` | `function` | HTML 转义（防 XSS） |
| `localDateKey(d?)` / `recordDayKey(r)` / `inDayRange(r, start, end)` / `parseLocalDay(s, endOfDay)` | `function` | **日期一律按本地日历，不按 UTC。** `toISOString().slice(0,10)` 在马来西亚（UTC+8）每天 00:00–08:00 是**昨天**，在美洲晚上是**明天**；`new Date('2026-10-28')` 是 UTC 零点（=马来西亚 08:00），拿它当"到 10-28 为止"会丢掉当天 08:00 以后的全部记录。`localDateKey` 取本地年月日；`recordDayKey` 取记录属于哪天（`date` 已是本地串直接截，兜底的 `createdAt` 是 UTC 要转换）；`inDayRange` 按**日期键字符串**比较一条记录在不在 [起, 止] 内（与时区无关，连只有"年-月-日"没有钟点的记录也对）；`parseLocalDay` 把 `YYYY-MM-DD` 变成当天本地第一 / 最后一毫秒（给还在比时间戳的分摊账单用）。**新代码不要再写 `toISOString().slice(0,10)` / `substr(0,10)` / `new Date('YYYY-MM-DD')`**。回归网：`tests/batch2-dates-test.js` |
| `jsArg(v)` | `function` | **内联事件处理器里的参数一律用它**：`onclick="fn(${jsArg(x)})"`（不要再自己加引号）。只用 `escHtml` 不够——浏览器会把 `&#39;` 还原成 `'` 再执行，`Mom's` 会让按钮报语法错误，`a');evil();//` 会直接执行。它输出 `escHtml(JSON.stringify(x))`。回归网：`tests/batch1-fixes-test.js` 对每个页面扫描所有 `onclick`，逐个 `new Function()` 校验语法 |
| `DEFAULT_CATEGORIES` | `const Array` | 8 个根分类 + 子分类（默认数据） |
| `uuid()` | `function` | 生成唯一 ID |
| `getMonthKey(dateStr)` | `function` | 从日期提取 `YYYY-MM` |
| `getStatsRange()` | `function` | 获取统计范围模式（'month'/'rolling30'） |
| `getPeriodDateRange()` | `function` | 获取当前统计范围：`start`/`end`（**整天**：起点当天 00:00、终点当天 23:59:59.999）、`startKey`/`endKey`（同两天的 `YYYY-MM-DD`）、天数、标签。近 30 天 = 今天往前 30 个整天，`daysPassed` 恒为 30。**按日期键（`inDayRange`）匹配记录，不要再拿时间戳和"此刻"比**——旧窗口是"29 天前的此刻 → 此刻"，第一天更早的、今天更晚的记录被丢。回归网：`tests/rolling30-test.js` |

---

### 2. `02-datastore.js` — 数据层（核心）

| 符号 | 说明 |
|------|------|
| `const DataStore` | 单例对象，封装所有 `localStorage` 操作 |

**DataStore 方法分类：**

**初始化/持久化：**
| 方法 | 说明 |
|------|------|
| `_defaults()` | 返回默认数据结构 |
| `init()` | 从 localStorage 读取，迁移缺失字段 |
| `save()` | 写入 localStorage；成功后在 try/catch 里通知 `CloudSync.notify()`（同步防抖触发；同步出任何错都不影响记账） |

**记录 CRUD：**
| 方法 | 说明 |
|------|------|
| `getRecords()` / `getRecord(id)` | 获取全部/单条 |
| `addRecord(record)` | 添加（前置，自动生成 id/createdAt） |
| `updateRecord(id, updates)` | 更新（自动设 updatedAt） |
| `deleteRecord(id)` | 永久删除（处理 pendingDelete） |
| `softDeleteRecord(id)` | 软删除（5 秒撤销窗口） |
| `undoDelete(id?)` | 撤销软删除。缓冲区只有一个槽；传 `id` 时只撤销**那一条**，已被后一次删除顶掉的返回 `false`（界面上较早的提示会被摘掉撤销按钮）。不传 `id` 保持旧行为 |
| `_finalizeDelete(id)` | 确认永久删除 |
| `getPendingDelete()` | 获取待删除记录 |

**分类 CRUD：**
| 方法 | 说明 |
|------|------|
| `getCategories()` / `getCategory(id)` | 获取全部/单个 |
| `getRootCategories()` | 获取根分类（排序后） |
| `getChildren(parentId)` | 获取直接子分类 |
| `getDescendantIds(id)` | 获取所有后代 ID（递归，带 `seen` 防环） |
| `_breakCategoryCycles(data)` | 分类的 `parentId` 必须构成森林：成环（含自指）时**只断开环上 id 最小的那条链接**，不删除任何分类，结果与设备无关（两台设备修复结果一致）。由 `_sanitizeEntities`（导入 / 加载 / 合并入口）和 `_merge3` 收尾共同调用。孤儿（父级不存在）**不处理**——部分载荷里父级可能只是不在这一份里 |
| `_keepCorruptCopy(raw)` | 本地账本读不出来时，把原文另存到 `budgetAppDataCorrupt`（只存第一份，不覆盖），`init()` 随后**不再 `save()`**，并设 `window._dataLoadError`，由 `22-init.js` 弹窗告知。PIN 开启时 `_purgePlaintextExtras` 会清掉这份明文 |
| `addCategory(cat)` | 添加（自动分配颜色） |
| `updateCategory(id, updates)` | 更新 |
| `deleteCategory(id, options)` | 删除。有子分类时必须带 `{ moveToParent }` 或 `{ deleteChildren: true }`，否则返回 `false`。`moveToParent` 是**有没有这个键**，值为 `null` 表示被删的是顶层分类、子分类变成顶层（以前判断真假，顶层分类永远走不通） |
| `getNextColor()` | 获取下一个颜色 |

**账单分类 CRUD：**
| 方法 | 说明 |
|------|------|
| `getBillCategories()` / `getBillCategory(id)` | 获取全部/单个 |
| `addBillCategory(cat)` | 添加 |
| `updateBillCategory(id, updates)` | 更新 |
| `deleteBillCategory(id)` | 删除（同时清理 billAmounts） |

**账单金额：**
| 方法 | 说明 |
|------|------|
| `getBillAmounts(month)` | 获取某月账单金额 |
| `setBillAmount(month, billId, amount)` | 设置 |
| `getBillTotal(month)` | 获取账单合计 |

**月收入：**
| 方法 | 说明 |
|------|------|
| `getMonthlyIncome(month)` | 获取月收入 |
| `setMonthlyIncome(month, amount)` | 设置 |

**百分比基准：**
| 方法 | 说明 |
|------|------|
| `getPercentBase()` | `'gross'` 或 `'net'` |
| `setPercentBase(base)` | 设置 |

**最近活跃月份：**
| 方法 | 说明 |
|------|------|
| `getLastActiveMonth()` | 获取 |
| `setLastActiveMonth(month)` | 设置 |

**净可支配：**
| 方法 | 说明 |
|------|------|
| `getNetDisposable(month)` | 月收入 - 账单合计 |

**预算：**
| 方法 | 说明 |
|------|------|
| `getBudgets()` | 全部预算数据 |
| `getBudget(month)` | 获取某月总预算 |
| `setBudget(month, amount)` | 设置 |

**分类预算：**
| 方法 | 说明 |
|------|------|
| `getCategoryBudget(catId, month)` | 获取（返回 `{value, type}`，**`value` 是用户输入的原值**：`type:'percent'` 时是百分数 30，不是 RM30） |
| `getCategoryBudgetAmount(catId, month)` / `budgetToAmount(value, type, month)` | **一切"花了多少 vs 预算"的比较都走这里**：返回 RM 金额。`percent` = 当月收入 × 百分比（与预算进度卡同一个基数），没设收入时换不出金额，返回 0（= 不限）。第二个函数用于还没保存的输入值（子分类预算 ≤ 父分类的校验）。报告页分类表、总览 Top5、统计页分类柱状图、`saveCategoryBudget` 都用它；预算进度卡（`12-budget-progress.js`）有自己等价的换算。回归网：`tests/calc-consistency-test.js` |
| `setCategoryBudget(catId, month, amount, type)` | 设置（支持 `fixed` / `percent`） |
| `getAllCategoryBudgets()` | 全部 |

**储蓄目标：**
| 方法 | 说明 |
|------|------|
| `getSavingsTarget()` | 获取 |
| `setSavingsTarget(target)` | 设置 |

**统计范围：**
| 方法 | 说明 |
|------|------|
| `getStatsRange()` | 获取统计范围模式 |
| `setStatsRange(val)` | 设置统计范围模式 |

**标签 Tags：**
| 方法 | 说明 |
|------|------|
| `getAllTags()` | 获取所有已使用标签 |
| `addTagUsage(tag)` | 记录标签使用 |
| `getRecordsByTag(tag)` | 按标签获取记录 |
| `getTagStats(tag)` | 获取标签统计（笔数/总额） |
| `cleanUnusedTags()` | 清理无用标签 |

**标签颜色：**
| 方法 | 说明 |
|------|------|
| `getTagColor(tagName)` | 获取标签自定义颜色 |
| `setTagColor(tagName, color)` | 设置标签颜色 |
| `resetTagColor(tagName)` | 恢复标签默认颜色 |
| `getAllTagColors()` | 获取所有标签颜色映射 |

**PIN 保护：**
| 方法 | 说明 |
|------|------|
| `isPinProtected()` | 是否已启用PIN |
| `verifyPin(pin)` | 验证PIN码 |
| `setPin(pin, plainData)` | 设置PIN：先加密成功并读回校验，**之后**才一次性写入盐 / 哈希 / 密文并删明文；成功后 `_pinKey` 持有密钥 |
| `changePin(oldPin, newPin)` | 修改PIN：以**内存里的最新账本**为准重新加密（不是解密旧密文） |
| `clearPin(oldPin)` | 清除PIN：以内存里的最新账本写回明文 |
| `unlockData(pin)` | 解锁并载入数据；**已有明文时不用旧密文覆盖它**；解锁后立即 `sealForLock()` 刷新密文 |
| `sealForLock()` | 用 `_pinKey` 重新加密当前账本、写入并**读回校验**（加密期间账本被改则重来，最多 3 次）；返回 true 才允许删明文 |
| `_pinKey` | 不可导出的 AES-GCM `CryptoKey`（不是 PIN 本身）。设 PIN / 解锁后持有，锁定后清空 |
| `_encryptWithKey(key, data)` / `_decryptWithKey(key, hex)` | 用现成密钥加解密；`_encryptData(pin, salt, data)` / `_decryptData(pin, salt)` 先由 PBKDF2 派生密钥，并缓存到 `_pinKey` |
| `lockData()` | 仅清内存 + 明文存储（旧接口，`lockApp()` 不再调用；只有一条测试还在用） |

**数据规范化与合并（所有外部数据入口的必经之路）：**
| 方法 | 说明 |
|------|------|
| `_normalize(data)` | **唯一入口**：补齐缺失键 + 清洗非法条目 + 历史迁移。`init()` / `reload()` / `importJSON('replace')` / 局域网 replace 都走它。契约：只补缺失、只剔非法，绝不改写已有合法值 |
| `_sanitizeEntities(data)` | 只做实体清洗（丢弃畸形 splitBills / purchasePlans、补 `payer`），不补默认键 —— merge 路径专用 |
| `_mergeData(incoming, opts)` | **唯一合并实现**。不传 `opts.base`：并集语义——记录按 id + `updatedAt` 新者胜；id 集合只新增；键值表逐键覆盖（**`billAmounts` 是 月份 → { 账单 → 金额 } 两层，在月份里面再逐项合并**，只带房租的文件不会把本机已设的水电抹掉；两边都设了的同一项仍以导入文件为准）；`allTags` 并集；`colorIndex` 取大（`importJSON('merge')` 与局域网 merge 共用）。传 `{ base }`：**三方合并**（云端同步用），返回 `{ data, conflicts }`；`{ base, dryRun: true }` 只算不写 |
| `_merge3(base, local, remote)` | 三方合并本体。规则见 §28。`base === null` 时退化为并集 |
| `_canonStringify(v, cache)` | 与键序、数组顺序无关的规范化序列化，三方合并用它判断「这一侧有没有改」 |
| `_markBulk(kind)` | 整体替换账本的入口（`clearAll` / `importJSON('replace')` / 局域网 replace）调用它，转给 `CloudSync.markBulk`（同步关闭时无副作用） |

**导出/导入：**
| 方法 | 说明 |
|------|------|
| `exportJSON()` | JSON 字符串；`_data` 为 null（PIN 锁定）时返回 `null` 而非字符串 `"null"` |
| `importJSON(jsonStr, mode)` | 导入（replace / merge）；replace 时先 `_markBulk('import-replace')`。`records` 和 `categories` **必须是数组**（`{}` / `[]` 都是 truthy，以前畸形文件会清空账本）；文件里的记录**全部**被拒时返回 `false` 不动账本；被拒的条数放在 `DataStore.lastImportDropped`，界面据此提示。`_sanitizeEntities` 会把"写成文字的数字"转成数字，金额不是有限数字、或 `date` 与 `createdAt` 都没有的记录丢弃 |
| `exportCSV()` | CSV 字符串（UTF-8 BOM），11 列含子分类与所属计划 |
| `clearAll()` | 重置为默认值；先 `_markBulk('clear')` |
| `getDataHash()` | 指纹码：**全量稳定序列化 + 排除名单**（`_FINGERPRINT_IGNORE`），非白名单。新增字段自动纳入 |
| `_stableStringify(v)` | 键排序 + 带 id 的数组按 id 排序，使指纹与顺序无关 |

**假设分析：**
| 方法 | 说明 |
|------|------|
| `getWhatIfParams()` | 获取 |
| `setWhatIfParams(params)` | 保存 |
| `clearWhatIfParams()` | 清除 |

---

### 3. `03-excel-export.js` — Excel 导出

| 符号 | 说明 |
|------|------|
| `function buildSpreadsheetXml()` | 生成 XML Spreadsheet 2003 文本（7–8 个工作表：消费记录 / 分类统计 / 月度统计 / 预算跟踪 / 储蓄统计 / 分摊账单 / 大额计划 / 收入分类统计，含 SUM/AVERAGE/IF 公式）；测试通过 `window.buildExcelSpreadsheetXml` 读它 |
| `function spreadsheetMLToXlsx(xml)` | 把上面的 SpreadsheetML 转成真正的 .xlsx（OOXML + 无压缩 zip，R1C1 公式转 A1，无第三方库） |
| `function exportToExcel()` | 上两者串起来并触发下载 |

> **公式与缓存值：每个带公式的单元格，重算结果必须等于它旁边写的值**（`tests/xlsx-formula-test.js` 逐个重算）。写法约定：①合计 / 平均**用 `cellNum()`（单元格里实际存的两位小数）算**，比例用 `fmtRatio()`（六位小数，`toFixed(2)` 会把 37.5% 存成 38%）；②页脚公式一律经 `footCell()` 写，**没有数据行时不写公式**（`SUM(R2C2:R1C2)` 会指回自己所在的行，Excel 报循环引用）；③对可能整列都是文字的列（"无预算" / "N/A" / "—"）取平均要先 `IF(COUNT(区间)>0, AVERAGE(区间), "")`，否则 `#DIV/0!`；④分类统计里根分类行之间夹着子分类行，**合计要逐个列出根分类行**（`SUM(R2C2,R6C2,…)`），子分类占比用**绝对行号**指向自己的根分类，不要用 `R[-1]`（"上一行"只对第一个子分类是根）；⑤消费记录页脚是四行（合计 / 平均 / 最高 / 最低），数值都在金额列（D），**只算支出**（`SUMIF` 按类型列）；最高 / 最低用 `SUMPRODUCT(MAX(...))` 免得需要数组公式。
>
> ⚠️ 不能把 SpreadsheetML 文本直接存成 `.xlsx`：Excel 按内容而不是扩展名判断格式，会报 “file format or file extension is not valid”。新增样式要同时改 `XLSX_STYLE_INDEX` 与 `XLSX_STYLES`（`tests/xlsx-export-test.js` X7 会卡住数量不一致）。

> ⚠️ 分摊账单 sheet 的参与人子行必须用 `ss:Index` 显式指定列（份额→D、已还→G、状态→H）。
> SpreadsheetML 的 `<Cell>` 默认顺序填充，漏掉 `ss:Index` 会让金额落进「分类」文字列。
> 大额计划 sheet 的逐月子行带「实测 / 推定」列 —— 无收入记录的月份按计划乐观推定，必须标出来。

---

### 4. `04-stats-engine.js` — 统计引擎

| 方法 | 说明 |
|------|------|
| `getRecordsInMonth(month)` | 筛选某月记录 |
| `getMonthTotal(month)` | 月总支出 |
| `getCategoryTotals(month)` | `{catId: total}` |
| `getDailyTotals(month, options)` | 日支出数组 `[{day, total}]` |
| `getDailyAverage(month)` | 日均（排除 `excludeFromAvg`） |
| `getPredictedTotal(month)` | 预测月总 |
| `getPredictedMonthEndTotal(month)` | 预测月末现金流 = `getPredictedBreakdown(month).predicted`：账单流水 + 没付的月账单 + 信用卡分期 + 大额，全按实际金额，只有日常消费按日均外推。**账单不外推**（固定金额不是日均习惯）；**没付的月账单已包含在内**，所以别再在它上面减「未付账单」 |
| `getPredictedBreakdown(month)` / `_predictParts(records, daysPassed, daysInPeriod, unpaidBills)` | 预测拆分 `{bills, billsUnpaid, instalments, large, normal, predicted}`，互不重叠、和恒等于 `predicted`。划分与「含固定账单」开关对「固定」的定义一致（账单分类 或 带 `planId` 的分期），关掉开关少掉的恰是 `bills + billsUnpaid + instalments`。**他人分摊份额从它自己那笔记录所在的那一块里扣**（水电分摊 → `bills` 只算我那份；分摊的"不计日均"大额 → `large` 只算我那份），不再统一从日常里扣。`getUnpaidPlannedBills(month)` / `getPeriodUnpaidPlannedBills()` 是「没付的月账单」的唯一定义 |
| `splitOthersOf(records)` / `_othersShareOfBill(billId)` | **从一份记录清单求和时，要扣的"他人份额"只能是这份清单里那些记录对应账单的份额**（每张账单只算一次，且不超过记录本身）。`getSplitOthers(month)` 是整月总数，不能拿去扣一个子集——以前日常日均 / 预测 / 假设分析都这么扣，账单类或"不计日均"的分摊把别的记录扣成了偏低甚至负数 |
| `isPaceRecord(r)` | 这条记录是否决定"日常节奏"：不是账单、不是信用卡分期、没标"不计日均"。其余的是已发生 / 固定的金额，按原价计入，不往后外推 |
| `getPredictedBreakdownVariable(month)` | 去账单口径的预测拆分（大额 + 日常） |
| `getPeriodPredictedBreakdown()` / `getPeriodPredictedBreakdownVariable()` / `getPeriodVariablePredictedTrend()` | 近 30 天的同口径拆分。`getPeriodUnpaidPlannedBills()` = 当月计划账单 − **当月**已付（不是窗口里的已付：窗口跨到上个月，上月房租会抵掉本月没付的）。`getPeriodDailyAverageVariable()` 是 `getDailyAverageVariable` 的近 30 天孪生（关掉「含固定账单」时用）。`getPeriodDailyTotals()` 铺满窗口里每一天（没消费的是 0） |
| `getSavingsPrediction(month)` | 预算 - 预测（未扣未付账单、未扣大额计划，只给 `getSavingsForecast` 用） |
| `getSavingsForecast(month)` | **各页储蓄预测的唯一出口**：`{unpaidBills, surplus 预计结余, planReserved, free 预计储蓄}`。`surplus` = 收入 − 预测月末支出 − 未付账单（可为负）；`free` = `surplus` − 存 / 还类计划拿走的部分（`PlanMath.afterPlans`），储蓄目标、目标环、目标达成率都拿 `free` 比，与计划中心的「预计储蓄」是同一个数。无大额计划时两者相等 |
| `getRemainingDailyLimit(month)` | 剩余日限额 |
| `getCategoryBreakdownDeep(month, catId, excludeInstalments, pool)` | 递归分类分解。`pool` 不传就用该月记录；统计页下钻传 `getHierarchyRecords(...)`（自定义范围 / 近 30 天 / 月份同一个窗口），否则自定义范围（月份为空）下钻是空的，近 30 天下钻只算日历月 |
| `getCustomRangeTotals(startDate, endDate)` | 自定义范围统计 |
| `getOverspentCategories(month)` | 超支分类（>80%） |
| `getLast7Days()` | 近 7 天 `[{date, total, label}]` |
| `isBillCategory(categoryId)` | 是否是账单分类 |
| `isFixedRecord(record)` | 是否「固定」流水：记在账单分类下，或信用卡分期流水（带 planId）——「含固定账单」开关以此划分 |
| `getBillSpendingActual(month)` | 账单分类实际支出（只算账单分类，用于和计划账单对账） |
| `getInstalmentSpending(month)` | 信用卡分期流水合计（不含已记在账单分类下的） |
| `getFixedSpendingActual(month)` | 账单 + 分期，开关取消勾选时被排除的部分 |
| `getVariableSpending(month)` | 日常支出（非固定流水） |
| `getDailyTotalsVariable(month)` | 排除账单的日支出 |
| `getDailyAverageVariable(month)` | 排除账单的日均 |
| `getDisposableInfo(month)` | 可支配信息汇总 |
| `getMonthlyTotals(numMonths)` | 近 N 月汇总 |

---

### 5. `05-simulation-engine.js` — 假设分析引擎

| 方法 | 说明 |
|------|------|
| `run(month, params)` | 执行模拟，返回 `{totalProjected, trendProjected, projectedSavings, categoryProjections, ...}` |
| `getCurrentTrend(month)` | 获取当前趋势（无假设） |

**日均基数**——分类的"当前日均"只用 `StatsEngine.isPaceRecord` 的记录算（和趋势预测同一个基数）：标了「不计日均」的一次性大额、信用卡分期**已经花了**（计入 `actualSpent` 和分类的 `currentTotal`），但不进日均、不往后外推。`trendProjected` = 已花 + 每个分类按当前日均走完剩余天数（即"不调整"时的预测），假设分析页拿它当基线：`调整后 = 趋势月支出 + (totalProjected − trendProjected)`，所以不调整时恒等于趋势，调整只动日常那一块。（旧基线是 `已花 ÷ 已过天数 × 本月天数`，把大额和分期也当成日均，于是对含大额的分类"取消消费 / −10%"会算出比已花还少甚至为负的月支出。）`actualSpent` 里扣的他人份额同样只扣这份记录对应账单的（`splitOthersOf`）。回归网：`tests/calc-consistency-test.js`。

**调整的归属**——分类调整属于**用户设置它的那个节点**，不属于它下面的每个叶子：每个叶子由「最近的、有设置的祖先（含自己）」管辖，子分类上的单独设置（含显式「保持趋势」）优先于父分类。`±RM/天`、`设日均值`、`固定剩余总额` 三个绝对值模式的值描述的是**整个被管辖的分类**：先算出整组的剩余支出，再按各叶子当前日均占比分摊（都没花过钱就平分），`0` 的下限作用于整组。`± %`、`取消消费` 按比例作用于每个叶子，天然等价。回归网：`tests/whatif-adjustment-test.js`。（反例：旧实现把父级的 `−RM2/天` 交给 4 个叶子各算一次，省下 4 × RM2/天；一个「固定剩余总额 RM100」变成 RM400。）

> 未决的设计问题：**全局调整** `± RM/天` 目前仍是对每个「保持趋势」的叶子各加减一次（「对所有保持趋势的分类统一调整」，字面也读得通）。要不要改成「全部合计 ± RM/天」是产品取舍，已标注，未改。

---

### 6. `06-router.js` — 路由导航

| 符号 | 说明 |
|------|------|
| `pageTitles` | 页面标题映射 |
| `currentTab` | 当前标签页 |
| `function navigateTo(tab)` | 页面切换（更新 DOM + 触发 render） |

导航事件绑定在 `.nav-item` 和 `.sidebar-item` 的 click 上，通过 `location.hash` 驱动。

---

### 7. `07-ui-core.js` — UI 核心

| 符号 | 说明 |
|------|------|
| `function applyTheme(theme)` | 应用主题 |
| `function toggleTheme()` | 切换暗色/亮色 |
| `function showToast(message, type)` | 显示 Toast 提示（3 秒自动消失） |
| `function showModal(html)` | 显示弹窗 |
| `function closeModal()` | 关闭弹窗 |
| `function openBillsCenter()` | 打开月账单中心弹窗 |
| `function closeBillsCenter()` | 关闭账单中心 + 刷新页面 |
| `function saveBillIncome(amount)` | 保存月收入 |
| `function saveBillAmount(billId, amount)` | 保存账单金额 |
| `function updateBillSummary()` | 刷新账单汇总 |
| `function addNewBillRow()` | 添加新账单分类 |
| `function deleteBillCategoryFromCenter(id)` | 删除账单分类 |
| `function editBillCategory(id)` | 编辑账单分类弹窗 |
| `function saveBillCategoryEdit(id)` | 保存账单分类编辑 |
| `function openBillCategoryManager()` | 打开账单分类管理器 |
| `function formatMoney(amount)` | 格式化金额 → `RM 1,234.56` |
| `function getCategoryFullPath(catId)` | 获取分类全路径 |
| `function getRootAncestorId(catId)` | 获取根分类 ID |
| `function getRootAncestor(catId)` | 获取根分类对象 |
| `setAutoLockTimeout(minutes)` | 设置自动锁定超时 |
| `lockApp()` | 立即锁定应用。**async**（带 `_lockInFlight` 防重入）：`save()` → `await sealForLock()`，读回校验通过才删明文并清 `_pinKey`；校验失败则明文原样留下、仍然锁屏 |
| `startInactivityCheck()` | 启动空闲检测 |
| `stopInactivityCheck()` | 停止空闲检测 |
| `showPinModal()` | 显示PIN解锁弹窗 |
| `submitPin()` | 提交PIN验证 |
| `showSetPinModal()` | 显示设置PIN弹窗；云端同步开启时拒绝（toast `ui.pin.blockedBySync`） |
| `saveNewPin()` | 保存新PIN |
| `showChangePinModal()` | 显示修改PIN弹窗 |
| `saveChangedPin()` | 保存修改后的PIN |
| `showClearPinModal()` | 显示清除PIN弹窗 |
| `confirmClearPin()` | 确认清除PIN |
| `openTagPicker(selected, callback)` | 打开标签选择器 |
| `filterTagList()` | 过滤标签列表 |
| `toggleTagPick(tag)` | 切换标签选中 |
| `createAndSelectTag()` | 创建并选中新标签 |
| `confirmTagPick()` | 确认标签选择 |
| `getAutoLockTimeout()` | 获取自动锁定超时 |
| `bindActivityListeners()` | 绑定活动监听器 |

---

### 7b. `07b-motion.js` — 丝滑动效与微交互引擎

| 符号 | 说明 |
|------|------|
| `MotionEngine.canAnimate()` | 环境安全闸：jsdom 或 `prefers-reduced-motion: reduce` 下自动静默，零干扰测试与无障碍 |
| `MotionEngine.syncNavPills(immediate)` | 同步桌面侧边栏与移动端底部导航的滑动聚焦色块 |
| `MotionEngine.syncSegmented(root)` | 同步全站分段切换器（收支、统计视图/层级/密度、购买计划模式）的常驻滑动色块 |
| `MotionEngine.rollNumbers(root, scope, isNav)` | 全站 KPI 金额与百分比等宽数字平滑滚动变化（支持复合数字，不破坏子元素） |
| `MotionEngine.animateBars(root, scope, isNav)` | 预算条、储蓄对比条与计划进度条跨重渲染平滑伸缩 |
| `MotionEngine.onNavigate(tab, prevTab)` | 方向感知页面切入动画、标题切换与导航滑块联动 |
| `MotionEngine.startThemeTransition()` | 深浅色切换时的短时平滑色彩过渡 |

另在捕获阶段监听点击完成跨 `innerHTML` 重渲染的 FLIP 聚焦色块转移（设置页口径/目标/锁定时长开关、追账中心 `.split-tabs`），以及全站按钮指针落点水波纹。

---

### 8. `08-money-input.js` — 金额输入（Touch 'n Go 式，从分开始填）

数字从小数点后开始填：键入 `23642` → `236.42`（`2`→0.02 · `23`→0.23 · `236`→2.36 · `2364`→23.64）；退格去掉末位；不需要小数点键，所以手机 `inputmode="numeric"` 的纯数字键盘就够用。**全应用所有「金额」输入框都用它**。

**算式模式（v3.8.0，像 Excel）**：第一个字符输入 `=` 后变成自由文本，如 `=(12+8)*3`，离开输入框 / 回车 / 点别处时变成结果 `60.00`。不以 `=` 开头时一切照旧，**不要把「从分开始填」改掉**。

**怎么接入**：给输入框写 `<input type="text" inputmode="numeric" data-money …>`，没了。监听器是挂在 `document` 上的委托（`input` / `focus` / `paste`，捕获阶段），所以弹窗、重渲染出来的页面都不用逐个绑定，也先于字段自己的 `oninput` 执行。**别再给金额写 `type="number"` 或 `inputmode="decimal"`**——`tests/money-input-test.js` 末尾有防漏断言会抓到。

| 符号 | 说明 |
|------|------|
| `data-money` / `data-money="signed"` | 标记金额框；`signed` 另允许负号（键入 `-` 切换正负） |
| `MoneyInput.{format, centsOf, normalize}` | 整数分运算，永不让浮点决定某一位数字 |
| `MoneyInput.evaluate(str)` | 算式 → 数字（`null` = 不是完整合法的算式）。递归下降解析器，**不用 `eval`**；`+ - × ÷ * / x`、括号、小数、一元负号，全角符号和千分位逗号都认 |
| `MoneyInput.resolve(el, notify)` | 把以 `=` 开头的算式替换成结果；算不出来就清空并弹 `money.badFormula`。**只存结果，算式不入库**。时机：`change`（捕获阶段，先于字段自己的 `onchange`）· `focusout` · 回车 · 点页面别处（含保存）。写算式期间 `oninput` 被拦下（"12+" 读成 12 就错了），算出结果后补发 `input` + `change` |
| 触屏符号键 | `(pointer: coarse)` 时聚焦金额框，键盘上方出现 `= ( ) + − × ÷ .`（`src/css/18-money-bar.css`）；在已有金额上点运算符从该金额接着算 |
| `setMoneyMode(el, on, signed)` | 给「有时是金额、有时是百分比」的框切换（分类预算的 RM/%、假设分析的值） |
| `toggleMoneySign(btn)` | 带符号金额框旁的 ± 按钮（iOS 数字键盘没有负号）；会触发 `change` |

**约定**
- `value` 永远是两位小数的普通十进制串（`"236.42"`、`"-5.00"`，没填则为 `""`）。所有读取方照旧 `parseFloat(el.value)`，所以把一个 `type="number"` 改成金额框**只是改标记**。
- **只改写真实键入**（`InputEvent` 带 `inputType`）。脚本 `el.value = '1200'` 后发裸 `new Event('input')` 表示「金额就是 1200」，不会被重新解读成按键——否则所有程序赋值都会被当成分。
- 别处写进来的 `12.5` 在**聚焦时**规整成 `12.50`；键入基于屏幕上这个规整后的值（`12.50` 再敲 `3` → `125.03`）。
- 粘贴的是数字不是按键：`1,234.5` → `1234.50`，`RM 50` → `50.00`。
- 位数封顶 11 位（`999999999.99`），多出来的位被丢掉。
- 百分比、月数、每页条数**不是**金额，保持 `type="number"`。分类预算和假设分析里同一个框随模式在 RM / % 之间切换，由 `setMoneyMode` / 模板按模式决定。
- 另一个手机独立版 `money-wise-mobile.html` 是单独的一份代码，**没有**跟进。

---

### 9. `09-category-picker.js` — 分类选择器（复用）

| 符号 | 说明 |
|------|------|
| `selectedCategoryId` | 当前选中分类 ID |
| `function openCategoryPicker(context)` | 打开分类选择弹窗（用于 add/edit）。打开前把当前弹窗的**真实节点**收起来（`_pickerCapture`），选完 / 取消由 `pickerRestore` 原样放回——只存 `innerHTML` 会把已经改过的金额、备注、勾选还原成打开时的样子 |
| `function buildCategoryTreePicker(cats, depth, context)` | 构建分类树 HTML |
| `function selectCategory(catId, context)` | 选中分类（更新显示 + 关闭弹窗） |

---

### 10. `10-render-overview.js` — 总览页

| 符号 | 说明 |
|------|------|
| `function renderOverview()` | 渲染总览页全部内容 |
| `toggleOverviewBills()` | 总览「预测月总支出」卡片整张是开关：翻转 `chartBillToggle_overviewBudget`（与「预算进度」卡片上的勾选框是**同一个设置**）后重画整个总览。卡片上有状态胶囊（✅ 含固定账单 / ⬜ 不含固定账单）和「点一下改成…」引导，支持键盘 Enter / 空格。勾选框的 `toggleBillFilter('overviewBudget')` 也改成重画整个总览——以前只重画圆环，上面的卡片还停在旧状态 |
| `formatPredictedBreakdown(bd)` | 预测明细行「月账单 X ＋ 信用卡分期 Y ＋ 大额消费 Z ＋ 日常消费预估 W」：数额为 0 的部分不显示，少于两项时整行不显示（只剩一项 = 重复上面的总数）。总览与统计页共用 |
| `isRolling` | `boolean` | 当前是否为近30天模式 |
| `periodRange` | `object` | 当前统计范围信息 |
| `StatsEngine.getPeriod*()` | 替代 `getMonth*` 用于滚动统计 |

---

### 11. `11-theme-colors.js` — Canvas 主题色

| 符号 | 说明 |
|------|------|
| `function getThemeColors()` | 从 CSS 变量读取当前主题色 |

---

### 12. `12-budget-progress.js` — 预算进度卡片

| 符号 | 说明 |
|------|------|
| `budgetProgressSort` | 排序方式（usage / amount / name） |
| `budgetProgressView` | 视图（solid / segmented） |
| `budgetMonitoredIds` | 被监控的分类 ID 列表 |
| `function loadBudgetMonitored()` | 读取监控设置 |
| `function refreshBudgetCards(month)` | 刷新所有预算卡片 |
| `function toggleBudgetView(month)` | 切换 solid/segmented |
| `function showBudgetSelector(month)` | 打开监控分类选择器 |
| `function confirmBudgetSelection(month)` | 确认监控选择 |
| `function renderBudgetProgressCard(month)` | 渲染预算进度卡片 |
| `function renderBudgetProgressCardInner(month)` | 渲染卡片内部 |

---

### 13. `13-canvas-drawing.js` — Canvas 绘图工具

| 符号 | 说明 |
|------|------|
| `function drawRing(canvasId, progress, color, label, overspendColor)` | 环形图（预算/储蓄） |
| `function drawSparkline(canvasId, data)` | 迷你折线图 |

---

### 14. `14-render-add.js` — 记账页

| 符号 | 说明 |
|------|------|
| `function renderAddPage()` | 渲染记账表单 |
| `function submitRecord(e)` | 提交记录（验证 + shake 动画） |
| `function shiftAddDate(days)` | 日期栏两侧的「前一天 / 后一天」：保持时间不变，按本地日历日运算（跨月 / 跨年 / 闰日都对） |

**日期在保存后不重置**（普通记账与分摊记账两条路径都一样）——连续补记同一天的账不用每笔重选。用户**主动选定**的日期记在 `window._addDateTimeChosen`，记账页每次重绘（切页、`refreshCurrentPage`）都沿用；没动过的默认值仍跟着时钟走，不会被冻住。刷新页面即清空。日期不是今天时输入框加 `.add-date-offday`（橙色边框），防止忘了改回来而把下一笔记到错误的日子。

---

### 15. `15-render-records.js` — 流水页

| 符号 | 说明 |
|------|------|
| `recordsFilter` | 筛选条件对象。近 30 天模式下页面自己填进去的日期范围带 `_autoStart` / `_autoEnd` 标记：**每次进流水页按今天重算**（以前填一次就冻住，跨午夜后新记的记录在列表里"消失"），切回按月时清掉；用户在筛选框里确认过（`applyRecordsFilter`）的范围不再是 auto，永不被覆盖 |
| `recordsPage` | 当前页码 |
| `compactRecordsView` | 紧凑视图开关 |
| `recordsPerPage` | 每页条数 |
| `batchMode` | 批量模式开关 |
| `selectedRecordIds` | 已选记录 ID 集合 |
| `function renderRecords()` | 渲染流水页 |
| `function toggleRecordsView()` | 切换紧凑/卡片视图 |
| `function getFilteredRecords()` | 获取筛选后的记录 |
| `setRecordsTagFilter(tag)` | `function` | 设置标签筛选并刷新列表 | window |
| `function toggleOverspentFilter()` | 切换超支筛选 |
| `function applyRecordsFilter()` | 应用筛选 |
| `function openCategoryFilterPicker()` | 分类筛选选择器 |
| `function selectCategoryFilter(catId)` | 选择筛选分类 |
| `function clearRecordsFilter()` | 清除所有筛选。**原地清空**，不换新对象：`window.recordsFilter` 是同一个对象，统计页的"在流水页查看"通过它设置分类和日期，换对象会让它写进一份没人读的旧副本 |
| `function renderRecordsList()` | 渲染记录列表（分页 + 删除按钮 + 滑动删除） |
| `function toggleBatchMode()` | 切换批量模式 |
| `function toggleRecordSelection(id)` | 切换选定 |
| `function updateBatchCount()` | 更新批量计数 |
| `function batchCancel()` | 取消批量 |
| `function batchDelete()` | 批量删除（确认弹窗） |
| `function confirmBatchDelete()` | 执行批量删除 |
| `function batchChangeCategory()` | 批量修改分类 |
| `function confirmBatchChangeCategory(catId)` | 执行批量修改 |
| `function deleteRecordConfirm(id)` | 单条删除确认弹窗 |
| `function confirmDeleteRecord(id)` | 执行删除（软删除） |
| `function undoDelete(btn)` | 撤销删除 |
| `function openEditRecord(id)` | 编辑记录弹窗 |
| `function submitEditRecord(e, id)` | 提交编辑 |

---

### 16. `16-render-categories.js` — 分类页

| 符号 | 说明 |
|------|------|
| `expandedCategories` | 已展开的节点 ID 集合 |
| `function renderCategories()` | 渲染分类页 |
| `function getBudgetMonth()` | 获取当前月份 |
| `function buildCategoryTreeHTML(cats, depth)` | 构建分类树 HTML |
| `function saveCategoryBudget(catId, month, value, type)` | 保存分类预算（含父子验证） |
| `function mergeCategory(sourceId)` | 打开合并弹窗 |
| `function selectMergeTarget(catId)` / `function syncMergeButton()` | 选目标 / 按记住的目标重画确认按钮（灰的「请先选择目标分类」或「合并到 🛒 购物」，名字从分类库里取，不靠选择器传参）。选择器每次展开 / 搜索都会重画页脚，所以 `mergeCategory` 通过 `openCatTreeModal` 的 `afterRender` 钩子让它每次重画后重新同步；选自己的子分类会被拒绝。回归网：`tests/merge-category-test.js` |
| `function confirmMergeCategory()` | 执行合并 |
| `function toggleCatItem(arrowEl)` | 展开/折叠 |
| `function addRootCategory()` / `confirmAddRootCategory()` | 添加根分类 |
| `function addChildCategory(parentId)` / `confirmAddChildCategory(parentId)` | 添加子分类 |
| `function renameCategory(id)` / `confirmRenameCategory(id)` | 重命名 |
| `function changeCategoryIcon(id)` / `confirmChangeIcon(id, icon)` | 改图标 |
| `function changeCategoryColor(id)` / `confirmChangeColor()` / `confirmCustomColor()` | 改颜色 |
| `function moveCategory(id)` / `confirmMoveCategory(id, newParentId)` | 移动（含循环检测） |
| `function deleteCategoryConfirm(id)` / `confirmDeleteCategory(id, mode)` | 删除（含子分类处理） |
| `function buildBreadcrumb(cat)` | 构建面包屑 |
| `function expandAndScrollTo(catId)` | 展开并滚动到 |
| `function editCategory(catId)` / `saveCategoryEdit(catId)` | 编辑分类弹窗 |

**关键数据：**
- `EMOJI_GRID` — 100+ emoji 图标选择网格

---

### 17. `17-stats-charts.js` — 统计页 + 所有图表（最大文件）

**状态变量：**
| 符号 | 说明 |
|------|------|
| `statsMonth` | 当前统计月份 |
| `statsStartDate` / `statsEndDate` | 自定义日期范围 |
| `statsDrillStack` | 饼图下钻栈 |
| `statsHierarchyLevel` | 分类层级（1 层 / 2 层 / 全部），存 `budgetStatsHierarchy` |
| `statsCatView` | 分类卡片视图（`'pie'` / `'waffle'`），存 `budgetStatsCatView` |
| `statsPieTableOpen` | 分类明细表是否展开（默认收起），存 `budgetStatsPieTable` |
| `showMonthCompare` | 月度对比开关 |
| `_expandedChart` | 展开的图表类型（'heatmap' / 'pie'） |

**分类支出卡片的三种视图**（`statsCatView`：`pie` / `waffle` / `treemap`）——下钻状态、层级选择、排除账单开关、配色在三者间完全通用。饼图与格子图共用 `buildPieSliceRows()` 的扁平行；矩形图另走 `buildCategoryTreeNodes()`，因为它要的是**嵌套树**而不是扁平列表。

| 视图 | 回答的问题 |
|---|---|
| 🥧 饼图 | 各分类占比多少 |
| ▦ 格子图 | 一格 = 多少钱（离散计数感） |
| ▤ 矩形图 | 谁大谁小（面积可直接比较），以及**大数字是从哪儿来的**（嵌套显示层级） |

| 函数 | 说明 |
|------|------|
| `renderCatViewToggle()` / `setStatsCatView(v)` | 卡片标题栏的「🥧 饼图 / ▦ 格子图」切换（展开弹窗里也有一份） |
| `applyStatsCatView()` | 切换可见的 canvas 并重绘。**只换 canvas，不动页面布局**——格子图按 `cols = √(格数 × 宽高比)` 自适应，窄卡片只是行数变多，不像饼图那样要固定留出图例列 |
| `buildCategoryWaffleData(canvasId, s, e)` | 把 `buildPieSliceRows` 的行转成 `{id, name, amount, color}` |
| `drawCategoryWaffle(canvasId, s, e, h)` | 画分类格子图。点格子 = `onChartBlockClick`（与点饼图扇区、矩形图方框一致） |
| `setCatWaffleDensity(n)` | 分类格子图密度，独立于标签卡片（`budgetCatWaffleDensity` vs `budgetWaffleDensity`） |
| `catViewClass(view)` | 三个 canvas 的可见性类。**markup 与 `applyStatsCatView()` 必须共用它**——之前 markup 里写死两路三元表达式，加第三种视图时饼图在矩形图模式下没被隐藏 |
| `buildCategoryTreeNodes(level, s, e)` | 矩形图的嵌套树。层级即嵌套深度：1 = 只画根，2 = 子分类嵌进父框，全部 = 逐层嵌到叶子。父分类自己的流水会单独生成一个「(直接)」框，否则子框面积加不满父框 |
| `squarify(nodes, x, y, w, h)` | Squarified treemap 布局（Bruls et al.）。按短边成行铺放、以最差长宽比决定何时换行，小分类才不会变成细条 |
| `drawCategoryTreemap(canvasId, s, e, h)` | 绘制。父框留 15px 标题条、其余空间交给子框递归；命中检测按 `depth` 深者优先，所以点子框不会命中父框 |
| `lightenColor(hex, pct)` | 子分类颜色 = 父色向白色混合，一支下的分类读起来是同一族 |
| `togglePieDetailTable()` | 展开/收起卡片下方的分类明细表（默认收起，状态存 `budgetStatsPieTable`）。收起时不渲染 |
| `splitContribForCurrentRange()` | 当前时间窗内他人已还的分摊金额。按月 / 近 30 天 / 自定义范围分别取数，与顶部总额的算法保持一致，明细表底部靠它对账 |
| `renderWaffle(canvasId, data, opts)` | **共用的格子图渲染器**。`opts = { height, density, legendId, emptyText, onItem, onSwatch }`，`opts` 挂在 canvas 上供 hover/点击回调读取 |
| `drawWaffleChart(canvasId, records)` | 标签格子图入口：聚合 `r.tags` 后交给 `renderWaffle`（点击跳流水页筛选、色块开颜色选择器） |

**格子排列是行优先（row-major）**：`cells` 已按金额从大到小排好，格子沿一行从左到右填、填满换下一行，所以**最大的分类在最上面，最小的在最下面**。历史上有过一次 `fix: waffle排列改为列优先(从左到右)`（`fc93304`），2026-08-26 按用户要求改回行优先——别再翻回去。四处必须同时改、否则悬停会指错格子：`animateWaffle` 的 `positions`、动画帧、`drawWaffleStatic`、以及 `bindWaffleHover` 里的反向映射 `idx = row * cols + col`。`tests/category-waffle-test.js` 用记录型上下文捕获 `fill()` 的坐标，断言「最长的一段 y 非递减序列」跨越整个网格（列优先时这个长度不可能超过一列）。

**展开弹窗里的三个坑（都踩过）：**

| 坑 | 说明 |
|---|---|
| 可见性必须用 class，不能用内联 `display` | `12-responsive.css` 里 `#expandPieChart` 曾有 `display: block !important`，**id 级 `!important` 会压过内联样式**，结果饼图和格子图在弹窗里上下叠着一起显示。现在三个 canvas 统一走 `catViewClass()` + `.cat-view-hidden` |
| 下钻要走 `drillIntoCategory()` / `backFromDrill()` | 原先是内联 onclick 里写一串语句，只重画 `expandPieChart`；格子图模式下重画的是隐藏的 canvas，看起来就是「下钻失效」。两个函数内部用 `refreshExpandedCatChart()` 重画**当前可见的那个** |
| 图上点击 = 下钻，表格行点击 = 看明细，别把两个动作绑回同一次点击 | 曾经色块点击同时调 `showCategoryRecords` + `drillIntoCategory`：弹窗盖在上面，背后的图已被换层。现在色块走 `onChartBlockClick`，表格行走 `showCategoryRecords` |
| 图表高度只在 CSS 里定 | 三个渲染函数都用 `Math.round(rect.height) || 传入值` 读回布局后的高度。以前 CSS 写 `height:400px` 而 JS 按 360 画，canvas 的 backing store 和显示框对不上，整张图被拉伸糊掉。**别再往 JS 里写死高度** |
| 表格与图表必须用同一个时间窗 | `renderPieTable` 原先固定传 `null, null`，自定义日期范围下表格退回整月、图表用范围，两个数对不上 |

**自定义日期范围的开关是「`statsMonth` 为空」**（`useCustomRange()` 要求 `statsStartDate && statsEndDate && !statsMonth`）。`renderStats()` 开头曾无条件执行 `statsMonth = statsMonth || 当月`，把这个标记冲掉，导致选了日期范围也永远按整月算。现在只在没有自定义范围时才回落到当月——改 `renderStats()` 开头那几行时务必注意。

**合计口径**——分类行是**毛额**（分摊流水按账单全额计入其真实分类），而统计页顶部和总览是**净额**（`getMonthTotal` 会减去 `getSplitContrib`，即他人已还的钱）。两者天然不等，差额 = 已收回的分摊。表格底部因此会补两行：「减：已收回分摊」和「实际支出」，后者与顶部数字一致。**没有改分类金额本身**——分类预算进度是按毛额比对的，改了会连带改掉预算的含义。

> 分类格子图**不提供**色块改色——它的配色跟随饼图调色板（`COLORS[i]`），改了也不会生效；标签格子图才有自定义颜色。
>
> `animateWaffle` 收显式的 `canvas` 参数，不要退回用 `ctx.canvas`：清屏范围要按真实 canvas 高度算（展开视图是 360px，不是卡片里的 220/250px）。

**统计页面：**
| 函数 | 说明 |
|------|------|
| `renderStats()` | 渲染统计页全部内容 |
| `changeStatsMonth(month)` | 切换月份 |
| `changeStatsCustom()` | 切换自定义范围（自动交换起止日期） |
| `resetStatsDrill()` | 饼图返回上级 |

**图表数据辅助：**
| 函数 | 说明 |
|------|------|
| `useCustomRange()` | 是否使用自定义范围 |
| `getStatsCatTotals()` | 获取分类汇总 |
| `getStatsDailyTotals()` | 获取每日汇总 |
| `getChartData(month, startDate, endDate, options)` | 获取根分类图表数据 |
| `getChartDataForRange(startDate, endDate)` | 范围版 |
| `getRawChartData(month, startDate, endDate, options)` | 获取原始（不聚合）数据 |

**饼图（弹性动画）：**
| 函数 | 说明 |
|------|------|
| `drawPieChart(canvasId, month, startDate, endDate, onDrill, height, noAnim)` | 弹性动画饼图 + hover 弹出 + 点击下钻 + 重叠检测标签 + 图例 |

**折线图：**
| 函数 | 说明 |
|------|------|
| `drawLineChart(canvasId, month, startDate, endDate)` | 动画折线图（800ms ease-out） |

**柱状图：**
| 函数 | 说明 |
|------|------|
| `drawBarChart(canvasId, month, startDate, endDate)` | 柱状图 + 预算进度条 + 点击下钻 |

**月趋势图（6 个月）：**
| 函数 | 说明 |
|------|------|
| `drawMonthlyChart(canvasId)` | 月度支出趋势折线 |

**储蓄趋势图（6 个月）：**
| 函数 | 说明 |
|------|------|
| `drawSavingsChart(canvasId)` | 月度储蓄柱状图（绿/红） |

**月度对比图：**
| 函数 | 说明 |
|------|------|
| `drawCompareBarChart(canvasId, month)` | 本月 vs 上月分组柱状图 |

**工具函数：**
| 函数 | 说明 |
|------|------|
| `lightenColor(hex, pct)` | 颜色变亮 |
| `darkenColor(hex, pct)` | 颜色变暗 |
| `downloadChart(canvasId)` | 下载图表为 PNG |

**日历热力图：**
| 函数 | 说明 |
|------|------|
| `getHeatmapColor(ratio)` | 6 色梯度（蓝→青→绿→黄→橙→红） |
| `getDailySavingsTarget(month)` | 日均可支配预算 |
| `renderCalendarHeatmap(month)` | 渲染热力图 HTML |
| `showDayRecords(dateStr)` | 点击日期显示当日记录 |
| `onChartBlockClick(catId, name)` | 点击饼图/格子图/矩形图色块：有子分类 → `drillIntoCategory`；没有（叶子、`-direct`、月账单、计划预计金额）→ 弹提示 `stats.drill.leafHint`。**只下钻，不弹明细**——两件事曾挤在同一次点击里 |
| `showCategoryRecords(catId)` | 点击**分类明细表的行**（`renderPieTable`，计划预计金额行除外），弹窗显示该领域在当前窗口的全部消费记录（`-direct` 只看直接记账）。弹窗里没有下钻按钮 |
| `jumpToCategoryRecords(catId)` | 弹窗里的「在流水页查看」：按分类 + 窗口日期跳流水页 |

**图表展开弹窗：**
| 函数 | 说明 |
|------|------|
| `expandHeatmap()` | 展开热力图 |
| `expandPie()` | 展开饼图 |
| `renderExpandPieTable()` | 渲染展开饼图的分类表格 |
| `toggleExpandPieRow(rowId)` | 展开/折叠表格子分类 |
| `shrinkChart()` | 关闭展开弹窗 |

**账单切换（包含/排除）：**
| 函数 | 说明 |
|------|------|
| `renderBillToggle(chartId, checked)` | 渲染账单切换 checkbox |
| `toggleBillFilter(chartId)` | 切换账单过滤 |
| `isBillToggleChecked(chartId)` | 获取账单切换状态 |
| `refreshPieChart()` | 刷新饼图 |

**Waffle Chart 标签分布图：**
| 函数 | 说明 |
|------|------|
| `drawWaffleChart(canvasId, records)` | 绘制标签分布 Waffle Chart |
| `setWaffleDensity(level)` | 设置 Waffle 密度（1-5） |
| `toggleWaffleUntagged()` | 切换是否包含无标签记录 |
| `openWaffleTagColorPicker(tagName, color)` | 打开标签颜色选择器 |
| `exportWafflePNG()` | 导出 Waffle 为 PNG |
| `changeWaffleMonth(monthKey)` | 切换 Waffle 独立月份 |
| `startHoverAnim(...)` | Waffle 悬停动画 |
| `bindWaffleHover(...)` | 绑定 Waffle 悬停交互 |
| `drawWaffleStatic(...)` | Waffle 静态绘制 |
| `drawWaffleLegend(tagData, total)` | Waffle 图例渲染 |
| `animateWaffle(...)` | Waffle 入场动画 |
| `_hoverAnimId` | 悬停动画帧 ID |
| `_hoverState` | 悬停动画状态 |

---

### 18. `18-render-settings.js` — 设置页

| 符号 | 说明 |
|------|------|
| `function renderSettings()` | 渲染设置页（主题、储蓄目标、数据管理）；在「数据同步校验」卡片前嵌入 `CloudSync.renderCard()` |
| `function setSavingsType(type)` | 切换储蓄类型 |
| `function saveBudget()` | 保存月预算 |
| `function saveSavingsTarget()` | 保存储蓄目标 |
| `function setPercentBase(base)` | 切换百分比基准 |
| `function exportJSON()` | 导出 JSON |
| `function importJSON(event)` | 导入 JSON 文件 |
| `function confirmImportJSON(mode)` | 确认导入（replace / merge） |
| `function exportCSV()` | 导出 CSV |
| `function clearAllData()` | 清除数据（确认弹窗） |
| `function confirmClearAll()` | 执行清除 |
| `getStatsRange()` | 读取统计范围设置 |
| `DataStore.setStatsRange(val)` | 切换统计范围 |
| `setAutoLockTimeout(minutes)` | 设置自动锁定 |
| `getAutoLockTimeout()` | 获取自动锁定时间 |
| `showSetPinModal()` | 设置PIN弹窗 |
| `showChangePinModal()` | 修改PIN弹窗 |
| `showClearPinModal()` | 清除PIN弹窗 |
| `deleteTag(tag)` | 删除标签 |

---

### 19. `19-render-report.js` — 月度报告页

| 符号 | 说明 |
|------|------|
| `reportMonth` | 报告月份，**只存真正的 `YYYY-MM`**（以前近 30 天模式下存的是窗口标签"09-29 → 10-28"，之后收入 / 账单 / 预测全查不到，切回按月还留着）。近 30 天模式下读设置（收入、账单、储蓄目标）用的是当月，只有"数哪些记录"随窗口变 |
| `function renderReport()` | 渲染打印优化的月度报告（环形图 + 分类表 + 预测总结） |
| `function changeReportMonth(month)` | 切换月份 |
| `function printReport()` | 触发打印 |

---

### 20. `20-what-if.js` — 假设分析页

| 符号 | 说明 |
|------|------|
| `whatIfExpandStates` | 分类展开状态 |
| `whatIfCompareExpandStates` | 对比表展开状态 |
| `function renderWhatIf()` | 渲染假设分析页。**永远按日历月算，不跟"近 30 天"走**：30 天窗口没有"本月还剩几天"，每个调整都是空操作（页面写"剩余 0 天"），而左边的参数面板又一直按月算，左右两边对不上。近 30 天模式下页面顶部会写一句说明（`whatif.monthOnlyNote`） |
| `function renderWhatIfParams(month, savedParams)` | 渲染参数面板（分类调整、全局调整、假设分类） |
| `function renderWhatIfResults(result)` | 渲染结果面板（对比摘要、储蓄对比、分类明细） |
| `function drawWhatIfRings(result)` | 绘制比较环形图 |
| `function drawSimpleRing(canvas, percent, fillColor, bgColor)` | 简易环形图 |
| `function toggleWhatIfExpand(rootId)` | 展开/折叠分类 |
| `function toggleWhatIfCompareExpand(catId)` | 展开/折叠对比表行 |
| `function whatifModeChange(selectEl)` | 调整模式变更（联动禁用子项） |
| `function addWhatIfHypo()` | 添加假设分类 |
| `function removeWhatIfHypo(index)` | 删除假设分类 |
| `function collectWhatIfParams()` | 收集所有参数 |
| `function runWhatIfSimulation()` | 执行模拟 + 渲染结果 |
| `function clearWhatIfSimulation()` | 清除场景 |
| `function attachWhatIfListeners(month)` | 绑定事件监听 |

---

### 21. `21-month-rollover.js` — 月初结转

| 函数 | 说明 |
|------|------|
| `checkMonthRollover()` | 检测月份切换，沿用上月账单设置；**月收入单独沿用**，不依赖有没有账单（以前只设月收入的用户每月 1 号收入掉成 0，总览随即说"预计超支"）。本月已设过收入的不覆盖；只有沿用了账单才弹提醒 |
| `showBillRolloverReminder(lastMonth, currentMonth)` | 显示月初提醒弹窗 |

---

### 22. `22-init.js` — 初始化

| 代码 | 说明 |
|------|------|
| `DataStore.init()` | 初始化数据 |
| `checkMonthRollover()` | 检测月份切换 |
| `applyTheme()` | 应用主题 |
| `function handleHash()` | 哈希路由处理 |
| `window.addEventListener('hashchange', handleHash)` | 监听哈希变化 |
| `window.addEventListener('load', ...)` | 加载时路由 + resize 重绘 |
| `CanvasRenderingContext2D.prototype.roundRect` | roundRect 兼容性 polyfill |
| `initApp()` | 重新初始化应用（PIN解锁后） |
| `_pinRequired` | `boolean` | 是否需要PIN解锁 |
| `window.addEventListener('storage', …)` | 另一个标签页 / 窗口保存了账本（`budgetAppData`）时，这边 `DataStore.reload()` 并重绘当前页（记账页不重绘，免得冲掉填了一半的表单）。没有它，后保存的标签页会用自己内存里的整本账覆盖先保存的。锁定状态（`_pinRequired`）和"被删除"的事件忽略。回归网：`tests/batch1-fixes-test.js` |
| `window._dataLoadError` | `DataStore.init()` 读不出本地账本时置 `true`；`_bootstrap` 据此经 `ModalQueue`（优先级 1）弹"账本读取失败"。原文在 `budgetAppDataCorrupt` 里 |

---

### 23. `23-lan-sync.js` — 局域网同步（WebRTC P2P）

IIFE 自执行，暴露 `window.SyncUI` 和 `window.LANSync`。

| 符号 | 说明 |
|------|------|
| `window.LANSync.open()` | 打开同步菜单（从设置页调用） |
| `window.SyncUI.showMenu()` | 显示菜单 |
| `window.SyncUI.startHost()` | 发送数据 |
| `window.SyncUI.startClient()` | 接收数据 |
| `window.confirmSyncMode(mode)` | 确认同步方式 |
| `compressStr(str)` / `decompressStr(b64)` | SDP 压缩/解压 |
| `createHost(callbacks)` | 创建发送端 RTCPeerConnection |
| `createClient(offerB64, callbacks)` | 创建接收端 RTCPeerConnection |

> `receiveAndMerge` 的 replace 分支会先 `DataStore._markBulk('lan-replace')`——整体替换账本必须让云端同步知道（RULES #21）。

---

### 24. `24-diagnostics.js` — 数据诊断工具

| 符号 | 说明 |
|------|------|
| `DIAG.logOperation(code, details)` | 记录操作日志 |
| `DIAG.compareWithStorage()` | 对比内存与 localStorage 数据一致性 |
| `DIAG.getStorageInfo()` | 获取存储用量信息 |
| `DIAG.exportDiagnosticReport()` | 导出诊断报告文本 |
| `DIAG.showRecordRaw(id)` | 显示记录的原始 JSON 数据 |
| `DIAG.getDiagnosticLog()` | 获取操作日志 |
| `DIAG.exportDiagnosticLog()` | 导出操作日志文件 |

---

### 25. `25-page-guides.js` — 页面引导系统

| 符号 | 说明 |
|------|------|
| `PAGE_GUIDES` | 8 个页面的引导内容（含 simple/detailed 双模式） |
| `function showPageGuide(pageKey)` | 打开指定页面的引导弹窗（默认简洁模式） |
| `function toggleGuideMode()` | 切换简洁/详尽模式 |

---

### 26. `26-split-bills.js` — 分摊收款系统

| 符号 | 说明 |
|------|------|
| `SplitEngine` | 分摊引擎：账单增删改查、`getSplitBillForRecord`/`getSplitBillUnpaid` 关联查询、`getPendingSummary` 待收汇总、`applyRecordEditToBill`/`setBillCategory` 记录-账单同步、`deleteSplitBillWithRecords` 联动删除 |
| `openSplitBillEditor(billId, fromRecords)` | 分摊设置编辑器。含**日期时间 / 备注 / 总额 / 分类 / 标签**等流水字段（流水页点分摊记录跳的就是这里），保存时同步关联流水；`mode`（平均 / 自定义）与 `selfUnknown` 均落盘，重开保持原样 |
| `archiveSplitBill` / `unarchiveSplitBill` / `convertSplitBillToRecord` | 已结清账单的归档 / 恢复 / 转为普通记账记录 |
| `openSplitCenter` / `closeSplitCenter` | 追账中心（三个页签：按人员 / 按账单 / 已结清归档；增量更新已还状态） |
| 配套样式 | `src/css/14-split.css`（分摊表单/追账中心/编辑器/部分还款） |

**归档语义**——`archived` 的账单不再计入 `getSplitUnpaid()`（待收回总额），因为卡片一归档就移除了还款控件，挂在那里的欠款再也无法结清；但**已收回**的金额（`getSplitContrib`）与他人份额（`getSplitOthers`）保持不变——收到的钱是既成事实，月度净支出的口径不能追溯变化。想继续追账就点「恢复」。

**追账中心只回答「谁还欠我钱」**——「按人员」「按账单」两个视图只列还没收齐的：
- 「按人员」只列还欠钱的人，展开只列**他还欠**的账单；已归档账单的行一概不出现，全部还清的人不出现（`_splitOwedContacts`）；
- 「按账单」只列**未归档、且还有人欠钱**的账单；
- 已还清但未归档的账单 + 已归档的账单，都放在第三个页签「已结清归档」（`_splitClosedBills`，已还清的排前面——它们在等你决定归档 / 删除 / 转记录），**归档 / 删除 / 转记录 / 恢复的入口只在这里**，所以藏起来不会让这些操作失去入口；两个视图页尾有一行提示指向它；
- `getPendingSummary()` 一律跳过已归档账单（与 `getSplitUnpaid` 同口径），所以总览横幅、追账中心汇总和两个列表不会各说各话（旧数据里「已归档却仍欠款」的账单曾把待收总额虚增）；
- 勾选「已还」后的就地刷新会**保留刚勾的那一行**（卡片头显示「已全部还清」），误点可立即撤销；下一次渲染才消失。卡片按自己的 key（`contactId` 或 `anon:姓名`）查找——匿名参与者以前按 `contactId` 找永远找不到。
- 回归网：`tests/split-center-visibility-test.js`。

**`payer` 字段**——目前恒为 `'self'`，五处分摊统计都硬过滤 `b.payer !== 'self'`。任何非「记账页新建」来源的账单都没有这个字段，所以 `_normalize()` 会补齐它。将来若真要支持「别人垫付」，再启用过滤语义。

**部分还款（金额模型）**——参与人记 `share`（应还）+ `paidAmount`（已还）；`paid` 布尔值变成派生值但**仍然写入**，所以 Excel 导出、局域网同步和任何旧读取点看到的 `paid` 依旧正确。只有布尔值的老账单读作「全有或全无」，无需迁移。

| 符号 | 说明 |
|------|------|
| `partShare` / `partPaid` / `partOwed` / `partSettled` | 参与人金额读取。`partPaid` 优先读 `paidAmount`，缺失时回退到布尔 `paid` |
| `withPaidAmount(p, n)` | 唯一的写入口，把金额夹进 `[0, share]` 并同步派生 `paid` |
| `setSplitPaidAmount(billId, key, n)` | 单人单笔直接设定已还金额（也是撤销路径）。返回 `{ ok, error }`；金额超过 `share` 一律拒绝；账单已归档但不再结清时自动取消归档 |
| `allocateRepayment(amount, rows, mode, manual)` | 一笔钱冲抵多张账单。`mode` = `even`（平均分配，某笔还满后余额自动再分给其余）/ `ordered`（按日期先后逐笔还清）/ `manual`（逐笔手填）。**全程整数分运算**，反复拆分不丢厘 |
| `applyRepayment(alloc)` | 落盘。写入时**重新读一遍账单再夹一次**，预览过期也不可能把人还超 |
| `openSplitReceive(key)` / `openSplitPartial(billId, key)` | 收款登记对话框（全选 / 全不选 / 反选 + 三种分配方式 + 实时预览）/ 单笔已还金额设定 |

口径：`billContrib`、`getPendingSummary`、`getSplitBillUnpaid` 以及 `StatsEngine._splitContribBetween`（实收）/ `_splitUnpaidBetween`（未收）/ `_splitContribByDay` 全部按金额计算，一个人可以同时出现在「已收」和「未收」两边。数据指纹（`02-datastore.js`）含 `paidAmount`，否则局域网同步察觉不到还款。

> ⚠️ 已知限制：局域网同步的合并只**新增**本地没有的账单，不更新已存在的（`23-lan-sync.js`），因此在另一台设备上登记的还款不会覆盖本机同一张账单。

---

### 27. `27-purchase-plans.js` — 大额分期消费计划

| 符号 | 说明 |
|------|------|
| `openPlanCenter` / `openPlanEditor` | 大额计划中心（列表+进度条+本月占用汇总）/ 新建与编辑表单（三模式切换、月供预览、起止区间提示） |
| `parsePlanMonth(key)` | `YYYY-MM` 严格解析。月份必须 1–12、年份必须落在 `PLAN_YEAR_MIN..MAX`（1970–2200），否则返回 `null`。保存前必过这一关，**不信任表单值** |
| `monthSelectHtml` / `readPlanStartMonth` / `setPlanStartMonth` | 年 + 月两个 `<select>` 组成的起始月选择器，替代 `<input type="month">` |
| `planMonthShift(key, n)` | 月份偏移（跨年正确），用于「本月 / 下月」快捷键与起止区间计算 |
| `syncPlanRecords()` | `credit` 模式的真实还款流水回填。从 `startMonth` 循环而非递增计数，跳月/补建历史计划也能逐期补齐；靠 `planId`+`planMonth` 幂等。**只增不改**——计划改过之后的旧流水靠 `rebuildPlanRecords` |
| `backfillPlanRecords(plan, nowMonth)` / `rebuildPlanRecords(planId)` | 前者是 `syncPlanRecords` 里"给一个计划补齐缺的期"的那一段。后者：编辑信用卡计划时，只要总额 / 期数 / 起始月 / 记账分类 / 名字有一样变了（`savePlanEditor` 在更新前比对），就把该计划的旧流水全删再按新计划重写——否则流水、进度条、计划总额各说各的，起始月后移还会留下孤儿流水。只改备注、图标不动流水。回归网：`tests/batch3-fixes-test.js` |
| `leafCategoryOptions(selectedId)` | 分期计划的记账分类下拉。**只列支出类叶子**（收入类会让每期被记成收入）；旧计划存的是收入类时，下拉第一项是空的"请选择分类"，不悄悄换成列表第一项。`savePlanEditor` 对收入类也直接拒绝 |
| `payoffPlanNow(planId)` | 逾期弹窗的"一次性补齐"。写入的本月覆盖额 = `getState().remaining` + 本月已自动还的那份（覆盖额**替换**本月自动还款，不是追加） |
| `checkPlanEvents()` | 完成提示与逾期弹窗（延期 / 一次性补齐 / 放弃）。一次只弹一个，且不覆盖已打开的其他弹窗 |
| `renderPlanOverviewCard(month)` | 总览页入口卡片，无活跃计划时返回空串 |
| `planBootstrap()` | 自注册启动钩子。**不能从 `22-init.js` 直接调用**——`build.sh` 按文件名拼接，22 先于 27 执行 |
| 配套样式 | `src/css/15-plans.css`（计划卡片/进度条/模式选择器/编辑器/月份选择器） |

**为什么不用 `<input type="month">`**——它在不支持的浏览器（如 Firefox 桌面版）上退化成纯文本框，`2026-13` 能原样存进去；而在支持它的浏览器上，输入非法值时字段会**静默清空**，用户不知道发生了什么。两个 `<select>` 在所有浏览器长得一样，结构上不可能产出第 13 个月，也不会丢掉已选的值。

**编辑器边界**（`savePlanEditor` 逐条校验，任一不过则不落盘）：

| 项 | 限制 |
|----|------|
| 名称 | 非空 |
| 金额 | `> 0` 且 `≤ PLAN_AMOUNT_MAX`（99,999,999），存储前 `round2` |
| 期数 | 整数 `1..PLAN_MONTHS_MAX`（120）；`extendPlan` 延期后的总期数同样受此上限约束 |
| 起始月 | 过 `parsePlanMonth`；月份 1–12、年份 1970–2200 |
| 分类 | 仅 `credit` 模式必填 |

下拉框只列出「今年 −10 ~ +15」，但校验放宽到 1970–2200——这样打开一个更早开始的旧计划时，它的起始月仍然可选、可原样保存，不会被静默改成本月。

图标是 `#planIcon` 自由文本框（任意 Emoji / 文字，`maxlength=8`），旁边的「常用图标」按钮展开 `EMOJI_GRID` 预设网格；两条路径都可用，预设只是快捷方式。

计算部分不在本文件，见 `04-stats-engine.js` 的 `PlanMath`：

| 符号 | 说明 |
|------|------|
| `PlanMath.computeUpTo(month)` | **台账不存储，逐月重放推导**。实际还款额是当月收入/账单/流水的纯函数，因此跳月不漏、改旧账自动重算。按 `DataStore._rev` 记忆化 |
| `PlanMath.getVirtualDue(month)` | 本月应从可支配预算中扣除的月供（**不含 `credit`**——它的真实流水已在 `monthTotal` 里起作用，再扣一次是双重计算） |
| `PlanMath.getVirtualDueByPlan(month)` | 同一个数字逐个计划拆开：`[{plan, due}]`（active 的 save / borrow）。统计页图表勾选「含固定账单」时用它把「大额计划本月预计金额（存 / 还）」列成单独的块 |
| `PlanMath.getVirtualPaid(month)` | 本月实际被计划消耗的金额（钱不够时小于应付），用于算「可自由支配储蓄」 |
| `PlanMath._allocate(month, surplus)` | 还债优先瀑布（按结束月升序）：save / borrow 取 `min(应付, 剩余)` 并从结余里扣；信用卡分期取全额但**不**从结余扣（流水已在预计支出里）。`getForecast` 与 `afterPlans` 共用，计划中心和各页的预计储蓄不会各算各的 |
| `PlanMath.afterPlans(month, surplus)` | 一个（可为负的）月末结余拆成 `{reserved 计划拿走, free 真正算储蓄}`。储蓄目标要在计划之后才算（目标与计划在 `getSpendablePlan` 里是各自独立的预留，瀑布又是还债优先），所以目标环 / 目标达成率 / 假设分析都拿 `free`。`getForecast` 另返回 `reservedPay`（= 总预计还款里真正出自结余的部分） |
| `StatsEngine.getSpendablePlan(month, opts)` | 可支配额度链的唯一出口，原先在 6 处复制粘贴。`opts` 供 What-If 传入假设收入/账单/储蓄目标 |

结算瀑布（**还债优先**）：`结余 = max(0, 收入 − (当月支出 + 未付计划账单))` → 按结束月升序还债，`本期应还 = 剩余 ÷ 剩余期数` → 余下的才算储蓄。欠款自动摊入剩余期数。

---

### 28. `28-cloud-sync.js` — 可选云端同步

IIFE，导出 `window.CloudSync`：`notify` / `markBulk` / `isEnabled` / `renderCard` / `syncOnce` / `boot` / `disable` / `ui`；`_cfg` / `_keys` / `_state` / `_approvals` / `_t` 仅供测试与诊断，不是稳定 API。默认关闭：`boot()` 只读 `budgetSyncMeta` 一个键，未启用时不发请求、不注册监听器 / 定时器。设计见 `docs/superpowers/specs/2026-09-28-cloud-sync-design-v2.md`，服务器见 `supabase/migrations/`，安全与协议见 `docs/ai/REFERENCE.md` §安全。

| 符号 | 说明 |
|------|------|
| `CFG` / `K` | 常量（后端 URL、公开 key、防抖 3 秒 / 最长 30 秒、启动延迟 2 秒、超时 20 秒、重试 3 次、4 MiB 上限、批量删除阈值 20 条 / 50%）与 localStorage 键名表 |
| `SyncError(code, detail)` | 统一错误类型；`errText(code, detail)` 转成本地化文案 |
| `crc8` / `b32encode` / `encodeSecret` / `decodeSecret` | 恢复码：16 字节 ↔ 28 位 Crockford Base32（含 CRC-8）；`decodeSecret` 容忍空格 / 连字符 / 大小写与易混字符 |
| `deriveKeys` / `getKeys` | HKDF-SHA256 派生 `authHex` 与不可导出的 AES-GCM `encKey`（缓存于 `keyCache`） |
| `sealLedger(json, keys, version)` / `openLedger(b64, keys, version)` | gzip（可用时）+ AES-GCM 加解密；AAD 绑定 keyHash 与版本号，防替换 / 回滚拼接 |
| `gzip` / `gunzip` / `packSnapshot` / `unpackSnapshot` | 压缩；后两者用于本机备份快照 |
| `contentHash` / `localHash` | 规范化内容哈希（按 `_rev` 缓存），判断「本机自上次同步后有没有改」 |
| `rpc(name, body)` | 唯一的网络出口：`fetch` 到 `CFG.URL`，`apikey` 头，AbortController 超时，网络错误退避重试 |
| `withLock(fn)` | 单飞：先看 `inflight`，再 Web Locks（回退 localStorage 锁，60 秒过期）。已有一轮在跑返回 `{status:'busy'}` 并登记 `rerun`（500ms 后补跑） |
| `syncOnce(reason)` → `runSync(reason)` | 同步一轮：拉取 → 回退检测(G4) → 空账本(G1) → 三方合并 → 批量删除(G2) → 写入本机并读回(G6) → 推送(条件写入，冲突则重来，最多 3 次) → `commitSynced`（先写基准副本，再写元数据） |
| `parseRemote` / `isPristine` / `counts` | 结构校验(G5)（只校验结构，不做 `sanitizeIncoming`）/ 判断本机账本是否还是出厂状态 / 统计 |
| `applyToLocal` / `snapshot` / `commitSynced` / `loadBase` / `pushLedger` / `pushError` | 写入本机（失败自动还原）/ 备份或合并前快照 / 提交 / 读基准副本 / 推送（`too_fast` 等 2.1 秒重试一次）/ 错误映射 |
| `markBulk` / `readBulk` / `clearBulk` / `requestBulk` / `requestMassDelete` / `resolveAwaiting` | G3 与 G2：登记批量替换、弹窗询问「以本机 / 以云端 / 稍后」、处理选择 |
| `notify` / `onVisible` / `onOnline` / `activate` / `deactivate` | 触发器：编辑防抖、回到前台（5 秒节流）、网络恢复 |
| `prepareCreate` / `prepareLogin` / `establish` / `establishExisting` / `confirmFirstMerge` / `enableWith` | 启用 / 登录向导：先本机备份，再创建（需邀请码）或恢复 / 首次合并，成功后才落盘恢复码与元数据 |
| `disable` / `deleteCloudCopy` / `listHistory` / `fetchVersionJson` | 关闭同步 / 删除云端副本 / 历史版本 |
| `renderPill` / `renderCard` / `renderCardBody` / `refreshCard` / `statusInfo` | 顶栏状态胶囊（插在 `.guide-btn` 前）与设置卡片。**未登录只有两个入口按钮**，登录后才出现其余功能 |
| `ui.*` | 界面动作：`openEnable` / `enableStep2` / `enableCheck` / `enableGo` / `copyCode` / `cancelWizard` / `openLogin` / `loginCheck` / `loginGo` / `mergeGo` / `syncNow` / `showCode` / `openHistory` / `exportVersion` / `exportSnapshot` / `clearConflicts` / `confirmDisable` / `doDisable` / `confirmDeleteCloud` / `doDeleteCloud` / `showAwaiting` / `resolve` |
| `refreshUI()` | 同步写入本机后刷新当前页（`refreshCurrentPage()`；记账页除外，避免冲掉正在输入的表单） |

**三方合并 `DataStore._merge3(base, local, remote)` 规则：**
- 按规范化序列化判断每个字段 / 条目「哪一侧相对 base 改了」：只有一侧改（含删除）→ 采用改动方；两侧都改 → 对象递归，数组按 id 对齐（无 id 的条目按内容；参与人按 contactId / name；重复键编号）
- 分摊还款 `paidAmount`：两侧各自的增量**累加**，再经 `SplitEngine.withPaidAmount` 夹到应还额以内（只在字段存在时；旧版仅有布尔 `paid` 的参与人不动）
- 删除 vs 修改 → 保留修改并记入冲突列表；`updatedAt` 较新者胜，相同则本机；`colorIndex` / `lastActiveMonth` 取大；`savingsTarget` / `whatIfParams` 整体取舍（不逐字段拼，以免拼出没人选过的组合），且不算冲突
- 账单链修复：冲突保留下来的账单，恢复其关联记录；孤儿记录恢复其账单；计划记录按 (planId, planMonth) 去重（保留最小 id）；记录排序稳定
- `base === null`（第一次合并）→ 并集，需用户在向导里确认摘要

---

### 29. `29-changelog.js` — 版本公告

启动时（或 PIN 解锁后）若检测到用户还没看过某些公告，弹一次说明弹窗。

| 符号 | 说明 |
|---|---|
| `Changelog.register(entry)` | **通用注册口**：按 `id` 追加或替换一条公告，自动按 `date` 降序插入 |
| `Changelog.all()` / `pending()` / `pendingCount()` | 全部公告 / 未读的那部分（已读标记之上的切片） |
| `Changelog.lastSeenId()` / `markSeen(id)` | 读写已读标记 |
| `Changelog.cmpVersion(a, b)` | 数值版本比较，**只给测试用**（断言没有条目超前于 `APP_VERSION`） |
| `Changelog.checkAndShow()` | 启动钩子（`22-init.js` 两条路径各调一次） |
| `Changelog.open()` | 设置页手动浏览**全部**公告，**不写**已读标记 |
| `Changelog.next()` / `prev()` / `close()` | 弹窗内左右切换 / 关闭 |
| 配套样式 | `src/css/17-changelog.css`（`.cl-banner`, `.cl-body`, `.cl-arrow`, `.cl-content`, `.cl-item`, `.cl-counter`） |

**已读标记与版本号无关（重要）**：`APP_VERSION`（`01-constants.js`）只负责显示，**升版本号本身不触发任何公告**。标记记的是**条目 `id`**（存 `localStorage` 的 `budgetAppLastSeenChangelog`，明文、PIN 锁着时也能读），`pending()` 就是「注册表里排在它上面的那几条」。若按版本号比较，则任何没有升版本号的发布将**永远无法被公告** —— 用户标记读过 3.3.0，往 3.3.0 里加的新功能因 `3.3.0 > 3.3.0` 为假而永不弹出。

> 因此 `cmpVersion` 存在但**不在运行路径上**。它的唯一用途是让 `tests/changelog-test.js` 能断言「没有哪条公告声称了比 `APP_VERSION` 更高的版本」。

**发版流程（可复现性）**：在 `CHANGELOG` 头部插一条（新 `id`，填当前 `APP_VERSION`）→ 补中英文 i18n → `bash build.sh` → `node tests/changelog-test.js`。测试会挡住 `id` 重复、`date` 没按降序插、有条目 `items` 为空、以及版本号超前这四种错误。**要不要真的升 `APP_VERSION` 是另一个独立决定。**

> 弹窗走 `ModalQueue`（`07-ui-core.js`）优先级 9，是最低的一档：它永远排在云同步冲突（1）、计划逾期（2）、月初结转（3）之后，且**不抢占**已经显示的弹窗 —— 这正是 commit `107d6e8` 修过的「弹窗互相吞」故障。
>
> `21-month-rollover.js`（500ms 后弹）与 `27-purchase-plans.js`（解锁后 800ms 弹）**也已接入该队列**，各一处包裹。原因：它们原先直接调 `showModal()`，正好落在公告显示之后，会把公告覆盖掉；而公告在**显示时**就写了已读标记（见下），被吞掉就**永远不会再出现**。`28-cloud-sync.js` 未接入 —— 它自己已有 `MutationObserver`（`:1221`）会让路。

**已读标记在「显示时」写，不在「关闭时」写**：关闭弹窗与「让队列里下一个上位」发生在**同一个 mutation 批次**里，「关闭时写」会静默失效。代价是看完没关标签页也算已读。

---

## 数据流

```
用户操作
    ↓
Page Render Function (renderOverview / renderRecords / ...)
    ↓  reads
DataStore / StatsEngine / SimulationEngine
    ↓  writes
localStorage ←→ DataStore
    ↓
Canvas Drawing Functions / DOM innerHTML
```

## 全局共享状态

经过 IIFE 重构后，大部分状态变量不再是全局的。只有被 HTML `onclick` 或其他文件引用的符号才通过 `window.*` 显式导出，其余锁在 IIFE 内部。修改时注意在对应文件的 `// === EXPORTS ===` 区域增减导出项。

| 变量 | 定义位置 | 用途 |
|------|---------|------|
| `DataStore` | `02-datastore.js` | 数据层单例 |
| `StatsEngine` | `04-stats-engine.js` | 统计计算 |
| `SimulationEngine` | `05-simulation-engine.js` | 假设分析模拟 |
| `currentTab` | `06-router.js` | 当前页面标签 |
| `selectedCategoryId` | `09-category-picker.js` | 分类选择器选中项 |
| `recordsFilter`, `recordsPage`, `batchMode`, etc. | `15-render-records.js` | 流水页状态 |
| `APP_VERSION` | `01-constants.js` | 版本号单一来源，**仅用于显示**（设置页页脚 / 诊断报告 / `<title>`） |
| `ModalQueue` | `07-ui-core.js` | 弹窗仲裁队列。`request(priority, id, showFn)` 按优先级排队，**不抢占**已打开的弹窗 |
| `Changelog` | `29-changelog.js` | 版本公告。`checkAndShow()` 走优先级 9；已读标记为 `localStorage['budgetAppLastSeenChangelog']` |
| `expandedCategories` | `16-render-categories.js` | 分类展开集合 |
| `statsMonth`, `statsDrillStack`, `showMonthCompare` | `17-stats-charts.js` | 统计页状态 |
| `budgetProgressSort`, `budgetProgressView`, `budgetMonitoredIds` | `12-budget-progress.js` | 预算进度状态 |
| `whatIfExpandStates`, `whatIfCompareExpandStates` | `20-what-if.js` | 假设分析展开状态 |
| `reportMonth` | `19-render-report.js` | 报告月份 |
| `_expandedChart` | `17-stats-charts.js` | 图表展开弹窗状态 |
| `_guidePageKey`, `_guideShowDetailed` | `25-page-guides.js` | 引导弹窗状态 |
| `DIAG` | `24-diagnostics.js` | 诊断工具单例 |
| `CloudSync` | `28-cloud-sync.js` | 云端同步单例（见 §28） |

---

## localStorage Schema

```json
{
  "records": [{ "id", "amount", "categoryId", "date", "note", "createdAt", "updatedAt", "excludeFromAvg" }],
  "categories": [{ "id", "name", "icon", "color", "parentId", "sortOrder" }],
  "budgets": { "YYYY-MM": amount },
  "categoryBudgets": { "catId:YYYY-MM": { "value": number, "type": "fixed"|"percent" } },
  "savingsTarget": { "type": "fixed"|"percent", "fixedAmount": number, "percent": number },
  "colorIndex": number,
  "billCategories": [{ "id", "name", "icon", "color", "sortOrder" }],
  "billAmounts": { "YYYY-MM": { "billId": amount } },
  "monthlyIncome": { "YYYY-MM": amount },
  "percentBase": "gross"|"net",
  "lastActiveMonth": "YYYY-MM",
  "whatIfParams": { "categoryAdjustments": {}, "globalAdjustment": {}, "hypotheticalCategories": [] }
}
```

账本之外的 localStorage 键：

| 键 | 用途 |
|---|---|
| `budgetAppData` | 账本（明文；启用 PIN 后锁定时被删除） |
| `budgetAppPinHash` / `budgetAppSalt` / `budgetAppDataEncrypted` | PIN 锁：哈希 / 盐 / 密文 |
| `budgetSyncMeta` | 云端同步状态：`state` / `version` / 上次同步时间 / 最近错误（`boot()` 唯一读取的同步键） |
| `budgetSyncSecret` | 恢复码（**明文**，所以与 PIN 互斥） |
| `budgetSyncBase` | 上次同步成功时的账本（gzip 快照），三方合并的基准 |
| `budgetSyncBackup` / `budgetSyncBackupTime` | 启用 / 登录前的本机备份（备份失败则不启用） |
| `budgetSyncPremerge` / `budgetSyncPremergeTime` | 每次合并写入前的本机快照 |
| `budgetSyncConflicts` / `budgetSyncBulk` / `budgetSyncLock` | 冲突记录 / 待处理的批量替换标记 / 无 Web Locks 时的单飞锁 |

---

## 测试

测试跑在 **构建产物 `index.html`** 上（用 jsdom 加载整页），所以**改完 `src/` 必须先 `bash build.sh` 再跑测试**，否则测的是旧代码。

```bash
npm i --no-save jsdom          # 唯一的测试依赖，不进 package.json
bash build.sh                  # 必须先构建
for t in tests/*.js; do node "$t"; done
```

每个文件独立可跑，退出码非 0 表示有断言失败。

| 文件 | 覆盖范围 |
|------|----------|
| `tests/export-coverage-test.js` | Excel / CSV / JSON 导出与导入合并的字段覆盖（E3/E7 用 RTCPeerConnection 桩驱动真实局域网路径） |
| `tests/data-integrity-fixes-test.js` | 导出/导入/同步 19 项修复的回归网，对应 `docs/data-export-fix-plan.md` §5 验收标准 |
| `tests/export-integrity-audit.js` | **审计报告生成器**（非断言测试，退出码恒为 0）：把铺满字段的数据推过六条路径逐字段 diff |

> 另有一套**不在版本库**的独立验证脚本：`technical/audit-20260815-scripts/`（`technical/` 在 `.gitignore` 里，只存在本机）。
> 2026-08-29 的复核靠它抓出 2 项误判，其 README 记录了当前结果与「如何驱动被 IIFE 关住的函数」的做法。丢了可惜，值得考虑纳入版本管理。
| `tests/hierarchy-test.js` | 统计页分类层级展开（1 层 / 2 层 / 全部）、饼图明细表 |
| `tests/plan-ui-test.js` | 大额计划：`PlanMath` 结算瀑布、预测、卡片渲染、图标选择器 |
| `tests/plan-editor-bounds-test.js` | 大额计划编辑器：月份选择器与全部边界校验（13 月 / 期数 / 金额） |
| `tests/partial-repayment-test.js` | 分摊部分还款：金额模型、三种分配方式、限制、收款对话框 |
| `tests/money-input-test.js` | 金额输入：从分开始填（逐位 / 退格 / 忽略小数点与字母 / 前导零 / 11 位封顶 / 全选覆盖）、粘贴按数字处理、程序赋值不被改写、聚焦规整；记账页前一天 / 后一天（跨月 / 跨年 / 闰日）与保存后保留日期（含分摊路径）；各处金额框（设置 / 流水筛选 / 编辑 / 预算 RM↔% / 假设分析含 ± 按钮 / 假设分类）；防漏：不得残留 `type="number"` / `inputmode="decimal"` 的金额框；第 9 节：`=` 算式（先乘除后加减 / 括号 / 全角符号 / 算不出来清空并提示 / 回车·点别处·保存·`onchange`·`oninput` 的时机 / 粘贴 / ± / 触屏符号键）（固定时钟，9 个变异验证过） |
| `tests/split-center-visibility-test.js` | 追账中心只列「还欠钱」的：已归档 / 已还清的账单与人不出现在两个视图里、都在「已结清归档」且入口不丢、`getPendingSummary` 不计归档、勾选后就地刷新可撤销、匿名参与者（固定时钟） |
| `tests/whatif-adjustment-test.js` | 假设分析：父分类上的 `±RM/天` / 设日均值 / 固定剩余总额按**整个分类**生效而不是每个叶子各一次；子分类优先、0 的下限作用于整体、按日均占比分摊、三层分类（固定时钟：剩 18 天） |
| `tests/savings-forecast-test.js` | 储蓄 / 预测口径（固定时钟 10-13）：预计结余 vs 预计储蓄（计划吃光结余时总览目标环 = 计划中心 = 0；够付 / 超支 / 信用卡分期不重复扣 / 多计划按截止日先后）；预测里已付账单不外推（含过去月份、近 30 天孪生、三项之和 = 预测数）；统计页本月还剩扣未付账单；近 30 天下统计 / 报告储蓄预测仍是当月口径；假设分析按各自结余重算瀑布；标题 / 公式措辞。7 个变异逐一验证会失败 |
| `tests/bill-toggle-test.js` | 「含固定账单」开关（含真点开关：矩形图 / 格子图 / 明细表随勾选刷新；勾选后图表里的固定账单归在独立的父级大块「月账单」下、房租水电等是它的子项，设了金额没记流水的按已付算（取较大者），另列「大额计划本月预计金额（存 / 还）」，这些不计入总数、不生成流水）：固定 = 账单分类 或 信用卡分期流水；饼图 / 格子图 / 矩形图 / 总览前五分类勾选含账单、取消去掉；日常可花预算扣分期、「剩余日常」不变；对账只看账单分类；模拟器仍按原口径（固定时钟） |
| `tests/rolling30-test.js` | 「近 30 天」范围（固定时钟 11-04，00:10 / 14:30 / 23:50 各跑一遍）：窗口按整天（第一天一大早、今天深夜都算，与流水页同一批）、日合计铺满 30 格、关掉含固定账单后日均不含账单、没付的账单不被上月房租抵掉、总览 / 报告的预算环与「本月还剩」按本月、近 30 天不拿 30 天花费比月度分类预算（报告 / Top5）、统计页最高消费日标签、帮助文字 |
| `tests/daily-average-test.js` | 「日均」只有一个定义：报告页与总览 / 统计同值、滚动 30 天尊重「不计日均」、月度 × 已过天数 = 滚动 × 30（固定时钟） |
| `tests/structure-fixes-test.js` | 分类颜色继承与自定义图标、分摊编辑器字段、饼图标签几何 |
| `tests/changelog-test.js` | 版本公告：已读标记切片、提示条、左右箭头（只有一条时也渲染但禁用）、**弹窗不抢占**（`107d6e8` 回归网）、**月初结转提醒不吞掉公告**、手动浏览不写标记、注册表不变量（id 唯一 / date 降序 / 无空 items / 无超前版本号） |
| `tests/category-waffle-test.js` | 分类格子图：视图切换与持久化、与饼图共用数据/配色、下钻、密度独立、展开弹窗、标签格子图回归 |
| `tests/category-treemap-test.js` | 分类矩形图：squarify 布局（面积正比、铺满、长宽比、越界）、按层级嵌套、子框在父框内、下钻、展开弹窗、canvas 分辨率跟随渲染尺寸 |
| `tests/batch2-dates-test.js` | 审计第二批的回归网（144 条）：日期与时区（今日 / 昨日 / 近 7 天 / 近 30 天、自定义范围的起止两天、清空日期框再保存）、月初结转（只设收入不设账单）、没设月收入时不说"预计超支"、统计页"剩余 N 天"只在看当前月时出现、报告页在近 30 天与按月之间切换、假设分析在近 30 天模式下仍按本月、流水页近 30 天日期范围每次按今天重算。**会自己再启动三次子进程**，分别在本机时区 / `TZ=UTC` / `TZ=EST5EDT` 下各跑一遍（这台 Windows 的 Node 只认 `UTC`、`EST5EDT` 这类名字，认不得 `Asia/Kuala_Lumpur`，所以"马来西亚"那一遍靠本机本身就是 UTC+8），每个时区又用"凌晨 02:30"和"晚上 22:30"两个假时钟各跑一遍——两个方向的错位出现在不同的钟点 |
| `tests/calc-consistency-test.js` | 审计 H-08 ~ H-12 的回归网（56 条，固定时钟 10-13）：报告页总支出 / 圆环与总览同一个比（总支出对**月收入**，不是对已扣过账单的日常额度）、真超支仍标红、没设收入不标红；假设分析的日均基数不含"不计日均"大额和分期（取消消费 → 月支出恰好等于已花；−10% 只动日常；不调整 = 趋势）；分摊账单的他人份额只扣自己那笔（水电分摊、分摊的大额、午餐很少时日均不为负、近 30 天孪生）；百分比分类预算在报告页 / 总览 Top5 / 子分类校验里按 RM 比较；总览"本月还剩"（原名"累计已存"）不随「含固定账单」开关变化 |
| `tests/batch3-fixes-test.js` | 审计 H-13 ~ H-17、H-28、H-30 ~ H-33 的回归网（75 条，固定时钟 10-13）：逾期弹窗"一次性补齐"点完剩余为 0（含本月已手动记过一笔的情况）；编辑信用卡分期后旧流水跟着变（金额 / 期数 / 起始月 / 分类 / 名字，只改备注不动流水）；分期分类下拉没有收入类、旧计划存的收入类不被悄悄换掉；记账页分摊切回均分后份额与预览都不再用隐藏的金额；分摊编辑器改总额后已结清的人只算已还的那份（与流水页路径一致，动过勾选框才按新份额）；合并导入不抹掉本机同月的其他账单项（含局域网同步那条路径）；统计页"在流水页查看"、清除筛选后再跳；编辑流水选分类不丢已改的内容；自定义范围 / 近 30 天下改层级、下钻图和表同一批数；卡片视图批量选择不弹编辑框、轻点不滑出删除条、批量模式划过不报错 |
| `tests/xlsx-formula-test.js` | Excel 导出的每个公式**重算一遍**，必须等于文件里写好的值（`fullCalcOnLoad` 让 Excel 一打开就重算，所以重算出来的才是用户看到的）。内置一个小公式求值器，直接算 SpreadsheetML 里的 R1C1 公式（SUM / AVERAGE / MIN / MAX / COUNT / COUNTIF / SUMIF / SUMPRODUCT / IF 和数组运算）。五个场景：默认分类带子分类 + 两个月 + 收入、储蓄目标大于预算、没设预算、空账本、只有收入；另有几个"独立期望值"断言防止缓存值和公式一起错。`xlsx-export-test.js` X5 只验证 R1C1→A1 的写法，不验证算得对不对 |
| `tests/batch1-fixes-test.js` | 审计第一批修复的回归网（106 条）：分类合并 / 成环不卡死、外部数据里的文字不许变成页面元素或代码（对 14 个页面 / 弹窗扫描 `[id^="pwn_"]`，并对每个 `onclick` 逐个 `new Function()` 校验语法、点一遍带攻击者名字的按钮）、本地账本损坏不被覆盖、畸形文件不清库、导入记录校验、月收入 0 不被预算改回、删除根分类、连续删除后撤销只撤自己、多标签页同步、云端 `version` 必须是整数。用 `vm.runInContext(..., { timeout })` 跑可能死循环的调用，失败时是断言失败而不是整个测试卡住 |
| `tests/pin-lock-test.js` | PIN 锁不丢数据：设 PIN → 继续记账 → 锁定 → 解锁 / 改 PIN / 关 PIN / 重新打开标签页，各路径一条不少；读回校验失败时明文原样保留（22 条，驱动真实界面函数） |
| `tests/merge-category-test.js` | 合并分类弹窗（17 条）：选好目标后按钮写明合并到谁、改选跟着换；选好后点展开箭头 / 在搜索框输入，按钮不再变回灰色；重新打开不带旧目标；确认后记录改归到目标、原分类被删；合并到自己的子分类仍被拒绝 |
| `tests/cloud-merge-test.js` | 三方合并 `_merge3`：一侧改 / 删、删 vs 改、还款累加与夹取、旧版布尔参与人、账单链修复、计划记录去重、`savingsTarget` 原子性、与合并顺序无关的收敛（52 条） |
| `tests/cloud-sync-test.js` | 云端同步整体（233 条）：恢复码、加解密与 AAD、内存版服务器 `FakeCloud`（镜像 SQL 语义）上的多设备收敛、失败矩阵（断网 / 超时 / 5xx / 冲突 / 限流 / 超大 / 回退 / 篡改）、G1–G6 防护、触发器与单飞、与 PIN 互斥、向导界面、i18n 键齐全 |

写测试时注意：

- **canvas 要打桩**。jsdom 没有 2D 上下文，所有测试都在 `beforeParse` 里替换 `HTMLCanvasElement.prototype.getContext`。要断言绘制结果（如饼图标签位置）就用记录型上下文捕获 `fillText`。
- **联系人按姓名排序**（`getContacts()` 用 `localeCompare`），所以分摊的人员行**不能按下标定位**，要按 `data-*` 里的 contact key 找。
- **格子图的图例要等动画跑完**（约 1 秒：30 批 × 20ms + 400ms 弹入）才会写进 DOM。别用固定 `setTimeout` 等——机器一忙就会假失败，用轮询（见 `category-waffle-test.js` 的 `waitFor()`）。
- **下钻状态要用 `window.getDrillCategory()` 读**，别去改 `window.statsDrillStack`——它只是模块内数组的别名，重新赋值会切断别名，之后读到的是你自己那个空数组。
- **依赖「今天」的测试要固定时钟**：在 `beforeParse` 里把 `w.Date` 换成一个无参构造返回固定时刻的子类（见 `whatif-adjustment-test.js`）。否则月底最后一天「剩余天数 = 0」，所有「省了多少钱」的断言都空转成 0；`cloud-merge-test.js` 的 `lastActiveMonth 取大` 就是随日期漂移的既有失败。
- 断言要能真的失败。加完一条断言，先把源码改坏验证它会 FAIL，再改回来——否则容易写出恒真的断言。
- **jsdom 没有 `crypto.subtle` / `CompressionStream`**：在 `beforeParse` 里注入 Node 的 `webcrypto`、`Blob`、`Response`、`CompressionStream`、`DecompressionStream`，跑的仍是 App 里真实的加密代码。
- **网络用 `FakeCloud` 桩**：`fetch` 桩按 `<meta>` 里的 CSP `connect-src` 白名单放行，白名单外的域名直接失败——顺带测了 CSP 与 `CFG.URL` 没有漂移。`FakeCloud` 必须与 `supabase/migrations/` 里的 SQL 语义保持一致（版本号、`too_fast` 2 秒、4 MiB、历史 5 版）。
- **两台设备 = 同一 Node 进程里的两个 JSDOM 窗口**（各有独立 localStorage）。jsdom 没有 `navigator.locks`，所以走的是 localStorage 锁回退路径；服务器的 2 秒限流用假时钟推进，不要真 `sleep`。
- **手动 `syncOnce()` 可能返回 `busy`**：改动后 3 秒防抖会触发自动同步，手动调用恰好撞上就是 `busy`（设计如此，并登记补跑）。写测试 / 脚本时循环到不是 `busy` 为止，别把它当失败。
- **jsdom 的 `AbortSignal` 不能传给 Node 原生 `fetch`**（跨实例类型检查失败）：要把窗口接到真实网络时，桥接处先去掉 `signal`。
- **别对活账本里的记录 `delete r.id`**：设置页诊断会遍历它并崩溃；需要缺 id 的样本就先深拷贝。弹窗内容比调用晚一个 tick 才出现，断言前先 `await`。
- 变异验证做法：逐条把关键防护改坏（读回校验、备份先行、G1–G6、三方合并各规则、PIN 的重新加密与读回），跑对应套件确认**会 FAIL**，再改回来。注意脚本自身崩溃也要算作失败，别只数断言行。
- 真实服务器端到端脚本**不在版本库**（要消耗一次性邀请码并写真实数据）；验证记录见设计文档 v2 §5.5。

---

## 修改指南

### 添加新功能
1. 确定属于哪个功能域，在对应的 JS 文件中添加函数
2. 如果需要新样式，在对应的 CSS 文件中添加
3. 运行 `bash build.sh`，再跑 `tests/` 下的测试

### 修改现有功能
1. 在 `src/js/` 的对应文件中找到函数
2. 修改后运行 `bash build.sh`，再跑 `tests/` 下的测试

### 添加新页面
1. 在 `src/index.html` 中增加 `<section class="page-section" id="page-xxx">`
2. 在 `src/js/` 中创建渲染函数（如 `function renderXxx()`）
3. 在 `06-router.js` 的 `navigateTo()` 和 `pageTitles` 中注册
4. 在 `src/index.html` 的侧边栏和底部导航中添加 tab 项
5. 运行 `bash build.sh`

---

## 🔄 通用作业工作流

> 本文档描述在整个项目中 **任何类型任务** 下的 AI Agent 协作方式。不限于编程，适用于写文档、做研究、整理文件、设计方案等所有场景。
> 规范来源：[`orchestration-flow` skill](https://opencode.ai)（全局 skill 已安装）。项目级参考见 [`docs/ai/WORKFLOW.md`](./docs/ai/WORKFLOW.md)。

### Agent 生态

| 角色 | 职责 | 关键约束 |
|------|------|---------|
| **User** | 提出需求、验收、终审决策 | — |
| **Director** | 规划、分派、审查 | 绝不执行（无 write/edit/bash） |
| **Team-Leader** | 执行协调：拆解、分派、汇总、写日志 | 不能调 subagent 调 subagent |
| **Explore** | 快速搜索代码/文件 | 只读 |
| **Researcher** | 搜索网页获取信息 | 只读、不写文件 |
| **Writer** | 写和改文档 | 不跑代码 |
| **Tester** | 运行测试、报告问题 | 只测不修 |
| **UI-Agent** | 美化格式 | 不改内容 |
| **Organizer** | 组织文件结构 | — |

### 通用 7 阶段流程

```
① 接收澄清 → ② 规划 → ③ 设计(可选) → ④ 交办 → ⑤ 执行 → ⑥ 审查 → ⑦ 交付
```

- **① 接收与澄清** — User → Director，需求不清则提问（一次一个问题）
- **② 规划** — Director 拆成任务列表（含 agent-type 标签、依赖、验收标准）
- **③ 设计（可选）** — 复杂任务才走设计流程，简单任务跳过
- **④ 交办** — Director `task` 调 Team-Leader，传递任务包 + 上下文
- **⑤ 执行** — Team-Leader 拆解 → 按 agent-type 分派 → 收集结果 → 写日志
- **⑥ 审查** — Director 逐项检查（需求满足、遗漏、质量、日志、越权）
- **⑦ 交付** — Director 向 User 呈现结果摘要

### 弹性裁剪

| 任务类型 | 走哪些阶段 |
|---------|-----------|
| 修 bug / 改文案 | ① → ②(简) → ④ → ⑤ → ⑥ → ⑦ |
| 写文档 / 做研究 | ① → ② → ④ → ⑤ → ⑥ → ⑦ |
| 新增小功能 | ① → ② → ③(简) → ④ → ⑤ → ⑥ → ⑦ |
| 大版本/大功能 | ① → ② → ③(完整) → ④ → ⑤ → ⑥ → ⑦ |

> **版本号规则**：`vA.B.C` — A 由人类决定，AI 只可调整 B（中规中矩更新）和 C（令人羞耻的小修复）。
