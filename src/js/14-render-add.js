/* ============================================================
   RENDER: Add Record Page
   ============================================================ */
(function() {
'use strict';
function renderAddPage() {
  selectedCategoryId = null;
  window._addRecordType = 'expense';
  const el = document.getElementById('page-add');
  el.innerHTML = `
    <div class="card">
      <div class="card-title mb-16">${__('addRecord.title')}</div>
      <form id="addForm" onsubmit="submitRecord(event)">
        <div class="input-group">
          <label class="input-label">${__('addRecord.typeLabel')}</label>
          <div style="display:flex;gap:8px" role="group">
            <button type="button" id="addTypeExpense" class="btn btn-sm" style="flex:1" onclick="setAddRecordType('expense')">💸 ${__('addRecord.typeExpense')}</button>
            <button type="button" id="addTypeIncome" class="btn btn-sm" style="flex:1" onclick="setAddRecordType('income')">💰 ${__('addRecord.typeIncome')}</button>
          </div>
        </div>

        <div class="input-group">
          <label class="input-label">${__('addRecord.amountLabel')}</label>
          <div style="position:relative">
            <span id="addAmountPrefix" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);font-weight:700;color:var(--primary);font-size:1.1rem">RM</span>
            <input type="text" id="addAmount" class="input-field" placeholder="0.00" style="padding-left:44px;font-size:1.2rem;font-weight:700" inputmode="numeric" data-money autocomplete="off">
          </div>
          <div class="text-xs text-muted" style="margin-top:4px">${__('addRecord.amountHint')}</div>
        </div>

        <div class="input-group">
          <label class="input-label">${__('addRecord.categoryLabel')}</label>
          <button type="button" class="input-field" id="addCategoryBtn" style="text-align:left;cursor:pointer" onclick="openCategoryPicker('add')">
            <span id="addCategoryDisplay" style="color:var(--text-muted)">${__('addRecord.selectCategory')}</span>
          </button>
        </div>

        <div class="input-group">
          <label class="input-label">${__('addRecord.dateLabel')}</label>
          <div class="add-date-row">
            <button type="button" class="btn btn-outline add-date-step" id="addDatePrev" onclick="shiftAddDate(-1)" title="${__('addRecord.prevDay')}" aria-label="${__('addRecord.prevDay')}">‹</button>
            <input type="datetime-local" id="addDateTime" class="input-field">
            <button type="button" class="btn btn-outline add-date-step" id="addDateNext" onclick="shiftAddDate(1)" title="${__('addRecord.nextDay')}" aria-label="${__('addRecord.nextDay')}">›</button>
          </div>
        </div>

        <div class="input-group">
          <label class="input-label">${__('addRecord.noteLabel')}</label>
          <input type="text" id="addNote" class="input-field" placeholder="${__('addRecord.notePlaceholder')}" maxlength="200">
        </div>

        <!-- Tags -->
        <div class="input-group" style="margin-bottom:8px">
          <label class="input-label">${__('addRecord.tagsLabel')} <span class="text-xs text-muted">${__('addRecord.tagsHint')}</span></label>
          <div id="addTagsDisplay" style="display:flex;flex-wrap:wrap;gap:4px;min-height:32px;padding:4px 0">
            <!-- Selected tags will appear here -->
          </div>
          <button type="button" class="btn btn-sm btn-outline" onclick="openTagPickerForAdd()">${__('addRecord.addTag')}</button>
        </div>

        <div id="addExpenseOnlyFields">
          <div class="input-group">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:4px 0">
              <input type="checkbox" id="addExcludeAvg" style="width:18px;height:18px;cursor:pointer">
              <span class="text-sm text-secondary">${__('addRecord.excludeLabel')}</span>
            </label>
          </div>

          <div class="input-group">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:4px 0">
              <input type="checkbox" id="addSplitToggle" style="width:18px;height:18px;cursor:pointer" onchange="toggleAddSplitForm(this.checked)">
              <span class="text-sm text-secondary">${__('split.addToggle')}</span>
            </label>
          </div>
          <div id="addSplitSection" style="display:none"></div>
        </div>

        <button type="submit" class="btn btn-primary btn-lg btn-block" id="submitBtn" style="font-size:1.05rem">
          ${__('addRecord.saveBtn')}
        </button>
      </form>
    </div>
  `;

  setAddRecordType('expense');

  // Date/time: whatever the user last chose (a back-dated batch of entries stays
  // on its day), otherwise now. Only an explicit choice is remembered, so an
  // untouched default still follows the clock the next time the page opens.
  const dateEl = document.getElementById('addDateTime');
  dateEl.value = window._addDateTimeChosen || localNowForInput();
  const onDateChosen = function() {
    window._addDateTimeChosen = dateEl.value || null;
    updateAddDateCue();
  };
  dateEl.addEventListener('input', onDateChosen);
  dateEl.addEventListener('change', onDateChosen);
  updateAddDateCue();

  // The amount is entered cents-first (see 08-money-input.js); this only keeps the
  // split preview in step with it.
  document.getElementById('addAmount').addEventListener('input', function() {
    if (typeof previewSplitShares === 'function') previewSplitShares();
  });
}

// "YYYY-MM-DDTHH:mm" in LOCAL time — the format a datetime-local input takes.
function localNowForInput() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Move a datetime-local value by whole days, keeping the time of day. Calendar
// arithmetic on the local fields, so month/year ends and leap days roll correctly.
function shiftLocalDateTime(value, days) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '') || /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(localNowForInput());
  const d = new Date(+m[1], +m[2] - 1, +m[3] + days, +m[4], +m[5]);
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function shiftAddDate(days) {
  const el = document.getElementById('addDateTime');
  if (!el) return;
  el.value = shiftLocalDateTime(el.value, days);
  window._addDateTimeChosen = el.value;
  updateAddDateCue();
  if (typeof previewSplitShares === 'function') previewSplitShares();
}

// The date now survives saving, so make a date other than today visible at a
// glance — otherwise a forgotten back-dated field quietly files the next record
// on the wrong day.
function updateAddDateCue() {
  const el = document.getElementById('addDateTime');
  if (!el) return;
  el.classList.toggle('add-date-offday', !!el.value && el.value.slice(0, 10) !== localNowForInput().slice(0, 10));
}
// Flip between expense and income. The selected category is cleared because an
// expense category is not a valid income category — leaving it selected would let
// the record be saved as income under 餐饮, which DataStore.addRecord would then
// have to silently correct.
function setAddRecordType(type) {
  const kind = type === 'income' ? 'income' : 'expense';
  window._addRecordType = kind;
  const btnExpense = document.getElementById('addTypeExpense');
  const btnIncome = document.getElementById('addTypeIncome');
  const expenseActive = kind === 'expense';
  if (btnExpense) {
    btnExpense.className = 'btn btn-sm' + (expenseActive ? ' btn-primary' : ' btn-outline');
  }
  if (btnIncome) {
    btnIncome.className = 'btn btn-sm' + (!expenseActive ? ' btn-primary' : ' btn-outline');
  }
  const expenseOnly = document.getElementById('addExpenseOnlyFields');
  if (expenseOnly) expenseOnly.style.display = expenseActive ? '' : 'none';
  const prefix = document.getElementById('addAmountPrefix');
  if (prefix) prefix.style.color = expenseActive ? 'var(--primary)' : 'var(--success)';

  selectedCategoryId = null;
  window.selectedCategoryId = null;
  const disp = document.getElementById('addCategoryDisplay');
  if (disp) {
    disp.textContent = __('addRecord.selectCategory');
    disp.style.color = 'var(--text-muted)';
  }
  // Reset the split form too: it was rendered for expense categories only.
  if (!expenseActive) {
    const splitToggle = document.getElementById('addSplitToggle');
    if (splitToggle && splitToggle.checked) {
      splitToggle.checked = false;
      toggleAddSplitForm(false);
    }
  }
  if (window.MotionEngine) MotionEngine.syncSegmented(document.getElementById('page-add'));
}

function submitRecord(e) {
  e.preventDefault();
  const amountEl = document.getElementById('addAmount');
  const amount = parseFloat(amountEl.value);
  const categoryId = selectedCategoryId;
  const date = document.getElementById('addDateTime').value;
  const note = document.getElementById('addNote').value.trim();
  const form = document.getElementById('addForm');
  const recKind = window._addRecordType === 'income' ? 'income' : 'expense';

  function shakeForm() {
    form.classList.add('shake');
    setTimeout(() => form.classList.remove('shake'), 500);
  }

  // Fixed: validate amount is a finite number (M8)
  if (!isFinite(amount) || amount < 0) {
    showToast(__('addRecord.invalidAmount'), 'error');
    amountEl.focus();
    shakeForm();
    return;
  }
  if (!amount || amount <= 0) {
    showToast(__('addRecord.invalidAmount'), 'error');
    amountEl.focus();
    shakeForm();
    return;
  }
  const splitToggle = document.getElementById('addSplitToggle');
  // Splitting is a way of sharing an expense you paid for. An income entry has
  // nobody to collect from, so the toggle is hidden in income mode and ignored
  // here — a stale checked box must not be able to force an income bill.
  const splitMode = recKind === 'expense' && !!(splitToggle && splitToggle.checked);
  if (!categoryId && !splitMode) {
    showToast(__('addRecord.noCategory'), 'error');
    shakeForm();
    return;
  }

  const tags = window._addRecordTags || [];

  if (splitMode) {
    const splitDate = date || localNowForInput();
    const splitRes = SplitEngine.collectSplitBill({ amount, date: splitDate, note, tags, categoryId });
    if (!splitRes.ok) {
      showToast(splitRes.error, 'error');
      shakeForm();
      return;
    }
    const active = splitRes.participants.filter(p => p.share > 0);
    if (!splitRes.bill.selfShare && active.length === 0) {
      showToast(__('split.needShare'), 'error');
      shakeForm();
      return;
    }
    const splitBillId = uuid();
    // Storage refactor B: split records carry the bill's REAL category (not the
    // '__split__' marker) so stats/charts/what-if see the true spending category
    DataStore.addRecord({
      amount: amount,
      categoryId: splitRes.bill.categoryId || 'uncategorized',
      date: splitDate,
      note,
      tags,
      splitBillId,
      excludeFromAvg: false,
      createdAt: new Date().toISOString()
    });
    DataStore._data.splitBills = DataStore._data.splitBills || [];
    DataStore._data.splitBills.push({
      id: splitBillId,
      amount,
      date: splitDate,
      note,
      tag: splitRes.bill.tag || '',
      categoryId: splitRes.bill.categoryId || '',
      payer: 'self',
      selfShare: splitRes.bill.selfShare,
      selfUnknown: !!splitRes.bill.selfUnknown,
      // Persist the entry mode so the editor reopens showing the same split style
      mode: splitRes.bill.mode || 'equal',
      participants: active,
      createdAt: new Date().toISOString()
    });
    DataStore.save();
    logEvent('splitBillAdd', 'participants=' + active.length);
    showToast(__('addRecord.saved'));

    // Reset form
    amountEl.value = '';
    selectedCategoryId = null;
    document.getElementById('addCategoryDisplay').textContent = __('addRecord.selectCategory');
    document.getElementById('addCategoryDisplay').style.color = 'var(--text-muted)';
    document.getElementById('addNote').value = '';
    window._addRecordTags = [];
    renderAddTagsDisplay();
    splitToggle.checked = false;
    toggleAddSplitForm(false);
    if (typeof SplitEngine !== 'undefined' && SplitEngine.resetAddSplitState) SplitEngine.resetAddSplitState();
    // The date/time is deliberately NOT reset: consecutive entries usually share a day.
    return;
  }

  const record = {
    amount,
    categoryId,
    type: recKind,
    date: date || localNowForInput(),
    note,
    tags,
    excludeFromAvg: recKind === 'income' ? false : document.getElementById('addExcludeAvg').checked,
    createdAt: new Date().toISOString()
  };

  DataStore.addRecord(record);
  // Track tag usage
  tags.forEach(t => DataStore.addTagUsage(t));
  showToast(__('addRecord.saved'));

  // Reset form
  amountEl.value = '';
  selectedCategoryId = null;
  document.getElementById('addCategoryDisplay').textContent = __('addRecord.selectCategory');
  document.getElementById('addCategoryDisplay').style.color = 'var(--text-muted)';
  document.getElementById('addNote').value = '';
  window._addRecordTags = [];
  renderAddTagsDisplay();
  // The date/time is deliberately NOT reset: consecutive entries usually share a day.
}

// Tag picker for add page
function openTagPickerForAdd() {
  const current = window._addRecordTags || [];
  openTagPicker(current, function(selected) {
    window._addRecordTags = selected;
    renderAddTagsDisplay();
  });
}

function renderAddTagsDisplay() {
  const container = document.getElementById('addTagsDisplay');
  if (!container) return;
  const tags = window._addRecordTags || [];
  if (tags.length === 0) {
    container.innerHTML = '<span class="text-xs text-muted">' + __('addRecord.noTags') + '</span>';
  } else {
    container.innerHTML = tags.map(t => 
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:var(--primary);color:white;border-radius:12px;font-size:0.75rem">
        ${escHtml(t)}
        <span style="cursor:pointer;opacity:0.7" onclick="removeAddTag(${jsArg(t)})">✕</span>
      </span>`
    ).join('');
  }
}

function removeAddTag(tag) {
  const tags = window._addRecordTags || [];
  window._addRecordTags = tags.filter(t => t !== tag);
  renderAddTagsDisplay();
}

  // i18n translations
  addI18nEntries({
    'addRecord.title': { zh: '新增记录', en: 'New Record' },
    'addRecord.typeLabel': { zh: '类型', en: 'Type' },
    'addRecord.typeExpense': { zh: '支出', en: 'Expense' },
    'addRecord.typeIncome': { zh: '收入', en: 'Income' },
    'addRecord.amountLabel': { zh: '金额 (RM)', en: 'Amount (RM)' },
    'addRecord.categoryLabel': { zh: '分类', en: 'Category' },
    'addRecord.selectCategory': { zh: '请选择分类', en: 'Please select a category' },
    'addRecord.dateLabel': { zh: '日期时间', en: 'Date & Time' },
    'addRecord.prevDay': { zh: '前一天', en: 'Previous day' },
    'addRecord.nextDay': { zh: '后一天', en: 'Next day' },
    'addRecord.amountHint': { zh: '从分开始输入：输入 23642 即 236.42。想算式？先输入 =，如 =12+8×3', en: 'Digits fill in from the cents: type 23642 for 236.42. Want a sum? Start with =, like =12+8×3' },
    'addRecord.noteLabel': { zh: '备注', en: 'Note' },
    'addRecord.notePlaceholder': { zh: '例如：Nasi Lemak', en: 'e.g. Nasi Lemak' },
    'addRecord.tagsLabel': { zh: '🏷️ 标签', en: '🏷️ Tags' },
    'addRecord.tagsHint': { zh: '(可多选，场景标记)', en: '(multi-select, scene tags)' },
    'addRecord.addTag': { zh: '＋ 添加标签', en: '＋ Add Tag' },
    'addRecord.excludeLabel': { zh: '📌 不计日均（一次性大额消费）', en: '📌 Exclude from daily avg (one-time large expense)' },
    'addRecord.saveBtn': { zh: '✅ 保存记录', en: '✅ Save Record' },
    'addRecord.invalidAmount': { zh: '请输入有效金额', en: 'Please enter a valid amount' },
    'addRecord.noCategory': { zh: '请选择分类', en: 'Please select a category' },
    'addRecord.saved': { zh: '✅ 记录已保存', en: '✅ Record saved' },
    'addRecord.noTags': { zh: '还未添加标签', en: 'No tags added yet' }
  });

  // === EXPORTS ===
  window.renderAddPage = renderAddPage;
  window.setAddRecordType = setAddRecordType;
  window.submitRecord = submitRecord;
  window.shiftAddDate = shiftAddDate;
  window.openTagPickerForAdd = openTagPickerForAdd;
  window.renderAddTagsDisplay = renderAddTagsDisplay;
  window.removeAddTag = removeAddTag;
})();

