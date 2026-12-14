/* ============================================================
   MOTION & MICRO-INTERACTION ENGINE (Zero Dependencies)
   - Sliding highlight pills for sidebar, bottom nav & segmented switches
   - Cross-rerender FLIP highlight transfer for switches inside innerHTML pages
   - Smart tabular number rolling & progress bar growth animation
   - Tactile pointer ripple & smooth theme transition helpers
   - 100% no-op under jsdom or prefers-reduced-motion
   ============================================================ */
(function() {
'use strict';

const TAB_ORDER = ['overview', 'add', 'records', 'categories', 'stats', 'report', 'whatif', 'settings'];

function isJsdom() {
  try {
    return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
  } catch (e) {
    return true;
  }
}

function prefersReducedMotion() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) {
    return false;
  }
}

function canAnimate() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof requestAnimationFrame !== 'function') return false;
  if (isJsdom() || prefersReducedMotion()) return false;
  return true;
}

/* ============================================================
   1. SLIDING NAV PILLS (Desktop Sidebar & Mobile Bottom Nav)
   ============================================================ */
let navInitialized = { sidebar: false, bottom: false };

function syncSidebarPill(immediate) {
  const nav = document.getElementById('sidebarNav');
  if (!nav) return;
  const active = nav.querySelector('.sidebar-item.active');
  if (!active || nav.offsetParent === null) return;

  let pill = nav.querySelector(':scope > .motion-sidebar-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'motion-sidebar-pill no-anim';
    pill.setAttribute('aria-hidden', 'true');
    nav.insertBefore(pill, nav.firstChild);
    nav.classList.add('has-motion-pill');
  }

  const top = active.offsetTop;
  const height = active.offsetHeight;
  if (!height) return;

  const noAnim = immediate || !navInitialized.sidebar;
  if (noAnim) pill.classList.add('no-anim');
  pill.style.transform = 'translate3d(0, ' + top + 'px, 0)';
  pill.style.height = height + 'px';
  pill.classList.add('ready');

  if (noAnim) {
    navInitialized.sidebar = true;
    requestAnimationFrame(function() {
      pill.classList.remove('no-anim');
    });
  }
}

function syncBottomPill(immediate) {
  const nav = document.getElementById('bottomNav');
  if (!nav) return;
  const active = nav.querySelector('.nav-item.active');
  if (!active || nav.offsetParent === null) return;

  let pill = nav.querySelector(':scope > .motion-bottom-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'motion-bottom-pill no-anim';
    pill.setAttribute('aria-hidden', 'true');
    nav.insertBefore(pill, nav.firstChild);
    nav.classList.add('has-motion-pill');
  }

  const inset = 3;
  const left = active.offsetLeft + inset;
  const width = Math.max(0, active.offsetWidth - inset * 2);
  if (!width) return;

  const noAnim = immediate || !navInitialized.bottom;
  if (noAnim) pill.classList.add('no-anim');
  pill.style.transform = 'translate3d(' + left + 'px, 0, 0)';
  pill.style.width = width + 'px';
  pill.classList.add('ready');

  if (noAnim) {
    navInitialized.bottom = true;
    requestAnimationFrame(function() {
      pill.classList.remove('no-anim');
    });
  }
}

function syncNavPills(immediate) {
  if (!canAnimate()) return;
  syncSidebarPill(immediate);
  syncBottomPill(immediate);
}

/* ============================================================
   2. SEGMENTED CONTROLS — PERSISTENT SLIDING PILL
   ============================================================ */
function isSegmentedItemActive(item) {
  if (!item) return false;
  if (item.classList.contains('active') || item.classList.contains('btn-primary') ||
      item.classList.contains('btn-success') || item.classList.contains('btn-danger')) {
    return true;
  }
  const bg = (item.style && item.style.background) || '';
  if (bg.indexOf('primary') !== -1 || bg.indexOf('99, 102, 241') !== -1 || bg.indexOf('129, 140, 248') !== -1) {
    return true;
  }
  return false;
}

