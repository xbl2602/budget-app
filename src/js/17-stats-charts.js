/* ============================================================
   RENDER: Statistics Page
   ============================================================ */
(function() {
'use strict';
let statsMonth = '';
let statsStartDate = '';
let statsEndDate = '';
let statsDrillStack = []; // stack of parent IDs for drill-down breadcrumb
let showMonthCompare = false;
let waffleDensity = parseInt(localStorage.getItem('budgetWaffleDensity') || '3');
let waffleIncludeUntagged = localStorage.getItem('budgetWaffleIncludeUntagged') !== 'false';
let waffleCells = [];
let waffleTagData = [];
let waffleSelectedMonth = '';
let _hoverAnimId = null;
let _hoverState = { tagIndex: -1, progress: 0, active: false };

function getDrillCategory() {
  return statsDrillStack.length > 0 ? statsDrillStack[statsDrillStack.length - 1] : null;
}

// The drill target is usually a real category, but 月账单 is a synthetic parent
// (see getMonthlyBillGroup) that DataStore.getCategory has never heard of.
function getDrillCatInfo(id) {
  if (!id) return null;
  return id === BILL_GROUP_ID ? getMonthlyBillGroupCat() : DataStore.getCategory(id);
}

// Update the pie drill bar (back button + breadcrumb) without touching rest of page
function syncPieDrillBar() {
  const pieCard = document.getElementById('pieCard');
  if (!pieCard) return;
  const backArea = pieCard.querySelector('.pie-drill-bar');
  if (!backArea) return;
  const drillCategory = getDrillCategory();
  if (drillCategory) {
    const c = getDrillCatInfo(drillCategory);
    backArea.innerHTML = `
      <button class="btn btn-ghost btn-sm" onclick="resetStatsDrill()">← ${__('stats.drill.back')}</button>
      <span class="text-sm" style="color:var(--primary);font-weight:600">
        ${c ? '🔍 ' + escHtml(c.icon) + ' ' + escHtml(c.name) : ''} ${__('stats.drill.subcategory')}
      </span>
    `;
  } else {
    backArea.innerHTML = '';
  }
}

// Update only the chart area after a drill action (no full page re-render)
function updateDrillCharts() {
  console.log('[updateDrillCharts] drillCategory:', getDrillCategory());
  const isCustom = useCustomRange();
  const sD = isCustom ? statsStartDate : null;
  const eD = isCustom ? statsEndDate : null;
  if (statsCatView === 'waffle') drawCategoryWaffle('catWaffleChart', sD, eD, 250);
  else if (statsCatView === 'treemap') drawCategoryTreemap('catTreemapChart', sD, eD, 250);
  else drawPieChart('pieChart', statsMonth, sD, eD);
  drawBarChart('barChart', statsMonth, sD, eD);
  syncPieDrillBar();
  renderPieDetailTable();
}
/* ============================================================
   CALENDAR HEATMAP
   ============================================================ */
function getHeatmapColor(ratio) {
  if (ratio === 0) return null; // no spending
  // Smooth gradient:  Blue → Cyan → Green → Yellow → Orange → Red
  //   ratio 0.0 → Deep Blue (far under budget)
  //   ratio 0.5 → Green (under budget)  
  //   ratio 1.0 → Yellow (at target)
  //   ratio 1.5 → Orange (over budget)
  //   ratio 2.0+ → Deep Red (far over budget)
  const stops = [
    { r: 0.0, color: [0x22, 0x55, 0xCC] },  // vibrant blue
    { r: 0.4, color: [0x22, 0x99, 0x88] },  // teal
    { r: 0.7, color: [0x44, 0xBB, 0x55] },  // green
    { r: 1.0, color: [0xFB, 0xBD, 0x0A] },  // warm yellow
    { r: 1.5, color: [0xF9, 0x73, 0x16] },  // orange
    { r: 2.0, color: [0xDC, 0x26, 0x26] }   // deep red
  ];
  const t = Math.min(ratio, 2.0);
  let lo = stops[0], hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].r && t <= stops[i + 1].r) {
      lo = stops[i]; hi = stops[i + 1]; break;
    }
  }
  const span = hi.r - lo.r;
  const frac = span > 0 ? (t - lo.r) / span : 0;
  const r = Math.round(lo.color[0] + (hi.color[0] - lo.color[0]) * frac);
  const g = Math.round(lo.color[1] + (hi.color[1] - lo.color[1]) * frac);
  const b = Math.round(lo.color[2] + (hi.color[2] - lo.color[2]) * frac);
  return '#' + [r,g,b].map(c => c.toString(16).padStart(2,'0')).join('');
}

function getDailySavingsTarget(month) {
  const budget = DataStore.getMonthlyIncome(month) || DataStore.getBudget(month);
  if (!budget) return 0;
  const spendable = StatsEngine.getSpendablePlan(month).spendableBudget;
  const parts = month.split('-');
  const daysInMonth = new Date(parseInt(parts[0]), parseInt(parts[1]), 0).getDate();
  return daysInMonth > 0 ? spendable / daysInMonth : 0;
}

function renderCalendarHeatmap(month) {
  if (!month) return '<div class="text-sm text-muted">' + __('stats.heatmap.selectMonth') + '</div>';
  const parts = month.split('-');
  const year = parseInt(parts[0]);
  const mon = parseInt(parts[1]);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const firstDayOfWeek = new Date(year, mon - 1, 1).getDay(); // 0=Sun

  const excludeBills = true;
  const dailyTarget = getDailySavingsTarget(month);
  const dailyTotals = StatsEngine.getDailyTotals(month, { excludeBills });
  const dayMap = {};
  dailyTotals.forEach(d => { dayMap[d.day] = d.total; });

  const now = new Date();
  const today = now.getDate();
  const currentMonth = getMonthKey(now.toISOString());
  const isCurrentMonth = month === currentMonth;

  const weekdays = [__('stats.heatmap.wd0'), __('stats.heatmap.wd1'), __('stats.heatmap.wd2'), __('stats.heatmap.wd3'), __('stats.heatmap.wd4'), __('stats.heatmap.wd5'), __('stats.heatmap.wd6')];

  let html = '<div class="heatmap-container">';

  // Month display (linked to stats month selector)
  html += `<div class="flex items-center justify-between mb-8">
    <span class="text-sm font-semibold">📅 ${__('stats.heatmap.title', year, mon)}</span>
    ${dailyTarget > 0 ? `<span class="text-xs text-muted">${__('stats.heatmap.dailyBudget', formatMoney(dailyTarget))}</span>` : '<span class="text-xs text-muted">' + __('stats.heatmap.noBudget') + '</span>'}
  </div>`;

  // Legend
  html += '<div class="heatmap-legend">';
  html += '<span class="heatmap-legend-label">' + __('stats.heatmap.legendLess') + '</span>';
  const legendStops = [0, 0.5, 0.9, 1.1, 1.5, 2.0, 3.0];
  legendStops.forEach(r => {
    const color = getHeatmapColor(r);
    if (color) {
      html += `<div class="heatmap-legend-item" style="background:${color}"></div>`;
    }
  });
  html += `<span class="heatmap-legend-label">${__('stats.heatmap.legendMore')}</span>`;
  html += '<span class="heatmap-legend-label" style="margin-left:8px">⚫ ' + __('stats.heatmap.noSpending') + '</span>';
  html += '</div>';

  // Weekday headers
  html += '<div class="heatmap-grid">';
  weekdays.forEach(wd => {
    html += `<div class="heatmap-weekday">${wd}</div>`;
  });

  // Empty cells before first day
  for (let i = 0; i < firstDayOfWeek; i++) {
    html += '<div></div>';
  }

  // Day cells
  const dateStrMonth = year + '-' + String(mon).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day++) {
    const spending = dayMap[day] || 0;
    const ratio = dailyTarget > 0 ? spending / dailyTarget : 0;
    const color = getHeatmapColor(ratio);
    const isFuture = isCurrentMonth && day > today;
    const isEmpty = spending === 0;

    const dateStr = dateStrMonth + '-' + String(day).padStart(2, '0');
    const tooltipText = isEmpty ? __('stats.heatmap.noSpendingShort') : formatMoney(spending) + ' (' + __('stats.heatmap.vsTarget', (ratio === 0 ? '0' : (ratio * 100).toFixed(0))) + ')';

    let cellStyle = '';
    if (isFuture) {
      cellStyle = 'background:#E2E8F0;color:#94A3B8';
    } else if (isEmpty) {
      cellStyle = '';
    } else if (color) {
      cellStyle = `background:${color};color:white;text-shadow:0 1px 2px rgba(0,0,0,0.3)`;
    }

    const classes = 'heatmap-day'
      + (isFuture ? ' future' : '')
      + (isEmpty && !isFuture ? ' empty-day' : '');

    html += `<!-- heatmap-day click -->
      <div class="${classes}" style="${cellStyle}"
      ${!isFuture ? `onclick="showDayRecords('${dateStr}')"` : ''}>
      ${day}
      <div class="heatmap-tooltip">${dateStrMonth.slice(5)}/${String(day).padStart(2,'0')} ${tooltipText}</div>
    </div>`;
  }

  html += '</div>'; // close grid

  // Day records popup area
  html += '<div id="heatmapDayPopup" class="heatmap-day-popup" style="display:none"></div>';

  html += '</div>'; // close container

  return html;
}

