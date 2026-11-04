# 📋 21 条规则 Checklist

> 每条规则含：**规则编号 + 一句话规则 + 为什么这样做**
> 修改前快速过一遍，确保没有踩雷。

---

## 🎨 UI 规则

### #1 移动端适配
**所有 UI 修改必须同时考虑桌面端 + 移动端。**
- 1024px 断点：≥1024px 显示侧边栏，<1024px 显示底部导航栏
- 使用 `safe-area-inset-bottom` 适配刘海屏
- 触控元素加 `-webkit-tap-highlight-color: transparent` + `:active` 缩放反馈
- 勿破坏 `12-responsive.css` 中的响应式断点逻辑

### #3 深色模式
**所有样式和 Canvas 绘图必须适配深色模式。**
- CSS 使用 `[data-theme="dark"]` 变量覆盖，不硬编码颜色值
- Canvas 绘图调用 `getThemeColors()` 获取当前主题色
- 新增组件后检查亮/暗两套主题下的对比度
- `01-base.css` 中 `:root` + `[data-theme="dark"]` 是样式变量中心

### #4 国际化（英文/中文）
**所有对用户可见的文本必须经过 i18n。**
- 使用 `__('key')` 函数获取翻译文本
- 使用 `data-i18n="key"` 属性标记 DOM 元素文本
- 使用 `data-i18n-title="key"` 标记 title 属性
- 翻译条目通过 `addI18nEntries({...})` 注册在文件底部
- 默认语言为中文（zh），英文（en）为第二语言
- 新增 i18n key 必须同时提供 zh 和 en 两种翻译
- 参见 `src/js/00-i18n.js` 的完整实现

### #7 Canvas Retina 适配
**所有 Canvas 绘图必须适配 `devicePixelRatio`。**
- 读取 `window.devicePixelRatio || 1`
- Canvas 的 `width/height` 设为 `Math.round(cssSize * dpr)`
- 通过 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` 缩放绘图上下文
- CSS 中的 canvas 尺寸用 `width/height` 或 CSS 属性保持逻辑尺寸
- 示例见 `src/js/13-canvas-drawing.js`

---

## 🏗️ 架构规则

### #2 零依赖 / 离线 / CSP
**绝不引入任何外部资源。**
- 不引用 CDN、外部字体、第三方库、图片、iframe
- 所有内容自包含在单 HTML 文件中（构建后）
- CSP 头 `default-src 'none'` + `style-src 'unsafe-inline'` + `script-src 'unsafe-inline'`
- **唯一例外**：`connect-src https://sfwnpwchujslqfnmdyxo.supabase.co`——可选云端同步的固定后端（见 #21、REFERENCE §安全）。
  **不得再加第二个域名、不得用通配符**；要换域名必须同时改 `28-cloud-sync.js` 的 `CFG.URL`、CSP、`supabase/` 与文档，并经人类确认
- 云端同步默认关闭：未启用时**不得发出任何网络请求**，也不得注册监听器 / 定时器
- 新增功能后确保仍可离线打开运行
- **内联事件处理器里的参数用 `jsArg(x)`，不要写 `'${escHtml(x)}'`**：浏览器会把 `&#39;` 还原成 `'` 再执行，名字里有撇号（`Mom's`）按钮就报语法错误，恶意名字还能直接执行代码（CSP 允许内联脚本）。写法见 `STRUCTURE.md` 的 `jsArg`，回归网是 `tests/batch1-fixes-test.js`

### #5 构建纪律
**永远修改 `src/` 下的源文件，然后运行 `bash build.sh`。**
- 不直接编辑 `index.html`（它是构建产物）
- CSS 在 `src/css/*.css`，JS 在 `src/js/*.js`
- 运行 `bash build.sh` 后验证 `index.html` 正常工作
- **构建后必须跑测试**（见 #19）——测试加载的是构建产物，不重建就是在测旧代码
- 如果构建脚本需要修改，同步更新 `build.sh`

### #6 IIFE 模块约定
**每个 JS 文件用 IIFE 包裹，跨文件符号必须显式导出。**
- 每个文件以 `(function() { 'use strict';` 开头
- 以 `// === EXPORTS === window.xxx = xxx; })();` 结尾
- 只通过 `window.*` 导出被其他文件或 HTML onclick 引用的符号
- 不要直接访问其他文件的 IIFE 内部变量
- 不要在文件外部或全局作用域声明变量
- **导出的是对象时，改它要"原地改"，别把内部变量重新赋成新对象**：`window.recordsFilter = recordsFilter` 之后，别的文件拿到的是那一个对象；`recordsFilter = {...}` 会让它们手里的变成没人读的旧副本（统计页"在流水页查看"曾因此失效）。要清空就 `delete` 键再 `Object.assign`