function resolvePillColor(activeItem) {
  if (!activeItem) return 'var(--primary)';
  if (activeItem.id === 'addTypeIncome' || activeItem.id === 'editTypeIncome') {
    return 'var(--success)';
  }
  if (activeItem.classList.contains('btn-success')) return 'var(--success)';
  if (activeItem.classList.contains('btn-danger')) return 'var(--danger)';
  return 'var(--primary)';
}

function syncOneSegmentedHost(host, itemSelector) {
  if (!host || host.offsetParent === null) return;
  const items = Array.prototype.slice.call(host.querySelectorAll(itemSelector));
  if (items.length < 2) return;

  let activeItem = null;
  for (let i = 0; i < items.length; i++) {
    if (isSegmentedItemActive(items[i])) {
      activeItem = items[i];
      break;
    }
  }
  if (!activeItem) return;

  host.classList.add('motion-seg-host');
  let pill = host.querySelector(':scope > .motion-seg-pill');
  const isNew = !pill;
  if (isNew) {
    pill = document.createElement('div');
    pill.className = 'motion-seg-pill no-anim';
    pill.setAttribute('aria-hidden', 'true');
    host.insertBefore(pill, host.firstChild);
  }

  for (let i = 0; i < items.length; i++) {
    items[i].classList.toggle('motion-seg-active', items[i] === activeItem);
  }

  const left = activeItem.offsetLeft;
  const top = activeItem.offsetTop;
  const width = activeItem.offsetWidth;
  const height = activeItem.offsetHeight;
  if (!width || !height) return;

  const cs = window.getComputedStyle ? getComputedStyle(activeItem) : null;
  pill.style.transform = 'translate3d(' + left + 'px, ' + top + 'px, 0)';
  pill.style.width = width + 'px';
  pill.style.height = height + 'px';
  pill.style.backgroundColor = resolvePillColor(activeItem);
  if (cs && cs.borderRadius) pill.style.borderRadius = cs.borderRadius;

  if (isNew) {
    requestAnimationFrame(function() {
      pill.classList.remove('no-anim');
    });
  }
}

function syncSegmentedGroups(root) {
  if (!canAnimate()) return;
  const scope = root || document;

  // Add / Edit record expense-vs-income toggle
  scope.querySelectorAll('[role="group"]').forEach(function(g) {
    if (g.querySelector('#addTypeExpense, #editTypeExpense')) {
      syncOneSegmentedHost(g, 'button.btn');
    }
  });

  // Stats chart view switcher (Pie/Waffle/Treemap) & Hierarchy level (1/2/All)
  scope.querySelectorAll('.view-toggle-btn-group').forEach(function(g) {
    syncOneSegmentedHost(g, '[data-cat-view], [data-hier-level]');
  });

  // Stats cat waffle density 1..5
  const density = scope.querySelector ? scope.querySelector('#catWaffleDensity') : null;
  if (density && density.style.display !== 'none') {
    syncOneSegmentedHost(density, '[data-cat-density]');
  }

  // Purchase plans mode switcher (save / borrow / credit)
  const planModes = scope.querySelector ? scope.querySelector('#planModeGroup') : null;
  if (planModes) {
    syncOneSegmentedHost(planModes, '.plan-mode-btn');
  }
}

/* ============================================================
   3. CROSS-RERENDER FLIP HIGHLIGHT TRANSFER
      (For switch groups inside pages/modals that rebuild innerHTML)
   ============================================================ */
let pendingFlip = null;

function getFlipGroupKey(container) {
  if (!container) return null;
  if (container.classList.contains('split-tabs')) return 'split-tabs';
  const page = container.closest('.page-section, #modalContent');
  if (!page) return null;
  const parentId = page.id || 'root';
  const groups = Array.prototype.slice.call(page.querySelectorAll('.flex, .split-tabs'));
  const idx = groups.indexOf(container);
  return parentId + ':grp:' + idx;
}