function showDayRecords(dateStr) {
  // Determine target: if expanded heatmap is open, use the expand panel; otherwise use the regular popup
  const expandPanel = document.getElementById('expandDayPanel');
  const popup = document.getElementById('heatmapDayPopup');
  
  const isExpand = !!expandPanel;
  const target = isExpand ? expandPanel : popup;
  
  if (!target) return;
  if (!isExpand && popup) popup.style.display = 'block';

  const records = expenseRecords(DataStore.getRecords().filter(r => {
    const rd = (r.date || r.createdAt).slice(0, 10);
    return rd === dateStr;
  }));
  
  if (!records.length) {
    target.innerHTML = `<div style="font-size:0.9rem;font-weight:600;margin-bottom:12px">📅 ${dateStr}</div>
      <div class="text-sm text-muted">${__('stats.noRecords')}</div>`;
    return;
  }

  const total = records.reduce((s, r) => s + r.amount, 0);
  const catMap = {};
  DataStore.getCategories().forEach(c => catMap[c.id] = c);

  let html = `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
    <div style="font-size:0.9rem;font-weight:600">📅 ${dateStr}</div>
    <div style="font-size:0.85rem;font-weight:600">${__('stats.total')}: ${formatMoney(total)}</div>
  </div>`;
  html += `<div style="display:flex;gap:6px;margin-bottom:6px">
    <button class="btn btn-ghost btn-sm" onclick="clearRecordsFilter()" style="font-size:0.65rem;padding:2px 8px">🔄 ${__('stats.resetFilter')}</button>
  </div>`;
  
  records.forEach(r => {
    const cat = catMap[r.categoryId] || { name: __('stats.unknown'), icon: '❓', color: '#94A3B8' };
    html += `<div class="record-card compact" data-id="${r.id}" style="cursor:pointer;padding:6px 10px;margin-bottom:3px;border-radius:8px;border:1px solid var(--border);background:var(--card-bg);display:flex;align-items:center;gap:8px;font-size:0.82rem;transition:all 0.15s"
      onclick="openEditRecord('${r.id}')"
      onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
      <span style="font-size:0.8rem">${escHtml(cat.icon)}</span>
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(cat.name)}</span>
      ${r.note ? `<span class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100px">📝 ${escHtml(r.note)}</span>` : ''}
      <span style="font-weight:600;white-space:nowrap">${formatMoney(r.amount)}</span>
      <button class="btn btn-ghost btn-sm" style="padding:2px 4px;font-size:0.65rem;opacity:0.5;flex-shrink:0"
        onclick="event.stopPropagation();showRecordRaw('${r.id}')" title="${__('stats.viewRawData')}">🔍</button>
      <button class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:0.7rem;opacity:0.5;flex-shrink:0"
        onclick="event.stopPropagation();deleteRecordConfirm('${r.id}')" title="${__('stats.delete')}">🗑️</button>
    </div>`;
  });

  target.innerHTML = html;
}

/* ===== CHART EXPAND ===== */
let _expandedChart = null; // 'heatmap' or 'pie'

function expandHeatmap() {
  console.log('[expandHeatmap] opening heatmap modal');
  _expandedChart = 'heatmap';
  const overlay = document.createElement('div');
  overlay.className = 'chart-expand-overlay';
  overlay.id = 'chartExpandOverlay';
  overlay.onclick = function(e) { if (e.target === this) shrinkChart(); };
  overlay.innerHTML = `
    <div class="chart-expand-inner" style="display:flex;flex-direction:column;max-width:900px">
      <button class="chart-expand-close" onclick="shrinkChart()">✕</button>
      <div class="card-title" style="font-size:1.1rem;margin-bottom:12px">📅 ${__('stats.heatmap.expandTitle')}</div>
      <div style="display:flex;gap:20px;flex-wrap:wrap">
        <div style="flex:0 0 auto;max-width:420px">
          ${renderCalendarHeatmap(statsMonth)}
        </div>
        <div id="expandDayPanel" style="flex:1;min-width:250px;border-left:1px solid var(--border);padding-left:16px">
          <div class="text-sm text-muted" style="padding:20px 0;text-align:center">← ${__('stats.heatmap.clickDateHint')}</div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
}

function expandPie() {
  console.log('[expandPie] opening pie modal');
  _expandedChart = 'pie';
  const overlay = document.createElement('div');
  overlay.className = 'chart-expand-overlay';
  overlay.id = 'chartExpandOverlay';
  overlay.onclick = function(e) { if (e.target === this) shrinkChart(); };
  overlay.innerHTML = `
    <div class="chart-expand-inner chart-expand-wide">
      <button class="chart-expand-close" onclick="shrinkChart()">✕</button>
      <div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:1.1rem;margin-bottom:8px">📊 ${__('stats.pieChart.expandTitle')} ${renderCatViewToggle()} ${renderHierarchyToggle()}</div>
      <div class="chart-expand-cols">
        <div class="chart-expand-chartcol">
          <canvas id="expandPieChart" class="${catViewClass('pie')}"></canvas>
          <canvas id="expandCatWaffle" class="${catViewClass('waffle')}" style="cursor:pointer"></canvas>
          <canvas id="expandCatTreemap" class="${catViewClass('treemap')}" style="cursor:pointer"></canvas>
        </div>
        <div class="chart-expand-tablecol" id="expandPieTable">
          <!-- Category table rendered here after chart draw -->
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  if (window.MotionEngine) requestAnimationFrame(() => MotionEngine.syncSegmented(overlay));
  setTimeout(() => {
    const isCustom = useCustomRange();
    if (statsCatView === 'waffle') {
      drawCategoryWaffle('expandCatWaffle', isCustom ? statsStartDate : null, isCustom ? statsEndDate : null, 360);
    } else if (statsCatView === 'treemap') {
      drawCategoryTreemap('expandCatTreemap', isCustom ? statsStartDate : null, isCustom ? statsEndDate : null, 360);
    } else {
      drawPieChart('expandPieChart', statsMonth,
        isCustom ? statsStartDate : null,
        isCustom ? statsEndDate : null,
        shrinkChart, 360, true);
    }
    // Render category table
    renderExpandPieTable();
  }, 50);
}

/* ===== EXPANDED PIE CATEGORY TABLE ===== */
/* ============================================================
   CATEGORY HIERARCHY LEVELS (stats)
   1 = top-level summary (default/current) · 2 = + direct children · 3 = all leaves
   ============================================================ */
let statsHierarchyLevel = parseInt(localStorage.getItem('budgetStatsHierarchy') || '1', 10) || 1;
if (statsHierarchyLevel < 1 || statsHierarchyLevel > 3) statsHierarchyLevel = 1;
window.statsHierarchyLevel = statsHierarchyLevel;

/* The date window the charts must draw: the custom range's two ends, or null/null for
   a calendar month / rolling 30 days. Every redraw goes through here — a hard-coded
   null/null under a custom range (where statsMonth is blank) draws an empty chart. */
function statsRangeArgs() {
  const isCustom = useCustomRange();
  return [isCustom ? statsStartDate : null, isCustom ? statsEndDate : null];
}

function setStatsHierarchyLevel(n) {
  statsHierarchyLevel = n;
  window.statsHierarchyLevel = n;
  try { localStorage.setItem('budgetStatsHierarchy', String(n)); } catch (e) {}
  const [sD, eD] = statsRangeArgs();
  if (statsCatView === 'waffle') drawCategoryWaffle('catWaffleChart', sD, eD, 250);
  else if (statsCatView === 'treemap') drawCategoryTreemap('catTreemapChart', sD, eD, 250);
  else if (typeof drawPieChart === 'function') drawPieChart('pieChart', statsMonth, sD, eD, null, 250, false);
  if (document.getElementById('expandCatWaffle')) drawCategoryWaffle('expandCatWaffle', sD, eD, 360);
  if (document.getElementById('expandCatTreemap')) drawCategoryTreemap('expandCatTreemap', sD, eD, 360);
  if (document.getElementById('expandPieChart')) drawPieChart('expandPieChart', statsMonth, sD, eD, null, 360, false);
  if (typeof renderPieTables === 'function') renderPieTables();
  if (typeof syncPieDrillBar === 'function') syncPieDrillBar();
  document.querySelectorAll('[data-hier-level]').forEach(function (btn) {
    const lvl = parseInt(btn.getAttribute('data-hier-level'), 10);
    const active = lvl === statsHierarchyLevel;
    btn.style.background = active ? 'var(--primary)' : '';
    btn.style.color = active ? '#fff' : '';
  });
  if (window.MotionEngine) MotionEngine.syncSegmented(document);
}

/* The on-page detail table is opt-in: at level 2/3 it can run to dozens of rows
   and would otherwise stretch the pie card far past the chart it belongs to. */
let statsPieTableOpen = false;
try { statsPieTableOpen = localStorage.getItem('budgetStatsPieTable') === '1'; } catch (e) {}

function togglePieDetailTable() {
  statsPieTableOpen = !statsPieTableOpen;
  try { localStorage.setItem('budgetStatsPieTable', statsPieTableOpen ? '1' : '0'); } catch (e) {}
  const box = document.getElementById('pieDetailTable');
  const btn = document.getElementById('pieDetailToggleBtn');
  if (box) box.style.display = statsPieTableOpen ? 'block' : 'none';
  if (btn) btn.textContent = (statsPieTableOpen ? '▼ ' : '▶ ') + __('stats.categoryDetail');
  if (statsPieTableOpen) renderPieTable('pieDetailTable');
}

/* Only pay for the on-page table when it is actually showing */
function renderPieDetailTable() {
  const box = document.getElementById('pieDetailTable');
  if (box) box.style.display = statsPieTableOpen ? 'block' : 'none';
  if (statsPieTableOpen) renderPieTable('pieDetailTable');
}

/* Pie vs waffle for the category-spending card. Both read the same rows, so the
   drill state, hierarchy level and exclude-bills toggle survive the switch. */
const CAT_VIEWS = ['pie', 'waffle', 'treemap'];
let statsCatView = 'pie';
try {
  const v = localStorage.getItem('budgetStatsCatView');
  if (CAT_VIEWS.indexOf(v) !== -1) statsCatView = v;
} catch (e) {}

/* '' when this view is the active one, the hiding class otherwise. Markup and
   applyStatsCatView() must agree, so both go through here. */
function catViewClass(view) {
  return statsCatView === view ? '' : 'cat-view-hidden';
}

function renderCatViewToggle() {
  const views = [['pie', '🥧 ' + __('stats.catView.pie')],
                 ['waffle', '▦ ' + __('stats.catView.waffle')],
                 ['treemap', '▤ ' + __('stats.catView.treemap')]];
  return '<span class="view-toggle-btn-group" title="' + __('stats.catView.hint') + '" style="display:inline-flex;align-items:center;gap:2px;font-size:0.7rem;border:1px solid var(--border);border-radius:6px;padding:1px">' +
    views.map(function (v) {
      const active = statsCatView === v[0];
      return '<span data-cat-view="' + v[0] + '" onclick="setStatsCatView(\'' + v[0] + '\')" style="cursor:pointer;padding:2px 7px;border-radius:5px;user-select:none;' +
        (active ? 'background:var(--primary);color:#fff' : 'color:var(--text-secondary)') + '">' + v[1] + '</span>';
    }).join('') + '</span>';
}

function setStatsCatView(view) {
  statsCatView = CAT_VIEWS.indexOf(view) !== -1 ? view : 'pie';
  try { localStorage.setItem('budgetStatsCatView', statsCatView); } catch (e) {}
  applyStatsCatView();
  document.querySelectorAll('[data-cat-view]').forEach(function (el) {
    const active = el.getAttribute('data-cat-view') === statsCatView;
    el.style.background = active ? 'var(--primary)' : '';
    el.style.color = active ? '#fff' : 'var(--text-secondary)';
  });
  if (window.MotionEngine) MotionEngine.syncSegmented(document);
}

/* Swap which canvas is showing and redraw it. Nothing about the page layout
   moves — the waffle sizes itself to whatever box the card already had. */
function applyStatsCatView() {
  // The expanded overlay carries its own pair of canvases
  const isCustom = useCustomRange();
  const sD = isCustom ? statsStartDate : null;
  const eD = isCustom ? statsEndDate : null;

  // The expanded overlay carries its own set of canvases
  const xIds = { pie: 'expandPieChart', waffle: 'expandCatWaffle', treemap: 'expandCatTreemap' };
  if (document.getElementById(xIds.pie) || document.getElementById(xIds.waffle) || document.getElementById(xIds.treemap)) {
    // Class, not inline style: an id-level `display: … !important` in the
    // stylesheet would otherwise beat an inline display and show several at once.
    CAT_VIEWS.forEach(v => {
      const el = document.getElementById(xIds[v]);
      if (el) el.classList.toggle('cat-view-hidden', v !== statsCatView);
    });
    if (statsCatView === 'waffle') drawCategoryWaffle(xIds.waffle, sD, eD, 360);
    else if (statsCatView === 'treemap') drawCategoryTreemap(xIds.treemap, sD, eD, 360);
    else drawPieChart(xIds.pie, statsMonth, sD, eD, null, 360, false);
    renderExpandPieTable();
  }

  const ids = { pie: 'pieChart', waffle: 'catWaffleChart', treemap: 'catTreemapChart' };
  CAT_VIEWS.forEach(v => {
    const el = document.getElementById(ids[v]);
    if (el) el.classList.toggle('cat-view-hidden', v !== statsCatView);
  });
  const densityRow = document.getElementById('catWaffleDensity');
  if (densityRow) densityRow.style.display = statsCatView === 'waffle' ? '' : 'none';
  const dlBtn = document.getElementById('catViewDownloadBtn');
  if (dlBtn) dlBtn.setAttribute('onclick', "downloadChart('" + ids[statsCatView] + "')");
  if (statsCatView === 'waffle') drawCategoryWaffle(ids.waffle, sD, eD, 250);
  else if (statsCatView === 'treemap') drawCategoryTreemap(ids.treemap, sD, eD, 250);
  else drawPieChart(ids.pie, statsMonth, sD, eD);
}

function setCatWaffleDensity(level) {
  if (level < 1 || level > 5) return;
  catWaffleDensity = level;
  try { localStorage.setItem('budgetCatWaffleDensity', String(level)); } catch (e) {}
  document.querySelectorAll('[data-cat-density]').forEach(function (el) {
    const active = parseInt(el.getAttribute('data-cat-density'), 10) === level;
    el.style.background = active ? 'var(--primary)' : 'var(--bg)';
    el.style.color = active ? '#fff' : 'var(--text-secondary)';
  });
  const [sD, eD] = statsRangeArgs();
  drawCategoryWaffle('catWaffleChart', sD, eD, 250);
  if (document.getElementById('expandCatWaffle')) drawCategoryWaffle('expandCatWaffle', sD, eD, 360);
  if (window.MotionEngine) MotionEngine.syncSegmented(document);
}

function renderCatDensityControl() {
  return '<span id="catWaffleDensity" style="display:' + (statsCatView === 'waffle' ? 'inline-flex' : 'none') +
    ';align-items:center;gap:2px;font-size:0.65rem">' +
    '<span class="text-muted" style="margin-right:2px">' + __('stats.waffle.density') + '</span>' +
    [1, 2, 3, 4, 5].map(function (d) {
      const active = catWaffleDensity === d;
      return '<span data-cat-density="' + d + '" onclick="setCatWaffleDensity(' + d + ')" style="padding:2px 5px;border-radius:4px;cursor:pointer;background:' +
        (active ? 'var(--primary)' : 'var(--bg)') + ';color:' + (active ? '#fff' : 'var(--text-secondary)') + '">' + '█'.repeat(d) + '</span>';
    }).join('') + '</span>';
}

function renderHierarchyToggle() {
  const levels = [1, 2, 3];
  const labels = [__('stats.hierarchy.level1'), __('stats.hierarchy.level2'), __('stats.hierarchy.all')];
  return '<span class="view-toggle-btn-group" title="' + __('stats.hierarchy.hint') + '" style="display:inline-flex;align-items:center;gap:2px;font-size:0.7rem;border:1px solid var(--border);border-radius:6px;padding:1px">' +
    levels.map(function (l, i) {
      const active = statsHierarchyLevel === l;
      return '<span data-hier-level="' + l + '" onclick="setStatsHierarchyLevel(' + l + ')" style="cursor:pointer;padding:2px 7px;border-radius:5px;user-select:none;' + (active ? 'background:var(--primary);color:#fff' : 'color:var(--text-secondary)') + '">' + labels[i] + '</span>';
    }).join('') + '</span>';
}

/* Direct records for the current view (custom range / rolling30 / month) */
function getHierarchyRecords(month, startDate, endDate) {
  // Under a custom range statsMonth is blank; a caller that forgot the two dates
  // still means "the range on screen", not "no records".
  if (!month && !startDate && !endDate && useCustomRange()) {
    startDate = statsStartDate;
    endDate = statsEndDate;
  }
  if (startDate && endDate) {
    return expenseRecords(DataStore.getRecords().filter(function (r) {
      return inDayRange(r, startDate, endDate);
    }));
  }
  const isRolling = getStatsRange() === 'rolling30' && month === getMonthKey(new Date().toISOString());
  if (!month) return [];
  return isRolling ? StatsEngine.getPeriodRecords() : StatsEngine.getRecordsInMonth(month);
}

/* ---- 月账单 as one parent block --------------------------------------------
   Fixed bills live in their own list (billCategories) that getCategory /
   getRootAncestorId cannot see, so they used to be missing from the category
   charts altogether. With 含固定账单 ticked they now appear as ONE independent
   top-level block, 月账单, with each bill (房租, 水电, …) as its child — so the
   1层 / 2层 / 全部 control expands it exactly like a normal parent.

   Every bill in 月账单 counts as PAID: a child is worth what was recorded on it
   or what 月账单中心 sets for the month, whichever is larger. (Taking the larger
   is what keeps a recorded payment from being counted twice on top of the
   planned amount.) The part that has no record is only picture — see
   getPlannedFixedExtras. */
const BILL_GROUP_ID = 'bill-group';

function getMonthlyBillGroupCat() {
  return { id: BILL_GROUP_ID, name: __('stats.billGroup'), icon: '📋', color: '#0EA5E9' };
}

/* The planned amounts only mean something for one calendar month, so a custom
   range or a rolling 30 days falls back to what was actually recorded. */
function isPlainMonthView(startDate, endDate) {
  if (startDate && endDate) return false;
  if (typeof useCustomRange === 'function' && useCustomRange()) return false;
  if (!statsMonth) return false;
  return !(getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString()));
}

function getMonthlyBillGroup(startDate, endDate) {
  const bills = DataStore.getBillCategories() || [];
  if (!bills.length) return null;
  const records = getHierarchyRecords(statsMonth, startDate, endDate);
  const planned = isPlainMonthView(startDate, endDate) ? (DataStore.getBillAmounts(statsMonth) || {}) : {};
  const children = [];
  bills.forEach(function (b) {
    const recorded = records.filter(function (r) { return r.categoryId === b.id; })
      .reduce(function (sum, r) { return sum + r.amount; }, 0);
    const amt = parseFloat(planned[b.id]) || 0;
    const total = Math.round(Math.max(recorded, amt) * 100) / 100;
    if (total <= 0.005) return;
    children.push({ id: b.id, cat: b, total: total, gap: Math.round(Math.max(0, amt - recorded) * 100) / 100 });
  });
  if (!children.length) return null;
  children.sort(function (a, b) { return b.total - a.total; });
  return {
    cat: getMonthlyBillGroupCat(),
    children: children,
    total: children.reduce(function (sum, c) { return sum + c.total; }, 0),
    gap: children.reduce(function (sum, c) { return sum + c.gap; }, 0)
  };
}

/* What the save / borrow plans must set aside this month. Like the unrecorded
   part of 月账单 it is not spending — nothing has left the wallet and no record
   is created — so it is shown ONLY as extra blocks in the category charts and
   their detail table while 含固定账单 is ticked, and never in 本月总支出, the
   daily average or the budget ring. Credit instalments are not repeated here:
   they have real records. Plain calendar-month view of the current month only. */
function getPlannedFixedExtras(startDate, endDate) {
  if (!isPlainMonthView(startDate, endDate)) return [];
  const month = statsMonth;
  if (month !== getMonthKey(new Date().toISOString())) return [];
  const extras = [];
  if (typeof PlanMath !== 'undefined' && PlanMath.getVirtualDueByPlan) {
    PlanMath.getVirtualDueByPlan(month).forEach(function (x) {
      extras.push({ id: 'plan-due:' + x.plan.id, total: x.due,
        cat: { id: 'plan-due:' + x.plan.id, name: x.plan.name + __(x.plan.mode === 'borrow' ? 'stats.extra.planRepay' : 'stats.extra.planSave'), icon: x.plan.icon || '🎯', color: '#F59E0B' } });
    });
  }
  return extras;
}

/* Rows for the pie / waffle / detail table: the real ones plus, when 含固定账单
   is ticked and no category is drilled into, the 月账单 parent (level 1) or its
   children (level 2+), and the plan repayments due. */
function buildPieSliceRows(level, canvasId, startDate, endDate) {
  // Drilled into 月账单: its bills are the slices. They are leaves, so the
  // 1层/2层/全部 level changes nothing here. Same amounts as the parent block
  // showed (recorded vs planned, whichever is larger), so the parts add up.
  if (getDrillCategory() === BILL_GROUP_ID) {
    const group = isBillToggleChecked('pieChart') ? getMonthlyBillGroup(startDate, endDate) : null;
    if (!group) return [];
    return group.children.map(function (c) {
      return { id: c.id, cat: c.cat, total: c.total, depth: 1, path: [group.cat.name, c.cat.name], gap: c.gap };
    });
  }
  const rows = buildPieSliceRowsCore(level, canvasId, startDate, endDate);
  if (getDrillCategory() || !isBillToggleChecked('pieChart')) return rows;
  const out = rows.slice();
  const group = getMonthlyBillGroup(startDate, endDate);
  if (group) {
    if (level <= 1) {
      out.push({ id: BILL_GROUP_ID, cat: group.cat, total: group.total, depth: 0, path: [], gap: group.gap });
    } else {
      group.children.forEach(function (c) {
        out.push({ id: c.id, cat: c.cat, total: c.total, depth: 1, path: [group.cat.name, c.cat.name], gap: c.gap });
      });
    }
  }
  getPlannedFixedExtras(startDate, endDate).forEach(function (e) {
    out.push({ id: e.id, cat: e.cat, total: e.total, depth: 0, path: [], gap: e.total });
  });
  return out.sort(function (a, b) { return b.total - a.total; });
}

/* Build flat slice rows honoring drill state + hierarchy level.
   level 1: summary rows (descendant totals) — current behavior
   level 2: + direct children (own direct spend)
   level 3: recursive to all leaves (own direct spend)
   Rows are mutually exclusive: sum(rows) === total spend. */
function buildPieSliceRowsCore(level, canvasId, startDate, endDate) {
  // One checkbox ('pieChart') governs every view of this card — pie, waffle,
  // treemap and the tables. Keying the lookup on the canvas id made the waffle
  // read a toggle nobody can tick, so it silently stayed on "include bills".
  const toggleId = 'pieChart';
  const excludeBills = !isBillToggleChecked(toggleId);
  // "Fixed" = a fixed-bill category record OR a card-instalment record. This used
  // to compare root ancestors, but getRootAncestorId cannot resolve a fixed-bill
  // category (they live in their own list), so every bill id collapsed to null.
  const directOf = function (records, catId) {
    return records.filter(function (r) {
      if (r.categoryId !== catId) return false;
      if (excludeBills && StatsEngine.isFixedRecord(r)) return false;
      return true;
    }).reduce(function (s, r) { return s + r.amount; }, 0);
  };

  const drillCategory = getDrillCategory();
  const rows = [];

  if (drillCategory) {
    // Break down the records of the window on screen (custom range / rolling 30
    // days / month) — the same ones the first level was built from. Asking for
    // statsMonth alone returns nothing under a custom range and the calendar month
    // under rolling 30 days, so a drilled level stopped adding up to the one above it.
    const breakdown = StatsEngine.getCategoryBreakdownDeep(statsMonth, drillCategory, excludeBills, getHierarchyRecords(statsMonth, startDate, endDate));
    if (!breakdown) return rows;
    if (level <= 1) {
      const childrenData = (breakdown.children || []).map(function (c) { return { id: c.category.id, total: c.total, cat: c.category }; });
      const childrenTotal = childrenData.reduce(function (s, d) { return s + d.total; }, 0);
      const directTotal = breakdown.total - childrenTotal;
      childrenData.forEach(function (d) { rows.push({ id: d.id, cat: d.cat, total: d.total, depth: 1, path: [] }); });
      if (directTotal > 0.001) {
        rows.push({ id: breakdown.category.id + '-direct', total: directTotal, cat: { name: breakdown.category.name + __('stats.direct'), icon: '📌', color: breakdown.category.color }, depth: 0, path: [] });
      }
      return rows.filter(function (d) { return d.total > 0; }).sort(function (a, b) { return b.total - a.total; });
    }
    const records = getHierarchyRecords(statsMonth, startDate, endDate);
    (function visit(catId, depth, path) {
      (DataStore.getChildren(catId) || []).forEach(function (c) {
        const direct = directOf(records, c.id);
        if (direct > 0.001) rows.push({ id: c.id, cat: c, total: direct, depth: depth, path: path.concat(c.name) });
        if (level >= 3) visit(c.id, depth + 1, path.concat(c.name));
      });
    })(breakdown.category.id, 1, [breakdown.category.name]);
    return rows.sort(function (a, b) { return b.total - a.total; });
  }

  // Non-drill: start from root categories
  const roots = getChartData(statsMonth, startDate, endDate, { excludeBills });
  if (level <= 1) {
    return roots.map(function (d) { return { id: d.id, cat: d.cat, total: d.total, depth: 0, path: [] }; });
  }
  const records = getHierarchyRecords(statsMonth, startDate, endDate);
  const visit = function (catId, depth, path) {
    const direct = directOf(records, catId);
    if (direct > 0.001) rows.push({ id: catId, cat: DataStore.getCategory(catId), total: direct, depth: depth, path: path });
    if (level >= 3) {
      (DataStore.getChildren(catId) || []).forEach(function (c) { visit(c.id, depth + 1, path.concat(c.name)); });
    }
  };
  roots.forEach(function (r) {
    rows.push({ id: r.id, cat: r.cat, total: directOf(records, r.id), depth: 0, path: [] });
    if (level >= 2) {
      (DataStore.getChildren(r.id) || []).forEach(function (c) { visit(c.id, 1, [r.cat.name, c.name]); });
    }
  });
  return rows.filter(function (d) { return d.total > 0.001; }).sort(function (a, b) { return b.total - a.total; });
}

/* Money others have already paid back inside the window the table is showing.
   Mirrors how the headline total is computed (getMonthTotal / getPeriodTotal
   both subtract it), so the table can reconcile against it. */
function splitContribForCurrentRange() {
  try {
    if (useCustomRange()) {
      const r = StatsEngine.getCustomRangeTotals(statsStartDate, statsEndDate);
      return (r && r.splitContrib) || 0;
    }
    const isRolling = getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString());
    if (isRolling && StatsEngine.getPeriodSplitContrib) return StatsEngine.getPeriodSplitContrib() || 0;
    return statsMonth ? (StatsEngine.getSplitContrib(statsMonth) || 0) : 0;
  } catch (e) { return 0; }
}

/* Redraw whichever chart the expanded overlay is currently showing. The drill
   handlers used to redraw expandPieChart unconditionally, so drilling while the
   waffle was on screen updated a hidden canvas and nothing appeared to happen. */
function refreshExpandedCatChart() {
  const isCustom = useCustomRange();
  const sD = isCustom ? statsStartDate : null;
  const eD = isCustom ? statsEndDate : null;
  if (statsCatView === 'waffle') {
    if (document.getElementById('expandCatWaffle')) drawCategoryWaffle('expandCatWaffle', sD, eD, 360);
  } else if (statsCatView === 'treemap') {
    if (document.getElementById('expandCatTreemap')) drawCategoryTreemap('expandCatTreemap', sD, eD, 360);
  } else if (document.getElementById('expandPieChart')) {
    drawPieChart('expandPieChart', statsMonth, sD, eD, null, 360, false);
  }
}

/* Click a chart block -> show every expense record for that category in the
   current stats window (month / rolling30 / custom). Descendants included,
   so a root domain shows its whole subtree; a '-direct' pseudo-box shows
   only records booked directly on the parent. Opened by a click on a
   detail-table row; clicking a chart block drills instead (onChartBlockClick). */
function showCategoryRecords(catId) {
  if (!catId) return;
  const isDirect = String(catId).slice(-7) === '-direct';
  const realId = isDirect ? String(catId).slice(0, -7) : catId;
  const isGroup = realId === BILL_GROUP_ID;
  const cat = isGroup ? getMonthlyBillGroupCat() : (DataStore.getCategory(realId) || DataStore.getBillCategory(realId));
  if (!cat) return;
  const isCustom = useCustomRange();
  const sD = isCustom ? statsStartDate : null;
  const eD = isCustom ? statsEndDate : null;
  let windowLabel = '';
  if (isCustom) windowLabel = statsStartDate + ' ~ ' + statsEndDate;
  else if (getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString())) {
    try { windowLabel = getPeriodDateRange().label; } catch (e) { windowLabel = statsMonth; }
  } else windowLabel = statsMonth || '';
  let ids;
  try {
    ids = isGroup ? (DataStore.getBillCategories() || []).map(c => c.id) : (isDirect ? [realId] : DataStore.getDescendantIds(realId));
  } catch (e) { ids = [realId]; }
  const idSet = new Set(ids);
  let recs = [];
  try {
    recs = getHierarchyRecords(statsMonth, sD, eD).filter(r => idSet.has(r.categoryId));
  } catch (e) { recs = []; }
  recs = recs.slice().sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));
  const total = recs.reduce((s, r) => s + (r.amount || 0), 0);
  let html = `<div class="modal-title">${escHtml(cat.icon || '')} ${escHtml(cat.name)}${isDirect ? ' ' + __('stats.direct') : ''}</div>`;
  html += `<div class="text-xs text-muted" style="margin-bottom:8px">${escHtml(windowLabel)} · ${__('stats.catRecords.count', recs.length)} · ${__('stats.total')} ${formatMoney(total)}</div>`;
  if (!recs.length) {
    html += `<div class="text-sm text-muted" style="padding:16px;text-align:center">${__('stats.noRecords')}</div>`;
  } else {
    html += `<div style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:8px">`;
    recs.slice(0, 200).forEach(r => {
      const rc = DataStore.getCategory(r.categoryId) || DataStore.getBillCategory(r.categoryId) || { name: __('stats.unknown'), icon: '' };
      const dstr = String(r.date || r.createdAt || '').slice(0, 10);
      html += `<div class="record-card compact" style="cursor:pointer;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--card-bg);display:flex;align-items:center;gap:8px;font-size:0.82rem" onclick="closeModal();openEditRecord('${r.id}')">`
        + `<span style="font-size:0.8rem">${escHtml(rc.icon || '')}</span>`
        + `<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(rc.name || '')}</span>`
        + (r.note ? `<span class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:110px">📝 ${escHtml(r.note)}</span>` : '')
        + `<span class="text-xs text-muted" style="white-space:nowrap">${escHtml(dstr)}</span>`
        + `<span style="font-weight:600;white-space:nowrap">${formatMoney(r.amount)}</span>`
        + `</div>`;
    });
    if (recs.length > 200) html += `<div class="text-xs text-muted" style="text-align:center">…${__('stats.catRecords.more', recs.length - 200)}</div>`;
    html += `</div>`;
  }
  html += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">`;
  if (!isGroup) html += `<button class="btn btn-sm btn-outline" onclick="closeModal();jumpToCategoryRecords('${realId}')">📋 ${__('stats.catRecords.viewInFlow')}</button>`;
  html += `<button class="btn btn-sm btn-ghost" onclick="closeModal()">${__('stats.cancel')}</button>`;
  html += `</div>`;
  showModal(html);
}

function jumpToCategoryRecords(catId) {
  try {
    if (typeof clearRecordsFilter === 'function') clearRecordsFilter();
    if (typeof recordsFilter !== 'undefined' && recordsFilter) {
      recordsFilter.categoryId = catId;
      if (useCustomRange()) {
        recordsFilter.dateStart = statsStartDate;
        recordsFilter.dateEnd = statsEndDate;
      } else if (!(getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString()))) {
        if (statsMonth) {
          const parts = String(statsMonth).split('-');
          const y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
          if (y && m) {
            const last = new Date(y, m, 0).getDate();
            recordsFilter.dateStart = statsMonth + '-01';
            recordsFilter.dateEnd = statsMonth + '-' + String(last).padStart(2, '0');
          }
        }
      }
      if (typeof recordsPage !== 'undefined') recordsPage = 0;   // pages are 0-based: start on the first
    }
  } catch (e) {}
  navigateTo('records');
}

/* Something has a level below it if it has subcategories — or it is 月账单 with
   at least one bill in the window being shown. */
