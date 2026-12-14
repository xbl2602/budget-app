/* ============================================================
   RENDER: Records Page
   ============================================================ */
(function() {
'use strict';
let recordsFilter = { keyword: '', categoryId: '', dateStart: '', dateEnd: '', amountMin: '', amountMax: '', overspentOnly: false, tags: [], kind: 'all' };
let recordsPage = 0;
let compactRecordsView = (function() { try { return JSON.parse(localStorage.getItem('budgetCompactView') || 'false'); } catch(e) { return false; } })();
let recordsPerPage = window.recordsPerPage = parseInt(localStorage.getItem('budgetRecordsPerPage') || '20');
let batchMode = false;
let selectedRecordIds = new Set();
let recordsSort = (function() { try { return JSON.parse(localStorage.getItem('budgetRecordsSort') || '[{"field":"date","dir":"desc"}]'); } catch(e) { return [{ field: 'date', dir: 'desc' }]; } })();

function renderRecords() {
  logEvent('renderRecords', 'start');
  const el = document.getElementById('page-records');
  const cats = DataStore.getCategories();

  // Default date range for rolling30 mode. A value the page filled in itself is
  // flagged (_autoStart / _autoEnd) so that it can be refreshed to today's window on
  // every visit — filled once and kept, it froze at the day you first opened the page
  // and new entries vanished from the list — and cleared again when you go back to
  // month mode. A range the user typed in (applyRecordsFilter) is never touched.
  if (getStatsRange() === 'rolling30') {
    const { start, end } = getPeriodDateRange();
    if (!recordsFilter.dateStart || recordsFilter._autoStart) {
      recordsFilter.dateStart = localDateKey(start);
      recordsFilter._autoStart = true;
    }
    if (!recordsFilter.dateEnd || recordsFilter._autoEnd) {
      recordsFilter.dateEnd = localDateKey(end);
      recordsFilter._autoEnd = true;
    }
  } else {
    if (recordsFilter._autoStart) { recordsFilter.dateStart = ''; recordsFilter._autoStart = false; }
    if (recordsFilter._autoEnd) { recordsFilter.dateEnd = ''; recordsFilter._autoEnd = false; }
  }

  const filterCat = recordsFilter.categoryId ? DataStore.getCategory(recordsFilter.categoryId) : null;

  el.innerHTML = `
    <div class="card mb-16">
      <div class="card-title mb-8">${__('records.filter.title')}</div>
      <div class="input-group" style="margin-bottom:8px">
        <input type="text" id="filterKeyword" class="input-field" placeholder="${__('records.filter.searchPlaceholder')}" value="${escHtml(recordsFilter.keyword)}" oninput="applyRecordsFilter()">
      </div>
      <div class="input-group" style="margin-bottom:8px">
        <label class="text-sm text-secondary">${__('records.filter.tags')}</label>
        <div style="display:flex;flex-wrap:wrap;gap:4px" id="recordsTagFilterDisplay">
          ${recordsFilter.tags && recordsFilter.tags.length > 0
            ? recordsFilter.tags.map(t => `<span style="display:inline-flex;align-items:center;gap:4px;padding:1px 6px;background:var(--primary);color:white;border-radius:10px;font-size:0.7rem">${escHtml(t)}<span style="cursor:pointer" onclick="removeRecordsTagFilter(${jsArg(t)})">✕</span></span>`).join('')
            : '<span class="text-xs text-muted">' + __('records.filter.all') + '</span>'}
        </div>
        <button type="button" class="btn btn-sm btn-outline" style="font-size:0.72rem" onclick="openTagPickerForRecords()">${__('records.filter.filterTags')}</button>
      </div>
      <div class="input-group" style="margin-bottom:8px">
        <label class="text-sm text-secondary">${__('records.filter.category')}</label>
        <button type="button" class="input-field" style="text-align:left;cursor:pointer" onclick="openCategoryFilterPicker()">
          <span id="filterCategoryDisplay">${filterCat ? escHtml(filterCat.icon) + ' ' + escHtml(filterCat.name) : __('records.filter.allCategories')}</span>
        </button>
      </div>
      <div class="grid-2">
        <div class="input-group" style="margin-bottom:8px">
          <label class="text-sm text-secondary">${__('records.filter.startDate')}</label>
          <input type="date" id="filterDateStart" class="input-field" value="${recordsFilter.dateStart}" onchange="applyRecordsFilter()">
        </div>
        <div class="input-group" style="margin-bottom:8px">
          <label class="text-sm text-secondary">${__('records.filter.endDate')}</label>
          <input type="date" id="filterDateEnd" class="input-field" value="${recordsFilter.dateEnd}" onchange="applyRecordsFilter()">
        </div>
      </div>
      <div class="grid-2">
        <div class="input-group" style="margin-bottom:8px">
          <label class="text-sm text-secondary">${__('records.filter.amountMin')}</label>
          <input type="text" inputmode="numeric" data-money id="filterAmountMin" class="input-field" placeholder="0" value="${recordsFilter.amountMin}" oninput="applyRecordsFilter()">
        </div>
        <div class="input-group" style="margin-bottom:8px">
          <label class="text-sm text-secondary">${__('records.filter.amountMax')}</label>
          <input type="text" inputmode="numeric" data-money id="filterAmountMax" class="input-field" placeholder="9999" value="${recordsFilter.amountMax}" oninput="applyRecordsFilter()">
        </div>
      </div>
      <div class="flex gap-8 mt-8" style="flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="clearRecordsFilter()">${__('records.filter.clear')}</button>
        <button class="btn btn-sm ${(recordsFilter.kind || 'all') !== 'all' ? 'btn-primary' : 'btn-outline'}" onclick="cycleRecordsKindFilter()" title="${__('records.filter.kindTitle')}">
          ${recordsFilter.kind === 'income' ? '💰 ' + __('records.filter.kindIncome') : recordsFilter.kind === 'expense' ? '💸 ' + __('records.filter.kindExpense') : '💸💰 ' + __('records.filter.kindAll')}
        </button>
        <button class="btn btn-sm ${recordsFilter.overspentOnly ? 'btn-danger' : 'btn-outline'}" onclick="toggleOverspentFilter()" title="${__('records.filter.overspentTitle')}">
          ${recordsFilter.overspentOnly ? __('records.filter.overspentActive') : __('records.filter.overspent')}
        </button>
        <button class="btn btn-sm ${batchMode ? 'btn-primary' : 'btn-outline'}" onclick="toggleBatchMode()" title="${batchMode ? __('records.batch.exitTitle') : __('records.batch.enterTitle')}">
          ${batchMode ? __('records.batch.done') : __('records.batch.select')}
        </button>
        <button class="btn btn-primary btn-sm" onclick="exportToExcel()">${__('records.exportExcel')}</button>
        <button class="btn btn-sm" style="border:1px solid var(--warning);color:var(--warning)" onclick="openSplitCenter()">🧾 ${__('split.centerEntry')}</button>
        <button class="btn btn-ghost btn-sm" onclick="refreshPageData()" title="${__('records.refreshDataTitle')}">${__('records.refreshData')}</button>
        <button class="view-toggle-btn ${compactRecordsView ? 'active' : ''}" onclick="toggleRecordsView()" title="${compactRecordsView ? __('records.view.cardTitle') : __('records.view.compactTitle')}">
          ${compactRecordsView ? __('records.view.card') : __('records.view.compact')}
        </button>
        <span class="text-sm text-secondary" style="align-self:center" id="recordsCount"></span>
        <span class="text-xs text-muted" style="display:inline-flex;align-items:center;gap:4px">
          ${__('records.pagination.perPage')} <input type="number" id="recordsPageSizeInput" value="${window.recordsPerPage || recordsPerPage}" min="5" max="200" 
          onchange="
            var v = parseInt(this.value) || 20;
            if (v < 5) v = 5;
            if (v > 200) v = 200;
            this.value = v;
            localStorage.setItem('budgetRecordsPerPage', v);
            recordsPerPage = v;
  window.recordsPage = 0;
  renderRecordsList();
          " style="width:50px;padding:2px 4px;border:1px solid var(--border);border-radius:4px;font-size:0.75rem;text-align:center;background:var(--card-bg);color:var(--text)">${__('records.pagination.items')}
        </span>
      </div>
      <!-- Sort section -->
      <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
        <div class="flex items-center gap-8 mb-4" style="flex-wrap:wrap">
          <span class="text-sm font-semibold">${__('records.sort.title')}</span>
          <div id="sortControls"></div>
          <button class="btn btn-ghost btn-sm" onclick="addSortLevel()">${__('records.sort.add')}</button>
          <button class="btn btn-ghost btn-sm" onclick="clearSort()">${__('records.sort.clear')}</button>
        </div>
      </div>
    </div>
    <div id="recordsList"></div>
    <!-- Batch toolbar -->
    <div id="batchToolbar" style="position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:150;background:var(--card-bg);border-radius:var(--radius);box-shadow:var(--shadow-lg);padding:10px 18px;display:${batchMode ? 'flex' : 'none'};align-items:center;gap:12px;border:1px solid var(--border);white-space:nowrap">
      <span class="text-sm font-semibold" id="batchCount">${__('records.batch.selected', 0)}</span>
      <button class="btn btn-danger btn-sm" onclick="batchDelete()">${__('records.batch.delete')}</button>
      <button class="btn btn-primary btn-sm" onclick="batchChangeCategory()">${__('records.batch.changeCategory')}</button>
      <button class="btn btn-ghost btn-sm" onclick="batchCancel()">${__('records.cancel')}</button>
    </div>
  `;

  window.recordsPage = 0;
  renderRecordsList();
  updateBatchCount();
  renderSortControls();
}

function toggleRecordsView() {
  compactRecordsView = !compactRecordsView;
  localStorage.setItem('budgetCompactView', JSON.stringify(compactRecordsView));
  renderRecords();
}

function getFilteredRecords() {
  let records = DataStore.getRecords();
  const f = recordsFilter;
  if (f.keyword) {
    const kw = f.keyword.toLowerCase();
    records = records.filter(r => (r.note || '').toLowerCase().includes(kw));
  }
  if (f.categoryId) {
    const descIds = DataStore.getDescendantIds(f.categoryId);
    records = records.filter(r => descIds.includes(r.categoryId));
  }
  // Fixed: use Date objects for timezone-safe date comparison (m8)
  if (f.dateStart) {
    var startDate = new Date(f.dateStart + 'T00:00:00');
    records = records.filter(function(r) {
      var rd = new Date((r.date || r.createdAt).slice(0, 10) + 'T00:00:00');
      return rd >= startDate;
    });
  }
  if (f.dateEnd) {
    var endDate = new Date(f.dateEnd + 'T23:59:59');
    records = records.filter(function(r) {
      var rd = new Date((r.date || r.createdAt).slice(0, 10) + 'T00:00:00');
      return rd <= endDate;
    });
  }
  if (f.amountMin) {
    records = records.filter(r => r.amount >= parseFloat(f.amountMin));
  }
  if (f.amountMax) {
    records = records.filter(r => r.amount <= parseFloat(f.amountMax));
  }
  if (f.overspentOnly) {
    // Get the current month's overspent category IDs
    const currentMonth = getBudgetMonth();
    const catBudgets = DataStore.getAllCategoryBudgets();
    const overspentIds = new Set();
    const catTotals = {};
    // Calculate spending per root category for current month
    records.forEach(r => {
      const m = getMonthKey(r.date || r.createdAt);
      if (m === currentMonth) {
        const rootId = getRootAncestorId(r.categoryId);
        if (rootId) {
          catTotals[rootId] = (catTotals[rootId] || 0) + r.amount;
        }
      }
    });
    // Find overspent root categories
    Object.entries(catBudgets).forEach(([key, budget]) => {
      if (budget > 0) {
        const [catId, month] = key.split(':');
        if (month === currentMonth) {
          const spent = catTotals[catId] || 0;
          if (spent > budget) {
            overspentIds.add(catId);
            // Also add all descendant IDs
            DataStore.getDescendantIds(catId).forEach(id => overspentIds.add(id));
          }
        }
      }
    });
    if (overspentIds.size > 0) {
      records = records.filter(r => {
        const rootId = getRootAncestorId(r.categoryId);
        return rootId && overspentIds.has(rootId);
      });
    }
  }
  // Tag filter
  if (f.tags && f.tags.length > 0) {
    records = records.filter(r => r.tags && f.tags.some(t => r.tags.includes(t)));
  }
  // Type filter — the ledger holds both sides of the flow, so "show me only what
  // came in" has to be selectable rather than implied by which tree the category
  // filter happens to be pointing at.
  if (f.kind === 'expense') {
    records = expenseRecords(records);
  } else if (f.kind === 'income') {
    records = incomeRecords(records);
  }
  // Apply sorting
  if (recordsSort && recordsSort.length > 0) {
    records.sort((a, b) => {
      for (const level of recordsSort) {
        let cmp = 0;
        const dir = level.dir === 'asc' ? 1 : -1;
        switch (level.field) {
          case 'date':
            cmp = ((a.date || a.createdAt) || '').localeCompare((b.date || b.createdAt) || '');
            break;
          case 'amount':
            cmp = (a.amount || 0) - (b.amount || 0);
            break;
          case 'note':
            cmp = (a.note || '').localeCompare(b.note || '');
            break;
          case 'category': {
            const ca = DataStore.getCategory(a.categoryId);
            const cb = DataStore.getCategory(b.categoryId);
            cmp = (ca ? ca.name : '').localeCompare(cb ? cb.name : '');
            break;
          }
        }
        if (cmp !== 0) return cmp * dir;
      }
      return 0;
    });
  }
  return records;
}

function toggleOverspentFilter() {
  recordsFilter.overspentOnly = !recordsFilter.overspentOnly;
  window.recordsPage = 0;
  renderRecords();
}

function cycleRecordsKindFilter() {
  const order = ['all', 'expense', 'income'];
  recordsFilter.kind = order[(order.indexOf(recordsFilter.kind || 'all') + 1) % order.length];
  window.recordsPage = 0;
  renderRecords();
}

function applyRecordsFilter() {
  recordsFilter.keyword = document.getElementById('filterKeyword').value;
  recordsFilter.dateStart = document.getElementById('filterDateStart').value;
  recordsFilter.dateEnd = document.getElementById('filterDateEnd').value;
  // Whatever is in the boxes now was confirmed by the user, so it stops being "auto"
  recordsFilter._autoStart = false;
  recordsFilter._autoEnd = false;
  recordsFilter.amountMin = document.getElementById('filterAmountMin').value;
  recordsFilter.amountMax = document.getElementById('filterAmountMax').value;
  window.recordsPage = 0;
  renderRecordsList();
}

// Filtering reads both trees on purpose — this is how you isolate a category, and
  // 工资 is a category just like 餐饮. The type filter above is what narrows by
  // side of the flow. Collapsed + searchable via the shared tree component.
function openCategoryFilterPicker() {
  const allRow = '<div class="cat-tree-all" onclick="selectCategoryFilter(\'\')">' +
    '<span>📁</span><span>' + __('records.filter.allCategories') + '</span></div>';
  openCatTreeModal({
    title: __('records.filter.pickCategory'),
    func: 'selectCategoryFilter',
    arg: '',
    top: allRow,
    sections: [
      { title: __('categoryPicker.daily'), getRoots: () => DataStore.getExpenseRootCategories() },
      { title: __('categoryPicker.income'), getRoots: () => DataStore.getIncomeRootCategories() }
    ]
  });
}

// Superseded by the shared collapsible/searchable tree in 09-category-picker.js
// (openCatTreeModal). Kept as a thin wrapper so the old export stays callable and
// any bookmarked/外部 call site keeps working.
function buildCategoryTreeFilterPicker(cats, depth) {
  return buildCategoryTreePicker(cats, depth || 0, 'filter');
}

function selectCategoryFilter(catId) {
  recordsFilter.categoryId = catId;
  const display = document.getElementById('filterCategoryDisplay');
  if (display) {
    if (catId) {
      const cat = DataStore.getCategory(catId);
      display.textContent = cat ? cat.icon + ' ' + cat.name : __('records.filter.allCategories');
    } else {
      display.textContent = __('records.filter.allCategories');
    }
  }
  closeModal();
  applyRecordsFilter();
}

function clearRecordsFilter() {
  // Emptied in place, never replaced: window.recordsFilter is the SAME object, and
  // the stats page's "view in records" button sets its category and dates through
  // it. A fresh object here left that button writing into a dead copy, so the
  // records page showed everything.
  Object.keys(recordsFilter).forEach(k => { delete recordsFilter[k]; });
  Object.assign(recordsFilter, { keyword: '', categoryId: '', dateStart: '', dateEnd: '', amountMin: '', amountMax: '', overspentOnly: false, tags: [], kind: 'all' });
  renderRecords();
}

function renderRecordsList() {
  const container = document.getElementById('recordsList');
  const countEl = document.getElementById('recordsCount');
  if (!container) return;

  const filtered = getFilteredRecords();
  countEl.textContent = __('records.count', filtered.length);

  const perPage = window.recordsPerPage || parseInt(localStorage.getItem('budgetRecordsPerPage') || '20');
  let page = window.recordsPage || 0;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  if (page >= totalPages) page = Math.max(0, totalPages - 1);
  const start = page * perPage;
  const end = Math.min(start + perPage, filtered.length);
  window.recordsPage = page;
  const pageRecords = filtered.slice(start, end);

  if (!pageRecords.length) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-text">' + __('records.empty.title') + '</div><div class="empty-hint">' + __('records.empty.hint') + '</div></div>';
    return;
  }

  let html = '';
  pageRecords.forEach(r => {
    const isSplit = !!r.splitBillId;
    const isIncome = !isSplit && isIncomeRec(r);
    let dispIcon = '❓';
    let dispName = __('records.unknown');
    let dispColor = '#eee';
    let dispAmount = r.amount;
    let unpaidHtml = '';
    if (isSplit) {
      const bill = SplitEngine.getSplitBillForRecord(r);
      const cat = DataStore.getCategory(r.categoryId);
      dispIcon = cat ? cat.icon : '🧾';
      dispName = cat ? (cat.name + ' · ' + __('split.billLabel')) : __('split.billLabel');
      dispColor = cat ? cat.color : '#F59E0B';
      const selfShare = bill ? (parseFloat(bill.selfShare) || 0) : 0;
      if (selfShare > 0) dispAmount = selfShare;
      const unpaid = bill ? SplitEngine.getSplitBillUnpaid(bill) : 0;
      if (unpaid > 0) unpaidHtml = ' <span style="color:var(--danger);font-weight:600">(+' + formatMoney(unpaid) + ')</span>';
    } else {
      const cat = DataStore.getCategory(r.categoryId);
      dispIcon = cat ? cat.icon : '❓';
      dispName = cat ? cat.name : (compactRecordsView ? __('records.unknown') : __('records.unknownCategory'));
      dispColor = cat ? cat.color : '#eee';
    }
    const dateStr = (r.date || r.createdAt).replace('T', ' ');
    const isSelected = selectedRecordIds.has(r.id);
    const selStyle = isSelected ? 'border-color:var(--primary);background:rgba(99,102,241,0.05)' : '';
    // Money coming IN is a different thing from money going out, and the list is
    // where the user reads that at a glance: green, signed with a plus. Same
    // layout, opposite meaning — no new colour token, just var(--success), which
    // every theme already defines.
    const amountColor = isIncome ? 'var(--success)' : 'var(--primary)';
    const amountText = (isIncome ? '+' : '') + formatMoney(dispAmount);
    if (compactRecordsView) {
      // ===== COMPACT VIEW =====
      html += `
        <div class="card record-card compact" data-id="${r.id}" style="${selStyle}" onclick="${batchMode ? '' : "openRecordOrSplitEditor('" + r.id + "')"}">
          <div class="compact-row">
            ${batchMode ? `<input type="checkbox" class="batch-checkbox" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation();toggleRecordSelection('${r.id}')" style="flex-shrink:0;width:16px;height:16px;cursor:pointer">` : ''}
            <span class="compact-date">${dateStr.slice(0, 10)}</span>
            <span class="compact-cat">${escHtml(dispIcon)} ${escHtml(dispName)}</span>
            <span class="compact-note">${r.note ? '📝 ' + escHtml(r.note) : ''}</span>
            ${r.tags && r.tags.length > 0 ? `<span style="display:inline-flex;flex-wrap:wrap;gap:2px;margin-left:4px">${r.tags.map(t => `<span style="padding:0 4px;background:var(--bg);border-radius:4px;font-size:0.6rem;color:var(--text-muted)">${escHtml(t)}</span>`).join('')}</span>` : ''}
            ${r.excludeFromAvg ? '<span class="text-xs text-muted" style="font-size:0.6rem;margin-left:2px" title="' + __('records.excludeFromAvg') + '">📌</span>' : ''}
            <span class="compact-amount" style="color:${amountColor}">${amountText}${unpaidHtml}</span>
            ${!batchMode ? `<button class="btn btn-ghost btn-sm record-del-btn" style="padding:0 4px;font-size:0.7rem;opacity:0.5;flex-shrink:0;background:none;border:none;cursor:pointer"
              onclick="event.stopPropagation();deleteRecordConfirm('${r.id}')" title="${__('records.delete')}">🗑️</button>` : ''}
          </div>
        </div>
      `;
    } else {
      // ===== NORMAL (CARD) VIEW =====
      html += `
      <div class="card record-card" style="cursor:${batchMode ? 'default' : 'pointer'};position:relative;overflow:hidden;${selStyle}" data-id="${r.id}" onclick="${batchMode ? "toggleRecordSelection('" + r.id + "')" : "openRecordOrSplitEditor('" + r.id + "')"}">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-12">
            ${batchMode ? `<input type="checkbox" class="batch-checkbox" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation();toggleRecordSelection('${r.id}')" style="width:18px;height:18px;cursor:pointer;flex-shrink:0">` : ''}
            <div style="width:40px;height:40px;border-radius:50%;background:${dispColor + '20'};display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0">
              ${escHtml(dispIcon)}
            </div>
            <div>
              <div class="font-semibold">${escHtml(dispName)}${isIncome ? ' <span class="badge badge-success" style="font-size:0.6rem">' + __('records.incomeBadge') + '</span>' : ''}</div>
              <div class="text-sm text-muted">${dateStr.slice(0, 16)}</div>
              ${r.note ? '<div class="text-sm text-secondary">' + escHtml(r.note) + '</div>' : ''}
              ${r.tags && r.tags.length > 0 ? `<div style="display:flex;flex-wrap:wrap;gap:2px;margin-top:2px">${r.tags.map(t => `<span style="padding:0 4px;background:var(--bg);border-radius:4px;font-size:0.65rem;color:var(--text-muted)">${escHtml(t)}</span>`).join('')}</div>` : ''}
              ${r.excludeFromAvg ? '<span class="text-xs text-muted" style="font-size:0.6rem;margin-left:4px" title="' + __('records.excludeFromAvg') + '">📌</span>' : ''}
            </div>
          </div>
          <div class="text-right">
            <div class="font-bold text-lg" style="color:${amountColor}">${amountText}${unpaidHtml}</div>
          </div>
        </div>
        ${!batchMode ? `
        <!-- Swipe delete hint -->
        <div class="record-delete-btn" style="position:absolute;right:-80px;top:0;bottom:0;width:80px;background:var(--danger);color:white;display:flex;align-items:center;justify-content:center;font-weight:600;transition:right 0.25s ease;border-radius:0 var(--radius) var(--radius) 0">
          ${__('records.delete')}
        </div>
        <!-- Desktop delete button (always visible on hover) -->
        <button class="btn btn-ghost btn-sm record-del-btn" 
          style="position:absolute;top:4px;right:4px;padding:2px 6px;font-size:0.75rem;opacity:0;transition:opacity 0.2s"
          onclick="event.stopPropagation();deleteRecordConfirm('${r.id}')" title="${__('records.delete')}">🗑️</button>
        ` : ''}
      </div>
    `;
    }
  });

  // Pagination controls
  if (totalPages > 1) {
    const p = page;
    const btnStyle = 'padding:4px 10px;font-size:0.78rem;border:1px solid var(--border);border-radius:4px;background:var(--card-bg);color:var(--text);cursor:pointer';
    const btnActive = 'padding:4px 10px;font-size:0.78rem;border:1px solid var(--primary);border-radius:4px;background:var(--primary);color:#fff;cursor:pointer';
    const btnDisabled = 'padding:4px 10px;font-size:0.78rem;border:1px solid var(--border);border-radius:4px;background:var(--card-bg);color:var(--text-muted);cursor:default;opacity:0.4';
    
    html += '<div style="display:flex;align-items:center;gap:6px;justify-content:center;padding:16px 0 8px;flex-wrap:wrap">';
    
    // First page
    html += `<button style="${p === 0 ? btnDisabled : btnStyle}" onclick="recordsPage=0;renderRecordsList()" ${p === 0 ? 'disabled' : ''}>«</button>`;
    // Prev page
    html += `<button style="${p === 0 ? btnDisabled : btnStyle}" onclick="recordsPage=${p-1};renderRecordsList()" ${p === 0 ? 'disabled' : ''}>‹</button>`;
    
    // Page numbers - show at most 7 around current page
    const pageWindowStart = Math.max(0, p - 3);
    const pageWindowEnd = Math.min(totalPages - 1, p + 3);
    for (let i = pageWindowStart; i <= pageWindowEnd; i++) {
      html += `<button style="${i === p ? btnActive : btnStyle}" onclick="recordsPage=${i};renderRecordsList()">${i+1}</button>`;
    }
    
    // Next page
    html += `<button style="${p >= totalPages - 1 ? btnDisabled : btnStyle}" onclick="recordsPage=${p+1};renderRecordsList()" ${p >= totalPages - 1 ? 'disabled' : ''}>›</button>`;
    // Last page
    html += `<button style="${p >= totalPages - 1 ? btnDisabled : btnStyle}" onclick="recordsPage=${totalPages-1};renderRecordsList()" ${p >= totalPages - 1 ? 'disabled' : ''}>»</button>`;
    
    html += `<span class="text-xs text-muted" style="margin-left:4px">${__('records.pagination.pageInfo', p+1, totalPages, filtered.length)}</span>`;
    html += '</div>';
  }

  container.innerHTML = html;

  // Attach per-card events (normal view only for swipe; compact handles its own).
  // Clicking a card is NOT bound here: each card already carries an inline onclick
  // that either toggles its selection (batch mode) or opens the editor. A second,
  // unconditional listener opened the editor on top of the selection.
  container.querySelectorAll('.record-card').forEach(card => {
    const isCompact = card.classList.contains('compact');

    if (!isCompact) {
      // Normal view: mouse hover for delete button
      card.addEventListener('mouseenter', () => {
        const btn = card.querySelector('.record-del-btn');
        if (btn) btn.style.opacity = '0.6';
      });
      card.addEventListener('mouseleave', () => {
        const btn = card.querySelector('.record-del-btn');
        if (btn) btn.style.opacity = '0';
      });

      // Swipe to delete (normal view, not in batch mode — batch mode draws no delete strip)
      if (batchMode) return;
      let startX = 0, startY = 0, currentX = 0, currentY = 0, isDragging = false;
      // Start and current are the same point until the finger actually moves, so a
      // plain tap is a swipe of 0 — not "a swipe of startX pixels".
      const swipeLeft = () => startX - currentX;
      // Mostly sideways only: scrolling the page with a slight leftward drift is not a delete swipe
      const isSideways = () => swipeLeft() > Math.abs(startY - currentY);
      card.addEventListener('touchstart', (e) => {
        startX = currentX = e.touches[0].clientX;
        startY = currentY = e.touches[0].clientY;
        isDragging = true;
      });
      card.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        currentX = e.touches[0].clientX;
        currentY = e.touches[0].clientY;
        const diff = swipeLeft();
        const deleteBtn = card.querySelector('.record-delete-btn');
        if (diff > 0 && isSideways() && deleteBtn) {
          deleteBtn.style.right = (-80 + Math.min(diff, 80)) + 'px';
          card.style.transform = `translateX(${-Math.min(diff, 80)}px)`;
        }
      });
      card.addEventListener('touchend', () => {
        isDragging = false;
        const deleteBtn = card.querySelector('.record-delete-btn');
        if (!deleteBtn) return;
        if (swipeLeft() > 40 && isSideways()) {
          deleteBtn.style.right = '0';
          card.style.transform = 'translateX(-80px)';
          deleteBtn.onclick = (e) => {
            e.stopPropagation();
            deleteRecordConfirm(card.dataset.id);
          };
        } else {
          deleteBtn.style.right = '-80px';
          card.style.transform = '';
        }
      });
    }
  });

  // Remove any leftover sentinel
  const oldSentinel = document.getElementById('recordsSentinel');
  if (oldSentinel) oldSentinel.remove();
}

/* ===== BATCH OPERATIONS ===== */
function toggleBatchMode() {
  batchMode = !batchMode;
  if (!batchMode) {
    selectedRecordIds.clear();
  }
  renderRecords();
}

function toggleRecordSelection(id) {
  if (selectedRecordIds.has(id)) {
    selectedRecordIds.delete(id);
  } else {
    selectedRecordIds.add(id);
  }
  renderRecordsList();
  updateBatchCount();
}

function updateBatchCount() {
  const countEl = document.getElementById('batchCount');
  if (countEl) {
    countEl.textContent = __('records.batch.selected', selectedRecordIds.size);
  }
  const toolbar = document.getElementById('batchToolbar');
  if (toolbar) {
    const count = selectedRecordIds.size;
    // Keep toolbar visible in batch mode even if nothing selected
  }
}

function batchCancel() {
  selectedRecordIds.clear();
  batchMode = false;
  renderRecords();
}

function batchDelete() {
  const count = selectedRecordIds.size;
  if (count === 0) {
    showToast(__('records.batch.selectFirst'), 'warning');
    return;
  }
    showModal(`
    <div class="modal-title">${__('records.batch.confirmTitle')}</div>
    <p style="color:var(--text-secondary);margin-bottom:16px">${__('records.batch.confirmText', count)}</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="closeModal()">${__('records.cancel')}</button>
      <button class="btn btn-danger" onclick="confirmBatchDelete()">${__('records.batch.confirmDeleteBtn', count)}</button>
    </div>
  `);
}

function confirmBatchDelete() {
  const ids = [...selectedRecordIds];
  ids.forEach(id => {
    DataStore.softDeleteRecord(id);
  });
  selectedRecordIds.clear();
  batchMode = false;
  closeModal();
  showToast(__('records.batch.deleted', ids.length));
  refreshCurrentPage();
}

function batchChangeCategory() {
  const count = selectedRecordIds.size;
  if (count === 0) {
    showToast(__('records.batch.selectFirstMod'), 'warning');
    return;
  }
  // The two category trees are disjoint, so a batch move can only ever produce a
  // legal result for records that all live in the same one. Offering both trees
  // for a mixed selection would let a single click flip a 餐饮 expense into
  // income (DataStore.updateRecord re-derives the type from the new category), so
  // mixed selections are refused instead of silently reshaped.
  const selectedRecs = [...selectedRecordIds]
    .map(id => DataStore.getRecord(id))
    .filter(r => r && !r.splitBillId);
  const kinds = new Set(selectedRecs.map(r => (isIncomeRec(r) ? 'income' : 'expense')));
  if (kinds.size > 1) {
    showToast(__('records.batch.mixedKinds'), 'warning');
    return;
  }
  const kind = kinds.has('income') ? 'income' : 'expense';
  openCatTreeModal({
    title: __('records.batch.changeTitle'),
    func: 'confirmBatchChangeCategory',
    sections: [{
      title: kind === 'income' ? __('categoryPicker.income') : __('categoryPicker.daily'),
      getRoots: () => (kind === 'income' ? DataStore.getIncomeRootCategories() : DataStore.getExpenseRootCategories())
    }],
    top: '<p class="text-sm text-secondary mb-8">' + __('records.batch.changeText', count) + '</p>'
  });
}

// Superseded by the shared tree component; kept so the export stays callable.
function buildBatchCategoryTree(cats, depth) {
  return buildCategoryTreePicker(cats, depth || 0, 'batch');
}

function confirmBatchChangeCategory(catId) {
  const cat = DataStore.getCategory(catId);
  if (!cat) return;
  const ids = [...selectedRecordIds];
  ids.forEach(id => {
    const rec = DataStore.getRecord(id);
    if (!rec) return;
    if (rec.splitBillId) {
      // Split records carry the bill's real category — sync the bill instead
      // (setBillCategory keeps the linked records in sync too)
      const bill = SplitEngine.getSplitBillForRecord(rec);
      if (bill) { SplitEngine.setBillCategory(bill.id, catId); return; }
    }
    DataStore.updateRecord(id, { categoryId: catId });
  });
  selectedRecordIds.clear();
  batchMode = false;
  closeModal();
  showToast(__('records.batch.changed', ids.length, cat.icon, cat.name));
  refreshCurrentPage();
}

function deleteRecordConfirm(id) {
  const record = DataStore.getRecord(id);
  if (!record) return;
  const cat = DataStore.getCategory(record.categoryId);
  showModal(`
    <div class="modal-title">${__('records.deleteConfirm.title')}</div>
    <p style="color:var(--text-secondary);margin-bottom:16px">${__('records.deleteConfirm.text')}</p>
    <div style="border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
        <span>${cat ? escHtml(cat.icon) : '❓'}</span>
        <span>${cat ? escHtml(cat.name) : __('records.unknownCategory')}</span>
        <span style="margin-left:auto;font-weight:700">${formatMoney(record.amount)}</span>
      </div>
      ${record.note ? '<div style="font-size:0.85rem;color:var(--text-muted)">' + escHtml(record.note) + '</div>' : ''}
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-ghost" onclick="closeModal()">${__('records.cancel')}</button>
      <button class="btn btn-outline" onclick="confirmDeleteRecord('${id}')">${__('records.deleteConfirm.softDelete')}</button>
      <button class="btn btn-danger" onclick="confirmHardDeleteRecord('${id}')">${__('records.deleteConfirm.hardDelete')}</button>
    </div>
  `);
}

function confirmDeleteRecord(id) {
  logEvent('confirmDeleteRecord', 'id=' + id);
  const record = DataStore.softDeleteRecord(id);
  closeModal();
  if (record) {
    // Show undo toast
    const container = document.getElementById('toastContainer');
    // Only the newest delete can be undone (the store has a single slot, and the
    // previous one was just made permanent). An older toast's button would now
    // bring back the WRONG record, so take the buttons off the older toasts.
    Array.from(container.querySelectorAll('.toast')).forEach(old => {
      if (old._pendingId && old._pendingId !== id) {
        const stale = old.querySelector('button');
        if (stale) stale.remove();
      }
    });
    const toast = document.createElement('div');
    toast.className = 'toast warning';
    toast.innerHTML = `<span>🗑️</span>${__('records.undoDeleted')}<button class="btn btn-sm btn-primary" style="padding:2px 10px;font-size:0.8rem" onclick="undoDelete(this, ${jsArg(id)})">${__('records.undoBtn')}</button>`;
    container.appendChild(toast);
    toast._pendingId = id;
    // Auto-dismiss after 5s
    toast._autoTimeout = setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }
    }, 5000);
  }
  refreshCurrentPage();
}

function confirmHardDeleteRecord(id) {
  logEvent('confirmHardDeleteRecord', 'id=' + id);
  closeModal();
  const success = DataStore.forceDeleteRecord(id);
  if (success) {
    showToast(__('records.hardDeleted'), 'success');
  } else {
    showToast(__('records.deleteFail'), 'error');
  }
  refreshCurrentPage();
}

function undoDelete(btn, id) {
  const toast = btn.closest('.toast');
  if (!toast) return;
  // `id` says which delete this button belongs to; the store refuses a stale one
  const success = DataStore.undoDelete(id);
  if (success) {
    toast.innerHTML = `<span>✅</span>${__('records.undoSuccess')}`;
    toast.classList.add('success');
    toast.classList.remove('warning');
    clearTimeout(toast._autoTimeout);
    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }
    }, 2000);
    refreshCurrentPage();
  } else {
    toast.innerHTML = `<span>❌</span>${__('records.undoFail')}`;
    toast.classList.add('error');
    toast.classList.remove('warning');
  }
}

 function openRecordOrSplitEditor(id) {
  const rec = DataStore.getRecord(id);
  if (rec && rec.splitBillId) {
    const bill = SplitEngine.getSplitBillForRecord(rec);
    if (bill) {
      if (typeof openSplitBillEditor === 'function') {
        openSplitBillEditor(bill.id, true);
        return;
      }
      if (window.openSplitBillEditor) {
        window.openSplitBillEditor(bill.id, true);
        return;
      }
    }
  }
  openEditRecord(id);
}

function openEditRecord(id) {
  const record = DataStore.getRecord(id);
  if (!record) return;
  const isSplit = !!record.splitBillId;
  const bill = isSplit ? SplitEngine.getSplitBillForRecord(record) : null;
  window._editingSplitBillId = bill ? bill.id : null;
  const cat = DataStore.getCategory(record.categoryId);
  const editCat = isSplit && bill ? DataStore.getCategory(bill.categoryId) : cat;
  const catLabel = isSplit
    ? (editCat ? editCat.icon + ' ' + editCat.name + ' · ' + __('split.billLabel') : __('split.billLabel'))
    : (cat ? cat.icon + ' ' + cat.name : __('records.edit.select'));
  const catPicker = isSplit
    ? (bill ? "openCategoryPicker('split-edit')" : '')
    : "openCategoryPicker('edit')";
  selectedCategoryId = record.categoryId;
  const recKind = isSplit ? 'expense' : (isIncomeRec(record) ? 'income' : 'expense');
  window._editRecordType = recKind;
  const isIncome = recKind === 'income';

  showModal(`
    <div class="modal-title">${__('records.edit.title')}</div>
    <form id="editForm" onsubmit="submitEditRecord(event, '${id}')">
      ${isSplit ? '' : `
      <div class="input-group">
        <label class="input-label">${__('addRecord.typeLabel')}</label>
        <div style="display:flex;gap:8px" role="group">
          <button type="button" id="editTypeExpense" class="btn btn-sm" style="flex:1" onclick="setEditRecordType('expense')">💸 ${__('addRecord.typeExpense')}</button>
          <button type="button" id="editTypeIncome" class="btn btn-sm" style="flex:1" onclick="setEditRecordType('income')">💰 ${__('addRecord.typeIncome')}</button>
        </div>
      </div>`}
      <div class="input-group">
        <label class="input-label">${__('records.edit.amount')}</label>
        <div style="position:relative">
          <span id="editAmountPrefix" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);font-weight:700;color:${isIncome ? 'var(--success)' : 'var(--primary)'}">RM</span>
          <input type="text" inputmode="numeric" data-money id="editAmount" class="input-field" value="${escHtml(String(record.amount))}" style="padding-left:44px;font-size:1.2rem;font-weight:700" autocomplete="off">
        </div>
      </div>
      <div class="input-group">
        <label class="input-label">${__('records.edit.category')}</label>
        <button type="button" class="input-field" style="text-align:left;cursor:${catPicker ? 'pointer' : 'default'}" onclick="${catPicker}">
          <span id="editCategoryDisplay">${escHtml(catLabel)}</span>
        </button>
      </div>
      <div class="input-group">
        <label class="input-label">${__('records.edit.dateTime')}</label>
        <input type="datetime-local" id="editDateTime" class="input-field" value="${escHtml((record.date || record.createdAt).slice(0, 16))}">
      </div>
      <div class="input-group">
        <label class="input-label">${__('records.edit.note')}</label>
        <input type="text" id="editNote" class="input-field" value="${escHtml(record.note || '')}">
      </div>
      <!-- Tags -->
      <div class="input-group" style="margin-bottom:12px">
        <label class="input-label">${__('records.edit.tags')}</label>
        <div id="editTagsDisplay" style="display:flex;flex-wrap:wrap;gap:4px;min-height:28px;padding:4px 0">
          ${record.tags && record.tags.length > 0
            ? record.tags.map(t => `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:var(--primary);color:white;border-radius:12px;font-size:0.75rem">${escHtml(t)}<span style="cursor:pointer;opacity:0.7" onclick="removeEditTag(${jsArg(t)})">✕</span></span>`).join('')
            : '<span class="text-xs text-muted">' + __('records.edit.noTags') + '</span>'}
        </div>
        <button type="button" class="btn btn-sm btn-outline" onclick="openEditTagPicker()">${__('records.edit.addTag')}</button>
        <input type="hidden" id="editTagsInput" value="${escHtml(JSON.stringify(record.tags || []))}">
      </div>
      ${isSplit ? '' : `
      <div class="input-group" id="editExcludeAvgRow">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:4px 0">
          <input type="checkbox" id="editExcludeAvg" ${record.excludeFromAvg ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer">
          <span class="text-sm text-secondary">${__('records.edit.excludeAvg')}</span>
        </label>
      </div>`}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">${__('records.cancel')}</button>
        <button type="button" class="btn btn-danger" onclick="closeModal();deleteRecordConfirm('${id}')">${__('records.edit.delete')}</button>
        <button type="submit" class="btn btn-primary">${__('records.edit.save')}</button>
      </div>
    </form>
  `);

  // Amount input formatting
  const editAmountInput = document.getElementById('editAmount');
  if (editAmountInput) {
    editAmountInput.addEventListener('input', function() {
      let val = this.value.replace(/[^0-9.]/g, '');
      const parts = val.split('.');
      if (parts.length > 2) val = parts[0] + '.' + parts.slice(1).join('');
      if (parts[1] && parts[1].length > 2) val = parts[0] + '.' + parts[1].slice(0, 2);
      this.value = val;
    });
  }
  if (!isSplit) setEditRecordType(recKind, true);
}

// Flip an existing record between expense and income. The category is cleared for
// the same reason as on the add form: the two trees are disjoint. `initial` skips
// the reset so reopening the editor does not wipe the category it just rendered.
function setEditRecordType(type, initial) {
  const kind = type === 'income' ? 'income' : 'expense';
  window._editRecordType = kind;
  const btnExpense = document.getElementById('editTypeExpense');
  const btnIncome = document.getElementById('editTypeIncome');
  const expenseActive = kind === 'expense';
  if (btnExpense) btnExpense.className = 'btn btn-sm' + (expenseActive ? ' btn-primary' : ' btn-outline');
  if (btnIncome) btnIncome.className = 'btn btn-sm' + (!expenseActive ? ' btn-primary' : ' btn-outline');
  const avgRow = document.getElementById('editExcludeAvgRow');
  if (avgRow) avgRow.style.display = expenseActive ? '' : 'none';
  const prefix = document.getElementById('editAmountPrefix');
  if (prefix) prefix.style.color = expenseActive ? 'var(--primary)' : 'var(--success)';
  if (initial) {
    if (window.MotionEngine) MotionEngine.syncSegmented(document.getElementById('modalContent'));
    return;
  }
  selectedCategoryId = null;
  window.selectedCategoryId = null;
  const disp = document.getElementById('editCategoryDisplay');
  if (disp) {
    disp.textContent = __('records.edit.select');
    disp.style.color = 'var(--text-muted)';
  }
  if (window.MotionEngine) MotionEngine.syncSegmented(document.getElementById('modalContent'));
}

function submitEditRecord(e, id) {
  e.preventDefault();
  const record = DataStore.getRecord(id);
  const isSplit = !!(record && record.splitBillId);
  const amount = parseFloat(document.getElementById('editAmount').value);
  const recKind = isSplit ? 'expense' : (window._editRecordType === 'income' ? 'income' : 'expense');
  if (!amount || amount <= 0) { showToast(__('records.edit.invalidAmount'), 'error'); return; }
  if (!isSplit && !selectedCategoryId) {
    showToast(recKind === 'income' ? __('records.edit.selectIncomeCategory') : __('records.edit.selectCategory'), 'error');
    return;
  }
  if (isSplit && window._editingSplitBillId) {
    SplitEngine.applyRecordEditToBill(window._editingSplitBillId, {
      amount,
      date: document.getElementById('editDateTime').value,
      note: document.getElementById('editNote').value.trim(),
      tags: (() => {
        try { return JSON.parse(document.getElementById('editTagsInput').value); }
        catch(e) { return []; }
      })()
    });
  }
  DataStore.updateRecord(id, {
    amount,
    categoryId: isSplit ? record.categoryId : selectedCategoryId,
    type: recKind,
    date: document.getElementById('editDateTime').value,
    note: document.getElementById('editNote').value.trim(),
    excludeFromAvg: (isSplit || recKind === 'income') ? false : document.getElementById('editExcludeAvg').checked,
    tags: (() => {
      try { return JSON.parse(document.getElementById('editTagsInput').value); }
      catch(e) { return []; }
    })(),
    updatedAt: new Date().toISOString()
  });
  selectedCategoryId = null;
  window._editingSplitBillId = null;
  window._editRecordType = 'expense';
  closeModal();
  showToast(__('records.edit.saved'));
  refreshCurrentPage();
}

function refreshPageData() {
  // Force-reload ALL data from localStorage, clearing any stale in-memory state
  const success = DataStore.reload();
  // The pending soft-delete is deliberately NOT finalised here. Refreshing is a
  // "show me the truth" action, not a "commit my deletion" one — terminating the
  // buffer meant clicking refresh inside the 5-second undo window destroyed the
  // record with no way back. The 5s timer keeps running and still finalises on
  // its own, so nothing gets stuck; repairData() remains the place that sweeps
  // a genuinely stuck buffer (see 142ea5c).
  if (success) {
    showToast(__('records.refresh.success'), 'success');
  } else {
    showToast(__('records.refresh.fail'), 'error');
  }
  // Re-render ALL pages to ensure every view reflects current data
  if (typeof renderOverview === 'function') renderOverview();
  if (typeof renderAddPage === 'function') renderAddPage();
  if (typeof renderCategories === 'function') renderCategories();
  if (typeof renderStats === 'function') renderStats();
  if (typeof renderReport === 'function') renderReport();
  if (typeof renderSettings === 'function') renderSettings();
  if (typeof renderWhatIf === 'function') renderWhatIf();
  // Finally re-render the records page (current context)
  renderRecords();
}

/* ===== SORT FUNCTIONS ===== */
function renderSortControls() {
  const container = document.getElementById('sortControls');
  if (!container) return;
  const fieldLabels = { date: __('records.sort.fieldDate'), amount: __('records.sort.fieldAmount'), note: __('records.sort.fieldNote'), category: __('records.sort.fieldCategory') };
  let html = '';
  recordsSort.forEach((level, idx) => {
    const arrow = level.dir === 'asc' ? '↑' : '↓';
    html += `
      <div class="sort-level" style="display:inline-flex;align-items:center;gap:4px;margin:2px 4px;padding:2px 6px;border:1px solid var(--border);border-radius:4px;background:var(--card-bg);">
        <select onchange="updateSortField(${idx}, this.value)" style="padding:2px 4px;font-size:0.75rem;border:1px solid var(--border);border-radius:3px;background:var(--card-bg);color:var(--text);">
          ${['date','amount','note','category'].map(f => `<option value="${f}" ${level.field === f ? 'selected' : ''}>${fieldLabels[f]}</option>`).join('')}
        </select>
        <button class="btn btn-ghost btn-sm" style="padding:0 4px;font-size:0.8rem;border:none;cursor:pointer;background:none" onclick="toggleSortDir(${idx})" title="${__('records.sort.toggleDir')}">${arrow}</button>
        ${recordsSort.length > 1 ? `<button class="btn btn-ghost btn-sm" style="padding:0 4px;font-size:0.8rem;border:none;cursor:pointer;background:none;color:var(--danger)" onclick="removeSortLevel(${idx})" title="${__('records.sort.remove')}">×</button>` : ''}
      </div>
    `;
  });
  container.innerHTML = html;
}

function addSortLevel() {
  recordsSort.push({ field: 'date', dir: 'desc' });
  applySort();
}

function removeSortLevel(idx) {
  recordsSort.splice(idx, 1);
  if (recordsSort.length === 0) {
    recordsSort.push({ field: 'date', dir: 'desc' });
  }
  applySort();
}

function updateSortField(idx, field) {
  recordsSort[idx].field = field;
  applySort();
}

function toggleSortDir(idx) {
  recordsSort[idx].dir = recordsSort[idx].dir === 'asc' ? 'desc' : 'asc';
  applySort();
}

function clearSort() {
  recordsSort = [{ field: 'date', dir: 'desc' }];
  applySort();
}

function applySort() {
  localStorage.setItem('budgetRecordsSort', JSON.stringify(recordsSort));
  window.recordsPage = 0;
  renderRecordsList();
  renderSortControls();
}

function openEditTagPicker() {
  const input = document.getElementById('editTagsInput');
  if (!input) return;
  const current = (() => { try { return JSON.parse(input.value); } catch(e) { return []; } })();
  openTagPicker(current, function(selected) {
    input.value = JSON.stringify(selected);
    renderEditTagsDisplay();
  });
}

function renderEditTagsDisplay() {
  const container = document.getElementById('editTagsDisplay');
  const input = document.getElementById('editTagsInput');
  if (!container || !input) return;
  const tags = (() => { try { return JSON.parse(input.value); } catch(e) { return []; } })();
  if (tags.length === 0) {
    container.innerHTML = '<span class="text-xs text-muted">' + __('records.edit.noTags') + '</span>';
  } else {
    container.innerHTML = tags.map(t =>
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:var(--primary);color:white;border-radius:12px;font-size:0.75rem">${escHtml(t)}<span style="cursor:pointer;opacity:0.7" onclick="removeEditTag(${jsArg(t)})">✕</span></span>`
    ).join('');
  }
}

function removeEditTag(tag) {
  const input = document.getElementById('editTagsInput');
  if (!input) return;
  const tags = (() => { try { return JSON.parse(input.value); } catch(e) { return []; } })();
  input.value = JSON.stringify(tags.filter(t => t !== tag));
  renderEditTagsDisplay();
}

  // === EXPORTS ===
  window.refreshPageData = refreshPageData;
  window.recordsFilter = recordsFilter;
  window.recordsPage = recordsPage;
  window.compactRecordsView = compactRecordsView;
  window.recordsPerPage = recordsPerPage;
  window.batchMode = batchMode;
  window.selectedRecordIds = selectedRecordIds;
  window.renderRecords = renderRecords;
  window.toggleRecordsView = toggleRecordsView;
  window.getFilteredRecords = getFilteredRecords;
  window.toggleOverspentFilter = toggleOverspentFilter;
  window.cycleRecordsKindFilter = cycleRecordsKindFilter;
  window.applyRecordsFilter = applyRecordsFilter;
  window.openCategoryFilterPicker = openCategoryFilterPicker;
  window.buildCategoryTreeFilterPicker = buildCategoryTreeFilterPicker;
  window.selectCategoryFilter = selectCategoryFilter;
  window.clearRecordsFilter = clearRecordsFilter;
  window.renderRecordsList = renderRecordsList;
  window.toggleBatchMode = toggleBatchMode;
  window.toggleRecordSelection = toggleRecordSelection;
  window.updateBatchCount = updateBatchCount;
  window.batchCancel = batchCancel;
  window.batchDelete = batchDelete;
  window.confirmBatchDelete = confirmBatchDelete;
  window.batchChangeCategory = batchChangeCategory;
  window.confirmBatchChangeCategory = confirmBatchChangeCategory;
  window.buildBatchCategoryTree = buildBatchCategoryTree;
  window.confirmBatchChangeCategory = confirmBatchChangeCategory;
  window.deleteRecordConfirm = deleteRecordConfirm;
  window.confirmDeleteRecord = confirmDeleteRecord;
  window.confirmHardDeleteRecord = confirmHardDeleteRecord;
  window.undoDelete = undoDelete;
  window.openEditRecord = openEditRecord;
  window.setEditRecordType = setEditRecordType;
  window.openRecordOrSplitEditor = openRecordOrSplitEditor;
  window.submitEditRecord = submitEditRecord;
  window.recordsSort = recordsSort;
  window.renderSortControls = renderSortControls;
  window.addSortLevel = addSortLevel;
  window.removeSortLevel = removeSortLevel;
  window.updateSortField = updateSortField;
  window.toggleSortDir = toggleSortDir;
  window.clearSort = clearSort;
  window.applySort = applySort;
  // Tag filter helpers
  window.openTagPickerForRecords = openTagPickerForRecords;
  window.removeRecordsTagFilter = removeRecordsTagFilter;
  window.setRecordsTagFilter = setRecordsTagFilter;
  window.openEditTagPicker = openEditTagPicker;
  window.renderEditTagsDisplay = renderEditTagsDisplay;
  window.removeEditTag = removeEditTag;

function openTagPickerForRecords() {
  const current = recordsFilter.tags || [];
  openTagPicker(current, function(selected) {
    recordsFilter.tags = selected;
    window.recordsPage = 0;
    renderRecordsList();
  });
}

function removeRecordsTagFilter(tag) {
  recordsFilter.tags = (recordsFilter.tags || []).filter(t => t !== tag);
  window.recordsPage = 0;
  renderRecordsList();
}

function setRecordsTagFilter(tag) {
  recordsFilter.tags = [tag];
  recordsFilter.keyword = '';
  recordsPage = 0;
  // Re-render records list
  if (typeof renderRecordsList === 'function') renderRecordsList();
  // Update filter UI if on records page
  var display = document.getElementById('recordsTagFilterDisplay');
  if (display) {
    display.innerHTML = '<span style="display:inline-flex;align-items:center;gap:4px;padding:1px 6px;background:var(--primary);color:white;border-radius:10px;font-size:0.7rem">' + escHtml(tag) + '</span>';
  }
}

  // === I18N ENTRIES ===
  addI18nEntries({
    'records.filter.title': { zh: '搜索筛选', en: 'Search & Filter' },
    'records.filter.searchPlaceholder': { zh: '🔍 搜索备注...', en: '🔍 Search notes...' },
    'records.filter.tags': { zh: '标签', en: 'Tags' },
    'records.filter.all': { zh: '全部', en: 'All' },
    'records.filter.filterTags': { zh: '🏷️ 筛选标签', en: '🏷️ Filter by tag' },
    'records.filter.category': { zh: '分类', en: 'Category' },
    'records.filter.allCategories': { zh: '全部分类', en: 'All categories' },
    'records.filter.startDate': { zh: '开始日期', en: 'Start date' },
    'records.filter.endDate': { zh: '结束日期', en: 'End date' },
    'records.filter.amountMin': { zh: '最低金额', en: 'Min amount' },
    'records.filter.amountMax': { zh: '最高金额', en: 'Max amount' },
    'records.filter.clear': { zh: '清除筛选', en: 'Clear filters' },
    'records.filter.overspentTitle': { zh: '只显示超支分类的记录', en: 'Show only overspent category records' },
    'records.filter.overspentActive': { zh: '⚠️ 超支分类 (已选)', en: '⚠️ Overspent (active)' },
    'records.filter.overspent': { zh: '⚠️ 超支分类', en: '⚠️ Overspent' },
    'records.batch.exitTitle': { zh: '退出批量选择', en: 'Exit batch mode' },
    'records.batch.enterTitle': { zh: '进入批量选择', en: 'Enter batch mode' },
    'records.batch.done': { zh: '✅ 完成选择', en: '✅ Done' },
    'records.batch.select': { zh: '☑️ 选择', en: '☑️ Select' },
    'records.batch.selected': { zh: '已选 {0} 条', en: 'Selected {0} items' },
    'records.batch.delete': { zh: '🗑️ 批量删除', en: '🗑️ Batch delete' },
    'records.batch.changeCategory': { zh: '📂 批量修改分类', en: '📂 Change category' },
    'records.batch.selectFirst': { zh: '请先选择要删除的记录', en: 'Please select records to delete first' },
    'records.batch.confirmTitle': { zh: '确认批量删除', en: 'Confirm batch delete' },
    'records.batch.confirmText': { zh: '确定要删除选中的 <strong>{0}</strong> 条记录吗？此操作不可撤销。', en: 'Are you sure you want to delete <strong>{0}</strong> records? This action cannot be undone.' },
    'records.batch.confirmDeleteBtn': { zh: '删除 {0} 条', en: 'Delete {0} items' },
    'records.batch.deleted': { zh: '🗑️ 已删除 {0} 条记录', en: '🗑️ Deleted {0} records' },
    'records.batch.selectFirstMod': { zh: '请先选择要修改的记录', en: 'Please select records to modify first' },
    'records.batch.mixedKinds': { zh: '所选记录混合了支出与收入，请分开批量修改分类', en: 'Selection mixes expenses and income — change their categories separately' },
    'records.batch.changeTitle': { zh: '批量修改分类', en: 'Batch change category' },
    'records.batch.changeText': { zh: '将选中的 <strong>{0}</strong> 条记录分类修改为：', en: 'Change category for <strong>{0}</strong> selected records to:' },
    'records.batch.changed': { zh: '✅ 已将 {0} 条记录分类改为 {1} {2}', en: '✅ Changed {0} records to {1} {2}' },
    'records.cancel': { zh: '取消', en: 'Cancel' },
    'records.filter.pickCategory': { zh: '选择分类筛选', en: 'Select category filter' },
    'records.filter.includesSubcategories': { zh: '(含子分类)', en: '(includes subcategories)' },
    'records.count': { zh: '{0} 条记录', en: '{0} records' },
    'records.empty.title': { zh: '暂无记录', en: 'No records yet' },
    'records.empty.hint': { zh: '点击"记账"开始记录你的第一笔支出', en: 'Tap "Add" to record your first expense' },
    'records.unknown': { zh: '❓未知', en: '❓Unknown' },
    'records.unknownCategory': { zh: '未知分类', en: 'Unknown category' },
    'records.delete': { zh: '删除', en: 'Delete' },
    'records.exportExcel': { zh: '📥 导出 Excel', en: '📥 Export Excel' },
    'records.refreshData': { zh: '🔄 刷新数据', en: '🔄 Refresh data' },
    'records.refreshDataTitle': { zh: '从 localStorage 重新读取数据并刷新页面', en: 'Reload data from localStorage and refresh page' },
    'records.view.cardTitle': { zh: '切换为卡片视图', en: 'Switch to card view' },
    'records.view.compactTitle': { zh: '切换为紧凑视图', en: 'Switch to compact view' },
    'records.view.card': { zh: '📋 卡片视图', en: '📋 Card view' },
    'records.view.compact': { zh: '📄 紧凑视图', en: '📄 Compact view' },
    'records.pagination.perPage': { zh: '每页', en: 'Per page' },
    'records.pagination.items': { zh: '条', en: ' items' },
    'records.pagination.pageInfo': { zh: '{0}/{1} 页 ({2} 条)', en: '{0}/{1} pages ({2} items)' },
    'records.sort.title': { zh: '🔀 排序：', en: '🔀 Sort:' },
    'records.sort.add': { zh: '＋ 添加排序', en: '＋ Add sort' },
    'records.sort.clear': { zh: '清除排序', en: 'Clear sort' },
    'records.sort.fieldDate': { zh: '日期', en: 'Date' },
    'records.sort.fieldAmount': { zh: '金额', en: 'Amount' },
    'records.sort.fieldNote': { zh: '备注', en: 'Note' },
    'records.sort.fieldCategory': { zh: '分类', en: 'Category' },
    'records.sort.toggleDir': { zh: '切换排序方向', en: 'Toggle sort direction' },
    'records.sort.remove': { zh: '移除排序', en: 'Remove sort' },
    'records.deleteConfirm.title': { zh: '确认删除', en: 'Confirm delete' },
    'records.deleteConfirm.text': { zh: '确定要删除这条记录吗？', en: 'Are you sure you want to delete this record?' },
    'records.deleteConfirm.softDelete': { zh: '软删除（可撤销）', en: 'Soft delete (undoable)' },
    'records.deleteConfirm.hardDelete': { zh: '立即删除', en: 'Delete permanently' },
    'records.undoDeleted': { zh: '已删除，', en: 'Deleted, ' },
    'records.undoBtn': { zh: '撤销', en: 'Undo' },
    'records.hardDeleted': { zh: '🗑️ 已永久删除', en: '🗑️ Permanently deleted' },
    'records.deleteFail': { zh: '❌ 删除失败：记录不存在', en: '❌ Delete failed: record not found' },
    'records.undoSuccess': { zh: '已恢复', en: 'Restored' },
    'records.undoFail': { zh: '无法撤销（已超时）', en: 'Cannot undo (expired)' },
    'records.edit.title': { zh: '编辑记录', en: 'Edit record' },
    'records.edit.amount': { zh: '金额 (RM)', en: 'Amount (RM)' },
    'records.edit.category': { zh: '分类', en: 'Category' },
    'records.edit.select': { zh: '请选择', en: 'Select...' },
    'records.edit.dateTime': { zh: '日期时间', en: 'Date & time' },
    'records.edit.note': { zh: '备注', en: 'Note' },
    'records.edit.tags': { zh: '🏷️ 标签', en: '🏷️ Tags' },
    'records.edit.noTags': { zh: '无标签', en: 'No tags' },
    'records.edit.addTag': { zh: '＋ 添加标签', en: '＋ Add tag' },
    'records.edit.excludeAvg': { zh: '📌 不计日均（一次性大额消费）', en: '📌 Exclude from daily average' },
    'records.excludeFromAvg': { zh: '不计日均', en: 'Exclude from daily average' },
    'records.incomeBadge': { zh: '收入', en: 'Income' },
    'records.filter.kindTitle': { zh: '在「全部 / 支出 / 收入」之间切换', en: 'Cycle between all / expenses / income' },
    'records.filter.kindAll': { zh: '全部', en: 'All' },
    'records.filter.kindExpense': { zh: '仅支出', en: 'Expenses' },
    'records.filter.kindIncome': { zh: '仅收入', en: 'Income' },
    'records.edit.selectIncomeCategory': { zh: '切换为收入后，请选择一个收入分类', en: 'After switching to income, pick an income category' },
    'records.edit.delete': { zh: '🗑️ 删除', en: '🗑️ Delete' },
    'records.edit.save': { zh: '保存', en: 'Save' },
    'records.edit.invalidAmount': { zh: '请输入有效金额', en: 'Please enter a valid amount' },
    'records.edit.selectCategory': { zh: '请选择分类', en: 'Please select a category' },
    'records.edit.saved': { zh: '✅ 记录已更新', en: '✅ Record updated' },
    'records.refresh.success': { zh: '✅ 数据已刷新', en: '✅ Data refreshed' },
    'records.refresh.fail': { zh: '❌ 数据刷新失败', en: '❌ Data refresh failed' }
  });
})();