function findActiveInGroup(container) {
  if (!container) return null;
  return container.querySelector(':scope > .btn-primary, :scope > .split-tab.active, :scope > .view-toggle-btn.active');
}

function captureFlipOnClick(e) {
  if (!canAnimate()) return;
  const target = e.target && e.target.closest ? e.target.closest('button, label.btn, .split-tab') : null;
  if (!target) return;
  const container = target.parentElement;
  if (!container) return;
  // Skip groups already handled by persistent sliding pill
  if (container.classList.contains('motion-seg-host')) return;
  if (container.id === 'planModeGroup') return;
  if (container.getAttribute('role') === 'group' && container.querySelector('#addTypeExpense, #editTypeExpense')) return;

  const prevActive = findActiveInGroup(container);
  if (!prevActive || prevActive === target) return;
  // Must be a toggle/radio-like sibling group (2..8 items)
  const siblings = container.querySelectorAll(':scope > button, :scope > label.btn, :scope > .split-tab');
  if (siblings.length < 2 || siblings.length > 8) return;

  const rect = prevActive.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const cs = getComputedStyle(prevActive);
  pendingFlip = {
    key: getFlipGroupKey(container),
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    bg: cs.backgroundColor || 'var(--primary)',
    radius: cs.borderRadius || '8px',
    ts: Date.now()
  };
}

function flushFlip() {
  if (!pendingFlip || !canAnimate()) {
    pendingFlip = null;
    return;
  }
  const snap = pendingFlip;
  if (Date.now() - snap.ts > 450) {
    pendingFlip = null;
    return;
  }

  let newActive = null;
  if (snap.key === 'split-tabs') {
    const tabs = document.querySelector('#modalContent .split-tabs');
    if (tabs) newActive = findActiveInGroup(tabs);
  } else if (snap.key) {
    const parts = snap.key.split(':grp:');
    const host = document.getElementById(parts[0]);
    const idx = parseInt(parts[1], 10);
    if (host && !isNaN(idx)) {
      const groups = host.querySelectorAll('.flex, .split-tabs');
      if (groups[idx]) newActive = findActiveInGroup(groups[idx]);
    }
  }

  if (!newActive) return;
  const newRect = newActive.getBoundingClientRect();
  if (!newRect.width || !newRect.height) return;

  const dx = snap.rect.left - newRect.left;
  const dy = snap.rect.top - newRect.top;
  if (Math.abs(dx) < 2 && Math.abs(dy) < 2) {
    pendingFlip = null;
    return;
  }

  pendingFlip = null;

  const ghost = document.createElement('div');
  ghost.className = 'motion-flip-ghost';
  ghost.style.left = snap.rect.left + 'px';
  ghost.style.top = snap.rect.top + 'px';
  ghost.style.width = snap.rect.width + 'px';
  ghost.style.height = snap.rect.height + 'px';
  ghost.style.backgroundColor = snap.bg;
  ghost.style.borderRadius = snap.radius;
  document.body.appendChild(ghost);

  // Temporarily make target button bg transparent while ghost slides into place
  const origBg = newActive.style.backgroundColor;
  const origBorder = newActive.style.borderColor;
  const origZ = newActive.style.zIndex;
  const origPos = newActive.style.position;
  newActive.style.position = 'relative';
  newActive.style.zIndex = '901';
  newActive.style.backgroundColor = 'transparent';
  newActive.style.borderColor = 'transparent';

  requestAnimationFrame(function() {
    ghost.style.transition = 'transform 320ms var(--ease-spring), width 280ms var(--ease-spring), height 240ms var(--ease-out-expo)';
    ghost.style.transform = 'translate3d(' + (-dx) + 'px, ' + (-dy) + 'px, 0)';
    ghost.style.width = newRect.width + 'px';
    ghost.style.height = newRect.height + 'px';

    setTimeout(function() {
      if (newActive && newActive.isConnected) {
        newActive.style.backgroundColor = origBg;
        newActive.style.borderColor = origBorder;
        newActive.style.zIndex = origZ;
        newActive.style.position = origPos;
      }
      ghost.style.transition = 'opacity 100ms ease';
      ghost.style.opacity = '0';
      setTimeout(function() { ghost.remove(); }, 110);
    }, 310);
  });
}