function canDrillInto(catId) {
  if (catId === BILL_GROUP_ID) {
    if (!isBillToggleChecked('pieChart')) return false;
    const isCustom = useCustomRange();
    return !!getMonthlyBillGroup(isCustom ? statsStartDate : null, isCustom ? statsEndDate : null);
  }
  const children = DataStore.getChildren(catId);
  return !!(children && children.length);
}

/* Single entry point for "drill into this category", shared by the pie slices,
   the waffle blocks and the treemap boxes. */
function drillIntoCategory(catId) {
  if (!catId) return;
  if (!canDrillInto(catId)) return;
  if (getDrillCategory() !== catId) statsDrillStack.push(catId);
  updateDrillCharts();
  refreshExpandedCatChart();
  renderPieTables();
  syncPieDrillBar();
}

/* A click on a chart block (pie slice / waffle block / treemap box) means
   "drill in" and nothing else — the records popup is on the detail-table rows,
   so the two actions no longer fire from the same click. A block with nothing
   to drill into (a leaf, 「…（直接）」, 月账单, a plan row) says so instead of
   staying silent, and points at the table. */
function onChartBlockClick(catId, name) {
  if (!catId) return;
  if (canDrillInto(catId)) { drillIntoCategory(catId); return; }
  showToast(__('stats.drill.leafHint', name || ''), 'info');
}

function backFromDrill() {
  resetStatsDrill();          // already calls updateDrillCharts()
  refreshExpandedCatChart();
  renderPieTables();
  syncPieDrillBar();
}

function renderPieTable(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  
  // Resolve the window exactly like the charts do. Passing null/null here made the
  // table fall back to the whole month while the chart beside it honoured the
  // custom range — the two then disagreed on the total.
  const _isCustom = useCustomRange();
  const _sD = _isCustom ? statsStartDate : null;
  const _eD = _isCustom ? statsEndDate : null;
  const data = buildPieSliceRows(statsHierarchyLevel, containerId === 'pieDetailTable' ? 'pieChart' : 'expandPieChart', _sD, _eD);
  
  if (!data.length) {
    container.innerHTML = '<div class="text-sm text-muted" style="padding:20px;text-align:center">' + __('stats.noCategoryData') + '</div>';
    return;
  }
  
  const total = data.reduce((s, d) => s + d.total, 0);
  const drillCat = getDrillCategory();
  const parentCat = getDrillCatInfo(drillCat);
  
  let html = '<div style="font-size:0.85rem">';
  
  // Back button + breadcrumb
  if (drillCat) {
    html += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;flex-wrap:wrap">';
    html += '<button class="btn btn-ghost btn-sm" onclick="backFromDrill()" title="' + __('stats.back') + '" style="padding:2px 8px;font-size:0.75rem">← ' + __('stats.back') + '</button>';
    html += '<span class="text-sm text-secondary">' + (parentCat ? escHtml(parentCat.icon + ' ' + parentCat.name) : '') + ' ' + __('stats.drill.subcategory') + '</span>';
    html += '</div>';
  }
  
  // Table header with controls
  html += '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">';
  html += '<span style="font-weight:600;font-size:0.8rem">' + __('stats.categoryDetail') + '</span>';
  html += '<span class="text-xs text-muted">' + __('stats.pieChart.drillHint') + '</span>';
  html += '</div>';
  
  html += '<div style="display:flex;font-weight:600;font-size:0.75rem;color:var(--text-secondary);padding:6px 4px;border-bottom:2px solid var(--border);margin-bottom:4px">';
  html += '<span style="flex:1">' + __('stats.category') + '</span>';
  html += '<span style="width:80px;text-align:right">' + __('stats.amount') + '</span>';
  html += '<span style="width:50px;text-align:right">' + __('stats.percentage') + '</span>';
  html += '</div>';
  
  // Flat rows (hierarchy level driven; no inline expander needed)
  data.forEach(d => {
    const pct = (d.total / total * 100).toFixed(1);
    const color = d.displayColor || d.cat.color;

    // Row click = this category's records. Plan rows have no records to list.
    const rowClickable = String(d.id).indexOf('plan-due:') !== 0;
    html += '<div style="display:flex;align-items:center;padding:5px 4px;border-bottom:1px solid var(--border);font-size:0.82rem;cursor:' + (rowClickable ? 'pointer' : 'default') + '"';
    if (rowClickable) {
      html += ' onclick="showCategoryRecords(\'' + d.id + '\')"';
      html += ' onmouseover="this.style.background=\'var(--bg-hover)\'" onmouseout="this.style.background=\'\'"';
    }
    html += '>';

    html += '<div style="flex:1;display:flex;align-items:center;gap:4px;min-width:0">';
    html += '<span style="width:8px;height:8px;border-radius:50%;background:' + color + ';flex-shrink:0"></span>';
    html += '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(d.cat.icon) + ' ' + escHtml(d.cat.name) + '</span>';
    if (d.path && d.path.length > 1) {
      html += '<span style="color:var(--text-muted);opacity:0.65;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:0.7rem;padding-left:4px">' + escHtml(d.path.slice(0, -1).join(' › ')) + '</span>';
    }
    html += '</div>';
    
    html += '<span style="width:80px;text-align:right;font-weight:600">' + formatMoney(d.total) + '</span>';
    html += '<span style="width:50px;text-align:right;color:var(--text-muted)">' + pct + '%</span>';
    html += '</div>';
  });
  
  // Total row
  html += '<div style="display:flex;align-items:center;padding:6px 4px;margin-top:4px;font-weight:700;border-top:2px solid var(--border)">';
  html += '<span style="flex:1">' + __('stats.total') + '</span>';
  html += '<span style="width:80px;text-align:right">' + formatMoney(total) + '</span>';
  html += '<span style="width:50px;text-align:right;color:var(--text-muted)">100%</span>';
  html += '</div>';
  // The owed-but-unspent rows are in the total above; say so, or this total
  // would look like it disagrees with 本月总支出
  const plannedSum = data.reduce((sum, d) => sum + (d.gap || 0), 0);
  if (plannedSum > 0.005) {
    html += '<div class="text-xs text-muted" style="padding:6px 4px">' + __('stats.extra.note', formatMoney(plannedSum)) + '</div>';
  }

  // Reconciliation with the headline figure. Category rows count the FULL amount
  // of a split record (that is what was spent in the category), while the stats
  // page and overview show spending net of what others have already paid back.
  // Without this the two numbers look like one of them is simply wrong.
  const reimbursed = splitContribForCurrentRange();
  if (reimbursed > 0.005 && !drillCat) {
    html += '<div style="display:flex;align-items:center;padding:3px 4px;font-size:0.78rem;color:var(--text-muted)">';
    html += '<span style="flex:1">' + __('stats.reimbursedLabel') + '</span>';
    html += '<span style="width:80px;text-align:right">-' + formatMoney(reimbursed) + '</span>';
    html += '<span style="width:50px"></span>';
    html += '</div>';
    html += '<div style="display:flex;align-items:center;padding:3px 4px;font-size:0.82rem;font-weight:600;border-top:1px dashed var(--border)">';
    html += '<span style="flex:1">' + __('stats.netSpendLabel') + '</span>';
    html += '<span style="width:80px;text-align:right">' + formatMoney(Math.max(0, total - reimbursed)) + '</span>';
    html += '<span style="width:50px"></span>';
    html += '</div>';
    html += '<div class="text-xs text-muted" style="padding:2px 4px;line-height:1.4">' + __('stats.reimbursedHint') + '</div>';
  }
  
  html += '</div>';
  container.innerHTML = html;
}

/* Refresh both the on-page detail table and the expanded-overlay table */
function renderPieTables() {
  renderPieDetailTable();
  renderPieTable('expandPieTable');
}

/* Compatibility wrapper for the expanded overlay */
function renderExpandPieTable() {
  renderPieTable('expandPieTable');
}

/* Toggle inline expansion of pie table rows */
function toggleExpandPieRow(rowId) {
  const el = document.getElementById(rowId);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function shrinkChart() {
  const overlay = document.getElementById('chartExpandOverlay');
  if (overlay) overlay.remove();
  document.body.style.overflow = '';
  _expandedChart = null;
}
/* ===== MONTH-OVER-MONTH COMPARISON ===== */
function toggleMonthCompare() {
  showMonthCompare = !showMonthCompare;
  renderStats();
}

function drawCompareBarChart(canvasId, month) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 600;
  const h = 230;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Calculate previous month
  const parts = month.split('-');
  const prevM = parseInt(parts[1]) - 1;
  const prevMonth = prevM > 0 ? parts[0] + '-' + String(prevM).padStart(2,'0') : (parseInt(parts[0])-1) + '-12';

  const thisData = getChartData(month);
  const prevDataMap = {};
  getChartData(prevMonth).forEach(d => {
    prevDataMap[d.id] = d.total;
  });

  if (!thisData.length) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noData'), w/2, h/2);
    return;
  }

  const padding = { top: 20, bottom: 55, left: 60, right: 25 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;
  const maxVal = Math.max(...thisData.map(d => Math.max(d.total, prevDataMap[d.id] || 0)), 0.01);
  const groupW = plotW / thisData.length;
  const barW = Math.min(18, groupW * 0.35);

  // Grid
  ctx.strokeStyle = tc.border;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + (plotH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    ctx.fillStyle = tc.textMuted;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(maxVal * (1 - i/4)), padding.left - 5, y + 3);
  }

  // Grouped bars
  thisData.forEach((d, i) => {
    const x = padding.left + i * groupW + (groupW - barW * 2) / 2;
    const prevVal = prevDataMap[d.id] || 0;

    // Previous month bar (green, left)
    const prevH = (prevVal / maxVal) * plotH;
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(x, padding.top + plotH - prevH, barW, Math.max(prevH, 1), [3, 0, 0, 3]);
    ctx.fill();
    if (prevVal > 0) {
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(formatMoney(prevVal), x + barW/2, padding.top + plotH - prevH - 3);
    }

    // This month bar (blue, right)
    const thisH = (d.total / maxVal) * plotH;
    ctx.fillStyle = '#6366F1';
    ctx.beginPath();
    ctx.roundRect(x + barW, padding.top + plotH - thisH, barW, Math.max(thisH, 1), [0, 3, 3, 0]);
    ctx.fill();
    ctx.fillStyle = '#4F46E5';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatMoney(d.total), x + barW + barW/2, padding.top + plotH - thisH - 3);

    // Category label
    ctx.fillStyle = tc.text;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.cat.name.length > 4 ? d.cat.name.slice(0,4)+'..' : d.cat.name, x + barW, h - 8);
  });

  // Labels for this/prev month
  ctx.fillStyle = '#6366F1';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'left';
  const legend = compareLabels(month);
  const curText = '🔵 ' + legend.cur;
  ctx.fillText(curText, padding.left, 12);
  ctx.fillStyle = '#10B981';
  ctx.fillText('🟢 ' + legend.prev, padding.left + Math.max(80, ctx.measureText(curText).width + 16), 12);
}
/* ============================================================
   BILL TOGGLE — Include/Exclude Bills from Charts
   ============================================================ */
function renderBillToggle(chartId, checked = true) {
  const stored = localStorage.getItem('chartBillToggle_' + chartId);
  const isChecked = stored !== null ? stored === '1' : checked;
  return `<label class="bill-toggle" title="${__('stats.billToggle.hint')}">
    <input type="checkbox" id="toggle-${chartId}" ${isChecked ? 'checked' : ''}
      onchange="toggleBillFilter('${chartId}')">
    📋 ${__('stats.billToggle.includeBills')}
  </label>`;
}

function toggleBillFilter(chartId) {
  const key = 'chartBillToggle_' + chartId;
  const checked = document.getElementById('toggle-' + chartId).checked;
  localStorage.setItem(key, checked ? '1' : '0');
  if (chartId === 'overviewBudget') {
    // One switch for the whole overview (the forecast card flips the same setting),
    // so redraw all of it — redrawing only the ring left 本月总支出 and the
    // forecast card above showing the old state.
    if (typeof renderOverview === 'function') renderOverview();
  } else if (chartId === 'pieChart') {
    if (typeof refreshPieChart === 'function') refreshPieChart();
  } else if (typeof renderStats === 'function') {
    renderStats();
  }
}

// Note: refreshOverviewBudget is defined in 10-render-overview.js and exported there.
// This duplicate definition was removed (C4).

function refreshPieChart() {
  const isCustom = useCustomRange();
  const sD = isCustom ? statsStartDate : null;
  const eD = isCustom ? statsEndDate : null;
  // The 含固定账单 checkbox sits above the pie, waffle and treemap alike (they
  // share one data builder) and the detail table is built from the same rows.
  // This used to redraw only the pie, so with the waffle or treemap showing, the
  // toggle looked dead — redraw whichever view is on screen, plus the table.
  // Un-ticking 含固定账单 while inside 月账单 would leave nothing to show there.
  if (getDrillCategory() === BILL_GROUP_ID && !isBillToggleChecked('pieChart')) {
    statsDrillStack = [];
    window.statsDrillStack = [];
  }
  updateDrillCharts();
  if (statsCatView !== 'pie') { refreshExpandedCatChart(); renderExpandPieTable(); }
  // Also redraw the expanded chart if it's open
  const expandCanvas = document.getElementById('expandPieChart');
  if (expandCanvas) {
    drawPieChart('expandPieChart', statsMonth, sD, eD, shrinkChart, 360, true);
    renderExpandPieTable();
  }
}

