/* ============================================================
   RENDER: Categories Page
   ============================================================ */
(function() {
'use strict';
// Track expanded category nodes
let expandedCategories = new Set();

function renderCategories() {
  const el = document.getElementById('page-categories');
  const roots = DataStore.getExpenseRootCategories();
  const incomeRoots = DataStore.getIncomeRootCategories();

  el.innerHTML = `
    <div class="mb-16">
      <button class="btn btn-primary btn-lg btn-block" onclick="addRootCategory()">${__('categories.addRoot')}</button>
    </div>
    <p class="text-sm text-secondary mb-8" style="line-height:1.5">
      ${__('categories.headerInfo', DataStore.getExpenseRootCategories().length + DataStore.getIncomeRootCategories().length)}
      <span class="text-xs text-muted" style="cursor:pointer" onclick="document.querySelectorAll('.cat-item').forEach(function(e){expandedCategories.add(e.dataset.id);});renderCategories()">${__('categories.expandAll')}</span>
      ·
      <span class="text-xs text-muted" style="cursor:pointer" onclick="expandedCategories.clear();renderCategories()">${__('categories.collapseAll')}</span>
    </p>
    <div class="cat-section-header">${__('categories.expenseSection')}</div>
    <div id="categoryTree">${buildCategoryTreeHTML(roots, 0, 'expense')}</div>
    ${incomeRoots.length ? `
    <div class="cat-section-header" style="margin-top:20px">${__('categories.incomeSection')}</div>
    <p class="text-xs text-muted mb-8" style="line-height:1.5">${__('categories.incomeSectionHint')}</p>
    <div id="incomeCategoryTree">${buildCategoryTreeHTML(incomeRoots, 0, 'income')}</div>
    <div class="mb-16" style="margin-top:12px">
      <button class="btn btn-outline btn-block" onclick="addRootCategory('income')">${__('categories.addIncomeRoot')}</button>
    </div>` : ''}
  `;
}

function getBudgetMonth() {
  const now = new Date();
  return getMonthKey(now.toISOString());
}

// `kind` only changes what sits at the right of the row: an expense category
// gets a budget to stay under, an income one gets what actually arrived. There is
// no such thing as overspending your salary, and a budget box on 工资 would only
// ever be a figure the user has to re-derive by hand.
function buildCategoryTreeHTML(cats, depth, kind) {
  const treeKind = kind === 'income' ? 'income' : 'expense';
  let html = '';
  const currentMonth = getBudgetMonth();
  const incomeTotals = treeKind === 'income' ? StatsEngine.getIncomeCategoryTotals(currentMonth) : {};
  cats.forEach(cat => {
    const children = DataStore.getChildren(cat.id);
    const hasChildren = children.length > 0;
    const expanded = expandedCategories.has(cat.id);
    const catBudget = DataStore.getCategoryBudget(cat.id, currentMonth);
    const budgetVal = catBudget.value || '';
    const budgetType = catBudget.type || 'fixed';

    html += `<div class="cat-item" data-id="${cat.id}">`;

    // === HEADER (always visible) ===
    html += `<div class="cat-header">`;
    if (hasChildren) {
      html += `<span class="cat-arrow${expanded ? ' expanded' : ''}" onclick="event.stopPropagation();toggleCatItem(this)" title="${__('categories.toggle')}">▶</span>`;
    } else {
      html += `<span class="cat-arrow-empty"></span>`;
    }
    html += `<span class="cat-dot" style="background:${cat.color}"></span>`;
    html += `<span class="cat-icon">${escHtml(cat.icon)}</span>`;
    html += `<span class="cat-name">${escHtml(cat.name)}</span>`;
    // Action icons (visible on every row)
    html += `<span class="cat-action-icons">`;
    // Reorder arrows, scoped to this category's own siblings. Disabled at the ends
    // of the list rather than silently doing nothing on the last press.
    const pos = DataStore.categoryOrderPosition(cat.id) || { canMoveUp: false, canMoveDown: false };
    html += `<span class="cat-action-icon${pos.canMoveUp ? '' : ' cat-action-off'}" onclick="event.stopPropagation();moveCategoryOrder('${cat.id}',-1)" title="${__('categories.moveUp')}">⬆️</span>`;
    html += `<span class="cat-action-icon${pos.canMoveDown ? '' : ' cat-action-off'}" onclick="event.stopPropagation();moveCategoryOrder('${cat.id}',1)" title="${__('categories.moveDown')}">⬇️</span>`;
    html += `<span class="cat-action-icon" onclick="event.stopPropagation();addChildCategory('${cat.id}')" title="${__('categories.addChild')}">➕</span>`;
    html += `<span class="cat-action-icon" onclick="event.stopPropagation();editCategory('${cat.id}')" title="${__('categories.edit')}">⚙️</span>`;
    html += `</span>`;
    if (treeKind === 'income') {
      const got = incomeTotals[cat.id] || 0;
      html += `<div class="cat-budget" style="border:none;background:none"><span class="font-bold" style="color:${got > 0 ? 'var(--success)' : 'var(--text-muted)'};font-size:0.85rem">${got > 0 ? '+' + formatMoney(got) : '—'}</span><span class="budget-unit">${__('categories.receivedThisMonth')}</span></div>`;
    } else {
    // Budget input group
    html += `<div class="cat-budget">`;
    // The same box holds RM or a percentage depending on the toggle: RM is entered
    // cents-first like every other amount, a percentage stays a plain number.
    const budgetInputAttrs = budgetType === 'percent' ? 'type="number" min="0" step="0.01"' : 'type="text" inputmode="numeric" data-money';
    html += `<input ${budgetInputAttrs} class="budget-input" value="${budgetVal}" placeholder="0" onchange="saveCategoryBudget('${cat.id}','${currentMonth}',this.value,'${budgetType}')">`;
    html += `<button class="budget-toggle" onclick="var inp=this.parentElement.querySelector('.budget-input');var nxt=this.innerText==='RM'?'%':'RM';this.innerText=nxt;setMoneyMode(inp,nxt==='RM');saveCategoryBudget('${cat.id}','${currentMonth}',inp.value,nxt==='%'?'percent':'fixed')">${budgetType === 'percent' ? '%' : 'RM'}</button>`;
    html += `<span class="budget-unit">${__('categories.perMonth')}</span>`;
    html += `</div>`;
    }
    html += `</div>`; // end header

    // === BODY (collapsible) ===
    html += `<div class="cat-body" style="max-height:${expanded ? '2000px' : '0'}">`;
    html += `<div class="cat-body-inner">`;

    // Breadcrumb for deep nesting (depth >= 4)
    if (depth >= 4) {
      html += buildBreadcrumb(cat);
    }

    // Children (recursive)
    if (hasChildren) {
      html += `<div class="cat-children">${buildCategoryTreeHTML(children, depth + 1, treeKind)}</div>`;
    }

    html += `</div>`; // end cat-body-inner
    html += `</div>`; // end cat-body
    html += `</div>`; // end cat-item
  });
  return html;
}

// Nudge a category up or down among its siblings. The datastore owns the sibling
// maths (and the save, which is what notifies cloud sync); this only re-renders.
// expandedCategories is deliberately left alone — reordering must not fold the
// tree shut under the user.
function moveCategoryOrder(id, delta) {
  if (!DataStore.reorderCategory(id, delta)) return;
  renderCategories();
}

function saveCategoryBudget(catId, month, value, type) {
  const amount = parseFloat(value) || 0;
  const budgetType = type || 'fixed';
  
  // Validate: child budget cannot exceed parent's budget (m9). Everything is
  // compared in RM — a '%' budget is a share of the month's income, and comparing
  // "30" with "RM200" refused budgets that fit and let ones that did not through.
  const cat = DataStore.getCategory(catId);
  if (cat && cat.parentId && amount > 0) {
    const parentBudget = DataStore.getCategoryBudgetAmount(cat.parentId, month);
    const newAmount = DataStore.budgetToAmount(amount, budgetType, month);
    // Recursively sum all descendant budgets (not just direct children) (m9)
    var descendantBudgetSum = 0;
    (function sumDescendantBudgets(parentId) {
      var children = DataStore.getChildren(parentId);
      children.forEach(function(child) {
        if (child.id === catId) return; // exclude current
        var cb = DataStore.getCategoryBudgetAmount(child.id, month);
        descendantBudgetSum += cb;
        sumDescendantBudgets(child.id); // recurse into grandchildren
      });
    })(cat.parentId);
    if (descendantBudgetSum + newAmount > parentBudget) {
      showToast(__('categories.budgetExceedParent', formatMoney(descendantBudgetSum + newAmount), formatMoney(parentBudget)), 'error');
      return;
    }
  }
  
  DataStore.setCategoryBudget(catId, month, amount, budgetType);
  showToast(amount > 0 ? __('categories.budgetSaved') : __('categories.budgetCleared'));
}

/* ===== CATEGORY MERGE ===== */
// A merge may not cross the two trees. Merging 工资 into 餐饮 would have to
// re-type every income record under it, which is a data change the user did not
// ask for; refusing is the only answer that leaves the ledger honest.
function mergeCategory(sourceId) {
  const sourceCat = DataStore.getCategory(sourceId);
  if (!sourceCat) return;
  const sourceKind = catKindOf(sourceCat);
  _mergeSourceId = sourceId;
  _mergeTargetId = null;
  const children = DataStore.getChildren(sourceId);
  const descendants = DataStore.getDescendantIds(sourceId);

  // If the source has children, ask what to do with them
  let top = '<p class="text-sm text-secondary mb-8">' +
    __('categories.merge.text', escHtml(sourceCat.icon), escHtml(sourceCat.name)) + '</p>';
  if (children.length > 0) {
    top += `
      <div class="input-group">
        <label class="input-label">${__('categories.merge.handleChildren', children.length)}</label>
        <div class="flex flex-col gap-4" style="padding:4px 0">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:6px 8px;border-radius:var(--radius-sm);background:var(--bg)">
            <input type="radio" name="mergeChildren" value="move" checked>
            <span class="text-sm">${__('categories.merge.moveChildren')}</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:6px 8px;border-radius:var(--radius-sm);background:var(--bg)">
            <input type="radio" name="mergeChildren" value="delete">
            <span class="text-sm" style="color:var(--danger)">${__('categories.merge.deleteChildren')}</span>
          </label>
        </div>
      </div>`;
  }
  const excluded = descendants.concat([sourceId]);
  openCatTreeModal({
    title: __('categories.merge.title'),
    func: 'selectMergeTarget',
    // Same tree only — see the note above. The descendants are filtered out by
    // rebuilding the root list, so the picker can never offer the source itself.
    sections: [{
      title: sourceKind === 'income' ? __('categoryPicker.income') : __('categoryPicker.daily'),
      label: true,
      getRoots: () => (sourceKind === 'income'
        ? DataStore.getIncomeRootCategories()
        : DataStore.getExpenseRootCategories()).filter(c => excluded.indexOf(c.id) === -1)
    }],
    top,
    cancelFunc: 'closeModal',
    // The picker redraws its footer on every expand / search, which would grey the
    // confirm button out again while the chosen target is still remembered.
    afterRender: syncMergeButton,
    // The confirm button is re-enabled by selectMergeTarget(); the cancel button
    // stays in the normal slot, so no separate action row is needed.
    footer: '<div class="cat-tree-footer"><button class="btn btn-primary btn-block" onclick="confirmMergeCategory()" id="mergeConfirmBtn" disabled>' + __('categories.merge.selectFirst') + '</button></div>'
  });
}

function buildMergeTargetTree(cats, depth, sourceId, excludeIds) {
  let html = '';
  cats.forEach(cat => {
    if (excludeIds && excludeIds.includes(cat.id)) return;
    if (cat.id === sourceId) return;
    const children = DataStore.getChildren(cat.id);
    const indent = depth * 20;
    html += `
      <div style="padding:6px 10px;cursor:pointer;border-radius:var(--radius-sm);transition:var(--transition-fast);display:flex;align-items:center;gap:6px;margin-left:${indent}px"
           onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''"
           onclick="selectMergeTarget(${jsArg(cat.id)},${jsArg(cat.icon + ' ' + cat.name)})">
        <span style="width:10px;height:10px;border-radius:50%;background:${cat.color};display:inline-block"></span>
        <span>${escHtml(cat.icon)}</span>
        <span class="text-sm">${escHtml(cat.name)}</span>
      </div>`;
    if (children.length) {
      html += buildMergeTargetTree(children, depth + 1, sourceId, excludeIds);
    }
  });
  return html;
}

let _mergeSourceId = null;
let _mergeTargetId = null;

// Draws the confirm button from the remembered target: grey and "pick one first"
// with none, "合并到 🛒 购物" with one. The name comes from the store, not from the
// picker's arguments (it passes (id, arg, label), which the old two-argument
// signature mistook for (id, name) — so the button never named its target).
function syncMergeButton() {
  const btn = document.getElementById('mergeConfirmBtn');
  if (!btn) return;
  const cat = _mergeTargetId ? DataStore.getCategory(_mergeTargetId) : null;
  btn.disabled = !cat;
  // Show WHICH row is picked: without a mark in the list, a click looked like it did
  // nothing (the only change was the button's text, below the fold of a long list).
  document.querySelectorAll('#catTreeHost .cat-header.picked').forEach(h => h.classList.remove('picked'));
  if (cat) {
    const row = document.querySelector('#catTreeHost [data-catid="' + cat.id + '"] > .cat-header');
    if (row) row.classList.add('picked');
  }
  btn.textContent = cat
    ? __('categories.merge.mergeInto', cat.icon + ' ' + cat.name)
    : __('categories.merge.selectFirst');
}

function selectMergeTarget(catId) {
  // The picker only hides the source's subtree at the top level, so a deeper
  // descendant can still be clicked. Merging a category into something below it
  // would make that thing its own parent and freeze every page that walks up the
  // tree — refuse here, and again in confirmMergeCategory().
  if (_mergeSourceId && DataStore.getDescendantIds(_mergeSourceId).includes(catId)) {
    _mergeTargetId = null;
    syncMergeButton();
    showToast(__('categories.merge.cannotDescendant'), 'error');
    return;
  }
  _mergeTargetId = catId;
  syncMergeButton();
}

function confirmMergeCategory() {
  const sourceId = _mergeSourceId;
  const targetId = _mergeTargetId;
  if (!sourceId || !targetId) {
    showToast(__('categories.merge.selectTargetFirst'), 'error');
    return;
  }
  if (sourceId === targetId) {
    showToast(__('categories.merge.cannotSelf'), 'error');
    return;
  }
  if (DataStore.getDescendantIds(sourceId).includes(targetId)) {
    showToast(__('categories.merge.cannotDescendant'), 'error');
    return;
  }

  // Determine children handling
  const children = DataStore.getChildren(sourceId);
  let handleChildren = 'move';
  const childrenRadios = document.querySelectorAll('input[name="mergeChildren"]');
  if (childrenRadios.length > 0) {
    childrenRadios.forEach(r => { if (r.checked) handleChildren = r.value; });
  }

  const sourceCat = DataStore.getCategory(sourceId);
  const targetCat = DataStore.getCategory(targetId);
  if (!sourceCat || !targetCat) { showToast(__('categories.notFound'), 'error'); return; }

  // Whose records move to the target: with "move subcategories" the children stay
  // alive under the target and keep their own records — only the source's own records
  // are re-filed. Only when the children are deleted do their records follow too
  // (otherwise they would point at a category that no longer exists).
  const descIds = handleChildren === 'move'
    ? [sourceId]
    : DataStore.getDescendantIds(sourceId);

  // Update all records belonging to source or its descendants
  const records = DataStore.getRecords();
  let updatedCount = 0;
  records.forEach(r => {
    if (descIds.includes(r.categoryId)) {
      r.categoryId = targetId;
      r.updatedAt = new Date().toISOString();
      updatedCount++;
    }
  });

  // Handle children categories
  if (handleChildren === 'move') {
    children.forEach(child => {
      child.parentId = targetId;
    });
  } else if (handleChildren === 'delete') {
    // Delete all children (and recursively their children)
    const deleteRecursive = (id) => {
      const grandChildren = DataStore.getChildren(id);
      grandChildren.forEach(gc => deleteRecursive(gc.id));
      DataStore._data.categories = DataStore._data.categories.filter(c => c.id !== id);
    };
    children.forEach(child => deleteRecursive(child.id));
  }

  // Delete the source category itself
  DataStore._data.categories = DataStore._data.categories.filter(c => c.id !== sourceId);
  DataStore.save();

  closeModal();
  _mergeSourceId = null;
  _mergeTargetId = null;
  showToast(__('categories.merge.complete', updatedCount));
  renderCategories();
}

function toggleCatItem(arrowEl) {
  const item = arrowEl.closest('.cat-item');
  if (!item) return;
  const body = item.querySelector('.cat-body');
  const catId = item.dataset.id;
  if (!body || !catId) return;
  const isExpanded = expandedCategories.has(catId);
  
  if (isExpanded) {
    // Collapse: lock current height instantly, then animate to 0
    body.style.transition = 'none';
    body.style.maxHeight = body.scrollHeight + 'px';
    expandedCategories.delete(catId);
    arrowEl.classList.remove('expanded');
    requestAnimationFrame(() => {
      body.style.transition = '';
      body.style.maxHeight = '0';
    });
  } else {
    // Expand
    expandedCategories.add(catId);
    arrowEl.classList.add('expanded');
    requestAnimationFrame(() => {
      const h = body.scrollHeight;
      body.style.maxHeight = h + 'px';
      // After animation, free constraint so nested expansions work
      setTimeout(() => {
        if (expandedCategories.has(catId)) {
          body.style.maxHeight = 'none';
        }
      }, 400);
    });
  }
}

function addRootCategory(kind) {
  const isIncome = kind === 'income';
  showModal(`
    <div class="modal-title">${isIncome ? __('categories.addRootModal.incomeTitle') : __('categories.addRootModal.title')}</div>
    <div class="input-group">
      <label class="input-label">${__('categories.name')}</label>
      <input type="text" id="newCatName" class="input-field" placeholder="${__('categories.namePlaceholder')}">
    </div>
    <div class="input-group">
      <label class="input-label">${__('categories.icon')}</label>
      <input type="text" id="newCatIcon" class="input-field" value="${isIncome ? '💰' : '📁'}" placeholder="${__('categories.iconPlaceholder')}">
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button>
      <button class="btn btn-primary" onclick="confirmAddRootCategory('${isIncome ? 'income' : 'expense'}')">${__('categories.add')}</button>
    </div>
  `);
}

function confirmAddRootCategory(kind) {
  const name = document.getElementById('newCatName').value.trim();
  const icon = document.getElementById('newCatIcon').value.trim();
  if (!name) { showToast(__('categories.nameRequired'), 'error'); return; }
  const isIncome = kind === 'income';
  const roots = isIncome ? DataStore.getIncomeRootCategories() : DataStore.getExpenseRootCategories();
  DataStore.addCategory({ name, icon: icon || (isIncome ? '💰' : '📁'), parentId: null, sortOrder: roots.length, kind: isIncome ? 'income' : 'expense' });
  closeModal();
  showToast(__('categories.added'));
  renderCategories();
}

function addChildCategory(parentId) {
  const parent = DataStore.getCategory(parentId);
  showModal(`
    <div class="modal-title">${__('categories.addChildModal.title')}</div>
    <div class="input-group">
      <label class="input-label">${__('categories.name')}</label>
      <input type="text" id="newChildName" class="input-field" placeholder="${__('categories.childNamePlaceholder')}">
    </div>
    <div class="input-group">
      <label class="input-label">${__('categories.icon')}</label>
      <input type="text" id="newChildIcon" class="input-field" value="📁" placeholder="${__('categories.iconPlaceholder')}">
    </div>
    ${parent && parent.color ? `
    <div class="input-group">
      <label class="input-label">${__('categories.colorLabel')}</label>
      <div style="display:flex;align-items:center;gap:8px">
        <span style="width:22px;height:22px;border-radius:50%;background:${escHtml(parent.color)};display:inline-block;border:1px solid var(--border)"></span>
        <span class="text-xs text-muted">${__('categories.colorInherited', escHtml(parent.name))}</span>
      </div>
    </div>` : ''}
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button>
      <button class="btn btn-primary" onclick="confirmAddChildCategory('${parentId}')">${__('categories.add')}</button>
    </div>
  `);
}

function confirmAddChildCategory(parentId) {
  const name = document.getElementById('newChildName').value.trim();
  const icon = document.getElementById('newChildIcon').value.trim();
  if (!name) { showToast(__('categories.nameRequired'), 'error'); return; }
  const children = DataStore.getChildren(parentId);
  DataStore.addCategory({ name, icon: icon || '📁', parentId, sortOrder: children.length });
  closeModal();
  showToast(__('categories.childAdded'));
  renderCategories();
}

function renameCategory(id) {
  const cat = DataStore.getCategory(id);
  if (!cat) return;
  showModal(`
    <div class="modal-title">${__('categories.rename.title')}</div>
    <div class="input-group">
      <label class="input-label">${__('categories.name')}</label>
      <input type="text" id="renameInput" class="input-field" value="${escHtml(cat.name)}">
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button>
      <button class="btn btn-primary" onclick="confirmRenameCategory('${id}')">${__('categories.save')}</button>
    </div>
  `);
}

function confirmRenameCategory(id) {
  const name = document.getElementById('renameInput').value.trim();
  if (!name) { showToast(__('categories.nameRequired'), 'error'); return; }
  DataStore.updateCategory(id, { name });
  closeModal();
  showToast(__('categories.renamed'));
  renderCategories();
}

const EMOJI_GRID = ['🍜','🥐','🍱','🍽️','☕','🚗','⛽','🅿️','🚇','🚕','🛒','🧴','👕','📱','🎮','🎬','🎯','⚽','🏠','🏢','💡','📶','💊','🏥','📚','📖','🎓','📦','🍕','🍔','🍟','🌮','🥗','🍣','🍤','🥟','🍦','🍰','🥤','🧋','🍵','🏪','💈','✈️','🎒','👟','🧢','💄','👜','⌚','🎧','📷','💻','🖥️','🖨️','🎨','🔧','🔨','🧰','🎁','💎','🔑','🧸','🎈','🌸','🌻','🔥','⭐','🌈','☀️','🌙','💧','❄️','🍀','🎵','🎶','🎉','🎊','🕹️','📌','📍','✉️','📝','🗂️','🔒','🔓','🔔','🚀','🛸','⚡','💫'];

function changeCategoryIcon(id) {
  const cat = DataStore.getCategory(id);
  if (!cat) return;
  // Custom field first: creation lets you type any emoji, so editing must too —
  // the preset grid below is a shortcut, not the only choice.
  let html = `<div class="modal-title">${__('categories.iconPicker.title', escHtml(cat.name))}</div>`;
  html += `<div class="input-group">
      <label class="input-label">${__('categories.iconPicker.custom')}</label>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="text" id="customIconInput" class="input-field" maxlength="8" style="flex:1;font-size:1.2rem"
               placeholder="${__('categories.iconPlaceholder')}" value="${escHtml(cat.icon || '')}"
               onkeydown="if(event.key==='Enter'){event.preventDefault();confirmCustomIcon('${id}')}">
        <button class="btn btn-primary btn-sm" onclick="confirmCustomIcon('${id}')">${__('categories.iconPicker.apply')}</button>
      </div>
    </div>`;
  html += `<div class="input-label" style="margin-bottom:4px">${__('categories.iconPicker.presets')}</div>`;
  html += `<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;max-height:38vh;overflow-y:auto">`;
  EMOJI_GRID.forEach(emoji => {
    const isCurrent = emoji === cat.icon;
    html += `<div style="font-size:1.5rem;padding:8px;text-align:center;cursor:pointer;border-radius:var(--radius-sm);transition:var(--transition-fast);${isCurrent ? 'background:var(--primary);' : ''}"
                  onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background='${isCurrent ? 'var(--primary)' : ''}'"
                  onclick="confirmChangeIcon('${id}','${emoji}')">${emoji}</div>`;
  });
  html += '</div><div class="modal-actions"><button class="btn btn-ghost" onclick="closeModal()">' + __('categories.cancel') + '</button></div>';
  showModal(html);
}

function confirmChangeIcon(id, icon) {
  DataStore.updateCategory(id, { icon });
  closeModal();
  showToast(__('categories.iconUpdated'));
  renderCategories();
}

function confirmCustomIcon(id) {
  const el = document.getElementById('customIconInput');
  const icon = el ? el.value.trim() : '';
  if (!icon) { showToast(__('categories.iconPicker.invalid'), 'error'); return; }
  confirmChangeIcon(id, icon);
}

function changeCategoryColor(id) {
  const cat = DataStore.getCategory(id);
  if (!cat) return;
  let html = `<div class="modal-title">${__('categories.colorPicker.title', escHtml(cat.name))}</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-bottom:12px">`;
  COLORS.forEach(c => {
    const isSelected = c === cat.color;
    html += `<div style="width:36px;height:36px;border-radius:50%;background:${c};cursor:pointer;border:${isSelected ? '3px solid #000' : '2px solid transparent'};transition:var(--transition-fast)"
                  onclick="confirmChangeColor('${id}','${c}')"></div>`;
  });
  html += '</div>';
  html += `<div class="input-group"><label class="input-label">${__('categories.colorPicker.custom')}</label><input type="text" id="customColorInput" class="input-field" placeholder="${__('categories.colorPicker.placeholder')}" value="${cat.color}"></div>`;
  html += `<div class="modal-actions"><button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button><button class="btn btn-primary" onclick="confirmCustomColor('${id}')">${__('categories.colorPicker.apply')}</button></div>`;
  showModal(html);
}

function confirmChangeColor(id, color) {
  DataStore.updateCategory(id, { color });
  closeModal();
  showToast(__('categories.colorUpdated'));
  renderCategories();
}

function confirmCustomColor(id) {
  const color = document.getElementById('customColorInput').value.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) { showToast(__('categories.colorPicker.invalidHex'), 'error'); return; }
  DataStore.updateCategory(id, { color });
  closeModal();
  showToast(__('categories.colorUpdated'));
  renderCategories();
}

function moveCategory(id) {
  const cat = DataStore.getCategory(id);
  if (!cat) return;
  // Same reason as merge: a move is a re-parent, and re-parenting across the two
  // trees would silently re-type every record underneath.
  const kind = catKindOf(cat);
  const descendants = DataStore.getDescendantIds(id);
  openCatTreeModal({
    title: __('categories.move.title', escHtml(cat.icon), escHtml(cat.name)),
    func: 'confirmMoveCategory',
    // (movingId, targetId) — the opposite argument order to every other picker,
    // hence data-swap.
    arg: id,
    swap: true,
    sections: [{
      title: kind === 'income' ? __('categoryPicker.income') : __('categoryPicker.daily'),
      // The category's own subtree is removed from the candidate roots so it can
      // never be offered as its own parent. confirmMoveCategory still re-checks,
      // so a mistake here degrades to a toast rather than a cycle in the data.
      getRoots: () => (kind === 'income' ? DataStore.getIncomeRootCategories() : DataStore.getExpenseRootCategories())
        .filter(c => descendants.indexOf(c.id) === -1)
    }],
    top: '<p class="text-sm text-secondary mb-8">' + __('categories.move.text') + '</p>' +
      '<button class="btn btn-outline btn-block" style="margin-bottom:8px" onclick="confirmMoveCategory(\'' + id + '\',\'\')">' + __('categories.move.toRoot') + '</button>',
    cancelFunc: 'closeModal'
  });
}

// The excluded ids are carried on the host so confirmMoveCategory can still refuse
// a cyclic move — the picker only offers rows outside the subtree, but the handler
// must not depend on that having been filtered correctly.
function confirmMoveCategory(id, newParentId) {
  // Prevent circular reference
  if (newParentId && DataStore.getDescendantIds(id).includes(newParentId)) {
    showToast(__('categories.move.circularRef'), 'error');
    return;
  }
  DataStore.updateCategory(id, { parentId: newParentId || null });
  closeModal();
  showToast(__('categories.moved'));
  renderCategories();
}

// Superseded by the shared tree component; kept so the export stays callable.
function buildMoveTree(cats, depth, excludeIds, movingId) {
  return buildCategoryTreePicker((cats || []).filter(c => !excludeIds.includes(c.id)), depth || 0, 'move');
}

function deleteCategoryConfirm(id) {
  const cat = DataStore.getCategory(id);
  if (!cat) return;
  const children = DataStore.getChildren(id);

  if (children.length) {
    showModal(`
      <div class="modal-title">${__('categories.delete.title')}</div>
      <p style="color:var(--text-secondary);margin-bottom:12px">${__('categories.delete.hasChildren', escHtml(cat.icon), escHtml(cat.name), children.length)}</p>
      <div class="flex flex-col gap-8 mb-16">
        <button class="btn btn-outline btn-block" onclick="confirmDeleteCategory('${id}','deleteChildren')">${__('categories.delete.deleteChildren')}</button>
        <button class="btn btn-outline btn-block" onclick="showMoveBeforeDelete('${id}')">${__('categories.delete.moveToParent')}</button>
      </div>
      <div class="modal-actions"><button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button></div>
    `);
  } else {
    showModal(`
      <div class="modal-title">${__('categories.delete.confirmTitle')}</div>
      <p style="color:var(--text-secondary);margin-bottom:16px">${__('categories.delete.confirmText', escHtml(cat.icon), escHtml(cat.name))}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button>
        <button class="btn btn-danger" onclick="confirmDeleteCategory('${id}','delete')">${__('categories.delete')}</button>
      </div>
    `);
  }
}

function showMoveBeforeDelete(id) {
  const cat = DataStore.getCategory(id);
  const parentId = cat.parentId;
  showModal(`
    <div class="modal-title">${__('categories.delete.moveTitle')}</div>
    <p class="text-sm text-secondary mb-8">${__('categories.delete.willMoveTo', parentId ? escHtml(DataStore.getCategory(parentId).icon + ' ' + DataStore.getCategory(parentId).name) : __('categories.rootLevel'))}</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="deleteCategoryConfirm('${id}')">${__('categories.back')}</button>
      <button class="btn btn-danger" onclick="confirmDeleteCategory('${id}','moveToParent')">${__('categories.delete.confirm')}</button>
    </div>
  `);
}

function confirmDeleteCategory(id, mode) {
  let done = true;
  if (mode === 'delete' || mode === 'deleteChildren') {
    done = DataStore.deleteCategory(id, { deleteChildren: true });
  } else if (mode === 'moveToParent') {
    const cat = DataStore.getCategory(id);
    // A top-level category has no parent: null means "the children become top-level"
    done = DataStore.deleteCategory(id, { moveToParent: (cat && cat.parentId) || null });
  }
  closeModal();
  // Say so when nothing was deleted — a "deleted" toast over an untouched list is a lie
  if (!done) { showToast(__('categories.deleteFailed'), 'error'); return; }
  showToast(__('categories.deleted'));
  renderCategories();
}

function buildBreadcrumb(cat) {
  // Walk up the parent chain to collect ancestors
  const ancestors = [];
  let current = cat;
  let guard = 0;
  while (current && current.parentId && guard < 20) {
    current = DataStore.getCategory(current.parentId);
    if (current) ancestors.unshift(current);
    guard++;
  }
  
  let html = '<div class="cat-breadcrumb">';
  
  if (ancestors.length <= 2) {
    // Show all ancestors
    ancestors.forEach(a => {
      html += `<span class="crumb-item" onclick="expandAndScrollTo('${a.id}')">${escHtml(a.icon)} ${escHtml(a.name)}</span>`;
      html += '<span class="crumb-sep">/</span>';
    });
  } else {
    // First ancestor
    html += `<span class="crumb-item" onclick="expandAndScrollTo('${ancestors[0].id}')">${escHtml(ancestors[0].icon)} ${escHtml(ancestors[0].name)}</span>`;
    html += '<span class="crumb-sep">/</span>';
    // Ellipsis for hidden levels
    html += '<span class="crumb-item" style="cursor:default;color:var(--text-muted)">⋯</span>';
    html += '<span class="crumb-sep">/</span>';
    // Last ancestor (the direct parent)
    html += `<span class="crumb-item" onclick="expandAndScrollTo('${ancestors[ancestors.length - 1].id}')">${escHtml(ancestors[ancestors.length - 1].icon)} ${escHtml(ancestors[ancestors.length - 1].name)}</span>`;
    html += '<span class="crumb-sep">/</span>';
  }

  // Current category
  html += `<span class="crumb-current">${escHtml(cat.icon)} ${escHtml(cat.name)}</span>`;
  html += '</div>';

  return html;
}

function expandAndScrollTo(catId) {
  // Expand all ancestors so this category becomes visible
  const cat = DataStore.getCategory(catId);
  if (!cat) return;
  
  // Walk up and expand each ancestor
  let current = cat;
  let guard = 0;
  while (current && current.parentId && guard < 30) {
    const parent = DataStore.getCategory(current.parentId);
    if (parent) {
      expandedCategories.add(parent.id);
      current = parent;
    } else break;
    guard++;
  }
  
  // Re-render the tree
  renderCategories();
  
  // Scroll to the target element (after DOM update)
  setTimeout(() => {
    const el = document.querySelector(`.cat-item[data-id="${catId}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 50);
}

function editCategory(catId) {
  const cat = DataStore.getCategory(catId);
  if (!cat) return;
  
  const breadcrumbHtml = buildBreadcrumb(cat);
  
  let html = `<div class="modal-title">${__('categories.edit.title')}</div>`;
  html += breadcrumbHtml;
  
  // Name
  html += `<div class="input-group">
    <label class="input-label">${__('categories.name')}</label>
    <input type="text" id="editCatName" class="input-field" value="${escHtml(cat.name)}">
  </div>`;
  
  // Icon — opens existing changeCategoryIcon modal
  html += `<div class="input-group">
    <label class="input-label">${__('categories.iconLabel')}</label>
    <div style="display:flex;align-items:center;gap:8px;padding:4px 0">
      <span style="font-size:1.5rem">${escHtml(cat.icon)}</span>
      <button class="btn btn-outline btn-sm" onclick="closeModal();setTimeout(function(){changeCategoryIcon('${catId}')},100)">${__('categories.edit.changeIcon')}</button>
    </div>
  </div>`;
  
  // Color — opens existing changeCategoryColor modal
  html += `<div class="input-group">
    <label class="input-label">${__('categories.colorLabel')}</label>
    <div style="display:flex;align-items:center;gap:8px;padding:4px 0">
      <span style="width:22px;height:22px;border-radius:50%;background:${cat.color};display:inline-block;border:1px solid var(--border)"></span>
      <button class="btn btn-outline btn-sm" onclick="closeModal();setTimeout(function(){changeCategoryColor('${catId}')},100)">${__('categories.edit.changeColor')}</button>
    </div>
  </div>`;
  
  // Operations
  html += `<div style="border-top:1px solid var(--border);padding-top:12px;margin-top:12px">
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-outline btn-sm" onclick="closeModal();moveCategory('${catId}')">${__('categories.edit.move')}</button>
      <button class="btn btn-outline btn-sm" onclick="closeModal();mergeCategory('${catId}')">${__('categories.edit.merge')}</button>
      <button class="btn btn-danger btn-sm" onclick="closeModal();deleteCategoryConfirm('${catId}')">${__('categories.edit.delete')}</button>
    </div>
  </div>`;
  
  // Actions
  html += `<div class="modal-actions">
    <button class="btn btn-ghost" onclick="closeModal()">${__('categories.cancel')}</button>
    <button class="btn btn-primary" onclick="saveCategoryEdit('${catId}')">${__('categories.save')}</button>
  </div>`;
  
  showModal(html);
}

function saveCategoryEdit(catId) {
  const name = document.getElementById('editCatName').value.trim();
  if (name) DataStore.updateCategory(catId, { name });
  closeModal();
  showToast(__('categories.renamed'));
  renderCategories();
}

  // === EXPORTS ===
  window.expandedCategories = expandedCategories;
  window.renderCategories = renderCategories;
  window.getBudgetMonth = getBudgetMonth;
  window.buildCategoryTreeHTML = buildCategoryTreeHTML;
  window.saveCategoryBudget = saveCategoryBudget;
  window.mergeCategory = mergeCategory;
  window.buildMergeTargetTree = buildMergeTargetTree;
  window.selectMergeTarget = selectMergeTarget;
  window.confirmMergeCategory = confirmMergeCategory;
  window.toggleCatItem = toggleCatItem;
  window.moveCategoryOrder = moveCategoryOrder;
  window.addRootCategory = addRootCategory;
  window.confirmAddRootCategory = confirmAddRootCategory;
  window.addChildCategory = addChildCategory;
  window.confirmAddChildCategory = confirmAddChildCategory;
  window.renameCategory = renameCategory;
  window.confirmRenameCategory = confirmRenameCategory;
  window.EMOJI_GRID = EMOJI_GRID;
  window.changeCategoryIcon = changeCategoryIcon;
  window.confirmChangeIcon = confirmChangeIcon;
  window.confirmCustomIcon = confirmCustomIcon;
  window.changeCategoryColor = changeCategoryColor;
  window.confirmChangeColor = confirmChangeColor;
  window.confirmCustomColor = confirmCustomColor;
  window.moveCategory = moveCategory;
  window.buildMoveTree = buildMoveTree;
  window.confirmMoveCategory = confirmMoveCategory;
  window.deleteCategoryConfirm = deleteCategoryConfirm;
  window.showMoveBeforeDelete = showMoveBeforeDelete;
  window.confirmDeleteCategory = confirmDeleteCategory;
  window.buildBreadcrumb = buildBreadcrumb;
  window.expandAndScrollTo = expandAndScrollTo;
  window.editCategory = editCategory;
  window.saveCategoryEdit = saveCategoryEdit;

  // === I18N ENTRIES ===
  addI18nEntries({
    'categories.addRoot': { zh: '➕ 添加根分类', en: '➕ Add root category' },
    'categories.addIncomeRoot': { zh: '➕ 添加收入分类', en: '➕ Add income category' },
    'categories.expenseSection': { zh: '💸 支出分类', en: '💸 Expense Categories' },
    'categories.incomeSection': { zh: '💰 收入分类', en: '💰 Income Categories' },
    'categories.incomeSectionHint': { zh: '收入分类不设预算，右侧显示本月实际到账金额', en: 'Income categories have no budget — the right column shows what actually arrived this month' },
    'categories.receivedThisMonth': { zh: '本月到账', en: 'received' },
    'categories.addRootModal.incomeTitle': { zh: '添加收入分类', en: 'Add income category' },
    'categories.headerInfo': { zh: '{0} 个分类 · 点击 ▶ 展开查看子分类 · 预算输入框始终可见 · ', en: '{0} categories · Click ▶ to expand subcategories · Budget inputs always visible · ' },
    'categories.expandAll': { zh: '展开全部', en: 'Expand all' },
    'categories.collapseAll': { zh: '折叠全部', en: 'Collapse all' },
    'categories.toggle': { zh: '展开/折叠', en: 'Expand/Collapse' },
    'categories.addChild': { zh: '添加子分类', en: 'Add subcategory' },
    'categories.moveUp': { zh: '上移', en: 'Move up' },
    'categories.moveDown': { zh: '下移', en: 'Move down' },
    'categories.edit': { zh: '编辑分类', en: 'Edit category' },
    'categories.perMonth': { zh: '/月', en: '/month' },
    'categories.budgetExceedParent': { zh: '⚠️ 子项预算总和 ({0}) 超过了父级预算 ({1})，未保存', en: '⚠️ Sub-budget total ({0}) exceeds parent budget ({1}), not saved' },
    'categories.budgetSaved': { zh: '✅ 预算已保存', en: '✅ Budget saved' },
    'categories.budgetCleared': { zh: 'ℹ️ 预算已清除', en: 'ℹ️ Budget cleared' },
    'categories.merge.title': { zh: '合并分类', en: 'Merge category' },
    'categories.merge.text': { zh: '将 <strong>{0} {1}</strong> 合并到其他分类。<br>所有记录将重新归类到目标分类。', en: 'Merge <strong>{0} {1}</strong> into another category.<br>All records will be re-assigned to the target category.' },
    'categories.merge.selectTarget': { zh: '选择目标分类', en: 'Select target category' },
    'categories.merge.handleChildren': { zh: '处理子分类 ({0} 个)', en: 'Handle subcategories ({0})' },
    'categories.merge.moveChildren': { zh: '将子分类移至目标分类下', en: 'Move subcategories under target' },
    'categories.merge.deleteChildren': { zh: '删除所有子分类', en: 'Delete all subcategories' },
    'categories.cancel': { zh: '取消', en: 'Cancel' },
    'categories.merge.selectFirst': { zh: '请先选择目标分类', en: 'Please select a target category first' },
    'categories.merge.mergeInto': { zh: '合并到 {0}', en: 'Merge into {0}' },
    'categories.merge.selectTargetFirst': { zh: '请选择目标分类', en: 'Please select a target category' },
    'categories.merge.cannotSelf': { zh: '不能合并到自身', en: 'Cannot merge into itself' },
    'categories.merge.cannotDescendant': { zh: '不能合并到它自己的子分类里', en: 'Can\'t merge a category into one of its own sub-categories' },
    'categories.deleteFailed': { zh: '没能删除这个分类，请再试一次', en: 'Couldn\'t delete this category. Please try again.' },
    'categories.notFound': { zh: '分类不存在', en: 'Category not found' },
    'categories.merge.complete': { zh: '✅ 合并完成，已更新 {0} 条记录', en: '✅ Merge complete, updated {0} records' },
    'categories.addRootModal.title': { zh: '添加根分类', en: 'Add root category' },
    'categories.name': { zh: '名称', en: 'Name' },
    'categories.namePlaceholder': { zh: '分类名称', en: 'Category name' },
    'categories.icon': { zh: '图标 (Emoji)', en: 'Icon (Emoji)' },
    'categories.iconPlaceholder': { zh: '输入 emoji', en: 'Enter emoji' },
    'categories.add': { zh: '添加', en: 'Add' },
    'categories.nameRequired': { zh: '请输入分类名称', en: 'Please enter a category name' },
    'categories.added': { zh: '✅ 分类已添加', en: '✅ Category added' },
    'categories.addChildModal.title': { zh: '添加子分类', en: 'Add subcategory' },
    'categories.childNamePlaceholder': { zh: '子分类名称', en: 'Subcategory name' },
    'categories.childAdded': { zh: '✅ 子分类已添加', en: '✅ Subcategory added' },
    'categories.rename.title': { zh: '重命名', en: 'Rename' },
    'categories.save': { zh: '保存', en: 'Save' },
    'categories.renamed': { zh: '✅ 名称已更新', en: '✅ Name updated' },
    'categories.iconPicker.title': { zh: '选择图标 — {0}', en: 'Select icon — {0}' },
    'categories.iconPicker.custom': { zh: '自定义图标 (任意 Emoji / 文字)', en: 'Custom icon (any emoji / text)' },
    'categories.iconPicker.presets': { zh: '或从常用图标中选择', en: 'Or pick a preset' },
    'categories.iconPicker.apply': { zh: '应用', en: 'Apply' },
    'categories.iconPicker.invalid': { zh: '请输入图标', en: 'Please enter an icon' },
    'categories.iconUpdated': { zh: '✅ 图标已更新', en: '✅ Icon updated' },
    'categories.colorPicker.title': { zh: '选择颜色 — {0}', en: 'Select color — {0}' },
    'categories.colorPicker.custom': { zh: '自定义颜色 (HEX)', en: 'Custom color (HEX)' },
    'categories.colorPicker.placeholder': { zh: '#RRGGBB', en: '#RRGGBB' },
    'categories.colorPicker.apply': { zh: '应用', en: 'Apply' },
    'categories.colorUpdated': { zh: '✅ 颜色已更新', en: '✅ Color updated' },
    'categories.colorPicker.invalidHex': { zh: '请输入有效HEX颜色', en: 'Please enter a valid HEX color' },
    'categories.move.title': { zh: '移动分类 — {0} {1}', en: 'Move category — {0} {1}' },
    'categories.move.text': { zh: '选择目标父分类（留空则移至根级别）', en: 'Select target parent (leave empty to move to root level)' },
    'categories.move.toRoot': { zh: '移至根级别', en: 'Move to root level' },
    'categories.move.circularRef': { zh: '不能将分类移到自己或子分类下', en: 'Cannot move category under itself or its descendants' },
    'categories.moved': { zh: '✅ 分类已移动', en: '✅ Category moved' },
    'categories.delete.title': { zh: '删除分类', en: 'Delete category' },
    'categories.delete.hasChildren': { zh: '分类 "{0} {1}" 有 {2} 个子分类，如何处理？', en: 'Category "{0} {1}" has {2} subcategories. How to proceed?' },
    'categories.delete.deleteChildren': { zh: '🗑️ 同时删除所有子分类', en: '🗑️ Delete all subcategories too' },
    'categories.delete.moveToParent': { zh: '📦 将子分类移至上级', en: '📦 Move subcategories to parent' },
    'categories.delete.confirmTitle': { zh: '确认删除', en: 'Confirm delete' },
    'categories.delete.confirmText': { zh: '确定要删除分类 "{0} {1}" 吗？', en: 'Are you sure you want to delete category "{0} {1}"?' },
    'categories.delete': { zh: '删除', en: 'Delete' },
    'categories.delete.moveTitle': { zh: '移动子分类', en: 'Move subcategories' },
    'categories.delete.willMoveTo': { zh: '子分类将被移至：{0}', en: 'Subcategories will be moved to: {0}' },
    'categories.rootLevel': { zh: '根级别', en: 'Root level' },
    'categories.back': { zh: '返回', en: 'Back' },
    'categories.delete.confirm': { zh: '确认删除', en: 'Confirm delete' },
    'categories.deleted': { zh: '✅ 分类已删除', en: '✅ Category deleted' },
    'categories.edit.title': { zh: '编辑分类', en: 'Edit category' },
    'categories.iconLabel': { zh: '图标', en: 'Icon' },
    'categories.edit.changeIcon': { zh: '🎨 更改图标', en: '🎨 Change icon' },
    'categories.colorLabel': { zh: '颜色', en: 'Color' },
    'categories.colorInherited': { zh: '继承自「{0}」，创建后可单独修改', en: 'Inherited from "{0}" — changeable after creation' },
    'categories.edit.changeColor': { zh: '🌈 更改颜色', en: '🌈 Change color' },
    'categories.edit.move': { zh: '📦 移动到…', en: '📦 Move to…' },
    'categories.edit.merge': { zh: '🔀 合并到…', en: '🔀 Merge to…' },
    'categories.edit.delete': { zh: '🗑️ 删除', en: '🗑️ Delete' }
  });
})();