/* ============================================================
   4. SMART NUMBER ROLLING & PROGRESS BAR GROWTH
   ============================================================ */
const numberMemory = new Map();
const activeRafMap = new WeakMap();
const barMemory = new Map();

const NUMBER_SELECTORS = [
  '.text-xl.font-bold',
  '.text-2xl.font-bold',
  '.text-lg.font-bold',
  '.savings-value',
  '.savings-pct',
  '.bills-total-amount',
  '.plan-headline-num',
  '.plan-headline-pct',
  '.plan-stat b',
  '.plan-forecast-grid b',
  '.whatif-summary-card .font-bold',
  '#recordsCount',
  '#batchCount',
  '#page-overview .grid-2 .text-sm.text-secondary',
  '#page-report .grid-2 .text-sm.text-secondary'
].join(',');

// Matches numbers like 1,234.56 or 78.5 or 42 while ignoring dates (2026-12-14, 12/14)
const NUM_REGEX = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

function looksLikeDateOrNonMetric(str) {
  if (!str || !/\d/.test(str)) return true;
  // Pure date range or calendar stamp without currency / percent
  if (/^\s*\d{4}[-/年]\d{1,2}/.test(str) && str.indexOf('RM') === -1 && str.indexOf('%') === -1) {
    return true;
  }
  return false;
}

function parseTextTokens(text) {
  if (looksLikeDateOrNonMetric(text)) return null;
  const parts = [];
  const nums = [];
  let lastIdx = 0;
  NUM_REGEX.lastIndex = 0;
  let m;
  while ((m = NUM_REGEX.exec(text)) !== null) {
    // Skip if part of YYYY-MM-DD or YYYY/MM/DD date token
    const prevChar = m.index > 0 ? text[m.index - 1] : '';
    const nextChar = text[m.index + m[0].length] || '';
    const isDatePart =
      (m[0].length === 4 && (nextChar === '-' || nextChar === '/' || nextChar === '年')) ||
      ((prevChar === '-' || prevChar === '/') && (nextChar === '-' || nextChar === '/' || /\d{4}[-/]$/.test(text.slice(0, m.index))));
    if (isDatePart) continue;

    const raw = m[0];
    const clean = raw.replace(/,/g, '');
    const val = parseFloat(clean);
    if (isNaN(val)) continue;

    // Check sign immediately before number (or before currency prefix like -RM / −RM)
    const before = text.slice(lastIdx, m.index);
    const hasCommas = raw.indexOf(',') !== -1;
    const dotIdx = clean.indexOf('.');
    const decimals = dotIdx === -1 ? 0 : (clean.length - dotIdx - 1);

    // Detect negative prefix just before currency/number
    const negMatch = /([−-])\s*(?:RM\s*)?$/.exec(before);
    const isNeg = !!negMatch;
    const signedVal = isNeg ? -val : val;

    parts.push({ type: 'text', value: before });
    parts.push({
      type: 'num',
      target: signedVal,
      absTarget: val,
      hasSignInPrefix: isNeg,
      decimals: decimals,
      hasCommas: hasCommas
    });
    nums.push(signedVal);
    lastIdx = m.index + raw.length;
  }
  if (!nums.length) return null;
  parts.push({ type: 'text', value: text.slice(lastIdx) });
  return { parts: parts, nums: nums };
}

function formatRolledNumber(val, token) {
  const abs = Math.abs(val);
  let str = token.decimals > 0 ? abs.toFixed(token.decimals) : String(Math.round(abs));
  if (token.hasCommas || abs >= 1000) {
    const segs = str.split('.');
    segs[0] = segs[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    str = segs.join('.');
  }
  return str;
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function getDirectTextNodes(el) {
  const out = [];
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 3 && n.nodeValue && /\d/.test(n.nodeValue)) {
      out.push(n);
    }
  }
  return out;
}