function isBillToggleChecked(chartId) {
  const stored = localStorage.getItem('chartBillToggle_' + chartId);
  return stored !== null ? stored === '1' : true;
}
// 'YYYY-MM' → "2026年11月" (en: 11/2026); '' for anything that is not a month.
function monthLabelOf(m) {
  if (!/^\d{4}-\d{2}$/.test(m || '')) return '';
  return __('constants.yearMonth', m.slice(0, 4), parseInt(m.slice(5, 7), 10));
}
function prevMonthKey(m) {
  const y = parseInt(m.slice(0, 4), 10), mo = parseInt(m.slice(5, 7), 10);
  return mo > 1 ? y + '-' + String(mo - 1).padStart(2, '0') : (y - 1) + '-12';
}
// What to call the two sides of the month-vs-month chart: 本月 / 上月 only while the
// month is the one under way; for any other month, the months' own names.
function compareLabels(month) {
  if (getMonthPhase(month) === 'current') return { cur: __('stats.thisMonth'), prev: __('stats.lastMonth') };
  return { cur: monthLabelOf(month), prev: monthLabelOf(prevMonthKey(month)) };
}
function renderStats() {
  console.log('[renderStats] rendering for month:', statsMonth, 'custom:', statsStartDate, statsEndDate);
  const el = document.getElementById('page-stats');
  const now = new Date();
  // Only fall back to "this month" when no custom range is active. changeStatsCustom()
  // blanks statsMonth to mark custom-range mode, and restoring it here unconditionally
  // meant useCustomRange() could never return true — the picked range was ignored
  // everywhere and the page silently kept showing the whole month.
  if (!statsStartDate || !statsEndDate) {
    statsMonth = statsMonth || getMonthKey(now.toISOString());
  }
  window.statsMonth = statsMonth;
  const isRolling = getStatsRange() === 'rolling30' && statsMonth === getMonthKey(now.toISOString()) && !useCustomRange();
  const monthTotal = isRolling ? StatsEngine.getPeriodTotal() : StatsEngine.getMonthTotal(statsMonth);
  const dailyAvg = isRolling ? StatsEngine.getPeriodDailyAverage() : StatsEngine.getDailyAverage(statsMonth);
  // Cash-flow reading, not the daily-average trend — matches the overview card (A-1).
  const predicted = isRolling ? StatsEngine.getPeriodPredictedMonthEndTotal() : StatsEngine.getPredictedMonthEndTotal(statsMonth);
  const budget = DataStore.getMonthlyIncome(statsMonth) || DataStore.getBudget(statsMonth);
  // The two 6-month charts end at the month being viewed, not at today.
  const trendRangeLabel = (!useCustomRange() && getMonthPhase(statsMonth) !== 'current')
    ? __('stats.last6MonthsTo', monthLabelOf(statsMonth)) : __('stats.last6Months');

  // Spendable budget for stats page — shared chain, instalment plans included
  const spStats = StatsEngine.getSpendablePlan(statsMonth);
  const totalBillsStats = spStats.totalBills;
  // 本月还剩 / 余额 are this-month figures (income and planned bills are set per month),
  // so they use the calendar month's spending and payments even in the 30-day view.
  const unpaidPlannedBillsStats = Math.max(0, totalBillsStats - StatsEngine.getBillSpendingActual(statsMonth));
  const effectiveTotalStats = StatsEngine.getMonthTotal(statsMonth) + unpaidPlannedBillsStats;
  // Savings forecast is always the calendar month's, like the overview and the
  // rings (rule #11) — "budget − last-30-days spend" was not a forecast at all.
  // 预计储蓄 is after the purchase plans took their share; 预计结余 is before.
  const savingsFc = StatsEngine.getSavingsForecast(statsMonth);
  const savingsPred = savingsFc.free;
  const planReservedStats = savingsFc.planReserved;
  const netDisposableStats = spStats.netDisposable;
  const targetAmountStats = spStats.targetAmount;
  const spendableBudgetStats = spStats.spendableBudget;
  // "N days left" and "can spend X a day" only mean something for the month that is
  // under way. Counting from today's date inside an earlier month showed "2 days
  // left" over a month that ended long ago, and gave two different day counts on one card.
  const viewingCurrentMonth = !useCustomRange() && statsMonth === getMonthKey(now.toISOString());
  const remainingLimitSpendableStats = (() => {
    if (!viewingCurrentMonth) return 0;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
    const remainingDays = daysInMonth - now.getDate();
    if (remainingDays <= 0) return 0;
    // "days left" counts the calendar month, so the money spent is the month's too
    const remainingAmt = spendableBudgetStats - StatsEngine.getVariableSpending(statsMonth);
    return Math.max(0, remainingAmt / remainingDays);
  })();

  const isCustom = useCustomRange();
  // Month phase: a finished month shows final results (no forecast, no "days left");
  // a month that has not begun shows only what is planned. Titles name the month
  // instead of saying "this month" over some other month's numbers.
  const phase = isCustom ? 'custom' : getMonthPhase(statsMonth);
  const isPast = phase === 'past';
  const isFuture = phase === 'future';
  const mLabel = isCustom ? '' : monthLabelOf(statsMonth);
  const monthBalance = StatsEngine.getMonthBalance(statsMonth);
  const totalTitle = isCustom ? __('stats.rangeTotal')
    : isRolling ? __('stats.rollingTotal')
    : isPast ? __('stats.pastTotal', mLabel)
    : isFuture ? __('stats.futureSpent', mLabel)
    : __('stats.monthTotal');
  const rangeTotal = isCustom ? StatsEngine.getCustomRangeTotals(statsStartDate, statsEndDate) : null;
  // Bills still unpaid are not savings: same definition as the overview's 本月还剩
  // (commit 596e6ca: "所有储蓄预测/当前已存均扣除未付计划账单")
  const actualSavings = Math.max(0, budget - effectiveTotalStats);

  // Compute extra stats
  let records = isCustom
    ? expenseRecords(DataStore.getRecords().filter(r => inDayRange(r, statsStartDate, statsEndDate)))
    : (isRolling ? StatsEngine.getPeriodRecords() : StatsEngine.getRecordsInMonth(statsMonth));
  const totalCount = records.length;
  const avgAmount = totalCount > 0 ? (isCustom ? rangeTotal.total : monthTotal) / totalCount : 0;
  const maxRecord = records.reduce((max, r) => (r.amount > (max?.amount || 0) ? r : max), null);
  const maxAmount = maxRecord ? maxRecord.amount : 0;
  const maxCat = maxRecord ? DataStore.getCategory(maxRecord.categoryId) : null;
  const dailyTotals = isCustom ? (rangeTotal ? rangeTotal.daily : []) : (isRolling ? StatsEngine.getPeriodDailyTotals({ excludeBills: false }) : StatsEngine.getDailyTotals(statsMonth));
  const maxDay = dailyTotals.reduce((max, d) => (d.total > (max?.total || 0) ? d : max), null);
  const daysWithTxns = dailyTotals.filter(d => d.total > 0).length;

  // Recorded income for the same window the rest of the page is describing
  const recordedIncomeTotal = isCustom
    ? (rangeTotal ? rangeTotal.incomeTotal : 0)
    : (isRolling ? StatsEngine.getPeriodIncome() : StatsEngine.getMonthIncome(statsMonth));
  const recordedNet = Math.round((recordedIncomeTotal - (isCustom ? rangeTotal.total : monthTotal)) * 100) / 100;
  const incomeCatTotals = isCustom
    ? (rangeTotal ? rangeTotal.incomeCategoryTotals : {})
    : (isRolling ? StatsEngine.getPeriodIncomeCategoryTotals() : StatsEngine.getIncomeCategoryTotals(statsMonth));
  const incomeBreakdown = Object.entries(incomeCatTotals)
    .map(([id, total]) => ({ cat: DataStore.getCategory(id), total }))
    .filter(x => x.cat && x.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  // Previous month comparison
  // (prevMonthTotal / prevChange removed)

  el.innerHTML = `
    <!-- Date selector -->
    <div class="card mb-16">
      <div class="flex items-center gap-8" style="flex-wrap:wrap">
        <div class="flex items-center gap-8">
          <label class="text-sm text-secondary">${__('stats.month')}</label>
          <input type="month" id="statsMonth" class="input-field" style="width:160px" value="${statsMonth}" onchange="changeStatsMonth(this.value)">
        </div>
        <span class="text-muted">${__('stats.or')}</span>
        <div class="flex items-center gap-8">
          <label class="text-sm text-secondary">${__('stats.customRange')}</label>
          <input type="date" id="statsDateStart" class="input-field" style="width:130px" value="${statsStartDate}" onchange="changeStatsCustom()">
          <span class="text-muted">${__('stats.to')}</span>
          <input type="date" id="statsDateEnd" class="input-field" style="width:130px" value="${statsEndDate}" onchange="changeStatsCustom()">
        </div>
        </div>
      </div>

    ${isFuture ? `<div class="card mb-16" style="border-left:4px solid var(--primary)">🗓️ ${__('stats.futureNotice', mLabel)}</div>` : ''}
    ${!isCustom && !isRolling && phase !== 'current' && getStatsRange() === 'rolling30' ? `<div class="text-xs text-muted mb-16">${__('stats.rollingOnlyNow')}</div>` : ''}

    <!-- Stats cards row 1: Core summary -->
    <div class="grid-4 mb-16">
      <div class="card"><div class="card-title">${totalTitle}</div><div class="text-xl font-bold" style="color:var(--primary)">${formatMoney(isCustom ? rangeTotal.total : monthTotal)}</div>${!isCustom && (isRolling ? StatsEngine.getPeriodFixedSpending() : StatsEngine.getFixedSpendingActual(statsMonth)) > 0 ? `<div class="text-xs text-muted mt-4">${__('stats.monthTotalBreakdownPrefix')}${__('stats.daily')} ${formatMoney(monthTotal - (isRolling ? StatsEngine.getPeriodFixedSpending() : StatsEngine.getFixedSpendingActual(statsMonth)))} · ${__('stats.bills')} ${formatMoney(isRolling ? StatsEngine.getPeriodFixedSpending() : StatsEngine.getFixedSpendingActual(statsMonth))}</div>` : ''}</div>
      ${isFuture ? `<div class="card"><div class="card-title">${__('stats.plannedBills')}</div><div class="text-xl font-bold">${formatMoney(totalBillsStats)}</div></div>` : `<div class="card"><div class="card-title">${isCustom ? __('stats.recordCount') : __('stats.dailyAvg')}</div><div class="text-xl font-bold">${isCustom ? rangeTotal.count : formatMoney(dailyAvg)}</div>${!isCustom && (isRolling ? StatsEngine.getPeriodFixedSpending() : StatsEngine.getFixedSpendingActual(statsMonth)) > 0 ? `<div class="text-xs text-muted mt-4">${__('stats.dailyAvgDaily')} ${formatMoney(isRolling ? StatsEngine.getPeriodDailyAverageVariable() : StatsEngine.getDailyAverageVariable(statsMonth))}</div>` : ''}</div>`}
      ${isPast || isFuture ? `
      <div class="card"><div class="card-title">${__('stats.monthlyIncome')}</div><div class="text-xl font-bold">${budget ? formatMoney(budget) : __('stats.notSet')}</div>${totalBillsStats > 0 && isPast ? `<div class="text-xs text-muted mt-4">${__('stats.netIncome')} ${formatMoney(netDisposableStats)}</div>` : ''}</div>
      <div class="card"><div class="card-title">${isPast ? __('stats.pastBalance', mLabel) : __('stats.futureBalance')}</div><div class="text-xl font-bold" style="color:${budget > 0 ? (monthBalance >= 0 ? 'var(--success)' : 'var(--danger)') : 'var(--text-muted)'}">${budget > 0 ? formatMoney(monthBalance) : '—'}</div><div class="text-xs text-muted mt-4">${__('stats.pastBalanceHint')}</div>${budget > 0 && planReservedStats > 0 ? `<div class="text-xs text-muted" style="margin-top:2px" title="${__('plan.afterPlansHint')}">${__('plan.afterPlansRow', formatMoney(savingsFc.surplus), formatMoney(planReservedStats))}</div>` : ''}</div>
      ` : `
      <div class="card"><div class="card-title">${isRolling ? __('stats.predictedRolling') : __('stats.predicted')}</div><div class="text-xl font-bold">${formatMoney(predicted)}</div>${(() => {
        if (isCustom) return '';
        try {
          const bd = isRolling ? StatsEngine.getPeriodPredictedBreakdown() : StatsEngine.getPredictedBreakdown(statsMonth);
          const line = formatPredictedBreakdown(bd);
          return line ? `<div class="text-xs text-muted mt-4" title="${__('stats.predictedHint')}">${line}</div>` : '';
        } catch (e) { return ''; }
      })()}</div>
      <div class="card"><div class="card-title">${__('stats.savingsPrediction')}</div><div class="text-xl font-bold" style="color:${budget > 0 ? (savingsPred >= 0 ? 'var(--success)' : 'var(--danger)') : 'var(--text-muted)'}">${budget > 0 ? formatMoney(savingsPred) : '—'}</div></div>
      `}
    </div>

    <!-- Recorded cash flow: what actually came in against what went out.
         Hidden until an income record exists, so a ledger that never uses the
         feature sees exactly the stats page it saw before. -->
    ${recordedIncomeTotal > 0 ? `
    <div class="card mb-16">
      <div class="card-title">💰 ${isCustom ? __('stats.flow.title.custom') : isRolling ? __('stats.flow.title.rolling') : (phase === 'current' ? __('stats.flow.title.monthly') : __('stats.flow.title.month', mLabel))}</div>
      <div class="grid-3" style="margin-bottom:8px">
        <div>
          <div class="text-xs text-secondary">${__('stats.flow.income')}</div>
          <div class="text-lg font-bold" style="color:var(--success)">${formatMoney(recordedIncomeTotal)}</div>
        </div>
        <div>
          <div class="text-xs text-secondary">${totalTitle}</div>
          <div class="text-lg font-bold" style="color:var(--danger)">${formatMoney(isCustom ? rangeTotal.total : monthTotal)}</div>
        </div>
        <div>
          <div class="text-xs text-secondary">${__('stats.flow.net')}</div>
          <div class="text-lg font-bold" style="color:${recordedNet >= 0 ? 'var(--success)' : 'var(--danger)'}">${recordedNet >= 0 ? '+' : ''}${formatMoney(recordedNet)}</div>
        </div>
      </div>
      ${incomeBreakdown.length ? `
      <div style="border-top:1px solid var(--border);padding-top:8px;margin-top:4px">
        ${incomeBreakdown.map((r, i) => `
        <div class="flex items-center justify-between" style="padding:4px 0">
          <div class="flex items-center gap-8">
            <span style="width:20px;height:20px;border-radius:50%;background:${r.cat.color};display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:white;font-weight:700">${i+1}</span>
            <span>${escHtml(r.cat.icon)}</span>
            <span class="text-sm">${escHtml(r.cat.name)}</span>
          </div>
          <div class="flex items-center gap-8">
            <span class="font-bold" style="color:var(--success)">+${formatMoney(r.total)}</span>
            <span class="text-sm text-muted">${recordedIncomeTotal > 0 ? (r.total / recordedIncomeTotal * 100).toFixed(1) + '%' : ''}</span>
          </div>
        </div>`).join('')}
      </div>` : ''}
      <div class="text-xs text-muted mt-4">${__('stats.flow.note')}</div>
    </div>` : ''}

    <!-- Stats cards row 2: Transaction analysis -->
    <div class="grid-4 mb-16">
      <div class="card">
        <div class="card-title">${__('stats.transactionCount')}</div>
        <div class="text-xl font-bold">${totalCount} ${__('stats.transactions')}</div>
        <div class="text-xs text-muted mt-4">${__('stats.spendingDays')}: ${daysWithTxns} ${__('stats.days')}</div>
      </div>
      <div class="card">
        <div class="card-title">${__('stats.avgPerTransaction')}</div>
        <div class="text-xl font-bold">${formatMoney(avgAmount)}</div>
      </div>
      <div class="card">
        <div class="card-title">${__('stats.maxTransaction')}</div>
        <div class="text-xl font-bold" style="color:var(--danger)">${formatMoney(maxAmount)}</div>
        ${maxCat ? `<div class="text-xs text-muted mt-4">${escHtml(maxCat.icon)} ${escHtml(maxCat.name)}</div>` : ''}
      </div>
      <div class="card">
        <div class="card-title">${__('stats.maxSpendingDay')}</div>
        <div class="text-xl font-bold">${maxDay ? formatMoney(maxDay.total) : ''}</div>
        ${maxDay ? `<div class="text-xs text-muted mt-4">${isCustom || isRolling ? maxDay.day : statsMonth.slice(0,7) + '-' + String(maxDay.day).padStart(2,'0')}</div>` : ''}
      </div>
    </div>

      ${!isCustom && remainingLimitSpendableStats > 0 ? `
      <div class="card mb-16" style="border-left:4px solid var(--warning)">
        ⏳ ${__('stats.remainingDays', new Date(parseInt(statsMonth.split('-')[0]), parseInt(statsMonth.split('-')[1]), 0).getDate() - now.getDate())}${__('stats.remainingControl', formatMoney(remainingLimitSpendableStats))}
      </div>
    ` : ''}

    <!-- Savings prediction card (stats) -->
    ${phase === 'current' ? `
      <div class="card mb-16">
        <div class="card-title">💵 ${__('stats.savingsEstimate')}</div>
        <div class="grid-4" style="margin-bottom:8px">
          <div>
            <div class="text-xs text-secondary">${__('stats.monthlyIncome')}</div>
            <div class="text-lg font-bold">${budget ? formatMoney(budget) : __('stats.notSet')}</div>
            ${totalBillsStats > 0 ? `<div class="text-xs text-muted" style="margin-top:2px">${__('stats.netIncome')} ${formatMoney(netDisposableStats)}</div>` : ''}
          </div>
          <div>
            <div class="text-xs text-secondary">${__('stats.currentSavings')}</div>
            <div class="text-lg font-bold" style="color:${actualSavings > 0 ? 'var(--success)' : 'var(--danger)'}">${formatMoney(actualSavings)}</div>
          </div>
          <div>
            <div class="text-xs text-secondary">${__('stats.estimatedMonthEnd')}</div>
            <div class="text-lg font-bold" style="color:${budget > 0 ? (savingsPred >= 0 ? 'var(--success)' : 'var(--danger)') : 'var(--text-muted)'}">${budget > 0 ? formatMoney(savingsPred) : '—'}</div>
            ${planReservedStats > 0 ? `<div class="text-xs text-muted" style="margin-top:2px" title="${__('plan.afterPlansHint')}">${__('plan.afterPlansRow', formatMoney(savingsFc.surplus), formatMoney(planReservedStats))}</div>` : ''}
          </div>
          <div title="${__('stats.balanceHint')}">
            <div class="text-xs text-secondary">${__('stats.balance')}</div>
            <div class="text-lg font-bold" style="color:${(budget - effectiveTotalStats) >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatMoney(budget - effectiveTotalStats)}</div>
            <div class="text-xs text-muted" style="margin-top:2px">${__('stats.balanceHint')}</div>
          </div>
        </div>
        ${budget > 0 && viewingCurrentMonth ? `
          ${(() => {
            const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
            const remainingDays = daysInMonth - now.getDate();
            const totalSpentAll = StatsEngine.getMonthTotal(statsMonth);
            const paidBills = StatsEngine.getBillSpendingActual(statsMonth);
            const plannedBillsAmt = DataStore.getBillTotal(statsMonth);
            const unpaidPlannedBills = Math.max(0, plannedBillsAmt - paidBills);
            const remainingTotal = budget - totalSpentAll - unpaidPlannedBills;
            const remainingTotalPerDay = remainingDays > 0 ? Math.max(0, remainingTotal / remainingDays) : 0;
            const varSpending = StatsEngine.getVariableSpending(statsMonth);
            const remainingDaily = spendableBudgetStats - varSpending;
            const remainingDailyPerDay = remainingDays > 0 ? Math.max(0, remainingDaily / remainingDays) : 0;
            if (remainingDays <= 0) return `<div class="text-xs text-muted mt-4">${__('stats.lastDayNote', formatMoney(Math.max(0, remainingTotal)))}</div>`;
            return `
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
            <div style="flex:1;min-width:140px;padding:6px 10px;border-radius:8px;background:var(--card-bg);border:1px solid var(--border)">
              <div class="text-xs text-secondary">${__('stats.remainingTotalPerDay')}</div>
              <div class="font-bold" style="font-size:1rem;color:${remainingTotalPerDay > 0 ? 'var(--warning)' : 'var(--text-muted)'}">${formatMoney(remainingTotalPerDay)}/${__('stats.dayUnit')}</div>
              <div class="text-xs text-muted" style="margin-top:2px">${formatMoney(remainingTotal)} ÷ ${remainingDays}${__('stats.days')}</div>
              <div class="text-xs text-muted" style="margin-top:2px;opacity:0.85">${__('stats.remainingTotalFormula')}</div>
            </div>
            <div style="flex:1;min-width:140px;padding:6px 10px;border-radius:8px;background:var(--card-bg);border:1px solid var(--border)">
              <div class="text-xs text-secondary">${__('stats.dailyAvailablePerDay')}</div>
              <div class="font-bold" style="font-size:1rem;color:${remainingDailyPerDay > 0 ? 'var(--primary)' : 'var(--text-muted)'}">${formatMoney(remainingDailyPerDay)}/${__('stats.dayUnit')}</div>
              <div class="text-xs text-muted" style="margin-top:2px">${formatMoney(remainingDaily)} ÷ ${remainingDays}${__('stats.days')}</div>
              <div class="text-xs text-muted" style="margin-top:2px;opacity:0.85">${__('stats.dailyAvailableFormula')}</div>
            </div>
          </div>`;
          })()}
        ` : ''}
        ${!budget ? '<div class="text-xs text-muted mt-4">' + __('stats.savingsHint') + '</div>' : ''}
      </div>
    ` : ''}

    <!-- Calendar Heatmap + Pie Chart (side by side) -->
    <div class="grid-2 mb-16">
      ${!isCustom && !isFuture ? `
      <div class="card" id="heatmapCard">
        <div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span>📅 ${__('stats.heatmap.cardTitle')}</span>
          <button class="view-toggle-btn" onclick="expandHeatmap()" title="${__('stats.zoomIn')}" style="font-size:0.7rem">⛶ ${__('stats.expand')}</button>
        </div>
        ${renderCalendarHeatmap(statsMonth)}
      </div>
      ` : ''}
      <div class="card" id="pieCard">
        <div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span>${__('stats.categoryExpenditure')} (${__('stats.pieChart.label')})</span>
          ${renderCatViewToggle()}
          ${renderHierarchyToggle()}
          <span class="pie-drill-bar" style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.82rem"></span>
          ${renderBillToggle('pieChart')}
          <button class="view-toggle-btn" onclick="expandPie()" title="${__('stats.zoomIn')}" style="font-size:0.7rem">⛶ ${__('stats.expand')}</button>
        </div>
        <canvas id="pieChart" class="${catViewClass('pie')}" width="400" height="300" style="width:100%;height:250px"></canvas>
        <canvas id="catWaffleChart" class="${catViewClass('waffle')}" width="400" height="250" style="width:100%;height:250px;cursor:pointer"></canvas>
        <canvas id="catTreemapChart" class="${catViewClass('treemap')}" width="400" height="250" style="width:100%;height:250px;cursor:pointer"></canvas>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn btn-ghost btn-sm" id="pieDetailToggleBtn" onclick="togglePieDetailTable()">${statsPieTableOpen ? '▼' : '▶'} ${__('stats.categoryDetail')}</button>
          ${renderCatDensityControl()}
          <button class="btn btn-ghost btn-sm" id="catViewDownloadBtn" onclick="downloadChart('${statsCatView === 'waffle' ? 'catWaffleChart' : 'pieChart'}')">📥 ${__('stats.downloadPNG')}</button>
        </div>
        <div id="pieDetailTable" style="margin-top:10px;display:${statsPieTableOpen ? 'block' : 'none'}"></div>
      </div>
    </div>
    <div class="card mb-16">
      <div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span>${__('stats.dailyTrend')} (${__('stats.lineChart.label')})</span>
      </div>
      <canvas id="lineChart" width="400" height="300" style="width:100%;height:250px"></canvas>
      <button class="btn btn-ghost btn-sm mt-8" onclick="downloadChart('lineChart')">📥 ${__('stats.downloadPNG')}</button>
    </div>

    <div id="budgetProgressContainer">${renderBudgetProgressCard(statsMonth)}</div>

    <!-- Waffle Chart: Tag Distribution -->
    <div class="card mb-16" id="waffleCard">
      <div class="flex items-center justify-between" style="margin-bottom:10px">
        <div class="card-title" style="margin-bottom:0">🏷️ ${__('stats.waffle.title')}</div>
        <div class="flex items-center gap-8">
          <!-- Include untagged toggle -->
          <label class="flex items-center gap-4" style="cursor:pointer;font-size:0.72rem;color:var(--text-secondary)" onclick="toggleWaffleUntagged()">
            <span id="waffleUntaggedCheck" style="width:16px;height:16px;border:2px solid var(--text-muted);border-radius:3px;display:inline-flex;align-items:center;justify-content:center;font-size:0.6rem">${waffleIncludeUntagged ? '✓' : ''}</span>
            ${__('stats.waffle.includeUntagged')}
          </label>
          <!-- Month selector -->
          <select class="input-field" id="waffleMonthSelect" style="width:auto;font-size:0.7rem;padding:2px 6px" onchange="changeWaffleMonth(this.value)">
            <option value="">📅 ${__('stats.waffle.followRange')}</option>
            ${function(){
              var opts = '';
              var now = new Date();
              for (var i = 0; i < 12; i++) {
                var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
                var val = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
                var label = d.getFullYear() + __('stats.year') + (d.getMonth()+1) + __('stats.month');
                opts += '<option value="' + val + '"' + (waffleSelectedMonth === val ? ' selected' : '') + '>' + label + '</option>';
              }
              if (waffleSelectedMonth && opts.indexOf('value="' + waffleSelectedMonth + '"') < 0) {
                opts += '<option value="' + waffleSelectedMonth + '" selected>' + escHtml(monthLabelOf(waffleSelectedMonth)) + '</option>';
              }
              return opts;
            }()}
          </select>
          <!-- Density selector -->
          <div class="flex gap-4" style="font-size:0.65rem">
            ${[1,2,3,4,5].map(d => 
              `<span style="padding:2px 6px;border-radius:4px;cursor:pointer;background:${waffleDensity === d ? 'var(--primary)' : 'var(--bg)'};color:${waffleDensity === d ? 'white' : 'var(--text-secondary)'}" 
                onclick="setWaffleDensity(${d})">${'█'.repeat(d)}</span>`
            ).join('')}
          </div>
        </div>
      </div>
      <canvas id="waffleChart" width="400" height="250" style="width:100%;height:220px;cursor:pointer"></canvas>
          <div style="text-align:right;margin-top:4px">
            <button class="btn btn-ghost btn-sm" onclick="exportWafflePNG()" style="font-size:0.65rem">📥 ${__('stats.downloadPNG')}</button>
          </div>
      <div id="waffleLegend" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;font-size:0.72rem"></div>
    </div>

    <!-- Month-over-month comparison chart -->
    ${showMonthCompare && !isCustom ? `
    <div class="card mb-16">
      <div class="card-title" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span>📊 ${phase === 'current' ? __('stats.monthCompare.title') : __('stats.monthCompare.titleN', compareLabels(statsMonth).cur, compareLabels(statsMonth).prev)}</span>
        <span class="text-xs text-muted">🔵 ${compareLabels(statsMonth).cur} &nbsp;|&nbsp; 🟢 ${compareLabels(statsMonth).prev}</span>
      </div>
      ${phase === 'current' ? `<div class="text-xs text-muted">${__('stats.monthCompare.partial')}</div>` : ''}
      <canvas id="compareChart" width="600" height="280" style="width:100%;height:230px"></canvas>
      <button class="btn btn-ghost btn-sm mt-8" onclick="downloadChart('compareChart')">📥 ${__('stats.downloadPNG')}</button>
    </div>
    ` : ''}

    <div class="card mb-16">
      <div class="card-title">${__('stats.monthlyTrend')} (${trendRangeLabel})</div>
      <canvas id="monthlyChart" width="600" height="250" style="width:100%;height:200px"></canvas>
      <button class="btn btn-ghost btn-sm mt-8" onclick="downloadChart('monthlyChart')">📥 ${__('stats.downloadPNG')}</button>
    </div>

    <div class="card mb-16">
      <div class="card-title">${__('stats.savingsTrend')} (${trendRangeLabel})</div>
      <canvas id="savingsChart" width="600" height="250" style="width:100%;height:200px"></canvas>
      <button class="btn btn-ghost btn-sm mt-8" onclick="downloadChart('savingsChart')">📥 ${__('stats.downloadPNG')}</button>
    </div>
  `;

  // Draw charts
  setTimeout(() => {
    const sD = isCustom ? statsStartDate : null;
    const eD = isCustom ? statsEndDate : null;
    applyStatsCatView();
    // Category detail table (hierarchy levels) — right after the chart
    renderPieDetailTable();
    drawLineChart('lineChart', statsMonth, sD, eD);
    drawMonthlyChart('monthlyChart', isCustom ? '' : statsMonth);
    drawSavingsChart('savingsChart', isCustom ? '' : statsMonth);
    drawWaffleChart('waffleChart', records);
    syncPieDrillBar();
    // Update budget progress card
    const progContainer = document.getElementById('budgetProgressContainer');
    if (progContainer) progContainer.innerHTML = renderBudgetProgressCard(statsMonth);
    // Draw comparison bar chart if toggle is active
    if (showMonthCompare && !isCustom && statsMonth) {
      drawCompareBarChart('compareChart', statsMonth);
    }
  }, 50);
}
function changeStatsMonth(month) {
  statsMonth = month;
  window.statsMonth = month;
  statsStartDate = '';
  window.statsStartDate = '';
  statsEndDate = '';
  window.statsEndDate = '';
  statsDrillStack = [];
  window.statsDrillStack = [];
  renderStats();
}

function changeStatsCustom() {
  statsStartDate = document.getElementById('statsDateStart').value;
  window.statsStartDate = statsStartDate;
  statsEndDate = document.getElementById('statsDateEnd').value;
  window.statsEndDate = statsEndDate;
  if (statsStartDate && statsEndDate) {
    // Validate: if start > end, swap them
    if (statsStartDate > statsEndDate) {
      [statsStartDate, statsEndDate] = [statsEndDate, statsStartDate];
      window.statsStartDate = statsStartDate;
      window.statsEndDate = statsEndDate;
      document.getElementById('statsDateStart').value = statsStartDate;
      document.getElementById('statsDateEnd').value = statsEndDate;
      showToast(__('stats.dateRangeAutoFixed'), 'warning');
    }
    statsMonth = '';
    window.statsMonth = '';
    statsDrillStack = [];
    window.statsDrillStack = [];
    renderStats();
  }
}

function resetStatsDrill() {
  // Pop one level: go to parent
  if (statsDrillStack.length > 1) {
    statsDrillStack.pop(); // remove current, parent becomes active
  } else {
    statsDrillStack = []; // back to root
    window.statsDrillStack = [];
  }
  updateDrillCharts();
}
/* ============================================================
   CANVAS CHARTS
   ============================================================ */
function useCustomRange() {
  return statsStartDate && statsEndDate && !statsMonth;
}

function getStatsCatTotals() {
  if (useCustomRange()) {
    const range = StatsEngine.getCustomRangeTotals(statsStartDate, statsEndDate);
    return range.categoryTotals || {};
  }
  const isRollingStats = getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString());
  return isRollingStats ? StatsEngine.getPeriodCategoryTotals() : StatsEngine.getCategoryTotals(statsMonth);
}