---

## 💾 数据规则

### #8 数据兼容性
**localStorage schema 变更必须做向前兼容。**
- `DataStore._defaults()` 返回最新默认数据结构
- `DataStore.init()` 中按字段逐一检查并补全缺失字段（见 `02-datastore.js`）
- 不要假设用户数据拥有新版本的完整结构
- 移除字段前确认没有代码依赖该字段

### #9 JSON 导出 / 导入同步
**新增数据字段必须在 `_defaults()` 里声明，并且只能经由三个函数进出。**

- **新字段一律写进 `_defaults()`**，不要靠「第一次用到时才创建」。`allTags` /
  `tagColors` 就是懒创建的，结果同时从局域网同步、合并、指纹三处掉队。
- **`DataStore._normalize(data)` 是外部数据的唯一入口**：补齐缺失键 + 清洗非法
  条目 + 历史迁移。`init()` / `reload()` / `importJSON('replace')` / 局域网 replace
  全都走它。**不要绕过它直接给 `_data` 赋值** —— 缺键会让 Excel 导出抛错
  （且 build.sh 的 try/catch 是文件级的，用户看不到任何提示）。
  契约：只补缺失、只剔非法，**绝不改写已有的合法值**。
- **`DataStore._mergeData(incoming)` 是唯一的合并实现**，`importJSON('merge')`
  与局域网 merge 共用。不要再写第二份 —— 原先那两份的语义并不一致。
  合并 `incoming` 前只跑 `_sanitizeEntities()`，**不能**跑 `_normalize()`：
  补出来的默认值会覆盖本地的 `savingsTarget` / `percentBase`。
  它现在有第二种模式：`_mergeData(incoming, { base })` 是**三方合并**（云端同步用，`base` = 上次同步时的账本；
  `{ base, dryRun: true }` 只算不写）。这样才分得清「对方没有」和「对方删了」，删除不会被并集复活。
  不传 `base` 时行为与以前完全一致。这仍然是**同一个**合并实现，不要在同步代码里另写一份
- **指纹码不需要维护白名单**：`getDataHash()` 已改为全量稳定序列化 + 排除名单
  （`_FINGERPRINT_IGNORE`）。只有确属**本机状态**（会自行漂移）的字段才加进
  排除名单，账本数据一律纳入。
- 导入时验证字段合法性 —— 但**校验器必须匹配 App 真实写入的格式**。局域网的
  日期校验曾经只认 `YYYY-MM-DD`，而 `date` 是 `2026-08-01T19:30`、`createdAt`
  是 ISO 时间戳，于是 100% 的真实记录被静默丢弃。
- **过滤掉数据时必须让用户看得见**，且「全部被拒」要中止而不是继续清库。

### #10 软删除机制
**不要绕过 5 秒撤销窗口。**
- `deleteRecordConfirm()` → 软删除 → 5 秒内可 `undoDelete()`
- 5 秒后 `_finalizeDelete()` 真正删除
- 新功能涉及删除记录时必须走软删除流程
- 批量删除同样通过软删除机制处理（见 `15-render-records.js`）

### #12 路由 / 页面注册
**新增页面必须在三处注册。**
1. `src/index.html` 中添加 `<section class="page-section" id="page-xxx">`
2. `06-router.js` 的 `navigateTo()` 中添加页面渲染调用
3. `06-router.js` 的 `pageTitles` 中添加标题映射
4. `src/index.html` 的侧边栏（sidebar-nav）和底部导航（bottom-nav）添加 tab 项

### #13 PIN 加密生命周期
**不要破坏加密存储 / 解锁 / 锁定流程。**
- 加密数据存储在 `budgetAppDataEncrypted` 中
- 解密流程：`submitPin()` → `verifyPin()` → `unlockData()` → `_decryptData()` → `init()`
- **密文必须跟得上明文**：`save()` 只写明文，所以自动锁定走 `lockApp()` → `DataStore.save()` → `await DataStore.sealForLock()`，
  用内存里的**不可导出** AES 密钥（`DataStore._pinKey`，不是 PIN 本身）重新加密当前账本并**读回校验**，
  **校验通过才清除明文**。不要在锁定时直接删明文——那会让密文停在「设 PIN 那一刻」，之后的记录全丢（`tests/pin-lock-test.js`）
