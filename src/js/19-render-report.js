/* ============================================================
   RENDER: Report Page
   ============================================================ */
(function() {
'use strict';
let reportMonth = '';

function renderReport() {
  const el = document.getElementById('page-report');
  const now = new Date();
  const isRolling = getStatsRange() === 'rolling30';
  // `reportMonth` only ever holds a real 'YYYY-MM'. It used to be set to the last-30-days
  // label ("09-29 → 10-28") as a stand-in, and then every income / bills / forecast
  // lookup for that "month" found nothing — and, never being reset, the label was still
  // there after switching back to month mode.
  if (!/^\d{4}-\d{2}$/.test(reportMonth)) reportMonth = getMonthKey(now.toISOString());
  // The settings behind the report (income, bills, savings target) belong to the calendar
  // month; the last-30-days mode only changes which records are counted.
  const month = isRolling ? getMonthKey(now.toISOString()) : reportMonth;
  const periodRange = isRolling ? getPeriodDateRange() : null;

  const monthTotal = isRolling ? StatsEngine.getPeriodTotal() : StatsEngine.getMonthTotal(month);
  const budget = DataStore.getMonthlyIncome(month) || DataStore.getBudget(month);
  const dailyTotals = isRolling ? StatsEngine.getPeriodDailyTotals({ excludeBills: false }) : StatsEngine.getDailyTotals(month);
  const catTotals = isRolling ? StatsEngine.getPeriodCategoryTotals() : StatsEngine.getCategoryTotals(month);
  const splitContrib = isRolling ? StatsEngine.getPeriodSplitContrib() : StatsEngine.getSplitContrib(month);

  // Savings target amount — shared chain, instalment plans included
  const spRep = StatsEngine.getSpendablePlan(month);
  const totalBills = spRep.totalBills;
  // Figures that are held against the MONTH's settings (income, planned bills, category
  // budgets) use the calendar month's spending even in the 30-day view: a 30-day sum
  // against one month's income is two different periods. `monthTotal` above stays the
  // window's, for the "what did I spend" cards.
  const calMonthTotal = isRolling ? StatsEngine.getMonthTotal(month) : monthTotal;
  const unpaidPlannedBillsRep = Math.max(0, totalBills - StatsEngine.getBillSpendingActual(month));
  const netDisposable = spRep.netDisposable;
  const targetAmount = spRep.targetAmount;
  const planDueVirtual = spRep.planDueVirtual;
  // Shown as 每日可花 / in the savings summary only. It is NOT what the 总支出 colour
  // and the ring are held against: 总支出 includes the paid bills, and this figure
  // has the bills (and the savings target) taken off already, so comparing the two
  // counted the bills twice and called 3,600 of 5,000 income an overspend. The
  // total is held against the income, like the overview and this table's footer do.
  const spendableBudget = spRep.spendableBudget + (spRep.planDueCredit || 0);
  const variableSpending = isRolling ? StatsEngine.getPeriodVariableSpending() : StatsEngine.getVariableSpending(month);
  const actualSavings = Math.max(0, budget - (calMonthTotal + unpaidPlannedBillsRep));
  const savingsRate = budget > 0 ? (actualSavings / budget * 100) : 0;
  // Cash-flow projection, not the daily-average trend — matches the overview card (A-1).
  const predicted = isRolling ? StatsEngine.getPeriodPredictedMonthEndTotal() : StatsEngine.getPredictedMonthEndTotal(month);
  // The calendar month's forecast in both ranges, same as the overview (rule #11);
  // 预计储蓄 is after purchase plans took their share, 预计结余 is before them.
  const savingsFc = StatsEngine.getSavingsForecast(month);
  const savingsPred = savingsFc.free;
  const planReservedRep = savingsFc.planReserved;
  // The one definition of 日均 the overview, stats and what-if pages all use:
  // spend over the days that have PASSED, my own share only, 不计日均 records out.
  // This page used to divide the month total by the number of days that happened
  // to have a record — a different quantity under the same name — so a quiet
  // week with one big day read as a huge daily average.
  const dailyAvg = isRolling ? StatsEngine.getPeriodDailyAverage() : StatsEngine.getDailyAverage(month);
  // The total next to it still counts those one-offs, so say why total ÷ days
  // does not equal the average — otherwise the sentence looks miscalculated.
  const avgExcluded = (isRolling ? StatsEngine.getPeriodRecords() : StatsEngine.getRecordsInMonth(month)).filter(r => r.excludeFromAvg);
  const avgExcludedNote = avgExcluded.length
    ? ' ' + __('report.avgExcludesLarge', avgExcluded.length, formatMoney(avgExcluded.reduce((s, r) => s + r.amount, 0)))
    : '';

  // Recorded income for the same window — a separate ledger read from the 月收入
  // setting above, which is a declaration the user maintains by hand.
  const recordedIncome = isRolling ? StatsEngine.getPeriodIncome() : StatsEngine.getMonthIncome(month);
  const recordedNet = Math.round((recordedIncome - monthTotal) * 100) / 100;
  const incomeCatTotals = isRolling ? StatsEngine.getPeriodIncomeCategoryTotals() : StatsEngine.getIncomeCategoryTotals(month);
  const incomeRows = DataStore.getIncomeRootCategories()
    .map(c => ({ cat: c, total: incomeCatTotals[c.id] || 0 }))
    .filter(r => r.total > 0)
    .sort((a, b) => b.total - a.total);

  // Aggregate to root categories for table
  const rootTotals = {};
  Object.entries(catTotals).forEach(([id, total]) => {
    const rootId = getRootAncestorId(id);
    if (rootId) rootTotals[rootId] = (rootTotals[rootId] || 0) + total;
  });
  const rootCats = DataStore.getExpenseRootCategories();
  const catTableRows = rootCats.map(c => {
    const spent = rootTotals[c.id] || 0;
    // A category budget is for one calendar month: the 30-day view doesn't compare to it
    const catBudget = isRolling ? 0 : DataStore.getCategoryBudgetAmount(c.id, month);   // RM, also for a % budget
    const remaining = catBudget > 0 ? catBudget - spent : 0;
    const pct = catBudget > 0 ? (spent / catBudget * 100) : 0;
    const status = catBudget > 0 ? (spent <= catBudget ? __('report.withinBudget') : __('report.overspent')) : __('report.dash');
    return { cat: c, spent, catBudget, remaining, pct, status };
  }).sort((a,b) => b.spent - a.spent);

  // TOP 5
  const top5 = [...catTableRows].filter(r => r.spent > 0).slice(0, 5);

  const parts = month.split('-');
  const year = parts[0], mon = parts[1];

  el.innerHTML = `
    <div class="report-container">
      <!-- Header -->
      <div class="card mb-16 report-header-buttons">
        <div class="flex items-center gap-12" style="flex-wrap:wrap">
          <div class="flex items-center gap-8">
          <label class="text-sm text-secondary">${isRolling ? __('report.selectPeriod') : __('report.selectMonth')}</label>
          <input type="month" id="reportMonthInput" class="input-field" style="width:160px" value="${isRolling ? '' : month}" onchange="changeReportMonth(this.value)">
          </div>
          <button class="btn btn-outline" onclick="printReport()">${__('report.printReport')}</button>
        </div>
      </div>

      <!-- Summary row -->
      <div class="grid-4 mb-16">
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.monthlyIncome')}</div>
          <div class="text-xl font-bold" style="color:var(--primary)">${budget ? formatMoney(budget) : __('report.notSet')}</div>
          ${totalBills > 0 ? `<div class="text-xs text-muted">${__('report.netIncome')} ${formatMoney(Math.max(0, budget - totalBills))}</div>` : ''}
        </div>
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.totalExpenditure')}</div>
          <div class="text-xl font-bold" style="${budget > 0 && !isRolling ? 'color:' + (monthTotal <= budget ? 'var(--success)' : 'var(--danger)') : ''}">${formatMoney(monthTotal)}</div>
          ${(() => {
            const billActual = isRolling ? StatsEngine.getPeriodFixedSpending() : StatsEngine.getFixedSpendingActual(month);
            if (billActual > 0) {
              const varSpend = monthTotal - billActual;
              return `<div class="text-xs text-muted mt-4">${__('report.daily')} ${formatMoney(varSpend)} · ${__('report.bills')} ${formatMoney(billActual)}</div>`;
            }
            return '';
          })()}
        </div>
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.savings')}</div>
          <div class="text-xl font-bold" style="color:${actualSavings >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatMoney(actualSavings)}</div>
        </div>
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.savingsRate')}</div>
          <div class="text-xl font-bold" style="color:${savingsRate >= 20 ? 'var(--success)' : (savingsRate > 0 ? 'var(--warning)' : 'var(--danger)')}">${savingsRate.toFixed(1)}%</div>
        </div>
      </div>

      <!-- Budget & Savings rings -->
      <div class="grid-2 mb-16">
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.incomeExpenseProgress')}</div>
          <canvas id="reportBudgetRing" width="160" height="160" style="max-width:160px;margin:8px auto"></canvas>
          <div class="text-sm text-secondary">
            ${budget > 0 ? formatMoney(calMonthTotal) + ' / ' + formatMoney(budget) : __('report.notSetIncome')}
            ${isRolling && budget > 0 ? `<div class="text-xs text-muted mt-4">${__('report.ringMonthNote')}</div>` : ''}
            ${totalBills > 0 ? `<div class="text-xs text-muted mt-4">${__('report.netIncome')} ${formatMoney(netDisposable)} · ${__('report.dailySpendable')} ${formatMoney(spendableBudget)}</div>` : ''}
            ${planDueVirtual > 0 ? `<div class="text-xs text-muted mt-4">${__('plan.occupiedRow')} ${formatMoney(planDueVirtual)}</div>` : ''}
          </div>
        </div>
        <div class="card" style="text-align:center">
          <div class="card-title">${__('report.savingsProgressTitle')}</div>
          <canvas id="reportSavingsRing" width="160" height="160" style="max-width:160px;margin:8px auto"></canvas>
          <div class="text-sm text-secondary">
            ${targetAmount > 0 ? formatMoney(savingsPred) + ' / ' + formatMoney(targetAmount) : __('report.notSetTarget')}
          </div>
        </div>
      </div>

      <!-- Recorded cash flow. Only rendered once an income record exists, so a
           ledger that never uses the feature prints exactly what it printed before. -->
      ${recordedIncome > 0 ? `
      <div class="card mb-16" style="border-left:4px solid var(--success)">
        <div class="card-title">💰 ${__('report.incomeBreakdown')}</div>
        <div class="grid-3 mb-8">
          <div>
            <div class="text-xs text-secondary">${__('report.recordedIncome')}</div>
            <div class="text-lg font-bold" style="color:var(--success)">${formatMoney(recordedIncome)}</div>
          </div>
          <div>
            <div class="text-xs text-secondary">${__('report.recordedSpending')}</div>
            <div class="text-lg font-bold" style="color:var(--danger)">${formatMoney(monthTotal)}</div>
          </div>
          <div>
            <div class="text-xs text-secondary">${__('report.recordedNet')}</div>
            <div class="text-lg font-bold" style="color:${recordedNet >= 0 ? 'var(--success)' : 'var(--danger)'}">${recordedNet >= 0 ? '+' : ''}${formatMoney(recordedNet)}</div>
          </div>
        </div>
        ${incomeRows.map((r, i) => `
          <div class="flex items-center justify-between" style="padding:4px 0;border-bottom:1px solid var(--border)">
            <div class="flex items-center gap-8">
              <span style="width:20px;height:20px;border-radius:50%;background:${r.cat.color};display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:white;font-weight:700">${i+1}</span>
              <span>${escHtml(r.cat.icon)}</span>
              <span>${escHtml(r.cat.name)}</span>
            </div>
            <div class="flex items-center gap-8">
              <span class="font-bold" style="color:var(--success)">+${formatMoney(r.total)}</span>
              <span class="text-sm text-muted">${(r.total / recordedIncome * 100).toFixed(1)}%</span>
            </div>
          </div>`).join('')}
        <div class="text-xs text-muted mt-4">${__('report.recordedNote')}</div>
      </div>` : ''}

      <!-- Category breakdown table -->
      <div class="card mb-16">
        <div class="card-title">${__('report.categoryBreakdown')}</div>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:0.85rem">
            <thead>
              <tr style="border-bottom:2px solid var(--border);color:var(--text-secondary);font-size:0.78rem">
                <th style="text-align:left;padding:8px 4px">${__('report.category')}</th>
                <th style="text-align:right;padding:8px 4px">${__('report.budget')}</th>
                <th style="text-align:right;padding:8px 4px">${__('report.expense')}</th>
                <th style="text-align:right;padding:8px 4px">${__('report.percentage')}</th>
                <th style="text-align:right;padding:8px 4px">${__('report.remaining')}</th>
                <th style="text-align:center;padding:8px 4px">${__('report.status')}</th>
              </tr>
            </thead>
            <tbody>
              ${catTableRows.map(r => {
                const bgColor = r.spent > 0 ? (r.catBudget > 0 && r.spent > r.catBudget ? '#FFF5F5' : '') : '';
                return `
                <tr style="border-bottom:1px solid var(--border);background:${bgColor}">
                  <td style="padding:8px 4px">${escHtml(r.cat.icon)} ${escHtml(r.cat.name)}</td>
                  <td style="text-align:right;padding:8px 4px">${r.catBudget > 0 ? formatMoney(r.catBudget) : '—'}</td>
                  <td style="text-align:right;padding:8px 4px;font-weight:600">${r.spent > 0 ? formatMoney(r.spent) : '—'}</td>
                  <td style="text-align:right;padding:8px 4px">${monthTotal > 0 ? (r.spent/monthTotal*100).toFixed(1) + '%' : '—'}</td>
                  <td style="text-align:right;padding:8px 4px;color:${r.catBudget > 0 ? (r.remaining >= 0 ? 'var(--success)' : 'var(--danger)') : 'var(--text-muted)'}">${r.catBudget > 0 ? (r.remaining >= 0 ? formatMoney(r.remaining) : '-' + formatMoney(Math.abs(r.remaining))) : '—'}</td>
                  <td style="text-align:center;padding:8px 4px;font-size:0.78rem">${r.status}</td>
                </tr>`;
              }).join('')}
              ${splitContrib > 0 ? `
              <tr style="border-bottom:1px solid var(--border);background:rgba(16,185,129,0.08)">
                <td style="padding:8px 4px">${SplitEngine.SPLIT_PIE_ICON} ${__('split.synthName')}</td>
                <td style="text-align:right;padding:8px 4px">—</td>
                <td style="text-align:right;padding:8px 4px;font-weight:600;color:var(--success)">-${formatMoney(splitContrib)}</td>
                <td style="text-align:right;padding:8px 4px">${monthTotal > 0 ? (splitContrib/monthTotal*100).toFixed(1) + '%' : '—'}</td>
                <td style="text-align:right;padding:8px 4px;color:var(--success)">${__('report.reimbursed')}</td>
                <td style="text-align:center;padding:8px 4px;font-size:0.78rem">✅</td>
              </tr>` : ''}
            </tbody>
            <tfoot>
              <tr style="border-top:2px solid var(--border);font-weight:700">
                <td style="padding:8px 4px">${__('report.total')}</td>
                <td style="text-align:right;padding:8px 4px">${budget > 0 && !isRolling ? formatMoney(budget) : '—'}</td>
                <td style="text-align:right;padding:8px 4px;color:var(--primary)">${formatMoney(monthTotal)}</td>
                <td style="text-align:right;padding:8px 4px">100%</td>
                <td style="text-align:right;padding:8px 4px;color:${isRolling ? 'var(--text-muted)' : (budget - monthTotal >= 0 ? 'var(--success)' : 'var(--danger)')}">${isRolling ? '—' : formatMoney(budget - monthTotal)}</td>
                <td style="text-align:center;padding:8px 4px">${budget > 0 && !isRolling ? (monthTotal <= budget ? '✅' : '⚠️') : '—'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        ${isRolling ? `<div class="text-xs text-muted mt-4">${__('report.rollingBudgetNote')}</div>` : ''}
      </div>

      <!-- Daily trend sparkline -->
      <div class="card mb-16">
        <div class="card-title">${isRolling ? __('report.dailyTrend') + ' (' + periodRange.label + ')' : __('report.dailyTrend') + ' (' + __('report.yearMonth', year, mon) + ')'}</div>
        <canvas id="reportSparkline" width="600" height="160" style="width:100%;height:80px"></canvas>
      </div>

      <!-- TOP 5 spending -->
      <div class="card mb-16">
        <div class="card-title">${__('report.top5')}</div>
        ${top5.length > 0 ? top5.map((r, i) => `
          <div class="flex items-center justify-between" style="padding:6px 0;border-bottom:1px solid var(--border)">
            <div class="flex items-center gap-8">
              <span style="width:20px;height:20px;border-radius:50%;background:${r.cat.color};display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:white;font-weight:700">${i+1}</span>
              <span>${escHtml(r.cat.icon)}</span>
              <span class="font-semibold">${escHtml(r.cat.name)}</span>
            </div>
            <span class="font-bold" style="color:var(--primary)">${formatMoney(r.spent)}</span>
          </div>
        `).join('') : '<div class="text-sm text-muted">' + __('report.noExpenses') + '</div>'}
      </div>

      <!-- Savings prediction summary -->
      <div class="card mb-16" style="border-left:4px solid ${savingsPred >= 0 ? 'var(--success)' : 'var(--danger)'}">
        <div class="card-title">${__('report.savingsSummary')}</div>
        <div class="text-sm" style="line-height:1.8">
          ${budget > 0 ? `
            <p>${__('report.predictionIncome', year, mon, formatMoney(budget))}${totalBills > 0 ? ' ' + __('report.predictionBillsDetail', formatMoney(totalBills), formatMoney(netDisposable)) : ''}</p>
            ${targetAmount > 0 ? `<p>${__('report.predictionSavingsTarget', formatMoney(targetAmount), formatMoney(spendableBudget))}</p>` : ''}
            <p>${__(isRolling ? 'report.predictionSpentRolling' : 'report.predictionSpentSoFar', formatMoney(monthTotal), formatMoney(dailyAvg))}${avgExcludedNote}</p>
            <p>${savingsPred >= 0
              ? __('report.predictionPositive', formatMoney(savingsPred))
              : __('report.predictionNegative', formatMoney(Math.abs(savingsPred)))}
              ${planReservedRep > 0 && savingsPred >= 0 ? ' ' + __('plan.predictionPlanNote', formatMoney(planReservedRep)) : ''}
            </p>
          ` : '<p>' + __('report.predictionSetupHint') + '</p>'}
        </div>
      </div>
    </div>
  `;

  // Draw rings and sparkline
  setTimeout(() => {
    const budgetPct = budget > 0 ? calMonthTotal / budget : 0;   // the same ratio the text under the ring prints
    drawRing('reportBudgetRing', Math.min(budgetPct, 1), budgetPct > 1 ? '#EF4444' : '#6366F1',
      (budgetPct * 100).toFixed(0) + '%', '#EF4444');
    const savingsPct = targetAmount > 0 ? Math.max(0, Math.min(savingsPred / targetAmount, 1)) : 0;
    drawRing('reportSavingsRing', savingsPct, savingsPct >= 1 ? '#10B981' : (savingsPct > 0 ? '#F59E0B' : '#94A3B8'),
      (savingsPct * 100).toFixed(0) + '%');
    drawSparkline('reportSparkline', dailyTotals.map(d => ({ total: d.total, day: d.day })));
  }, 50);
}

function changeReportMonth(month) {
  reportMonth = month;
  renderReport();
}

function printReport() {
  // Navigate to report page first, then print
  navigateTo('report');
  setTimeout(() => { window.print(); }, 100);
}

  // === EXPORTS ===
  window.reportMonth = reportMonth;
  window.renderReport = renderReport;
  window.changeReportMonth = changeReportMonth;
  window.printReport = printReport;

  // === I18N ENTRIES ===
  addI18nEntries({
    'report.selectPeriod': { zh: '统计周期', en: 'Period' },
    'report.ringMonthNote': { zh: '这个圆环按「本月」算（月收入是按月设的），不受「近30天」影响', en: 'This ring is for the current month (income is set per month), not the last 30 days' },
    'report.rollingBudgetNote': { zh: '「近30天」下不和预算比：预算和月收入都是按自然月设的，30 天的花费跟它们比不公平。想看预算对比，请到设置里切回「本月」，或看总览的「预算进度」。', en: 'Budgets are not compared in the Last 30 Days view: budgets and monthly income are set per calendar month, so a 30-day total would not be a fair match. Switch back to This Month in Settings, or see Budget Progress on the Overview.' },
    'report.selectMonth': { zh: '选择月份', en: 'Select Month' },
    'report.printReport': { zh: '🖨️ 打印报告', en: '🖨️ Print Report' },
    'report.monthlyIncome': { zh: '月收入', en: 'Monthly Income' },
    'report.notSet': { zh: '未设置', en: 'Not Set' },
    'report.netIncome': { zh: '净收入', en: 'Net Income' },
    'report.totalExpenditure': { zh: '总支出', en: 'Total Spending' },
    'report.daily': { zh: '日常净支出', en: 'Daily net' },
    'report.bills': { zh: '账单流水', en: 'Bill records' },
    'report.savings': { zh: '储蓄', en: 'Savings' },
    'report.savingsRate': { zh: '储蓄率', en: 'Savings Rate' },
    'report.incomeExpenseProgress': { zh: '收支进度', en: 'Income vs Expenses' },
    'report.notSetIncome': { zh: '未设置月收入', en: 'No income set' },
    'report.dailySpendable': { zh: '日常可用', en: 'Spendable' },
    'report.savingsProgressTitle': { zh: '预计储蓄/储蓄目标', en: 'Savings / Target' },
    'report.notSetTarget': { zh: '未设置目标', en: 'No target set' },
    'report.categoryBreakdown': { zh: '分类支出明细', en: 'Category Breakdown' },
    'report.category': { zh: '分类', en: 'Category' },
    'report.budget': { zh: '预算 (RM)', en: 'Budget (RM)' },
    'report.expense': { zh: '支出 (RM)', en: 'Expense (RM)' },
    'report.percentage': { zh: '占比', en: '%' },
    'report.remaining': { zh: '剩余 (RM)', en: 'Remaining (RM)' },
    'report.status': { zh: '状态', en: 'Status' },
    'report.withinBudget': { zh: '✅ 预算内', en: '✅ Within Budget' },
    'report.overspent': { zh: '⚠️ 超支', en: '⚠️ Overspent' },
    'report.dash': { zh: '—', en: '—' },
    'report.total': { zh: '合计', en: 'Total' },
    'report.dailyTrend': { zh: '每日消费趋势', en: 'Daily Trend' },
    'report.yearMonth': { zh: '{0}年{1}月', en: '{0}/{1}' },
    'report.top5': { zh: '支出排行 TOP 5', en: 'Top 5 Categories' },
    'report.noExpenses': { zh: '暂无支出', en: 'No expenses' },
    'report.savingsSummary': { zh: '💰 储蓄预测总结', en: '💰 Savings Summary' },
    'report.predictionIncome': { zh: '📅 {0}年{1}月收入为 <strong>{2}</strong>。', en: '📅 Income for {0}/{1} is <strong>{2}</strong>.' },
    'report.predictionBillsDetail': { zh: '账单合计 <strong>{0}</strong>，净收入 <strong>{1}</strong>。', en: 'Bills <strong>{0}</strong>, net income <strong>{1}</strong>.' },
    'report.predictionSavingsTarget': { zh: '🎯 储蓄目标 <strong>{0}</strong>，日常可用 <strong>{1}</strong>。', en: '🎯 Savings target <strong>{0}</strong>, spendable <strong>{1}</strong>.' },
    'report.predictionSpentRolling': { zh: '📊 近30天已消费 <strong>{0}</strong>，日均 {1}。', en: '📊 Spent in the last 30 days <strong>{0}</strong>, daily avg {1}.' },
    'report.predictionSpentSoFar': { zh: '📊 本月至今已消费 <strong>{0}</strong>，日均 {1}。', en: '📊 Spent so far <strong>{0}</strong>, daily avg {1}.' },
    'report.avgExcludesLarge': { zh: '（日均不含 {0} 笔标记为「不计日均」的大额，共 {1}）', en: '(Daily avg leaves out {0} large item(s) flagged "exclude from daily avg", {1} in total.)' },
    'report.predictionPositive': { zh: '📈 如果维持当前消费习惯，预计月末可存 <strong style="color:var(--success)">{0}</strong>。', en: '📈 At this rate, est. to save <strong style="color:var(--success)">{0}</strong> by month end.' },
    'report.predictionNegative': { zh: '⚠️ 按当前趋势预计超支 <strong style="color:var(--danger)">{0}</strong>，建议控制支出。', en: '⚠️ On track to overspend <strong style="color:var(--danger)">{0}</strong>, consider cutting back.' },
    'report.predictionSetupHint': { zh: '💡 在「月账单中心」设定月收入，在「设置」设定储蓄目标后可查看完整预测。', en: '💡 Set income in Bills Center & savings target in Settings for full forecast.' },
    'report.reimbursed': { zh: '✅ 已还', en: '✅ Paid back' },
    'report.incomeBreakdown': { zh: '💰 收入明细', en: '💰 Recorded Income' },
    'report.recordedIncome': { zh: '收入记录', en: 'Recorded Income' },
    'report.recordedSpending': { zh: '支出记录', en: 'Recorded Spending' },
    'report.recordedNet': { zh: '实际结余', en: 'Net (recorded)' },
    'report.recordedNote': { zh: '按流水收入 − 流水支出统计，与上方「月收入」设定值无关', en: 'Recorded income minus recorded spending; independent of the Monthly Income setting above' }
  });
})();