function getStatsDailyTotals() {
  if (useCustomRange()) {
    const range = StatsEngine.getCustomRangeTotals(statsStartDate, statsEndDate);
    return range.daily.map(d => ({ day: d.day.slice(8,10), total: d.total }));
  }
  const isRollingStats = getStatsRange() === 'rolling30' && statsMonth === getMonthKey(new Date().toISOString());
  return isRollingStats ? StatsEngine.getPeriodDailyTotals({ excludeBills: false }) : StatsEngine.getDailyTotals(statsMonth);
}

function getChartData(month, startDate, endDate, options = {}) {
  const excludeBills = options.excludeBills || false;
  let catTotals;
  if (startDate && endDate) {
    const range = StatsEngine.getCustomRangeTotals(startDate, endDate);
    catTotals = range.categoryTotals || {};
  } else {
    const isRollingChart = getStatsRange() === 'rolling30' && month === getMonthKey(new Date().toISOString());
    catTotals = month
      ? (isRollingChart ? StatsEngine.getPeriodCategoryTotals() : StatsEngine.getCategoryTotals(month))
      : getStatsCatTotals();
  }

  const billCatIds = new Set((DataStore.getBillCategories ? DataStore.getBillCategories() : []).map(c => c.id));
  // Filter out bill categories if excludeBills — and the card-instalment records
  // that sit inside ordinary categories (a category total can't tell them apart,
  // so they come back out record by record).
  if (excludeBills) {
    Object.keys(catTotals).forEach(id => {
      if (billCatIds.has(id)) delete catTotals[id];
    });
    catTotals = StatsEngine.withoutInstalments(catTotals, getHierarchyRecords(month || statsMonth, startDate, endDate));
  }

  // Aggregate to root categories (split records already carry their real category)
  const rootTotals = {};
  Object.entries(catTotals).forEach(([id, total]) => {
    // Fixed-bill categories are not in the category tree, so they have no root
    // here; the category charts add them as the 月账单 block (buildPieSliceRows)
    const rootId = getRootAncestorId(id);
    if (rootId) {
      rootTotals[rootId] = (rootTotals[rootId] || 0) + total;
    }
  });
  return Object.entries(rootTotals)
    .map(([id, total]) => ({ id, total, cat: DataStore.getCategory(id) }))
    .filter(x => x.cat && x.total > 0)
    .sort((a,b) => b.total - a.total);
}

function getChartDataForRange(startDate, endDate) {
  return getChartData(null, startDate, endDate);
}

function getRawChartData(month, startDate, endDate, options = {}) {
  const excludeBills = options.excludeBills || false;
  let catTotals;
  if (startDate && endDate) {
    const range = StatsEngine.getCustomRangeTotals(startDate, endDate);
    catTotals = range.categoryTotals || {};
  } else {
    const isRollingChart = getStatsRange() === 'rolling30' && month === getMonthKey(new Date().toISOString());
    catTotals = month
      ? (isRollingChart ? StatsEngine.getPeriodCategoryTotals() : StatsEngine.getCategoryTotals(month))
      : getStatsCatTotals();
  }
  if (excludeBills) {
    const billCatIds = new Set((DataStore.getBillCategories() || []).map(c => c.id));
    Object.keys(catTotals).forEach(id => {
      if (billCatIds.has(id)) delete catTotals[id];
    });
  }
  // Split records already carry their real category (storage refactor B); remove any
  // legacy '__split__' marker records from the chart so no pseudo-category appears
  delete catTotals[SplitEngine.SPLIT_ID];
  return Object.entries(catTotals)
    .map(([id, total]) => ({ id, total, cat: DataStore.getCategory(id) }))
    .filter(x => x.cat)
    .sort((a,b) => b.total - a.total);
}
function drawPieChart(canvasId, month, startDate, endDate, onDrill, height, noAnim) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  console.log('[drawPieChart] canvasId:', canvasId, 'month:', month, 'noAnim:', noAnim);
  const tc = getThemeColors();

  // Remove old event listeners before redrawing (clean slate)
  const oldHandlers = canvas._pieHandlers;
  if (oldHandlers) {
    canvas.removeEventListener('mousemove', oldHandlers.mousemove);
    canvas.removeEventListener('mouseleave', oldHandlers.mouseleave);
    canvas.removeEventListener('click', oldHandlers.click);
    delete canvas._pieHandlers;
  }

  // --- Sizing: use CSS for display, only set internal resolution ---
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 400;
  // Measure the height CSS actually gave us. Hardcoding it made the backing
  // store disagree with the displayed box (360 drawn into a 400px-tall canvas),
  // which stretches and blurs everything — sizing now lives purely in CSS.
  const h = Math.round(rect.height) || height || 250;
  // Only update internal resolution if size actually changed
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  // Do NOT set canvas.style.width/height — CSS width:100% handles display sizing

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let data = buildPieSliceRows(statsHierarchyLevel, canvasId, startDate, endDate)
    .map(function (d) { return { id: d.id, cat: d.cat, total: d.total, depth: d.depth, path: d.path || [] }; });
  if (!data.length && getDrillCategory()) {
    const dc = DataStore.getCategory(getDrillCategory());
    if (dc) {
      const db = StatsEngine.getCategoryBreakdownDeep(month, dc.id, false, getHierarchyRecords(month, startDate, endDate));
      data = [{ id: dc.id, cat: dc, total: db ? db.total : 0 }];
    }
  }
  data.forEach((d, i) => { d.displayColor = COLORS[i % COLORS.length]; });

  if (!data.length) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noData'), w/2, h/2);
    return;
  }

  // --- Geometry ---
  const cx = w * 0.35, cy = h / 2, r = Math.min(w * 0.25, h * 0.38);
  const total = data.reduce((s, d) => s + d.total, 0);

  // Pre-calculate slices
  const slices = [];
  let angleStart = -Math.PI / 2;
  data.forEach(d => {
    const sliceAngle = (d.total / total) * Math.PI * 2;
    slices.push({ ...d, angleStart, sliceAngle });
    angleStart += sliceAngle;
  });

  // --- Hover state (persistent across redraws) ---
  if (canvas._hoverIndex === undefined) canvas._hoverIndex = -1;

  // --- Draw function (no animation, for hover/click redraws) ---
  function drawPieStatic(hoverIdx) {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, w, h);

    // Draw slices with optional hover offset
    slices.forEach((slice, i) => {
      const midAngle = slice.angleStart + slice.sliceAngle / 2;
      const isHover = (i === hoverIdx);
      const offset = isHover ? 8 : 0;
      const offsetX = Math.cos(midAngle) * offset;
      const offsetY = Math.sin(midAngle) * offset;

      ctx.beginPath();
      ctx.moveTo(cx + offsetX, cy + offsetY);
      ctx.arc(cx + offsetX, cy + offsetY, r, slice.angleStart, slice.angleStart + slice.sliceAngle);
      ctx.closePath();
      const color = slice.displayColor || slice.cat.color;
      ctx.fillStyle = isHover ? darkenColor(color, 18) : color;
      ctx.fill();

      if (isHover) {
        // Pop-out shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.2)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = darkenColor(color, 18);
        ctx.beginPath();
        ctx.moveTo(cx + offsetX, cy + offsetY);
        ctx.arc(cx + offsetX, cy + offsetY, r, slice.angleStart, slice.angleStart + slice.sliceAngle);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // White highlight border
        ctx.strokeStyle = (document.documentElement.getAttribute('data-theme') === 'dark') ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx + offsetX, cy + offsetY);
        ctx.arc(cx + offsetX, cy + offsetY, r, slice.angleStart, slice.angleStart + slice.sliceAngle);
        ctx.closePath();
        ctx.stroke();
      }
    });

    // --- Labels (pie slice labels in chart area, with background for readability) ---
    const labelMargin = 4;
    const legendX = w * 0.68;   // labels must stop before the legend column
    const labelLineH = 15;      // vertical footprint of one label
    ctx.font = '11px sans-serif';

    // Trim a label to fit the space it actually has, rather than letting it run
    // under the legend or off the canvas.
    const fitText = (text, maxW) => {
      if (maxW <= 0) return '';
      if (ctx.measureText(text).width <= maxW) return text;
      let t = text;
      while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    };

    // Deep flat expansion produces dozens of hair-thin slices. Labelling every one
    // of them is a wall of overlapping text — label the readable ones and let the
    // legend and the detail table carry the rest.
    const minLabelPct = slices.length > 8 ? 0.03 : 0;
    const labelled = slices.filter(s => (s.total / total) >= minLabelPct);
    const compactLabels = labelled.length > 10;

    const labelPositions = labelled.map(slice => {
      const midAngle = slice.angleStart + slice.sliceAngle / 2;
      const labelR = r * 1.16;
      let lx = cx + Math.cos(midAngle) * labelR;
      let ly = cy + Math.sin(midAngle) * labelR;
      const pct = (slice.total / total * 100).toFixed(1) + '%';
      const name = compactLabels ? (slice.cat.icon || slice.cat.name) : slice.cat.name;
      const align = midAngle > Math.PI / 2 && midAngle < Math.PI * 1.5 ? 'right' : 'left';
      // Room available on this side of the pie
      const maxW = align === 'right'
        ? Math.max(24, cx - r * 0.15 - labelMargin)
        : Math.max(24, legendX - 6 - (cx + r * 0.15));
      const labelText = fitText(name + ' ' + pct, maxW);
      const textWidth = ctx.measureText(labelText).width;
      const textHeight = 14;
      if (align === 'right') {
        lx = Math.max(textWidth + labelMargin, Math.min(cx, lx));
      } else {
        lx = Math.max(cx, Math.min(legendX - 6 - textWidth, lx));
      }
      ly = Math.max(textHeight, Math.min(h - labelMargin, ly));
      return { slice, lx, ly, labelText, textWidth, textHeight, align, midAngle };
    });

    // Second pass: per side, push labels apart in vertical order so none overlaps.
    // (The old pairwise nudge used a 2px gap against 14px-tall text, which meant
    // stacked labels stayed stacked.)
    ['right', 'left'].forEach(side => {
      const group = labelPositions.filter(pos => pos.align === side).sort((a, b) => a.ly - b.ly);
      if (group.length < 2) return;
      const top = 14, bottom = h - labelMargin;
      for (let i = 1; i < group.length; i++) {
        if (group[i].ly - group[i - 1].ly < labelLineH) group[i].ly = group[i - 1].ly + labelLineH;
      }
      // If that ran off the bottom, walk back up from the last one
      if (group[group.length - 1].ly > bottom) {
        group[group.length - 1].ly = bottom;
        for (let i = group.length - 2; i >= 0; i--) {
          if (group[i + 1].ly - group[i].ly < labelLineH) group[i].ly = group[i + 1].ly - labelLineH;
        }
      }
      // ...and clamp the top without re-colliding (drops the ones that cannot fit)
      for (let i = 0; i < group.length; i++) {
        if (group[i].ly < top) group[i].ly = top + i * labelLineH;
      }
      group.forEach(pos => { pos.hidden = pos.ly > bottom || pos.ly < 0; });
    });

    // Third pass: draw labels
    labelPositions.forEach(({ slice, lx, ly, labelText, textWidth, textHeight, align, hidden }) => {
      if (hidden || !labelText) return;
      ctx.textAlign = align;
      ctx.font = '11px sans-serif';
      const textX = align === 'right' ? lx - textWidth : lx;
      // Semi-transparent background for readability (dark mode → dark bg)
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      ctx.fillStyle = isDark ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.75)';
      ctx.fillRect(textX - 2, ly - textHeight + 2, textWidth + 4, textHeight + 2);
      // Draw text
      const hasChildren = DataStore.getChildren(slice.id).length > 0;
      if (hasChildren) {
        ctx.fillStyle = tc.text;
        ctx.fillText(labelText, lx, ly);
        ctx.strokeStyle = tc.textSecondary;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(textX, ly + 2);
        ctx.lineTo(textX + textWidth, ly + 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = tc.text;
        ctx.fillText(labelText, lx, ly);
      }
    });

    // --- Legend (right side, also clickable) ---
    const legendRects = [];
    const legendTop = h * 0.08;
    const legendLineH = 20;
    const colorBoxX = w * 0.7;
    const textX = colorBoxX + 16;
    const legendMaxW = Math.max(30, w - textX - 4);
    // Only list what fits inside the canvas; the overflow gets one summary line
    // instead of being drawn past the bottom edge on top of everything else.
    const legendCap = Math.max(1, Math.floor((h - legendTop - 4) / legendLineH));
    const legendSlices = slices.length > legendCap ? slices.slice(0, legendCap - 1) : slices;
    let legendY = legendTop;
    ctx.font = '11px sans-serif';
    legendSlices.forEach((slice, i) => {
      const color = slice.displayColor || slice.cat.color;
      ctx.fillStyle = color;
      ctx.fillRect(colorBoxX, legendY, 10, 10);
      ctx.fillStyle = tc.text;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      const label = fitText(slice.cat.name + ' ' + formatMoney(slice.total), legendMaxW);
      const legendTextW = ctx.measureText(label).width;
      ctx.fillText(label, textX, legendY + 10);
      // Store legend item bounding box (for click/hover)
      const itemH = 18;
      legendRects.push({
        sliceIndex: i,
        x: colorBoxX,
        y: legendY,
        w: textX + legendTextW - colorBoxX,
        h: itemH
      });
      legendY += legendLineH;
    });
    if (legendSlices.length < slices.length) {
      const restCount = slices.length - legendSlices.length;
      const restTotal = slices.slice(legendSlices.length).reduce((sum, x) => sum + x.total, 0);
      ctx.fillStyle = tc.textMuted;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fitText(__('stats.legendMore', restCount, formatMoney(restTotal)), legendMaxW + 16), colorBoxX, legendY + 10);
    }
    // Store legend rects on canvas for interaction handlers
    canvas._legendRects = legendRects;
  }

  // --- Helper: find which slice (or legend item) is under the mouse ---
  function hitTestSlice(mx, my) {
    // Check pie slices first (angle-based)
    const dx = mx - cx, dy = my - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= r) {
      let angle = Math.atan2(dy, dx);
      if (angle < -Math.PI / 2) angle += Math.PI * 2;
      let a = -Math.PI / 2;
      for (let i = 0; i < slices.length; i++) {
        if (angle >= a && angle < a + slices[i].sliceAngle) {
          return { type: 'slice', index: i };
        }
        a += slices[i].sliceAngle;
      }
    }
    // Check legend items
    const rects = canvas._legendRects || [];
    for (const rItem of rects) {
      if (mx >= rItem.x && mx <= rItem.x + rItem.w &&
          my >= rItem.y && my <= rItem.y + rItem.h) {
        return { type: 'legend', index: rItem.sliceIndex };
      }
    }
    return null;
  }

  // --- Hover & click interactions ---
  function setupInteractions() {
    console.log('[setupInteractions] binding events to canvas:', canvasId || canvas?.id);
    // Remove old listeners to prevent duplicates if setupInteractions is called again
    const handlers = canvas._pieHandlers;
    if (handlers) {
      canvas.removeEventListener('mousemove', handlers.mousemove);
      canvas.removeEventListener('mouseleave', handlers.mouseleave);
      canvas.removeEventListener('click', handlers.click);
    }

    let _throttleTimer = null;
    const onMouseMove = (e) => {
      if (!canvas || !canvas.getBoundingClientRect) return;
      if (_throttleTimer) return;
      _throttleTimer = setTimeout(() => { _throttleTimer = null; }, 16); // ~60fps throttle
      const br = canvas.getBoundingClientRect();
      const mx = (e.clientX - br.left);
      const my = (e.clientY - br.top);
      const hit = hitTestSlice(mx, my);
      const targetIdx = hit ? hit.index : -1;
      // Every slice is clickable (drill, or a hint when there is nothing below) — highlight on hover regardless
      let effectiveIdx = targetIdx >= 0 ? targetIdx : -1;
      if (canvas._hoverIndex !== effectiveIdx) {
        canvas._hoverIndex = effectiveIdx;
        canvas.style.cursor = effectiveIdx >= 0 ? 'pointer' : 'default';
        drawPieStatic(effectiveIdx);
      }
    };

    const onMouseLeave = () => {
      if (!canvas) return;
      if (canvas._hoverIndex !== -1) {
        canvas._hoverIndex = -1;
        canvas.style.cursor = 'default';
        drawPieStatic(-1);
      }
    };

    const onClick = (e) => {
      if (!canvas || !canvas.getBoundingClientRect) return;
      const br = canvas.getBoundingClientRect();
      const mx = (e.clientX - br.left);
      const my = (e.clientY - br.top);
      const hit = hitTestSlice(mx, my);
      console.log('[pieClick] hit:', hit ? 'slice-' + hit.index : 'none');
      if (!hit) return;
      const d = slices[hit.index];
      if (!d) return;
      // Click = drill in (the records popup lives on the detail-table rows)
      onChartBlockClick(d.id, d.cat && d.cat.name);
    };

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('click', onClick);

    // Store references so we can remove them later
    canvas._pieHandlers = { mousemove: onMouseMove, mouseleave: onMouseLeave, click: onClick };
  }

  // --- Animated initial draw ---
  const duration = 600;
  const startTime = performance.now();

  function animatePie(currentTime) {
    if (!ctx || !canvas) return;
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // Dramatic elastic ease-out with noticeable bounce
    const eased = progress === 1 ? 1 : 1 - Math.pow(2, -7 * progress) * Math.cos(progress * Math.PI * 2 * 1.2);
    // Radius grows from 30% to 100% for a "pop-in" effect
    const scaleR = r * (0.3 + 0.7 * Math.min(eased, 1));

    ctx.clearRect(0, 0, w, h);

    slices.forEach(slice => {
      const endAngle = slice.angleStart + slice.sliceAngle * eased;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, scaleR, slice.angleStart, endAngle);
      ctx.closePath();
      ctx.fillStyle = slice.displayColor || slice.cat.color;
      ctx.fill();
    });

    if (progress >= 1) {
      drawPieStatic(canvas._hoverIndex);
      // Only set up interactions after animation completes
      setupInteractions();
    }

    if (progress < 1) {
      requestAnimationFrame(animatePie);
    }
  }

  if (noAnim) {
    // Skip animation for expanded view — draw static immediately and set up interactions
    drawPieStatic(canvas._hoverIndex);
    setupInteractions();
  } else {
    requestAnimationFrame(animatePie);
  }
}
// Helper: lighten a hex color by a percentage
function lightenColor(hex, pct) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, (num >> 16) + Math.round(2.55 * pct));
  const g = Math.min(255, ((num >> 8) & 0x00FF) + Math.round(2.55 * pct));
  const b = Math.min(255, (num & 0x0000FF) + Math.round(2.55 * pct));
  return '#' + (r << 16 | g << 8 | b).toString(16).padStart(6, '0');
}