- 解锁不得用旧密文覆盖比它新的明文；改 / 关 PIN 以内存里的最新账本为准，而不是解密旧密文
- PIN 与云端同步**互斥**（同步会把恢复码和账本副本明文放在 localStorage）
- PIN 相关操作涉及异步（Web Crypto API），注意 async/await

### #17 README 同步更新
**新增功能或行为变更后必须更新 README.md。**
- 更新 Features 列表（新增或修改对应条目）
- 更新版本号（见 #15）
- 如果技术栈变化，更新 Tech Stack 章节

---

## 🔧 其他规则

### #11 统计范围联动
**本月 / 近30天模式影响所有页面。**
- 当前模式通过 `getStatsRange()` 获取（`'month'` / `'rolling30'`）
- 受影响的页面：总览(overview)、统计(stats)、报告(report)、流水(records)
- **例外：假设分析(whatif) 永远按日历月算**——它预测的是"本月还剩几天会怎样"，30 天窗口没有未来天数，每个调整都是空操作。近 30 天模式下页面会写一句说明
- 新增页面如果涉及时间范围筛选，也必须联动
- 预算和储蓄环图始终保持月口径，不受范围切换影响。**凡是要和"某一个月的设定"比的数字（月收入、月账单计划、分类预算），都用日历月的花费**：总览 / 报告的预算环、「本月还剩」、统计页「本月还剩 / 余额」、没付的账单。近 30 天下的分类预算对比（报告分类表、总览 Top5 徽章、统计页柱状图的预算条）直接不显示——30 天总额和一个月的预算没法公平比
- **窗口是整天**：`getPeriodDateRange()` 的起止是 00:00 / 23:59:59.999，记录用 `inDayRange(r, startKey, endKey)` 按日期键匹配。不要拿记录的时间戳和 `new Date()`（此刻）比
- 近 30 天有自己的孪生函数（`getPeriod*`）。**新增一个月度统计函数时，同时想清楚近 30 天要不要、怎么对应**；不能直接用月度函数的地方（关掉含固定账单的日均、没付的账单）要有专门的孪生，不要借用"含账单"的那个
- 报告页等页面里"月份"变量只放真正的 `YYYY-MM`，**不要把窗口标签（"09-29 → 10-28"）当月份存**；收入、账单、储蓄目标这些设置永远按日历月读
- **日期一律按本地日历**：今天、昨天、某天的记录、"到某日为止"，用 `localDateKey` / `recordDayKey` / `inDayRange`（`01-constants.js`）。不要写 `toISOString().slice(0,10)` 或 `new Date('YYYY-MM-DD')`——它们是 UTC，马来西亚每天 00:00–08:00 会错一天。新测试要在 `TZ=UTC` 和 `TZ=EST5EDT` 下也跑一遍（见 `tests/batch2-dates-test.js`）
- **只拿同类的数互相比**：总支出（含已付账单）对月收入；去掉账单的日常支出对"日常可花"（收入 − 账单 − 储蓄目标）。别拿含账单的总数去比已经扣过账单的额度（报告页曾因此把 3600 / 5000 判成超支）
- **扣"他人份额"用 `StatsEngine.splitOthersOf(records)`**，只扣你手里这份记录对应账单的份额；不要拿整月的 `getSplitOthers(month)` 去扣一个子集（日常 / 不计日均 / 账单分类各是子集）
- **分类预算比较前先换成 RM**：`DataStore.getCategoryBudgetAmount(catId, month)`。`getCategoryBudget().value` 是用户输入的原值，百分比预算时是 30 不是 RM30
- **假设分析的日均基数只用 `StatsEngine.isPaceRecord` 的记录**，大额（不计日均）和信用卡分期已经发生，按原价计入但不外推
- **统计页重画图表，日期窗口一律用 `statsRangeArgs()`**，不要写死 `null, null`。自定义范围下 `statsMonth` 是空串，写死会画出空图；下钻的分解要传 `getHierarchyRecords(...)` 给 `getCategoryBreakdownDeep`，保证自定义范围 / 近 30 天 / 月份和第一层是同一批记录

