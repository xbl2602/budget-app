// 「近 30 天」统计范围：窗口按整天算，且每个数字都跟着窗口 / 月份各走各的口径。
// Usage: bash build.sh && node tests/rolling30-test.js   (需要 jsdom：npm i --no-save jsdom)
//
// 回归背景（一次专项调研发现）：
//  1. 窗口起点是"29 天前的此刻"、终点是"此刻"：第一天更早的记录、今天更晚的记录被丢，
//     统计页总额与标签、流水页对不上；
//  2. 关掉「含固定账单」后近 30 天的日均仍含账单；
//  3. 近 30 天的「没付的账单」被上个月已付的房租抵掉；
//  4. 近 30 天下报告页 / 总览 Top5 / 柱状图拿 30 天花费去比"某一个月"的分类预算，凭空报超支；
//  5. 总览 / 报告的预算环、本月还剩拿 30 天花费去比月收入；
//  6. 统计页「最高消费日」日期标签拼成 2026-11-2026-10-20；折线图只画有消费的日子；
//  7. 帮助文字说假设分析跟着近 30 天走，实际永远按本月。
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const RealDate = Date;
let FIXED = new RealDate(2026, 10, 4, 14, 30).getTime();   // 2026-11-04 14:30 本地
const setClock = (h, mi) => { FIXED = new RealDate(2026, 10, 4, h, mi).getTime(); };

function stub() {
  const n = () => {};
  return { canvas: null, setTransform: n, scale: n, translate: n, rotate: n, clearRect: n, fillRect: n, strokeRect: n,
    beginPath: n, closePath: n, moveTo: n, lineTo: n, arc: n, arcTo: n, bezierCurveTo: n, quadraticCurveTo: n, fill: n,
    stroke: n, clip: n, fillText: n, strokeText: n, measureText: () => ({ width: 10 }), save: n, restore: n,
    createLinearGradient: () => ({ addColorStop: n }), createRadialGradient: () => ({ addColorStop: n }),
    createPattern: () => ({}), drawImage: n, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: n, roundRect: n, resetTransform: n, setLineDash: n, rect: n, lineWidth: 1, fillStyle: '#000',
    strokeStyle: '#000', globalAlpha: 1, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic',
    lineCap: 'butt', lineJoin: 'miter', shadowBlur: 0, shadowColor: 'transparent' };
}

const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    const Real = w.Date;
    w.Date = class extends Real {
      constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); }
      static now() { return FIXED; }
    };
    const s = stub();
    w.HTMLCanvasElement.prototype.getContext = function () { s.canvas = this; return s; };
    w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAA';
    w.CanvasRenderingContext2D = function () {};
    w.CanvasRenderingContext2D.prototype.roundRect = function () { return this; };
    w.URL.createObjectURL = () => 'blob:stub'; w.URL.revokeObjectURL = () => {};
    const q = () => {}; w.console = { log: q, warn: q, error: q, info: q, debug: q };
  }
});
const w = dom.window, LS = w.localStorage, doc = w.document;

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (extra !== undefined ? '  <- ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); }
};
const section = t => console.log('\n' + t);
const near = (a, b) => Math.abs(a - b) < 0.005;
const text = id => (doc.getElementById(id) ? doc.getElementById(id).textContent.replace(/\s+/g, ' ') : '');