function rollTextNode(node, parentEl, parsed, fromNums, duration, shouldPulse) {
  const prevRaf = activeRafMap.get(parentEl);
  if (prevRaf) cancelAnimationFrame(prevRaf);

  const start = performance.now();
  const numTokens = parsed.parts.filter(function(p) { return p.type === 'num'; });

  // Render first frame immediately so there is no flash of final -> initial -> final
  function renderFrame(progress) {
    let ni = 0;
    let out = '';
    for (let i = 0; i < parsed.parts.length; i++) {
      const part = parsed.parts[i];
      if (part.type === 'text') {
        out += part.value;
      } else {
        const from = fromNums[ni];
        const to = part.absTarget;
        const cur = from + (to - from) * progress;
        out += formatRolledNumber(cur, part);
        ni++;
      }
    }
    if (node.parentNode) {
      node.nodeValue = out;
    }
  }

  function step(now) {
    const rawT = Math.min(1, (now - start) / duration);
    const eased = easeOutQuart(rawT);
    renderFrame(eased);
    if (rawT < 1 && parentEl.isConnected) {
      const id = requestAnimationFrame(step);
      activeRafMap.set(parentEl, id);
    } else {
      renderFrame(1);
      activeRafMap.delete(parentEl);
      if (shouldPulse && parentEl.isConnected) {
        parentEl.classList.remove('motion-num-pulse');
        // Force restart only for single-line inline/metric nodes without breaking layout
        if (parentEl.children.length === 0) {
          void parentEl.offsetWidth;
          parentEl.classList.add('motion-num-pulse');
        }
      }
    }
  }

  // Only start if at least one number actually differs
  let hasDiff = false;
  for (let i = 0; i < numTokens.length; i++) {
    if (Math.abs(fromNums[i] - numTokens[i].absTarget) > 0.005) {
      hasDiff = true;
      break;
    }
  }
  if (!hasDiff) return;

  renderFrame(0);
  const rafId = requestAnimationFrame(step);
  activeRafMap.set(parentEl, rafId);
}

function rollNumbers(root, scope, isNavigation) {
  if (!canAnimate() || !root) return;
  const scopeKey = scope || root.id || 'global';
  const els = root.querySelectorAll(NUMBER_SELECTORS);
  if (!els.length) return;

  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (el.offsetParent === null) continue;
    const textNodes = getDirectTextNodes(el);
    if (!textNodes.length) continue;

    // Roll primary numeric direct text node
    const node = textNodes[0];
    const parsed = parseTextTokens(node.nodeValue);
    if (!parsed) continue;

    const key = scopeKey + ':' + (el.id || i) + ':' + parsed.nums.length;
    const prev = numberMemory.get(key);
    const absTargets = parsed.parts.filter(function(p) { return p.type === 'num'; }).map(function(p) { return p.absTarget; });

    let fromNums = null;
    let duration = 380;
    let shouldPulse = false;

    if (prev && prev.abs.length === absTargets.length) {
      let changed = false;
      for (let j = 0; j < absTargets.length; j++) {
        if (Math.abs(prev.abs[j] - absTargets[j]) > 0.005) {
          changed = true;
          break;
        }
      }
      if (changed) {
        fromNums = prev.abs.slice();
        duration = 430;
        shouldPulse = true;
      } else if (isNavigation) {
        // Gentle entrance lift on page visit
        fromNums = absTargets.map(function(v) { return v * 0.78; });
        duration = 320;
      }
    } else {
      // First appearance: graceful short glide from 75% to 100% (never flashy 0-to-N)
      fromNums = absTargets.map(function(v) { return v > 0 ? v * 0.76 : 0; });
      duration = 320;
    }

    numberMemory.set(key, { abs: absTargets.slice(), signed: parsed.nums.slice() });
    if (fromNums) {
      rollTextNode(node, el, parsed, fromNums, duration, shouldPulse);
    }
  }
}