function darkenColor(hex, pct) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, (num >> 16) - Math.round(2.55 * pct));
  const g = Math.max(0, ((num >> 8) & 0x00FF) - Math.round(2.55 * pct));
  const b = Math.max(0, (num & 0x0000FF) - Math.round(2.55 * pct));
  return '#' + (r << 16 | g << 8 | b).toString(16).padStart(6, '0');
}
function drawLineChart(canvasId, month, startDate, endDate) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 400;
  const h = 250;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const excludeBills = true;
  const isRollingLine = getStatsRange() === 'rolling30' && month === getMonthKey(new Date().toISOString()) && !startDate && !endDate;
  const dailyData = month
    ? (isRollingLine ? StatsEngine.getPeriodDailyTotals({ excludeBills }) : StatsEngine.getDailyTotals(month, { excludeBills }))
    : (startDate && endDate ? getStatsDailyTotals() : getStatsDailyTotals());
  if (!dailyData.length || dailyData.every(d => d.total === 0)) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noData'), w/2, h/2);
    return;
  }

  const padding = { top: 20, bottom: 30, left: 50, right: 20 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;
  const maxVal = Math.max(...dailyData.map(d => d.total), 0.01);
  // Compute daily spendable target (budget minus savings target, divided by days)
  let dailyTarget = 0;
  if (month) {
    dailyTarget = getDailySavingsTarget(month);
  }

  // Pre-calculate points
  const points = dailyData.map((d, i) => ({
    x: padding.left + (i / (dailyData.length - 1)) * plotW,
    y: padding.top + plotH - (d.total / maxVal) * plotH,
    total: d.total
  }));

  function drawBackground() {
    // Grid lines
    ctx.strokeStyle = tc.border;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(w - padding.right, y);
      ctx.stroke();
      ctx.fillStyle = tc.textMuted;
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatMoney(maxVal * (1 - i/4)), padding.left - 5, y + 3);
    }

    // Savings target dashed line
    if (dailyTarget > 0 && maxVal > 0) {
      const targetY = padding.top + plotH - (Math.min(dailyTarget, maxVal) / maxVal) * plotH;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padding.left, targetY);
      ctx.lineTo(w - padding.right, targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      // Label
      ctx.fillStyle = '#10B981';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(__('stats.heatmap.dailyBudgetLabel', formatMoney(dailyTarget)), w - padding.right - 5, targetY - 6);
      ctx.restore();
    }

    // X labels
    const step = Math.max(1, Math.floor(dailyData.length / 10));
    dailyData.forEach((d, i) => {
      if (i % step === 0 || i === dailyData.length - 1) {
        const x = padding.left + (i / (dailyData.length - 1)) * plotW;
        ctx.fillStyle = tc.textMuted;
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(/^\d{4}-\d{2}-\d{2}$/.test(String(d.day)) ? String(d.day).slice(5) : d.day, x, h - 5);
      }
    });
  }

  function drawLineAndFill(progress) {
    // Clip to horizontal progress
    const clipX = padding.left + plotW * progress;
    ctx.save();
    ctx.beginPath();
    ctx.rect(padding.left, 0, Math.max(0, clipX - padding.left), h);
    ctx.clip();

    // Draw line
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else {
        const prev = points[i-1];
        const cpx = (prev.x + p.x) / 2;
        ctx.bezierCurveTo(cpx, prev.y, cpx, p.y, p.x, p.y);
      }
    });
    ctx.strokeStyle = '#6366F1';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Fill area
    const last = points[points.length-1];
    ctx.lineTo(last.x, padding.top + plotH);
    ctx.lineTo(points[0].x, padding.top + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + plotH);
    grad.addColorStop(0, 'rgba(99,102,241,0.15)');
    grad.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Dots (only visible points)
    points.forEach((p, i) => {
      const pProgress = i / (points.length - 1);
      if (pProgress > progress) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#6366F1';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    ctx.restore();
  }

  // Animate
  const duration = 800;
  const startTime = performance.now();

  function animateLine(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic

    ctx.clearRect(0, 0, w, h);
    drawBackground();
    drawLineAndFill(eased);

    if (progress < 1) {
      requestAnimationFrame(animateLine);
    }
  }

  requestAnimationFrame(animateLine);
}
function drawBarChart(canvasId, month, startDate, endDate) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 600;
  const h = 250;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  // CSS width:100% handles display sizing

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const data = getChartData(month, startDate, endDate);
  if (!data.length) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noData'), w/2, h/2);
    return;
  }

  const padding = { top: 20, bottom: 65, left: 60, right: 20 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;
  const maxVal = Math.max(...data.map(d => d.total), 0.01);
  const barW = Math.min(40, plotW / data.length * 0.6);
  const gap = plotW / data.length;
  const budgetMonth = (typeof month === 'string' && month) || getBudgetMonth();

  // Grid
  ctx.strokeStyle = tc.border;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + (plotH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    ctx.fillStyle = tc.textMuted;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(maxVal * (1 - i/4)), padding.left - 5, y + 3);
  }

  // Bars
  data.forEach((d, i) => {
    const barH = (d.total / maxVal) * plotH;
    const x = padding.left + i * gap + (gap - barW) / 2;
    const y = padding.top + plotH - barH;

    ctx.fillStyle = d.cat.color;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [4, 4, 0, 0]);
    ctx.fill();

    // Label
    ctx.fillStyle = tc.text;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.cat.name.length > 4 ? d.cat.name.slice(0,4)+'..' : d.cat.name, x + barW/2, h - 22);
    ctx.fillStyle = tc.textSecondary;
    ctx.fillText(formatMoney(d.total), x + barW/2, y - 5);

    // Budget progress bar under label
    // A category budget is for one calendar month: a 30-day or custom-range total is
    // not comparable to it, so those views get no budget bar.
    if (d.id && isPlainMonthView(startDate, endDate)) {
      const catBudget = DataStore.getCategoryBudgetAmount(d.id, budgetMonth);   // RM, also for a % budget
      if (catBudget > 0) {
        const ratio = d.total / catBudget;
        const progW = Math.min(barW, 60);
        const progX = x + (barW - progW) / 2;
        const progY = h - 14;
        // Background
        ctx.fillStyle = tc.border;
        ctx.fillRect(progX, progY, progW, 4);
        // Fill
        const fillW = Math.min(progW, progW * ratio);
        let barColor;
        if (ratio < 0.8) barColor = '#10B981';
        else if (ratio <= 1.0) barColor = '#F59E0B';
        else barColor = '#EF4444';
        ctx.fillStyle = barColor;
        ctx.fillRect(progX, progY, fillW, 4);
      }
    }
  });

  // Click to drill down
  canvas.onclick = (e) => {
    const rect2 = canvas.getBoundingClientRect();
    const currW = rect2.width;
    const currPlotW = currW - padding.left - padding.right;
    const mx = (e.clientX - rect2.left);
    const idx = Math.floor((mx - padding.left) / (currPlotW / data.length));
    if (idx >= 0 && idx < data.length) {
      const clicked = data[idx];
      const children = DataStore.getChildren(clicked.id);
      if (children && children.length > 0) {
        statsDrillStack.push(clicked.id);
        updateDrillCharts();
      }
      // Leaf: do nothing
    }
  };
}
function drawMonthlyChart(canvasId, selMonth) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 600;
  const h = 200;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const data = StatsEngine.getMonthlyTotals(6, selMonth);
  if (!data.length || data.every(d => d.total === 0)) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noMonthlyData'), w/2, h/2);
    return;
  }

  const padding = { top: 20, bottom: 35, left: 55, right: 15 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;
  // Income shares the axis with spending — they are the same money in opposite
  // directions, so one scale is the whole point. Only raised to cover it when
  // there is any, so the existing chart is pixel-identical without income.
  const hasIncome = data.some(d => (d.income || 0) > 0);
  const maxVal = Math.max(...data.map(d => Math.max(d.total, hasIncome ? (d.income || 0) : 0)), 0.01);

  // Grid
  ctx.strokeStyle = tc.border;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = padding.top + (plotH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    ctx.fillStyle = tc.textMuted;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatMoney(maxVal * (1 - i/3)), padding.left - 5, y + 3);
  }

  // Points
  const points = data.map((d, i) => ({
    x: padding.left + (i / (data.length - 1)) * plotW,
    y: padding.top + plotH - (d.total / maxVal) * plotH,
    total: d.total,
    label: d.month.slice(5, 7) + __('stats.month'),
    month: d.month
  }));
  const nowKey = getMonthKey(new Date().toISOString());

  // Fill area
  ctx.beginPath();
  points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  const lastP = points[points.length - 1];
  ctx.lineTo(lastP.x, padding.top + plotH);
  ctx.lineTo(points[0].x, padding.top + plotH);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + plotH);
  grad.addColorStop(0, 'rgba(99,102,241,0.15)');
  grad.addColorStop(1, 'rgba(99,102,241,0)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = '#6366F1';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Income line — drawn under the spending dots so a month's value label never
  // has to dodge it. Green, the same token the ledger uses for money in.
  if (hasIncome) {
    const incPoints = data.map((d, i) => ({
      x: padding.left + (i / (data.length - 1)) * plotW,
      y: padding.top + plotH - ((d.income || 0) / maxVal) * plotH
    }));
    ctx.beginPath();
    incPoints.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    incPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#10B981';
      ctx.fill();
    });
    // Legend
    ctx.fillStyle = tc.textMuted;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('— ' + __('stats.legendSpending') + '   — - ' + __('stats.legendIncome'), w - padding.right, padding.top - 6);
  }

  // Dots + labels
  points.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, !!selMonth && p.month === selMonth ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = '#6366F1';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // X label — the month being viewed is picked out; a month still under way says so
    const picked = !!selMonth && p.month === selMonth;
    ctx.fillStyle = picked ? '#6366F1' : tc.text;
    ctx.font = (picked ? 'bold ' : '') + '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.label, p.x, h - 8);
    if (p.month === nowKey) {
      ctx.fillStyle = tc.textMuted;
      ctx.font = '8px sans-serif';
      ctx.fillText(__('stats.inProgress'), p.x, h - 20);
    }

    // Value above dot
    ctx.fillStyle = tc.textSecondary;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(formatMoney(p.total), p.x, p.y - 10);
  });
}
function drawSavingsChart(canvasId, selMonth) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 600;
  const h = 200;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const months = StatsEngine.getMonthlyTotals(6, selMonth);
  if (!months.length) {
    ctx.fillStyle = tc.textMuted;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noData'), w/2, h/2);
    return;
  }

  // Compute savings for each month (budget - spending)
  // Same figure as the 结余 on the cards above (income − spent − unpaid planned bills),
  // so a month reads the same here as it does there.
  const savings = months.map(m => {
    const b = DataStore.getMonthlyIncome(m.month) || DataStore.getBudget(m.month);
    return { ...m, savings: b ? StatsEngine.getMonthBalance(m.month) : 0 };
  });
  const nowKey = getMonthKey(new Date().toISOString());

  const maxVal = Math.max(...savings.map(s => Math.max(s.savings, 0)), 0.01);
  const minVal = Math.min(...savings.map(s => s.savings), 0);

  const padding = { top: 25, bottom: 35, left: 55, right: 20 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;

  // Zero line
  const zeroY = padding.top + plotH - (0 - minVal) / (maxVal - minVal) * plotH;

  // Grid
  ctx.strokeStyle = tc.border;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = padding.top + (plotH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();
    ctx.fillStyle = tc.textMuted;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    const val = maxVal - (maxVal - minVal) * i / 3;
    ctx.fillText(formatMoney(val), padding.left - 5, y + 3);
  }

  // Draw bars
  const barW = Math.min(36, plotW / savings.length * 0.55);
  const gap = plotW / savings.length;

  savings.forEach((s, i) => {
    const x = padding.left + i * gap + (gap - barW) / 2;
    const barH = Math.abs(s.savings) / (maxVal - minVal) * plotH;
    const isPositive = s.savings >= 0;
    const color = isPositive ? '#10B981' : '#EF4444';
    const y = isPositive ? zeroY - barH : zeroY;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, Math.max(barH, 2), [4, 4, 0, 0]);
    ctx.fill();

    // Month label
    const picked = !!selMonth && s.month === selMonth;
    ctx.fillStyle = picked ? '#6366F1' : tc.text;
    ctx.font = (picked ? 'bold ' : '') + '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.month.slice(5, 7) + __('stats.month'), x + barW/2, h - 8);
    if (s.month === nowKey) {
      ctx.fillStyle = tc.textMuted;
      ctx.font = '8px sans-serif';
      ctx.fillText(__('stats.inProgress'), x + barW/2, h - 20);
    }

    // Value label
    ctx.fillStyle = isPositive ? '#10B981' : '#EF4444';
    ctx.font = 'bold 9px sans-serif';
    const labelY = isPositive ? y - 5 : y + barH + 14;
    ctx.fillText(formatMoney(s.savings), x + barW/2, labelY);
  });

  // Zero line
  ctx.strokeStyle = tc.textMuted;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padding.left, zeroY);
  ctx.lineTo(w - padding.right, zeroY);
  ctx.stroke();
  ctx.setLineDash([]);
}
function downloadChart(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = canvasId + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/* ============================================================
   WAFFLE CHART — Tag Distribution Visualization
   ============================================================ */
function drawWaffleChart(canvasId, records) {
  // Tag entry point: aggregate, then hand off to the shared renderer
  var filteredRecords = records;
  if (waffleSelectedMonth) {
    filteredRecords = records.filter(function(r) {
      return getMonthKey(r.date || r.createdAt) === waffleSelectedMonth;
    });
  }

  const tagTotals = {};
  let untaggedTotal = 0;
  filteredRecords.forEach(function(r) {
    if (r.tags && r.tags.length > 0) {
      r.tags.forEach(function(t) { tagTotals[t] = (tagTotals[t] || 0) + r.amount; });
    } else {
      untaggedTotal += r.amount;
    }
  });

  var tagKeys = Object.keys(tagTotals);
  var customColors = DataStore.getAllTagColors();
  var tagData = tagKeys.map(function(name, idx) {
    return { name: name, amount: tagTotals[name], color: customColors[name] || COLORS[idx % COLORS.length] };
  });
  tagData.sort(function(a, b) { return b.amount - a.amount; });
  if (waffleIncludeUntagged && untaggedTotal > 0) {
    tagData.push({ name: __('stats.waffle.untagged'), amount: untaggedTotal, color: '#999' });
  }

  renderWaffle(canvasId, tagData, {
    height: 220,
    density: waffleDensity,
    legendId: 'waffleLegend',
    onItem: function(item) {
      if (typeof window.setRecordsTagFilter === 'function') {
        window.setRecordsTagFilter(item.name);
        navigateTo('records');
      }
    },
    onSwatch: function(item) { openWaffleTagColorPicker(item.name, item.color); }
  });
}

/* ============================================================
   CATEGORY WAFFLE

   Same grid, category spend instead of tags. It reads the SAME rows the pie
   does (buildPieSliceRows), so drill state, the 1层/2层/全部 level and the
   exclude-bills toggle all carry over, and slice colors line up between the
   two views.
   ============================================================ */
let catWaffleDensity = parseInt(localStorage.getItem('budgetCatWaffleDensity') || '3', 10) || 3;

function buildCategoryWaffleData(canvasId, startDate, endDate) {
  const rows = buildPieSliceRows(statsHierarchyLevel, canvasId, startDate, endDate);
  return rows.map(function (d, i) {
    return {
      id: d.id,
      name: (d.cat && d.cat.icon ? d.cat.icon + ' ' : '') + (d.cat ? d.cat.name : ''),
      amount: d.total,
      // Match drawPieChart's palette so a slice keeps its colour across views
      color: COLORS[i % COLORS.length]
    };
  }).filter(function (d) { return d.amount > 0; });
}

function drawCategoryWaffle(canvasId, startDate, endDate, height) {
  const data = buildCategoryWaffleData(canvasId, startDate, endDate);
  const isExpand = canvasId === 'expandCatWaffle';
  renderWaffle(canvasId, data, {
    height: height || 220,
    density: catWaffleDensity,
    legendId: isExpand ? null : null,   // the detail table already lists every row
    emptyText: __('stats.noCategoryData'),
    // Click = drill in, like the pie slice (records popup lives on the table rows)
    onItem: function (item) { onChartBlockClick(item.id, item.name); }
  });
}

/* ============================================================
   CATEGORY TREEMAP (WizTree-style nested boxes)

   Area is proportional to spend and the hierarchy is shown by NESTING — a
   subcategory's box sits inside its parent's. The 1层/2层/全部 control drives
   how deep the nesting goes, so the treemap answers a question neither the pie
   nor the waffle can: where does a big number actually come from.
   ============================================================ */
let _treemapRects = [];   // flat list of laid-out boxes for hit testing

/* Lighten toward white so nested children stay in the parent's colour family */
function lightenColor(hex, pct) {
  const num = parseInt(String(hex).replace('#', ''), 16);
  if (!isFinite(num)) return hex;
  const mix = (c) => Math.round(c + (255 - c) * (pct / 100));
  const r = mix(num >> 16), g = mix((num >> 8) & 0xFF), b = mix(num & 0xFF);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

/* Worst aspect ratio of a candidate row — the squarify heuristic */
function _worstRatio(row, short, scale) {
  const sum = row.reduce((s, n) => s + n.value, 0) * scale;
  if (sum <= 0 || short <= 0) return Infinity;
  const thickness = sum / short;
  let worst = 0;
  row.forEach(n => {
    const len = (n.value * scale) / thickness;
    if (len <= 0) { worst = Infinity; return; }
    const ratio = Math.max(thickness / len, len / thickness);
    if (ratio > worst) worst = ratio;
  });
  return worst;
}

/* Squarified treemap (Bruls et al.): keeps boxes close to square so small
   categories stay clickable instead of becoming hairlines. */
function squarify(nodes, x, y, w, h) {
  const out = [];
  if (!nodes.length || w <= 0 || h <= 0) return out;
  let items = nodes.filter(n => n.value > 0).slice().sort((a, b) => b.value - a.value);
  let rx = x, ry = y, rw = w, rh = h;
  let guard = 0;
  while (items.length && rw > 0.5 && rh > 0.5 && guard++ < 500) {
    const short = Math.min(rw, rh);
    const remaining = items.reduce((s, n) => s + n.value, 0);
    if (remaining <= 0) break;
    const scale = (rw * rh) / remaining;
    let row = [], best = Infinity;
    for (let i = 0; i < items.length; i++) {
      const cand = row.concat([items[i]]);
      const worst = _worstRatio(cand, short, scale);
      if (row.length && worst > best) break;
      row = cand; best = worst;
    }
    const rowArea = row.reduce((s, n) => s + n.value, 0) * scale;
    const thickness = rowArea / short;
    let off = 0;
    row.forEach(n => {
      const len = (n.value * scale) / thickness;
      if (rw >= rh) out.push(Object.assign({}, n, { x: rx, y: ry + off, w: thickness, h: len }));
      else out.push(Object.assign({}, n, { x: rx + off, y: ry, w: len, h: thickness }));
      off += len;
    });
    if (rw >= rh) { rx += thickness; rw -= thickness; }
    else { ry += thickness; rh -= thickness; }
    items = items.slice(row.length);
  }
  return out;
}

/* Nested node tree honouring drill state + hierarchy level.
   level 1 → roots only, 2 → roots + direct children, 3 → all the way down. */
function buildCategoryTreeNodes(level, startDate, endDate) {
  const excludeBills = !isBillToggleChecked('pieChart');
  const records = getHierarchyRecords(statsMonth, startDate, endDate);
  const direct = {};
  records.forEach(r => {
    // Fixed = fixed-bill category OR card instalment (see StatsEngine.isFixedRecord)
    if (excludeBills && StatsEngine.isFixedRecord(r)) return;
    direct[r.categoryId] = (direct[r.categoryId] || 0) + r.amount;
  });

  const subtotal = (catId) => {
    let t = direct[catId] || 0;
    (DataStore.getChildren(catId) || []).forEach(c => { t += subtotal(c.id); });
    return t;
  };

  const maxDepth = level >= 3 ? 99 : Math.max(1, level);
  const build = (catId, depth, color) => {
    const cat = DataStore.getCategory(catId);
    if (!cat) return null;
    const total = subtotal(catId);
    if (total <= 0.005) return null;
    const node = { id: catId, name: cat.name, icon: cat.icon, value: total, color, children: [] };
    const kids = DataStore.getChildren(catId) || [];
    if (depth < maxDepth && kids.length) {
      const childColor = lightenColor(color, 18);
      kids.forEach(c => {
        const n = build(c.id, depth + 1, childColor);
        if (n) node.children.push(n);
      });
      const own = direct[catId] || 0;
      // The parent's own receipts need a box too, or the areas would not add up
      if (own > 0.005 && node.children.length) {
        node.children.push({
          id: catId + '-direct', name: cat.name + __('stats.direct'), icon: '📌',
          value: own, color: lightenColor(color, 34), children: [], leafOnly: true
        });
      }
      node.children.sort((a, b) => b.value - a.value);
    }
    return node;
  };

  const drill = getDrillCategory();
  let rootIds;
  if (drill === BILL_GROUP_ID) {
    // Inside 月账单: one flat box per bill (they have no children of their own)
    const g = excludeBills ? null : getMonthlyBillGroup(startDate, endDate);
    return g ? g.children.map((c, i) => ({ id: c.id, name: c.cat.name, icon: c.cat.icon, value: c.total,
      color: COLORS[i % COLORS.length], children: [], leafOnly: true })) : [];
  }
  if (drill) {
    rootIds = (DataStore.getChildren(drill) || []).map(c => c.id);
    const own = direct[drill] || 0;
    const nodes = rootIds.map((id, i) => build(id, 1, COLORS[i % COLORS.length])).filter(Boolean);
    if (own > 0.005) {
      const dc = DataStore.getCategory(drill);
      nodes.push({ id: drill + '-direct', name: (dc ? dc.name : '') + __('stats.direct'), icon: '📌',
        value: own, color: COLORS[nodes.length % COLORS.length], children: [], leafOnly: true });
    }
    return nodes.sort((a, b) => b.value - a.value);
  }
  rootIds = (DataStore.getExpenseRootCategories() || []).map(c => c.id);
  // Colour by descending spend so the palette matches the pie and the waffle
  const ranked = rootIds.map(id => ({ id, v: subtotal(id) })).filter(r => r.v > 0.005);
  if (!excludeBills) {
    // 月账单 is one parent box with the bills nested inside (see getMonthlyBillGroup)
    const group = getMonthlyBillGroup(startDate, endDate);
    if (group) ranked.push({ id: BILL_GROUP_ID, v: group.total, group });
    // Plan amounts expected this month: a flat box each (see getPlannedFixedExtras)
    getPlannedFixedExtras(startDate, endDate).forEach(e => ranked.push({ id: e.id, v: e.total, extra: e }));
  }
  ranked.sort((a, b) => b.v - a.v);
  return ranked.map((r, i) => {
    const color = COLORS[i % COLORS.length];
    if (r.extra) {
      return { id: r.extra.id, name: r.extra.cat.name, icon: r.extra.cat.icon, value: r.extra.total,
        color, children: [], leafOnly: true };
    }
    if (r.group) {
      const g = r.group;
      const kidColor = lightenColor(color, 18);
      return { id: BILL_GROUP_ID, name: g.cat.name, icon: g.cat.icon, value: g.total, color,
        children: level >= 2
          ? g.children.map(c => ({ id: c.id, name: c.cat.name, icon: c.cat.icon, value: c.total, color: kidColor, children: [] }))
          : [] };
    }
    return build(r.id, 1, color);
  }).filter(Boolean);
}

function drawCategoryTreemap(canvasId, startDate, endDate, height) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 400;
  const h = Math.round(rect.height) || height || 250;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const nodes = buildCategoryTreeNodes(statsHierarchyLevel, startDate, endDate);
  const total = nodes.reduce((s, n) => s + n.value, 0);
  if (!nodes.length || total <= 0) {
    _treemapRects = [];
    canvas._treemapRects = [];
    ctx.fillStyle = tc.textMuted;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(__('stats.noCategoryData'), w / 2, h / 2);
    return;
  }

  const flat = [];
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  function place(list, x, y, bw, bh, depth) {
    const boxes = squarify(list, x, y, bw, bh);
    boxes.forEach(b => {
      const pad = depth === 0 ? 1.5 : 1;
      const bx = b.x + pad, by = b.y + pad;
      const bwid = Math.max(0, b.w - pad * 2), bhei = Math.max(0, b.h - pad * 2);
      if (bwid <= 0.5 || bhei <= 0.5) return;

      const hasKids = b.children && b.children.length > 0;
      ctx.fillStyle = b.color;
      ctx.fillRect(bx, by, bwid, bhei);
      ctx.strokeStyle = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, Math.max(0, bwid - 1), Math.max(0, bhei - 1));

      flat.push({ id: b.id, name: b.name, icon: b.icon, value: b.value,
                  x: bx, y: by, w: bwid, h: bhei, depth, leafOnly: !!b.leafOnly });

      // A parent keeps a title strip and hands the rest of its box to its children
      const headerH = 15;
      if (hasKids && bhei > headerH + 12 && bwid > 40) {
        _label(bx + 4, by + 11, bwid - 8, b, true);
        place(b.children, bx + 2, by + headerH, bwid - 4, bhei - headerH - 2, depth + 1);
      } else if (bwid > 34 && bhei > 14) {
        _label(bx + 4, by + Math.min(12, bhei / 2 + 4), bwid - 8, b, false);
      }
    });
  }

  function _label(tx, ty, maxW, node, isHeader) {
    ctx.font = (isHeader ? '600 ' : '') + '10px sans-serif';
    ctx.textAlign = 'left';
    const name = (node.icon ? node.icon + ' ' : '') + node.name;
    const amount = formatMoney(node.value);
    let text = name;
    if (ctx.measureText(name + '  ' + amount).width <= maxW) text = name + '  ' + amount;
    while (text.length > 1 && ctx.measureText(text).width > maxW) text = text.slice(0, -1);
    // Readable on any fill: dark ink on light boxes and vice versa
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.92)' : 'rgba(17,24,39,0.88)';
    ctx.fillText(text, tx, ty);
  }

  place(nodes, 0, 0, w, h, 0);
  _treemapRects = flat;
  canvas._treemapRects = flat;
  canvas._treemapTotal = total;
  bindTreemapHover(canvas);
}