### #14 文档配套
**新增函数/文件/功能后必须更新相关文档。**
- `STRUCTURE.md` 中的函数地图 — 新增的导出函数/方法须添加
- `STRUCTURE.md` 的「测试」章节 — 新增测试套件须登记，踩过的坑写进注意事项
- 数据结构变更 → 同步 `docs/ai/REFERENCE.md` 的 `_defaults()` 快照
- 影响导入格式 → 同步 `docs/ai-data-import-spec.md`
- 新功能写 `technical/YYYY-MM-DD-xxx-technical.md`（技术日志）
- 新功能写 `user/YYYY-MM-DD-xxx-user.md`（用户日志）
- 日志放在对应目录下用于追踪变更历史
- **带日期的历史日志不要改写**（`docs/*-2026*.md`、`docs/superpowers/specs/*`）——
  它们是当时的记录。若结论已被推翻，在顶部加「已被 XXX 取代」的说明，而不是改内容

### #15 版本号规则
**版本号格式 `vA.B.C`。**
- **A（主版本号）**：只允许人类手动修改，AI 不可变更
- **B（次版本号）**：中规中矩的功能更新、重构、非破坏性变更，AI 可自行递增
- **C（修订号）**：令人羞耻的小修复 — bug fix、typo、样式微调，AI 可自行递增

**用户可见变更的发版 ritual（强制）：**
- 凡是用户能看到的变更（功能 / 文案 / 行为 / 图表），推送前必须走完四步：① `src/js/29-changelog.js` 的 CHANGELOG 头部插一条（新 `id`、日期严格递增、中英 i18n 齐全）② 按本条规则升 B/C（A 位永远不动）③ 同步 `README.md`（标题版本号 + 新增功能小节）与 `src/index.html` 的 `<title>` ④ `bash build.sh` + `node tests/changelog-test.js` 全过。
- 为什么：公告的已读标记记的是条目 `id` 而不是版本号（见 `2026-09-28-changelog-announcement-design.md`），不插条目用户就永远看不到这次更新；`APP_VERSION` 只负责显示，升版本号本身不触发任何公告。

### #16 money-wise-mobile.html 同步
**手机独立版与主应用保持数据格式兼容。**
- 新增数据字段时，如果影响记录/分类数据格式，同步更新手机版
- 手机版仅支持记账、流水、分类、JSON 导入导出，不涉及图表/统计/设置

### #19 测试纪律
**改完 `src/` → `bash build.sh` → 跑 `tests/` → 才算做完。**
- 测试用 jsdom 加载**构建产物 `index.html`**，所以顺序不能反：不重建就是在测旧代码
- 依赖只有 jsdom，且不进 `package.json`：`npm i --no-save jsdom`
- 每个套件独立可跑，断言失败时退出码非 0：`for t in tests/*.js; do node "$t"; done`
- 覆盖范围与写测试的注意事项见 `STRUCTURE.md` 的「测试」章节
- **加完断言先验证它会失败**：把源码改坏跑一次确认 FAIL，再改回来。
  恒真的断言比没有断言更糟——它会让人以为这块有覆盖
- 改了行为就改测试，但**不要为了让测试变绿而放宽断言**；
  测试挡住了你，先确认是不是真的踩了回归

### #20 判定「缺陷」还是「设计」

**动手改之前先证明它是缺陷。三问，缺一条就别改。**

这条规则是买来的：一次导出/导入审计里报了 19 项「缺陷」，复核后
**2 项是把既定设计当成了 bug，1 项修过了头**。两次栽在同一个坑——
在测试里硬造出一个现实中不可达的数据状态，再把系统在那个状态下的
表现当成缺陷。

**① 这个状态用户真的走得到吗？**

先找**写入点**：`grep` 那个字段，看谁会产生它。

- 反例：「信用卡计划一条扣款流水都没有 → 显示已还清」。真实情况是
  `syncPlanRecords()` 每次启动都会补建、连用户删掉的都会重建，
  **这个状态不可达**，是测试里硬塞出来的。
- 正例：「分摊账单缺 `payer` → 别人欠的钱消失」。查提交历史发现
  过滤代码（`a84bbeb`）先于写入代码（`0ed4503`）落地且无补齐迁移，
  **2026-08-12 之前的账单必然缺它**——历史数据的必然状态，绕不开。

**② 代码里有没有相反的显式不变量？**

同一条规则在多处一致出现，就是设计，不是巧合。

- `planId` 只由 `syncPlanRecords()` 写；「孤儿分期记录必须清除」在
  `savePlanEditor`（切走 credit 时）、`deletePurchasePlan`、`repairData`
  三处一致 —— 改其中一处就是在捅洞。
