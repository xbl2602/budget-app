// 统计页：过去 / 当前 / 未来月份各按自己的口径显示。
// Usage: bash build.sh && node tests/stats-month-phase-test.js   (需要 jsdom：npm i --no-save jsdom)
//
// 回归背景：统计页只按"当月进行中"设计。现在是 12 月，看 11 月时：
//  1. 仍出现"预测月总支出""预测储蓄"（已结束的月份没有预测），还把没记账的计划账单算进去；
//  2. 标题、图例写死"本月 / 上月"；
//  3. 近6个月趋势永远从今天往前推，看更早的月份时图里没有它；
//  4. 储蓄趋势图与卡片不是同一个口径；
//  5. 未来月份被当成已结束；
//  6. 当前月最后一天出现"÷0天"。
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const RealDate = Date;
let FIXED = new RealDate(2026, 11, 14, 14, 30).getTime();   // 2026-12-14
function stub() {
  const n = () => {};
  const calls = [];
  const o = { calls, canvas: null, setTransform: n, scale: n, translate: n, rotate: n, clearRect: n, fillRect: n, strokeRect: n,
    beginPath: n, closePath: n, moveTo: n, lineTo: n, arc: n, arcTo: n, bezierCurveTo: n, quadraticCurveTo: n, fill: n,
    stroke: n, clip: n, fillText: (t) => calls.push(String(t)), strokeText: n, measureText: () => ({ width: 10 }), save: n, restore: n,
    createLinearGradient: () => ({ addColorStop: n }), createRadialGradient: () => ({ addColorStop: n }),
    createPattern: () => ({}), drawImage: n, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: n, roundRect: n, resetTransform: n, setLineDash: n, rect: n, lineWidth: 1, fillStyle: '#000',
    strokeStyle: '#000', globalAlpha: 1, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic',
    lineCap: 'butt', lineJoin: 'miter', shadowBlur: 0, shadowColor: 'transparent' };
  return o;
}
const s = stub();
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    const Real = w.Date;
    w.Date = class extends Real {
      constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); }
      static now() { return FIXED; }
    };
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
const page = () => doc.getElementById('page-stats').textContent.replace(/\s+/g, ' ');