/* Hit test walks deepest-first so a child wins over the parent it sits in */
function treemapHitTest(canvas, mx, my) {
  const rects = canvas._treemapRects || [];
  let hit = null;
  rects.forEach(r => {
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
      if (!hit || r.depth > hit.depth) hit = r;
    }
  });
  return hit;
}

function bindTreemapHover(canvas) {
  let tooltip = document.getElementById('waffleTooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'waffleTooltip';
    tooltip.style.cssText = 'display:none;position:fixed;background:var(--card-bg);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:0.75rem;pointer-events:none;z-index:1000;box-shadow:var(--shadow-md)';
    document.body.appendChild(tooltip);
  }
  canvas.onmousemove = function (e) {
    const br = canvas.getBoundingClientRect();
    const hit = treemapHitTest(canvas, e.clientX - br.left, e.clientY - br.top);
    if (!hit) { tooltip.style.display = 'none'; canvas.style.cursor = 'default'; canvas._treemapHit = null; return; }
    canvas._treemapHit = hit;
    const pct = canvas._treemapTotal ? (hit.value / canvas._treemapTotal * 100).toFixed(1) : '0';
    tooltip.innerHTML = '<b>' + escHtml((hit.icon ? hit.icon + ' ' : '') + hit.name) + '</b><br>' +
      formatMoney(hit.value) + ' · ' + pct + '%';
    tooltip.style.display = 'block';
    let tl = e.clientX + 12, tt = e.clientY + 12;
    const tw = tooltip.offsetWidth || 160, th = tooltip.offsetHeight || 34;
    if (tl + tw > window.innerWidth - 8) tl = e.clientX - tw - 12;
    if (tt + th > window.innerHeight - 8) tt = e.clientY - th - 12;
    tooltip.style.left = tl + 'px';
    tooltip.style.top = tt + 'px';
    canvas.style.cursor = 'pointer';
  };
  canvas.onmouseleave = function () {
    tooltip.style.display = 'none';
    canvas._treemapHit = null;
  };
  canvas.onclick = function () {
    const hit = canvas._treemapHit;
    if (!hit) return;
    onChartBlockClick(hit.id, hit.name);
  };
}

/* ---------- Shared waffle renderer ----------
   data: [{ name, amount, color, id? }] already sorted/filtered.
   opts: { height, density, legendId, emptyText, onItem, onSwatch } */
function renderWaffle(canvasId, data, opts) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  opts = opts || {};
  const ctx = canvas.getContext('2d');

  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 400;
  const h = Math.round(rect.height) || opts.height || 220;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas._waffleOpts = opts;

  var totalAmount = data.reduce(function(s, d) { return s + d.amount; }, 0);
  if (totalAmount === 0) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getThemeColors().textMuted;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.emptyText || __('stats.waffle.noData'), w / 2, h / 2);
    const lg = opts.legendId ? document.getElementById(opts.legendId) : null;
    if (lg) lg.innerHTML = '';
    return;
  }

  const densityMap = { 1: 24, 2: 60, 3: 200, 4: 400, 5: 600 };
  var totalCells = densityMap[opts.density] || 200;
  // Cols follow the canvas aspect, so a narrow card just gets more rows —
  // unlike the pie, the grid needs no reserved legend column.
  var aspectRatio = w / h;
  var cols = Math.round(Math.sqrt(totalCells * aspectRatio));
  var rows = Math.round(totalCells / cols);
  while (rows * cols < totalCells) cols++;
  var actualCells = rows * cols;

  var cellSize = Math.min(w / cols, (h - 30) / rows);
  var gap = Math.max(1, Math.min(3, Math.round(cellSize * 0.1)));
  cellSize = Math.min(
    (w - (cols - 1) * gap) / cols,
    (h - 30 - (rows - 1) * gap) / rows
  );
  cellSize = Math.max(4, Math.floor(cellSize * 10) / 10);
  gap = Math.max(1, Math.min(3, Math.round(cellSize * 0.1)));
  var gridW = cols * cellSize + (cols - 1) * gap;
  var gridH = rows * cellSize + (rows - 1) * gap;
  var offsetX = Math.max(0, (w - gridW) / 2);
  var offsetY = Math.max(0, (h - gridH) / 2);

  var cellValue = totalAmount / actualCells;
  var cells = [];
  var remainingCells = actualCells;
  data.forEach(function(item, idx) {
    var itemCells = Math.round(item.amount / cellValue);
    var assigned = Math.min(itemCells, remainingCells);
    for (var i = 0; i < assigned; i++) cells.push({ tagIndex: idx, color: item.color });
    remainingCells -= assigned;
  });
  while (cells.length < actualCells) cells.push({ tagIndex: 0, color: data[0].color });

  var orderedCells = [];
  data.forEach(function(item, idx) {
    var count = cells.filter(function(c) { return c.tagIndex === idx; }).length;
    for (var i = 0; i < count; i++) orderedCells.push({ tagIndex: idx, color: item.color });
  });
  cells = orderedCells;

  animateWaffle(ctx, canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, data, totalAmount);
}

function animateWaffle(ctx, canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount) {
  var batchSize = Math.max(10, Math.ceil(cells.length / 30));
  var staggerMs = 20;
  var popDuration = 400;
  var totalBatches = Math.ceil(cells.length / batchSize);
  var startTime = performance.now();

  // Row-major fill: cells run left→right along a row, then wrap to the next row.
  // Because `cells` is ordered largest category first, the biggest block sits at
  // the TOP and the smallest at the bottom.
  var positions = cells.map(function(cell, i) {
    return {
      col: i % cols,
      row: Math.floor(i / cols),
      tagIndex: cell.tagIndex,
      color: cell.color
    };
  });

  function drawFrame(currentTime) {
    var elapsed = currentTime - startTime;
    const _dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width / _dpr, canvas.height / _dpr);

    var allDone = true;
    positions.forEach(function(pos, i) {
      var batchIdx = Math.floor(i / batchSize);
      var batchStart = batchIdx * staggerMs;
      var localTime = elapsed - batchStart;

      var scale;
      if (localTime >= popDuration) {
        scale = 1;
      } else if (localTime > 0) {
        var t = localTime / popDuration;
        scale = t === 1 ? 1 : 1 - Math.pow(2, -7 * t) * Math.cos(t * Math.PI * 2 * 1.2);
        allDone = false;
      } else {
        allDone = false;
        var x = offsetX + pos.col * (cellSize + gap);
        var y = offsetY + pos.row * (cellSize + gap);
        ctx.strokeStyle = 'rgba(128,128,128,0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, cellSize, cellSize, 2);
        ctx.stroke();
        return;
      }

      var x = offsetX + pos.col * (cellSize + gap);
      var y = offsetY + pos.row * (cellSize + gap);
      var s = cellSize * Math.max(0.01, scale);
      var centerOffset = (cellSize - s) / 2;

      ctx.beginPath();
      ctx.roundRect(x + centerOffset, y + centerOffset, s, s, 2);
      ctx.fillStyle = pos.color;
      ctx.fill();
    });

    if (!allDone) {
      requestAnimationFrame(drawFrame);
    } else {
      drawWaffleLegend(tagData, totalAmount, canvas._waffleOpts);
      bindWaffleHover(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount);
    }
  }

  requestAnimationFrame(drawFrame);
}

function drawWaffleLegend(data, totalAmount, opts) {
  opts = opts || {};
  if (!opts.legendId) return;                       // caller supplies its own listing
  var container = document.getElementById(opts.legendId);
  if (!container) return;
  container.innerHTML = data.map(function(t, i) {
    var pct = ((t.amount / totalAmount) * 100).toFixed(1);
    return '<span data-waffle-item="' + i + '" style="display:inline-flex;align-items:center;gap:4px;padding:2px 6px;background:var(--bg);border-radius:4px;cursor:' + (opts.onItem ? 'pointer' : 'default') + '">' +
      '<span data-waffle-swatch="' + i + '" style="width:10px;height:10px;border-radius:3px;background:' + t.color + ';display:inline-block;cursor:' + (opts.onSwatch ? 'pointer' : 'inherit') + '"></span>' +
      '<span>' + escHtml(t.name) + '</span>' +
      '<span style="color:var(--text-muted)">' + formatMoney(t.amount) + ' \u00B7 ' + pct + '%</span>' +
    '</span>';
  }).join('');
  // Bind through the DOM: category and tag names are user text, never markup
  container.querySelectorAll('[data-waffle-item]').forEach(function(el) {
    el.onclick = function() {
      var item = data[parseInt(el.getAttribute('data-waffle-item'), 10)];
      if (item && opts.onItem) opts.onItem(item);
    };
  });
  container.querySelectorAll('[data-waffle-swatch]').forEach(function(el) {
    el.onclick = function(e) {
      e.stopPropagation();
      var item = data[parseInt(el.getAttribute('data-waffle-swatch'), 10)];
      if (item && opts.onSwatch) opts.onSwatch(item);
    };
  });
}

function startHoverAnim(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount, tooltip, event, targetTagIdx) {
  // Cancel any running animation
  if (_hoverAnimId) {
    cancelAnimationFrame(_hoverAnimId);
    _hoverAnimId = null;
  }

  var startTime = performance.now();
  var duration = 150; // ms
  var startTagIdx = _hoverState.active ? _hoverState.tagIndex : (targetTagIdx === -1 ? -1 : _hoverState.tagIndex);
  var isLeaving = targetTagIdx === -1;

  function animateHover(currentTime) {
    var elapsed = currentTime - startTime;
    var progress = Math.min(elapsed / duration, 1);
    // Ease-out quadratic
    var eased = progress * (2 - progress);

    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.width / dpr;
    var h = canvas.height / dpr;
    ctx.clearRect(0, 0, w, h);

    var highlightIdx = isLeaving ? -1 : targetTagIdx;

    cells.forEach(function(cell, i) {
      var row = Math.floor(i / cols);
      var col = i % cols;
      var x = offsetX + col * (cellSize + gap);
      var y = offsetY + row * (cellSize + gap);
      var isHighlighted = cell.tagIndex === highlightIdx;

      // Interpolate scale and alpha
      var targetScale = isHighlighted ? 1.06 : 1.0;
      var targetAlpha = isHighlighted ? 1.0 : 0.75;
      var startScale = _hoverState.active && _hoverState.tagIndex === cell.tagIndex ? 1.06 : 1.0;
      var startAlpha = _hoverState.active && _hoverState.tagIndex === cell.tagIndex ? 1.0 : 1.0;

      var scale = startScale + (targetScale - startScale) * eased;
      var alpha = startAlpha + (targetAlpha - startAlpha) * eased;
      var s = cellSize * scale;
      var cx = x + cellSize / 2;
      var cy = y + cellSize / 2;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.beginPath();
      ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 2);
      ctx.fillStyle = cell.color;
      ctx.fill();

      if (isHighlighted && progress > 0.5) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    });

    if (progress < 1) {
      _hoverAnimId = requestAnimationFrame(animateHover);
    } else {
      _hoverAnimId = null;
      _hoverState.active = !isLeaving;
      _hoverState.tagIndex = targetTagIdx;
      _hoverState.progress = 1;
      // Final draw to ensure crisp state
      drawWaffleStatic(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, highlightIdx);
    }
  }

  _hoverAnimId = requestAnimationFrame(animateHover);
}

function bindWaffleHover(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount) {
  var tooltip = document.getElementById('waffleTooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'waffleTooltip';
    tooltip.style.cssText = 'display:none;position:fixed;background:var(--card-bg);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:0.75rem;pointer-events:none;z-index:1000;box-shadow:var(--shadow-md)';
    document.body.appendChild(tooltip);
  }
  var currentHoverTag = -1;

  canvas.onmousemove = function(e) {
    var rect = canvas.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var col = Math.floor((mx - offsetX) / (cellSize + gap));
    var row = Math.floor((my - offsetY) / (cellSize + gap));
    var idx = row * cols + col;   // must mirror the row-major fill above

    // col/row must be inside the grid: without the col bound, a pointer just
    // right of the last column would spill into the next row's first cell.
    var inGrid = col >= 0 && col < cols && row >= 0 && row < rows
      && mx >= offsetX && my >= offsetY;
    if (inGrid && idx >= 0 && idx < cells.length) {
      var tagIdx = cells[idx].tagIndex;
      if (tagIdx !== currentHoverTag) {
        currentHoverTag = tagIdx;
        startHoverAnim(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount, tooltip, e, tagIdx);
      }
      // Update tooltip position (with boundary check)
      var tag = tagData[tagIdx];
      var pct = ((tag.amount / totalAmount) * 100).toFixed(1);
      tooltip.innerHTML = '<strong>' + escHtml(tag.name) + '</strong> \u00B7 ' + formatMoney(tag.amount) + ' \u00B7 ' + pct + '%';
      tooltip.style.display = 'block';
      var tw = tooltip.offsetWidth || 180;
      var th = tooltip.offsetHeight || 30;
      var tl = e.clientX + 12;
      var tt = e.clientY + 12;
      if (tl + tw > window.innerWidth - 8) tl = e.clientX - tw - 12;
      if (tt + th > window.innerHeight - 8) tt = e.clientY - th - 12;
      tooltip.style.left = tl + 'px';
      tooltip.style.top = tt + 'px';
      canvas._clickItem = tag;
      canvas.style.cursor = 'pointer';
    } else {
      if (currentHoverTag !== -1) {
        currentHoverTag = -1;
        startHoverAnim(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount, tooltip, e, -1);
      }
      tooltip.style.display = 'none';
      canvas._clickItem = null;
      canvas.style.cursor = 'default';
    }
  };

  canvas.onmouseleave = function() {
    currentHoverTag = -1;
    tooltip.style.display = 'none';
    startHoverAnim(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, totalAmount, tooltip, null, -1);
  };

  canvas.onclick = function(e) {
    var item = canvas._clickItem;
    var opts = canvas._waffleOpts || {};
    if (item && typeof opts.onItem === 'function') opts.onItem(item);
  };
}

function drawWaffleStatic(canvas, cells, cellSize, gap, offsetX, offsetY, cols, rows, tagData, highlightIdx) {
  var ctx = canvas.getContext('2d');
  var dpr = window.devicePixelRatio || 1;
  var w = canvas.width / dpr;
  var h = canvas.height / dpr;
  ctx.clearRect(0, 0, w, h);

  cells.forEach(function(cell, i) {
    var row = Math.floor(i / cols);
    var col = i % cols;
    var x = offsetX + col * (cellSize + gap);
    var y = offsetY + row * (cellSize + gap);
    var isHighlighted = highlightIdx !== undefined && cell.tagIndex === highlightIdx;

    // 缩放因子：高亮格放大，其余变暗
    var scale = isHighlighted ? 1.06 : 1.0;
    var alpha = isHighlighted ? 1.0 : 0.75;
    var s = cellSize * scale;
    var cx = x + cellSize / 2;
    var cy = y + cellSize / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 2);
    ctx.fillStyle = cell.color;
    ctx.fill();

    if (isHighlighted) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  });
}

function setWaffleDensity(level) {
  if (level < 1 || level > 5) return;
  waffleDensity = level;
  localStorage.setItem('budgetWaffleDensity', level);
  renderStats();
}

function toggleWaffleUntagged() {
  waffleIncludeUntagged = !waffleIncludeUntagged;
  localStorage.setItem('budgetWaffleIncludeUntagged', waffleIncludeUntagged);
  renderStats();
}