function animateBars(root, scope, isNavigation) {
  if (!canAnimate() || !root) return;
  const scopeKey = scope || root.id || 'global';
  const bars = root.querySelectorAll('.budget-bar-fill, .whatif-progress-fill, .savings-bar-fill, .plan-bar-fill, .plan-bar-forecast');
  if (!bars.length) return;

  const updates = [];
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (bar.offsetParent === null) continue;
    const targetWidth = bar.style.width;
    if (!targetWidth) continue;

    const key = scopeKey + ':bar:' + i + ':' + bar.className;
    const prevWidth = barMemory.get(key);
    barMemory.set(key, targetWidth);

    const startWidth = (!prevWidth || isNavigation) ? '0%' : prevWidth;
    if (startWidth === targetWidth) continue;

    updates.push({ bar: bar, from: startWidth, to: targetWidth });
  }

  if (!updates.length) return;

  for (let i = 0; i < updates.length; i++) {
    const u = updates[i];
    u.bar.style.transition = 'none';
    u.bar.style.width = u.from;
  }

  requestAnimationFrame(function() {
    // Force single batch reflow
    void document.body.offsetWidth;
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      u.bar.style.transition = '';
      u.bar.style.width = u.to;
    }
  });
}

function applyCardStagger(pageEl) {
  if (!canAnimate() || !pageEl) return;
  const children = pageEl.children;
  let idx = 0;
  for (let i = 0; i < children.length && idx < 6; i++) {
    const child = children[i];
    if (!child || child.nodeType !== 1) continue;
    child.classList.remove('motion-stagger');
    child.style.setProperty('--stagger-delay', (idx * 24) + 'ms');
    child.classList.add('motion-stagger');
    idx++;
  }
}

/* ============================================================
   5. TACTILE POINTER RIPPLE
   ============================================================ */
const RIPPLE_SELECTOR = [
  '.btn',
  '.sidebar-item',
  '.nav-item',
  '.view-toggle-btn',
  '.split-tab',
  '.plan-mode-btn',
  '.guide-btn',
  '.cloud-pill',
  '.pred-card-switch',
  '.settings-nav-card',
  '.money-bar button',
  '.cat-btn',
  '.budget-toggle',
  '.cl-arrow'
].join(',');

function spawnRipple(e) {
  if (!canAnimate()) return;
  if (e.button && e.button !== 0) return;
  const target = e.target && e.target.closest ? e.target.closest(RIPPLE_SELECTOR) : null;
  if (!target || target.disabled || target.classList.contains('cat-action-off')) return;

  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const size = Math.max(rect.width, rect.height) * 2.1;
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  // Ensure overflow containment without disturbing layout
  const cs = getComputedStyle(target);
  if (cs.position === 'static') target.style.position = 'relative';
  if (cs.overflow === 'visible') target.style.overflow = 'hidden';

  const ripple = document.createElement('span');
  ripple.className = 'motion-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.width = size + 'px';
  ripple.style.height = size + 'px';
  ripple.style.left = x + 'px';
  ripple.style.top = y + 'px';

  target.appendChild(ripple);
  setTimeout(function() {
    if (ripple.parentNode) ripple.remove();
  }, 460);
}

/* ============================================================
   6. ROUTE TRANSITIONS & MUTATION OBSERVER AUTO-SYNC
   ============================================================ */
let pendingSyncFrame = 0;
let dirtyTargets = new Set();
let lastNavTs = 0;

function scheduleSync(target) {
  if (!canAnimate()) return;
  if (target) dirtyTargets.add(target);
  if (pendingSyncFrame) return;
  pendingSyncFrame = requestAnimationFrame(function() {
    pendingSyncFrame = 0;
    flushFlip();
    const skipNavDup = (performance.now() - lastNavTs) < 60;
    dirtyTargets.forEach(function(t) {
      if (!t || !t.isConnected) return;
      syncSegmentedGroups(t);
      if (skipNavDup && t.id === 'mainContent') return;
      const activePage = t.id === 'mainContent'
        ? t.querySelector('.page-section.active')
        : t;
      if (activePage) {
        rollNumbers(activePage, activePage.id || 'modal', false);
        animateBars(activePage, activePage.id || 'modal', false);
      }
    });
    dirtyTargets.clear();
  });
}