- `repairData` 清空非 credit 计划的 `categoryId`，对应的是
  `savePlanEditor` 里的 `categoryId: mode === 'credit' ? categoryId : ''`。

**③ 有没有历史决策记录说过相反的话？**

`technical/` 与 `docs/` 下有成套的技术记录与审计报告（`technical/` 在
`.gitignore` 里，只在本机）。改动前先 `grep` 一遍：

- `technical/purchase-plans-audit-technical-20260815.md` 明写
  credit 台账不回看真实流水是**「不能双重计算」的正确设计**；
  也判定 `repairData` 处理孤儿流水「修复正确且零误伤」。
- 同一份报告独立确认过 `allTags`/`tagColors` 同步丢失、CSV 缺
  `planId` 列确实是缺陷 —— 它两个方向的结论都可用。

**推翻自己的论据也要一样严格。** 我当时的理由是「AI 导入会产生带
`planId` 的孤儿记录」，翻开 `docs/ai-data-import-spec.md` §3.2 才发现
records 白名单只有 8 个字段、根本没有 `planId`——**前提是假的**。

**配套心态：**
- ❌ 「测试能复现」不等于「用户会遇到」——先问状态可达性
- ❌ 顺手把修复扩成新功能（撤销窗口那次多加了跨会话恢复，结果把
  `142ea5c` 专门修掉的「pending 卡住」请了回来）
- ❌ 拿转录/复制的代码副本当验证依据（`verify-lan-sync-direct.js`
  自述 `verbatim transcription`，跑的是旧副本，改了也不会变绿）
- ✅ 验证必须驱动**真实代码路径**，并留一个造不了假的佐证
  （例：确认真实的 `sanitizeHtml` 生效，证明跑的不是副本）
- ✅ 拿不准是「缺陷」还是「产品取舍」时，标注为**设计缺口**、
  写清两种修法，交给人定（例：归档账单的欠款该不该继续计入待收）

### #21 云端同步不变量
**改 `28-cloud-sync.js`、`_merge3`、`supabase/` 之前先过一遍——这里每条都是用户数据的保命线。**
- **默认关闭、零痕迹**：未启用时不发请求、不注册监听器 / 定时器；`boot()` 只读 `budgetSyncMeta` 一个键。
  设置页未登录（没有恢复码）时只显示一张卡片、两个入口（启用 / 已有恢复码？登录），其余功能登录后才出现
- **唯一合并实现**：合并只走 `DataStore._mergeData(incoming, { base })`（内部 `_merge3`）。合并结果必须与「谁先同步」无关（收敛）
- **写入顺序与回滚**：先把合并结果写入本机账本并**读回校验**（失败则还原），再写基准副本 `budgetSyncBase`，最后写元数据 `budgetSyncMeta`
- **6 道防护不许绕**：G1 空账本不上传 · G2 批量删除（≥20 条或 ≥50%）需确认 · G3 批量替换先问「以本机 / 以云端 / 稍后」 ·
  G4 云端版本回退检测 · G5 结构 / 解密失败不落地 · G6 配额（写入 + 读回）。
  新增任何会整体替换 `_data` 的入口，必须调用 `DataStore._markBulk(kind)`
- **先备份再启用**：`prepareCreate` / `prepareLogin` 先 `snapshot()` 本机备份，备份失败则不启用
- **只经 RPC 访问服务器**：`sync` schema 三张表 RLS 全开、零策略，`anon` 没有任何表权限，只能 `EXECUTE` 五个 `security definer`
  函数（`search_path=''`）。请求只带公开的 publishable key（`apikey` 头）；**绝不**把 service_role / secret key 或任何私钥写进仓库。
  已应用的迁移文件不要改，新增迁移文件；改完跑 Supabase 安全顾问
- **改了合并 / 同步行为就跑三套**：`tests/cloud-merge-test.js`、`tests/cloud-sync-test.js`（内含内存版服务器 `FakeCloud`，语义必须与 SQL 保持一致）、`tests/pin-lock-test.js`

### #18 开发工作流
**遵循 Director 级编排流程（orchestration-flow skill）进行工作。**
- Director 只规划、分派、审查，绝不执行
- 任何类型任务都走 7 阶段流程（接收→规划→设计→交办→执行→审查→交付）
- 详见 [`orchestration-flow` skill] 或 [WORKFLOW.md](./WORKFLOW.md)
- 执行细节参考 execution-discipline（5 步纪律）和 parallel-dispatch（并行调度）skills