function openWaffleTagColorPicker(tagName, currentColor) {
  var colors = window.COLORS || ['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#EC4899','#14B8A6','#F97316','#06B6D4','#84CC16','#A855F7','#E11D48','#0EA5E9','#D97706'];
  var html = '<div class="modal-title">🎨 ' + __('stats.waffle.chooseColor') + ' — ' + escHtml(tagName) + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;padding:8px 0">' +
    colors.map(function(c) {
      return '<span style="display:inline-block;width:32px;height:32px;border-radius:50%;background:' + c + ';cursor:pointer;border:' + (c === currentColor ? '3px solid var(--text-primary)' : '2px solid transparent') + '" onclick="DataStore.setTagColor(' + jsArg(tagName) + ',\'' + c + '\');closeModal();renderStats()"></span>';
    }).join('') +
    '</div>' +
    (DataStore.getTagColor(tagName) ? '<div style="text-align:center;padding-top:4px"><button class="btn btn-ghost btn-sm" onclick="DataStore.resetTagColor(' + jsArg(tagName) + ');closeModal();renderStats()">↩ ' + __('stats.waffle.resetDefault') + '</button></div>' : '') +
    '<div class="modal-actions"><button class="btn btn-ghost" onclick="closeModal()">' + __('stats.cancel') + '</button></div>';
  showModal(html);
}

function exportWafflePNG() {
  var canvas = document.getElementById('waffleChart');
  if (!canvas) return;
  var link = document.createElement('a');
  link.download = 'waffle-tags-' + new Date().toISOString().substr(0, 10) + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast(__('stats.waffle.exported'));
}

function changeWaffleMonth(monthKey) {
  waffleSelectedMonth = monthKey;
  renderStats();
}

  // === I18N ENTRIES ===
addI18nEntries({
  'stats.drill.back': { zh: '返回上级', en: 'Back to parent' },
  'stats.drill.subcategory': { zh: '的子分类', en: 'subcategories' },
  'stats.heatmap.selectMonth': { zh: '请选择月份查看日历热力图', en: 'Select a month to view calendar heatmap' },
  'stats.heatmap.wd0': { zh: '日', en: 'Sun' },
  'stats.heatmap.wd1': { zh: '一', en: 'Mon' },
  'stats.heatmap.wd2': { zh: '二', en: 'Tue' },
  'stats.heatmap.wd3': { zh: '三', en: 'Wed' },
  'stats.heatmap.wd4': { zh: '四', en: 'Thu' },
  'stats.heatmap.wd5': { zh: '五', en: 'Fri' },
  'stats.heatmap.wd6': { zh: '六', en: 'Sat' },
  'stats.heatmap.title': { zh: '{0}年{1}月 消费热力图', en: '{0}/{1} Spending Heatmap' },
  'stats.heatmap.dailyBudget': { zh: '日均可支配: {0}', en: 'Daily budget: {0}' },
  'stats.heatmap.dailyBudgetLabel': { zh: '日均可支配 {0}', en: 'Daily budget {0}' },
  'stats.heatmap.noBudget': { zh: '未设置预算/储蓄目标', en: 'No budget/savings target set' },
  'stats.heatmap.legendLess': { zh: '少', en: 'Less' },
  'stats.heatmap.legendMore': { zh: '多', en: 'More' },
  'stats.heatmap.noSpending': { zh: '无消费', en: 'No spending' },
  'stats.heatmap.noSpendingShort': { zh: '无消费', en: 'No spending' },
  'stats.heatmap.vsTarget': { zh: '比目标 {0}%', en: 'vs target {0}%' },
  'stats.heatmap.expandTitle': { zh: '消费热力图', en: 'Spending Heatmap' },
  'stats.heatmap.cardTitle': { zh: '消费热力图', en: 'Spending Heatmap' },
  'stats.heatmap.clickDateHint': { zh: '点击左侧日期查看当日记录', en: 'Click a date on the left to view records' },
  'stats.noRecords': { zh: '无记录', en: 'No records' },
  'stats.total': { zh: '合计', en: 'Total' },
  'stats.resetFilter': { zh: '重置流水筛选', en: 'Reset filter' },
  'stats.unknown': { zh: '未知', en: 'Unknown' },
  'stats.viewRawData': { zh: '查看原始数据', en: 'View raw data' },
  'stats.delete': { zh: '删除', en: 'Delete' },
  'stats.noData': { zh: '暂无数据', en: 'No data' },
  'stats.noCategoryData': { zh: '暂无分类数据', en: 'No category data' },
  'stats.back': { zh: '返回', en: 'Back' },
  'stats.direct': { zh: '(直接)', en: '(direct)' },
  'stats.categoryDetail': { zh: '分类明细', en: 'Category details' },
  'stats.legendMore': { zh: '+{0} 项 · {1}', en: '+{0} more · {1}' },
  'stats.reimbursedLabel': { zh: '减：已收回分摊', en: 'Less: split repayments received' },
  'stats.netSpendLabel': { zh: '实际支出', en: 'Net spending' },
  'stats.reimbursedHint': { zh: '分类金额按账单全额计算；「实际支出」已扣除他人还款，与统计页顶部和总览一致。', en: 'Category amounts count the full bill; "net spending" deducts what others repaid and matches the figure at the top of Stats and on the Overview.' },
  'stats.waffle.density': { zh: '密度', en: 'Density' },
  'stats.catView.pie': { zh: '饼图', en: 'Pie' },
  'stats.catView.waffle': { zh: '格子图', en: 'Waffle' },
  'stats.catView.treemap': { zh: '矩形图', en: 'Treemap' },
  'stats.catView.hint': { zh: '同一份分类数据的三种看法：饼图看占比，格子图看「一格 = 多少钱」，矩形图按面积比大小、用嵌套看层级；点击任意色块弹出该领域本月全部消费记录', en: 'Three readings of the same category data: a pie for proportion, a waffle for "one block = this much money", a treemap for size by area with nesting for hierarchy' },
  'stats.category': { zh: '分类', en: 'Category' },
  'stats.amount': { zh: '金额', en: 'Amount' },
  'stats.percentage': { zh: '占比', en: 'Percentage' },
  'stats.pastTotal': { zh: '{0}总支出', en: 'Total spent, {0}' },
  'stats.futureSpent': { zh: '{0}已记支出', en: 'Spent so far, {0}' },
  'stats.plannedBills': { zh: '计划账单', en: 'Planned bills' },
  'stats.pastBalance': { zh: '{0}结余', en: 'Left over, {0}' },
  'stats.futureBalance': { zh: '预计结余', en: 'Expected left over' },
  'stats.pastBalanceHint': { zh: '收入 − 已花 − 没付的账单', en: 'Income − spent − unpaid bills' },
  'stats.futureNotice': { zh: '{0}还没开始，这里只显示已经计划好的内容。', en: '{0} has not started yet. Only what is already planned is shown.' },
  'stats.rollingOnlyNow': { zh: '「近30天」只对本月生效，看其他月份时按整月显示。', en: '"Last 30 days" only applies to this month. Other months are shown as a whole month.' },
  'stats.flow.title.month': { zh: '{0}实际收支', en: 'Cash Flow, {0}' },
  'stats.monthCompare.titleN': { zh: '月度分类对比 — {0} vs {1}', en: 'Month comparison — {0} vs {1}' },
  'stats.monthCompare.partial': { zh: '本月还没结束，只算到今天，所以本月会显得偏少。', en: 'This month is not over yet — it only counts up to today, so it looks smaller.' },
  'stats.last6MonthsTo': { zh: '截至{0}的6个月', en: '6 months up to {0}' },
  'stats.inProgress': { zh: '进行中', en: 'ongoing' },
  'stats.lastDayNote': { zh: '今天是本月最后一天，还能花 {0}。', en: 'Today is the last day of the month. You can still spend {0}.' },
  'stats.thisMonth': { zh: '本月', en: 'This month' },
  'stats.lastMonth': { zh: '上月', en: 'Last month' },
  'stats.billToggle.includeBills': { zh: '含固定账单', en: 'Incl. fixed bills' },
  'stats.billToggle.hint': { zh: '勾选=统计含房租水电等固定账单（图表里归在「月账单」大块下）和信用卡分期；图表另外把月账单里设了金额但没记流水的部分、大额计划本月预计要存 / 还的金额也列出来（不计入总支出）；取消=只看日常消费', en: 'Checked = include fixed bills like rent & utilities (grouped under a Monthly bills block in the charts) and card instalments; the charts also list bill amounts set without a record and what your plans expect you to set aside / repay this month (not counted in the total); unchecked = daily spending only' },
  'stats.billGroup': { zh: '月账单', en: 'Monthly bills' },
  // Suffix on a plan's block: short on purpose (the name is truncated first), and
  // "expected" because it is what the plan says to set aside / repay this month,
  // not something that has happened. Save plans set money aside; borrow plans repay.
  'stats.extra.planSave': { zh: '（预计存）', en: ' (est. save)' },
  'stats.extra.planRepay': { zh: '（预计还）', en: ' (est. repay)' },
  'stats.extra.note': { zh: '其中 {0} 是月账单里设了金额但没记流水的部分（按已付算）和大额计划本月预计要存 / 还的金额（还没发生），只用来看全貌，不计入本月总支出', en: 'Of which {0} is monthly-bill amounts set without a record (counted as paid) and what your plans expect you to set aside / repay this month (not happened yet) - shown for the full picture only, not counted in this month\'s total' },
  'stats.overspent': { zh: '超支', en: 'Overspent' },
  'stats.monthlyIncome': { zh: '月收入', en: 'Monthly income' },
  'stats.bills': { zh: '账单流水', en: 'Bill records' },
  'stats.savings': { zh: '储蓄', en: 'Savings' },
  'stats.dailyAvailable': { zh: '日常可用', en: 'Daily available' },
  'stats.month': { zh: '月份', en: 'Month' },
  'stats.or': { zh: '或', en: 'or' },
  'stats.customRange': { zh: '自定义范围', en: 'Custom range' },
  'stats.to': { zh: '至', en: 'to' },
  'stats.rangeTotal': { zh: '范围总支出', en: 'Range total' },
  'stats.rollingTotal': { zh: '近30天支出', en: 'Last 30 days' },
  'stats.monthTotalBreakdownPrefix': { zh: '其中', en: 'o/w' },
  'stats.monthTotalBreakdownHint': { zh: '本月总支出 = 日常净支出 + 账单流水；日常净支出已扣掉他人已还款', en: 'Total = daily net + bill records; daily net deducts repayments received' },
  'stats.monthTotal': { zh: '本月总支出', en: 'This month total' },
  'stats.daily': { zh: '日常净支出', en: 'Daily net' },
  'stats.recordCount': { zh: '记录数', en: 'Records' },
  'stats.dailyAvg': { zh: '日均支出', en: 'Daily avg' },
  'stats.dailyAvgDaily': { zh: '日常净日均（不含账单）', en: 'Daily net avg (ex-bills)' },
  'stats.predictedRolling': { zh: '预测30天总支出', en: 'Predicted 30-day total' },
  'stats.predictedHint': { zh: '预测 = 月账单（已付的，加上还没付的计划金额）＋ 信用卡分期 ＋ 已经花掉的大额消费 ＋ 按目前每天花的钱估算到月底的日常消费。', en: 'Forecast = monthly bills (paid, plus the planned amount not yet paid) + card instalments + big purchases already made + everyday spending estimated to month-end at your current daily pace.' },
  'stats.predicted': { zh: '预测月总支出', en: 'Predicted monthly total' },
  'stats.savingsPrediction': { zh: '储蓄预测', en: 'Savings prediction' },
  'stats.transactionCount': { zh: '交易笔数', en: 'Transactions' },
  'stats.transactions': { zh: '笔', en: 'txns' },
  'stats.spendingDays': { zh: '有消费天数', en: 'Days with spending' },
  'stats.days': { zh: '天', en: 'days' },
  'stats.avgPerTransaction': { zh: '平均每笔', en: 'Avg per txn' },
  'stats.maxTransaction': { zh: '单笔最高', en: 'Max transaction' },
  'stats.maxSpendingDay': { zh: '最高消费日', en: 'Max spending day' },
  'stats.remainingDays': { zh: '剩余 {0} 天，', en: '{0} days left, ' },
  'stats.remainingControl': { zh: '扣除储蓄后日均需控制在 {0} 以内', en: 'daily spending (ex-savings) must stay under {0}' },
  'stats.savingsEstimate': { zh: '当月储蓄预估', en: 'Savings estimate' },
  'stats.notSet': { zh: '未设置', en: 'Not set' },
  'stats.netIncome': { zh: '净收入', en: 'Net income' },
  'stats.currentSavings': { zh: '本月还剩', en: 'Left This Month' },
  'stats.estimatedMonthEnd': { zh: '预计月末储蓄', en: 'Est. month-end savings' },
  'stats.balance': { zh: '预算结余', en: 'Budget balance' },
  'stats.balanceHint': { zh: '月收入设定 − 已花 − 未付账单；与下方实际结余口径不同', en: 'Income setting − spent − unpaid bills; different from recorded net below' },
  'stats.remainingTotalPerDay': { zh: '剩余可花/天（未扣储蓄目标）', en: 'Left to spend/day (pre-savings)' },
  'stats.flow.title.monthly': { zh: '本月实际收支', en: 'Cash Flow This Month' },
  'stats.flow.title.rolling': { zh: '近30天实际收支', en: 'Cash Flow (Last 30 Days)' },
  'stats.flow.title.custom': { zh: '所选区间实际收支', en: 'Cash Flow in Range' },
  'stats.flow.income': { zh: '收入记录', en: 'Recorded Income' },
  'stats.flow.net': { zh: '实际结余', en: 'Net (recorded)' },
  'stats.flow.note': { zh: '按流水收入 − 流水支出统计，与「月收入」设定值无关', en: 'Recorded income minus recorded spending; independent of the Monthly Income setting' },
  'stats.legendSpending': { zh: '支出', en: 'Spending' },
  'stats.legendIncome': { zh: '收入', en: 'Income' },
  'stats.dayUnit': { zh: '天', en: 'day' },
  'stats.dailyAvailablePerDay': { zh: '日常可花/天（已扣账单+储蓄）', en: 'Daily spendable/day (ex-bills & savings)' },
  'stats.remainingTotalFormula': { zh: '（月收入−已花−未付账单）÷剩余天数', en: '(income−spent−unpaid) ÷ days left' },
  'stats.dailyAvailableFormula': { zh: '（日常可用−日常已花）÷剩余天数', en: '(spendable−daily spent) ÷ days left' },
  'stats.savingsHint': { zh: '💡 在「月账单中心」设定月收入后可查看储蓄预估', en: '💡 Set monthly income in Bills Center to see savings estimate' },
  'stats.expand': { zh: '展开', en: 'Expand' },
  'stats.zoomIn': { zh: '放大', en: 'Zoom in' },
  'stats.categoryExpenditure': { zh: '分类支出', en: 'Category spending' },
  'stats.downloadPNG': { zh: '下载 PNG', en: 'Download PNG' },
  'stats.dailyTrend': { zh: '每日趋势', en: 'Daily trend' },
  'stats.lineChart.label': { zh: '折线图', en: 'Line chart' },
  'stats.pieChart.label': { zh: '饼图', en: 'Pie chart' },
  'stats.pieChart.expandTitle': { zh: '分类支出分析', en: 'Category spending analysis' },
  'stats.drill.leafHint': { zh: '「{0}」没有子分类，没法再下钻。要看明细，请展开「分类明细」，点表格里的这一行', en: '"{0}" has no subcategories to drill into. For its records, open "Category details" and click its row' },
  'stats.catRecords.count': { zh: '共 {0} 笔', en: '{0} records' },
  'stats.catRecords.more': { zh: '还有 {0} 笔未展开', en: '{0} more not shown' },
  'stats.catRecords.viewInFlow': { zh: '在流水页查看', en: 'View in Records' },
  'stats.pieChart.drillHint': { zh: '点击图上色块下钻 · 点击表格行查看明细', en: 'Click a chart block to drill down · Click a row for its records' },
  'stats.pieChart.toggleChildren': { zh: '展开/收起子分类', en: 'Expand/collapse subcategories' },
  'stats.hierarchy.level1': { zh: '1 层', en: 'Top' },
  'stats.hierarchy.level2': { zh: '2 层', en: '2 Lv' },
  'stats.hierarchy.all': { zh: '全部', en: 'All' },
  'stats.hierarchy.hint': { zh: '展开子分类到所选深度（全部 = 扁平到所有子集）', en: 'Expand subcategories to depth (All = flat to every level)' },
  'stats.waffle.title': { zh: '标签分布', en: 'Tag distribution' },
  'stats.waffle.includeUntagged': { zh: '含无标签', en: 'Include untagged' },
  'stats.waffle.followRange': { zh: '跟随统计范围', en: 'Follow stats range' },
  'stats.waffle.untagged': { zh: '未标签', en: 'Untagged' },
  'stats.waffle.noData': { zh: '暂无标签数据', en: 'No tag data' },
  'stats.waffle.chooseColor': { zh: '选择标签颜色', en: 'Choose tag color' },
  'stats.waffle.resetDefault': { zh: '恢复默认', en: 'Reset default' },
  'stats.waffle.exported': { zh: '✅ Waffle 已导出为 PNG', en: '✅ Waffle exported as PNG' },
  'stats.cancel': { zh: '取消', en: 'Cancel' },
  'stats.monthCompare.title': { zh: '月度分类对比 — 本月 vs 上月', en: 'Month comparison — This month vs Last month' },
  'stats.monthlyTrend': { zh: '月度支出趋势', en: 'Monthly spending trend' },
  'stats.savingsTrend': { zh: '月度储蓄趋势', en: 'Monthly savings trend' },
  'stats.last6Months': { zh: '近6个月', en: 'Last 6 months' },
  'stats.dateRangeAutoFixed': { zh: '日期范围已自动修正', en: 'Date range auto-corrected' },
  'stats.noMonthlyData': { zh: '暂无月度数据', en: 'No monthly data' },
  'stats.year': { zh: '年', en: '-' },
});

  // === EXPORTS ===
  window.statsMonth = statsMonth;
  window.statsStartDate = statsStartDate;
  window.statsEndDate = statsEndDate;
  window.statsDrillStack = statsDrillStack;
  window.showMonthCompare = showMonthCompare;
  window.getDrillCategory = getDrillCategory;
  window.syncPieDrillBar = syncPieDrillBar;
  window.updateDrillCharts = updateDrillCharts;
  window.getHeatmapColor = getHeatmapColor;
  window.getDailySavingsTarget = getDailySavingsTarget;
  window.renderCalendarHeatmap = renderCalendarHeatmap;
  window.showDayRecords = showDayRecords;
  window.expandHeatmap = expandHeatmap;
  window.expandPie = expandPie;
  window.renderExpandPieTable = renderExpandPieTable;
  window.renderPieTables = renderPieTables;
  window.togglePieDetailTable = togglePieDetailTable;
  window.showCategoryRecords = showCategoryRecords;
  window.jumpToCategoryRecords = jumpToCategoryRecords;
  window.drillIntoCategory = drillIntoCategory;
  window.onChartBlockClick = onChartBlockClick;
  window.backFromDrill = backFromDrill;
  window.refreshExpandedCatChart = refreshExpandedCatChart;
  window.setStatsCatView = setStatsCatView;
  window.applyStatsCatView = applyStatsCatView;
  window.setCatWaffleDensity = setCatWaffleDensity;
  window.drawCategoryWaffle = drawCategoryWaffle;
  window.drawCategoryTreemap = drawCategoryTreemap;
  window.buildCategoryTreeNodes = buildCategoryTreeNodes;
  window.squarify = squarify;
  window.buildCategoryWaffleData = buildCategoryWaffleData;
  window.renderPieDetailTable = renderPieDetailTable;
  window.toggleExpandPieRow = toggleExpandPieRow;
  window.buildPieSliceRows = buildPieSliceRows;
  window.renderHierarchyToggle = renderHierarchyToggle;
  window.setStatsHierarchyLevel = setStatsHierarchyLevel;
  window.shrinkChart = shrinkChart;
  window.toggleMonthCompare = toggleMonthCompare;
  window.drawCompareBarChart = drawCompareBarChart;
  window.renderBillToggle = renderBillToggle;
  window.toggleBillFilter = toggleBillFilter;
  window.isBillToggleChecked = isBillToggleChecked;
  window.getMonthlyBillGroupCat = getMonthlyBillGroupCat;
  window.refreshPieChart = refreshPieChart;
  window.renderStats = renderStats;
  window.changeStatsMonth = changeStatsMonth;
  window.changeStatsCustom = changeStatsCustom;
  window.resetStatsDrill = resetStatsDrill;
  window.useCustomRange = useCustomRange;
  window.getStatsCatTotals = getStatsCatTotals;
  window.getStatsDailyTotals = getStatsDailyTotals;
  window.getChartData = getChartData;
  window.getChartDataForRange = getChartDataForRange;
  window.getRawChartData = getRawChartData;
  window.drawPieChart = drawPieChart;
  window.lightenColor = lightenColor;
  window.darkenColor = darkenColor;
  window.drawLineChart = drawLineChart;
  window.drawBarChart = drawBarChart;
  window.drawMonthlyChart = drawMonthlyChart;
  window.drawSavingsChart = drawSavingsChart;
  window.downloadChart = downloadChart;
  window.setWaffleDensity = setWaffleDensity;
  window.toggleWaffleUntagged = toggleWaffleUntagged;
  window.drawWaffleChart = drawWaffleChart;
  window.openWaffleTagColorPicker = openWaffleTagColorPicker;
  window.exportWafflePNG = exportWafflePNG;
  window.changeWaffleMonth = changeWaffleMonth;
})();