setTimeout(() => {
  const DS = w.DataStore, SE = w.StatsEngine;
  try { w.Changelog.markSeen(w.Changelog.all()[0].id); w.closeModal(); } catch (e) {}
  const FOOD = 'cat-child-1-1', ROOT = 'cat-root-1';
  const mk = (id, amount, date, extra) => Object.assign({ id, amount, categoryId: FOOD, date, note: '', tags: [], createdAt: date + ':00.000Z' }, extra || {});
  const seed = recs => { DS._data.records = recs; DS.save(); };
  const reset = () => { DS.clearAll(); LS.removeItem('budgetStatsRange'); LS.removeItem('chartBillToggle_overviewBudget'); };
  const rolling = () => LS.setItem('budgetStatsRange', 'rolling30');
  const money = n => w.formatMoney(n);

  /* ---------- 1. 窗口按整天算（每个钟点各跑一遍） ---------- */
  [[0, 10], [14, 30], [23, 50]].forEach(([h, mi]) => {
    const clock = String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
    section('【窗口】假装现在是 11-04 ' + clock + '：10-06 到 11-04 共 30 个整天');
    setClock(h, mi);
    reset(); rolling();
    const rg = w.getPeriodDateRange();
    ok('起止日期键 = 10-06 / 11-04', rg.startKey === '2026-10-06' && rg.endKey === '2026-11-04', [rg.startKey, rg.endKey]);
    ok('起点是 10-06 零点，终点是 11-04 最后一毫秒', rg.start.getHours() === 0 && rg.start.getMinutes() === 0 && rg.end.getHours() === 23 && rg.end.getMilliseconds() === 999, [String(rg.start), String(rg.end)]);
    ok('已过天数 = 30，窗口天数 = 30', rg.daysPassed === 30 && rg.daysInPeriod === 30);
    seed([
      mk('a', 1, '2026-10-05T23:55'),     // 窗口前一天：不算
      mk('b', 10, '2026-10-06T00:05'),    // 第一天一大早
      mk('c', 100, '2026-10-06T23:55'),   // 第一天深夜
      mk('d', 1000, '2026-11-04T00:05'),  // 今天一大早
      mk('e', 10000, '2026-11-04T23:55'), // 今天深夜（比"现在"晚）
      mk('f', 100000, '2026-11-05T00:05') // 明天：不算
    ]);
    const ids = SE.getPeriodRecords().map(r => r.id).sort().join(',');
    ok('窗口里的记录 = b,c,d,e（第一天和今天的全部时刻都算）', ids === 'b,c,d,e', ids);
    ok('总额 = 11110', near(SE.getPeriodTotal(), 11110), SE.getPeriodTotal());
    const startKey = rg.startKey, endKey = rg.endKey;
    const pageIds = DS.getRecords().filter(r => w.inDayRange(r, startKey, endKey)).map(r => r.id).sort().join(',');
    ok('与流水页（按日期）数的是同一批记录', pageIds === ids, [pageIds, ids]);
  });

  /* ---------- 2. 日合计铺满 30 天 ---------- */
  section('【日合计】近 30 天每一天都有一格，没消费的是 0，合计对得上');
  setClock(14, 30); reset(); rolling();
  seed([mk('d1', 40, '2026-10-06T08:00'), mk('d2', 60, '2026-10-20T12:00'), mk('d3', 25, '2026-11-04T09:00')]);
  const daily = SE.getPeriodDailyTotals();
  ok('一共 30 格，从 10-06 到 11-04', daily.length === 30 && daily[0].day === '2026-10-06' && daily[29].day === '2026-11-04', [daily.length, daily[0] && daily[0].day, daily[daily.length - 1] && daily[daily.length - 1].day]);
  ok('日期连续、没有重复', daily.every((d, i) => i === 0 || d.day > daily[i - 1].day) && new Set(daily.map(d => d.day)).size === 30);
  ok('各格相加 = 总额 125', near(daily.reduce((s, d) => s + d.total, 0), 125) && near(SE.getPeriodTotal(), 125));
  ok('没消费的日子是 0', daily.filter(d => d.total === 0).length === 27);

  /* ---------- 3. 去账单日均 ---------- */
  section('【日均】关掉「含固定账单」后，近 30 天日均不含账单');
  reset(); rolling();
  DS.addBillCategory({ name: '房租', icon: '🏠' });
  const rent = DS.getBillCategories()[0];
  seed([mk('f', 300, '2026-11-02T12:00'), mk('g', 1500, '2026-11-03T09:00', { categoryId: rent.id })]);
  ok('含账单日均 = (300+1500)/30 = 60', near(SE.getPeriodDailyAverage(), 60), SE.getPeriodDailyAverage());
  ok('不含账单日均 = 300/30 = 10', near(SE.getPeriodDailyAverageVariable(), 10), SE.getPeriodDailyAverageVariable());
  LS.setItem('chartBillToggle_overviewBudget', '0');
  w.renderOverview();
  const dailyCard = () => { const el = [...doc.querySelectorAll('#page-overview .card-title')].find(e => e.textContent.indexOf('日均') !== -1); return el ? el.nextElementSibling.textContent.replace(/\s+/g, ' ').trim() : null; };
  ok('总览关掉开关：日均卡显示 RM 10.00', dailyCard() === money(10), dailyCard());
  LS.setItem('chartBillToggle_overviewBudget', '1');
  w.renderOverview();
  ok('总览打开开关：日均卡显示 RM 60.00', dailyCard() === money(60), dailyCard());

  /* ---------- 4. 没付的账单 ---------- */
  section('【账单】上个月已付的房租，不能抵掉这个月还没付的');
  reset(); rolling();
  DS.addBillCategory({ name: '房租', icon: '🏠' });
  const rent2 = DS.getBillCategories()[0];
  DS.setBillAmount('2026-11', rent2.id, 1000);
  seed([mk('r10', 1000, '2026-10-06T16:00', { categoryId: rent2.id })]);
  ok('按月：11 月还有 1000 没付', near(SE.getUnpaidPlannedBills('2026-11'), 1000));
  ok('近 30 天：同样是 1000（10 月那笔房租不算付了 11 月的）', near(SE.getPeriodUnpaidPlannedBills(), 1000), SE.getPeriodUnpaidPlannedBills());
  const pbd = SE.getPeriodPredictedBreakdown();
  ok('近 30 天预测里：已付账单 1000 ＋ 没付 1000', near(pbd.bills, 1000) && near(pbd.billsUnpaid, 1000), pbd);

  /* ---------- 5. 与"某一个月"比的数字 ---------- */
  section('【月口径】预算环 / 本月还剩 / 分类预算，近 30 天下仍按本月');
  reset(); rolling();
  DS.setMonthlyIncome('2026-11', 5000);
  DS.setCategoryBudget(ROOT, '2026-11', 100, 'fixed');
  seed([mk('m1', 90, '2026-10-20T12:00'), mk('m2', 90, '2026-11-02T12:00')]);
  w.renderOverview();
  const ov = text('page-overview');
  ok('总览预算环写的是本月 RM 90.00 / RM 5,000.00（不是 30 天的 180）', ov.indexOf(money(90) + ' / ' + money(5000)) !== -1, ov.slice(ov.indexOf('预算进度'), ov.indexOf('预算进度') + 120));
  ok('总览上写了这个圆环按本月算', ov.indexOf(w.__('overview.ringMonthNote')) !== -1);
  const savedLabel = [...doc.querySelectorAll('#page-overview .text-xs.text-secondary')].find(e => e.textContent.trim() === w.__('overview.currentSaved'));
  ok('总览「本月还剩」= 5000 − 本月已花 90 = RM 4,910.00', savedLabel && savedLabel.nextElementSibling.textContent.replace(/\s+/g, ' ').trim() === money(4910), savedLabel && savedLabel.nextElementSibling.textContent);
  const top5 = doc.querySelectorAll('#page-overview .badge-danger');
  ok('Top5 里没有红色「超支」徽章', [...top5].every(b => b.textContent.trim() !== w.__('overview.overspentLabel')));

  w.renderReport();
  const catRow = () => [...doc.querySelectorAll('#page-report tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.indexOf('餐饮') !== -1)[0];
  ok('报告页餐饮一行：支出 RM 180.00（30 天），预算 / 剩余 / 状态都是 —，不报超支', /180\.00/.test(catRow()) && catRow().indexOf('超支') === -1 && catRow().indexOf('预算内') === -1 && catRow().indexOf('RM 100.00') === -1, catRow());
  ok('报告页说明了为什么不比预算', text('page-report').indexOf(w.__('report.rollingBudgetNote')) !== -1);
  const rep = text('page-report');
  ok('报告页预算环写的是本月 RM 90.00 / RM 5,000.00', rep.indexOf(money(90) + ' / ' + money(5000)) !== -1);
  ok('报告页句子写「近30天已消费」，不写「本月至今」', rep.indexOf('近30天已消费') !== -1 && rep.indexOf('本月至今已消费') === -1);
  LS.setItem('budgetStatsRange', 'month'); w.renderReport();
  ok('按月：同一行写 RM 90.00 / 预算内（行为不变）', /RM 100\.00 RM 90\.00/.test(catRow()) && catRow().indexOf('预算内') !== -1, catRow());
  rolling();

  /* ---------- 6. 统计页 ---------- */
  section('【统计页】最高消费日标签、折线图数据、本月还剩');
  reset(); rolling();
  DS.setMonthlyIncome('2026-11', 5000);
  seed([mk('s1', 90, '2026-10-20T12:00'), mk('s2', 30, '2026-11-02T12:00')]);
  w.statsMonth = '';
  w.renderStats();
  const st = text('page-stats');
  ok('最高消费日标签是 2026-10-20，没有拼错成 2026-11-2026-10-20', st.indexOf('2026-10-20') !== -1 && !/\d{4}-\d{2}-\d{4}-\d{2}-\d{2}/.test(st), st.slice(st.indexOf('最高消费日'), st.indexOf('最高消费日') + 60));
  ok('统计页本月还剩 = 5000 − 本月已花 30 = RM 4,970.00', st.indexOf(w.__('stats.currentSavings') + ' ' + money(4970)) !== -1, st.slice(st.indexOf(w.__('stats.currentSavings')), st.indexOf(w.__('stats.currentSavings')) + 40));
  ok('getPeriodDailyTotals(excludeBills) 也铺满 30 天', SE.getPeriodDailyTotals({ excludeBills: true }).length === 30);

  /* ---------- 7. 其它 ---------- */
  section('【其它】按月不变；死函数已删；分摊日期；帮助文字');
  setClock(14, 30); reset();   // 按月
  const mg = w.getPeriodDateRange();
  ok('按月：窗口 = 11-01 到 11-30 整天', mg.startKey === '2026-11-01' && mg.endKey === '2026-11-30' && mg.end.getHours() === 23, [mg.startKey, mg.endKey]);
  ok('永远是 0 的 getPeriodRemainingDailyLimit 已删除', typeof SE.getPeriodRemainingDailyLimit === 'undefined');
  const bw = SE._billWhen({ date: '2026-10-06' });
  ok('只有年月日的分摊账单按本地当天零点算（不按 UTC）', bw.getFullYear() === 2026 && bw.getMonth() === 9 && bw.getDate() === 6 && bw.getHours() === 0, String(bw));
  const guide = ['guide.whatif.detailed.grid2_7_desc', 'guide.whatif.detailed.tip5_5', 'guide.whatif.simple.item2_5', 'guide.settings.detailed.grid2_9_desc'].map(k => w.__(k));
  ok('帮助文字不再说假设分析跟着近 30 天走', guide.slice(0, 3).every(t => t.indexOf('永远按本月') !== -1) && guide[3].indexOf('假设分析永远按本月算') !== -1, guide);

  console.log('\n===== 结果: ' + pass + ' 通过 / ' + fail + ' 失败 =====');
  process.exit(fail > 0 ? 1 : 0);
}, 800);