setTimeout(() => {
  const DS = w.DataStore;
  try { w.Changelog.markSeen(w.Changelog.all()[0].id); w.closeModal(); } catch (e) {}
  const FOOD = 'cat-child-1-1';
  const mk = (id, amount, date) => ({ id, amount, categoryId: FOOD, date, note: '', tags: [], createdAt: date + ':00.000Z' });
  DS.clearAll(); LS.removeItem('budgetStatsRange');
  DS._data.records = [mk('n1', 200, '2026-11-05T10:00'), mk('n2', 300, '2026-11-20T10:00'), mk('d1', 50, '2026-12-03T10:00'), mk('o1', 80, '2026-10-10T10:00')];
  DS.save();
  DS.setMonthlyIncome ? DS.setMonthlyIncome('2026-11', 3000) : null;
  const incSet = DS.getMonthlyIncome('2026-11');

  section('【月份状态】');
  ok('12 月 = current，11 月 = past，次年 1 月 = future', w.getMonthPhase('2026-12') === 'current' && w.getMonthPhase('2026-11') === 'past' && w.getMonthPhase('2027-01') === 'future');

  section('【过去月份 2026-11】');
  w.changeStatsMonth('2026-11');
  const p = page();
  ok('标题写明月份：2026年11月总支出', p.indexOf('2026年11月总支出') !== -1, p.slice(0, 200));
  ok('不再出现“预测月总支出”', p.indexOf('预测月总支出') === -1);
  ok('不再出现“预计月末储蓄”“本月还剩”', p.indexOf('预计月末储蓄') === -1 && p.indexOf('本月还剩') === -1);
  ok('不出现“剩余 N 天”', !/剩余 \d+ 天/.test(p));
  ok('出现 2026年11月结余', p.indexOf('2026年11月结余') !== -1);
  ok('总支出 = 500', p.indexOf(w.formatMoney(500)) !== -1);
  if (incSet) ok('结余 = 收入 3000 − 500（没有计划账单时）', p.indexOf(w.formatMoney(2500)) !== -1);
  ok('卡片内容不再写“本月”二字（仅提示文案例外）', (doc.querySelector('#page-stats .grid-4').textContent.indexOf('本月') === -1));

  section('【对比图与趋势图】');
  w.toggleMonthCompare();
  s.calls.length = 0; w.changeStatsMonth('2026-11');
  ok('对比图标题是 11月 vs 10月，图例同名', page().indexOf('2026年11月 vs 2026年10月') !== -1 && page().indexOf('🔵 2026年11月') !== -1 && page().indexOf('🟢 2026年10月') !== -1, page().slice(page().indexOf('月度分类对比'), page().indexOf('月度分类对比') + 120));
  w.changeStatsMonth('2026-12');
  ok('当前月对比图仍是 本月 vs 上月，并提示只算到今天', page().indexOf('本月 vs 上月') !== -1 && page().indexOf('只算到今天') !== -1);
  w.changeStatsMonth('2026-11');
  const monthlyTrendTitle = [...doc.querySelectorAll('#page-stats .card-title')].map(e => e.textContent).find(t => t.indexOf('月度支出趋势') !== -1) || '';
  ok('趋势图标题写明“截至2026年11月的6个月”', monthlyTrendTitle.indexOf('截至2026年11月') !== -1, monthlyTrendTitle);
  const e1 = w.StatsEngine.getMonthlyTotals(6, '2026-11');
  ok('趋势数据以所选月份为终点：06~11 月', e1.length === 6 && e1[0].month === '2026-06' && e1[5].month === '2026-11', e1.map(x => x.month));
  const e0 = w.StatsEngine.getMonthlyTotals(6);
  ok('不传终点仍是到当前月：07~12 月', e0[5].month === '2026-12' && e0[0].month === '2026-07', e0.map(x => x.month));
  ok('跨年也对：2027-02 往前 6 个月 = 2026-09 起', w.StatsEngine.getMonthlyTotals(6, '2027-02')[0].month === '2026-09');

  section('【当前月 2026-12】保持原样');
  w.changeStatsMonth('2026-12');
  const c = page();
  ok('有“预测月总支出”', c.indexOf('预测月总支出') !== -1);
  ok('标题仍是“本月总支出”', c.indexOf('本月总支出') !== -1);
  ok('当前月仍有“储蓄预测”卡和“预计月末储蓄”', c.indexOf('储蓄预测') !== -1 && c.indexOf('预计月末储蓄') !== -1);

  section('【当前月最后一天】12-31');
  FIXED = new RealDate(2026, 11, 31, 9, 0).getTime();
  DS.setMonthlyIncome && DS.setMonthlyIncome('2026-12', 3000);
  w.changeStatsMonth('2026-12');
  ok('不出现“÷ 0 天”', page().indexOf('÷ 0') === -1, page().match(/÷ 0.{0,10}/));
  FIXED = new RealDate(2026, 11, 14, 14, 30).getTime();

  section('【未来月份 2027-01】');
  w.changeStatsMonth('2027-01');
  const f = page();
  ok('提示“还没开始”', f.indexOf('还没开始') !== -1);
  ok('不出现“预测月总支出”', f.indexOf('预测月总支出') === -1);
  ok('不出现热力图卡', !doc.getElementById('heatmapCard'));

  section('【近30天开关】');
  LS.setItem('budgetStatsRange', 'rolling30');
  w.changeStatsMonth('2026-11');
  ok('看过去月份时说明“近30天只对本月生效”', page().indexOf('只对本月生效') !== -1);
  w.changeStatsMonth('2026-12');
  ok('看当前月时不显示这句话', page().indexOf('只对本月生效') === -1);
  LS.removeItem('budgetStatsRange');

  section('【储蓄趋势 = 卡片结余】');
  const bal = w.StatsEngine.getMonthBalance('2026-11');
  const inc = DS.getMonthlyIncome('2026-11') || DS.getBudget('2026-11') || 0;
  ok('getMonthBalance = 收入 − 已花 − 没付账单', Math.abs(bal - (inc - 500 - w.StatsEngine.getUnpaidPlannedBills('2026-11'))) < 0.005, [bal, inc]);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, 400);
