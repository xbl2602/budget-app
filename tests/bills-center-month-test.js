// 月账单中心：可切换到过去 / 未来月份查看和修改
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
setTimeout(() => {
  const D = w.DataStore;
  const cur = w.getMonthKey(new Date().toISOString());
  const prev = w.billsShiftMonth ? null : null;
  const [y, m] = cur.split('-').map(Number);
  const key = d => { const x = new Date(y, m - 1 + d, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
  const past = key(-1), fut = key(1);
  const cat = D.addBillCategory({ name: '房租', icon: '🏠', color: '#111', sortOrder: 0 });

  w.openBillsCenter();
  ok(/type="month"/.test(w.document.getElementById('modalContent').innerHTML), '有月份选择');
  ok(!/billsGoMonth/.test('') , 'noop');

  w.billsGoMonth(-1);
  ok(w.document.getElementById('modalContent').innerHTML.includes(`value="${past}"`), '切到上个月');
  w.saveBillIncome('3000'); w.saveBillAmount(cat.id, '800');
  ok(D.getMonthlyIncome(past) === 3000, '上个月收入写进上个月');
  ok(D.getBillTotal(past) === 800, '上个月账单写进上个月');
  ok(D.getMonthlyIncome(cur) === 0 && D.getBillTotal(cur) === 0, '本月没被动到');
  ok(w.document.getElementById('billSumNet').textContent.includes('2,200.00'), '汇总实时更新');

  w.addNewBillRow();
  ok(w.document.getElementById('modalContent').innerHTML.includes(`value="${past}"`), '新增后仍停在上个月');

  w.billsSetMonth(fut);
  ok(w.document.getElementById('modalContent').innerHTML.includes(`value="${fut}"`), '切到下个月');
  w.saveBillIncome('5000');
  ok(D.getMonthlyIncome(fut) === 5000, '未来月可提前填');

  w.openBillsCenter();
  ok(w.document.getElementById('modalContent').innerHTML.includes(`value="${cur}"`), '重新打开回到本月');
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 500);