function onNavigate(tab, prevTab) {
  if (!canAnimate()) return;
  lastNavTs = performance.now();
  const pageEl = document.getElementById('page-' + tab);
  const titleEl = document.getElementById('pageTitle');

  // Direction-aware page transition
  if (pageEl) {
    pageEl.classList.remove('page-enter-forward', 'page-enter-backward');
    const fromIdx = TAB_ORDER.indexOf(prevTab);
    const toIdx = TAB_ORDER.indexOf(tab);
    if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
      void pageEl.offsetWidth;
      pageEl.classList.add(toIdx > fromIdx ? 'page-enter-forward' : 'page-enter-backward');
    }
    applyCardStagger(pageEl);
  }

  // Smooth title swap
  if (titleEl && prevTab && prevTab !== tab) {
    titleEl.classList.remove('title-swap');
    void titleEl.offsetWidth;
    titleEl.classList.add('title-swap');
  }

  // Slide nav highlight pill & kick off segmented + number roll + bars
  requestAnimationFrame(function() {
    syncNavPills(false);
    if (pageEl) {
      syncSegmentedGroups(pageEl);
      rollNumbers(pageEl, pageEl.id, true);
      animateBars(pageEl, pageEl.id, true);
    }
  });
}

function startThemeTransition() {
  if (!canAnimate()) return;
  document.documentElement.classList.add('theme-transitioning');
  clearTimeout(window._themeTransTimer);
  window._themeTransTimer = setTimeout(function() {
    document.documentElement.classList.remove('theme-transitioning');
  }, 290);
}

function initMotion() {
  if (!canAnimate()) return;
  if (window._motionEngineReady) return;
  window._motionEngineReady = true;

  document.addEventListener('click', captureFlipOnClick, true);
  document.addEventListener('pointerdown', spawnRipple, { passive: true });

  // Observe dynamic renders inside #mainContent and #modalContent
  if (typeof MutationObserver === 'function') {
    const mainEl = document.getElementById('mainContent');
    const modalEl = document.getElementById('modalContent');
    const obs = new MutationObserver(function(mutations) {
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        if (!t || !t.closest) continue;
        // Ignore our own injected pill/ripple nodes
        const added = mutations[i].addedNodes;
        let onlyMotion = added.length > 0;
        for (let j = 0; j < added.length; j++) {
          const n = added[j];
          if (!(n.nodeType === 1 && n.className && typeof n.className === 'string' &&
                n.className.indexOf('motion-') !== -1)) {
            onlyMotion = false;
            break;
          }
        }
        if (onlyMotion) continue;

        if (modalEl && modalEl.contains(t)) {
          scheduleSync(modalEl);
        } else if (mainEl && mainEl.contains(t)) {
          scheduleSync(mainEl);
        }
      }
    });
    if (mainEl) obs.observe(mainEl, { childList: true, subtree: true });
    if (modalEl) obs.observe(modalEl, { childList: true, subtree: true });
  }

  // Keep nav & segmented pills aligned on resize
  let resizeRaf = 0;
  window.addEventListener('resize', function() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(function() {
      syncNavPills(true);
      syncSegmentedGroups(document);
    });
  }, { passive: true });

  // Initial sync after first paint
  requestAnimationFrame(function() {
    syncNavPills(true);
    syncSegmentedGroups(document);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMotion);
} else {
  initMotion();
}

window.MotionEngine = {
  canAnimate: canAnimate,
  syncNavPills: syncNavPills,
  syncSegmented: syncSegmentedGroups,
  rollNumbers: rollNumbers,
  animateBars: animateBars,
  onNavigate: onNavigate,
  startThemeTransition: startThemeTransition
};
})();
