/* ============================================================
   CANVAS DRAWING HELPERS
   ============================================================ */
(function() {
'use strict';

const ringProgressMem = new Map();
const ringRafMap = new Map();
const sparkRafMap = new Map();

function canAnimateCanvas() {
  return !!(window.MotionEngine && typeof window.MotionEngine.canAnimate === 'function' && window.MotionEngine.canAnimate());
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function renderRingFrame(ctx, cssSize, tc, progress, color, label, overspendColor) {
  const cx = cssSize / 2, cy = cssSize / 2, r = cssSize * 0.38, lineW = cssSize * 0.1;

  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = tc.border;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const normalProgress = Math.min(Math.max(progress, 0), 1);

  // Normal progress (up to 100%)
  if (normalProgress > 0) {
    const endAngle = startAngle + Math.PI * 2 * normalProgress;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Overspend portion (beyond 100%) in red
  if (progress > 1) {
    const overshoot = Math.min(progress - 1, 1);
    const overStart = startAngle + Math.PI * 2 * normalProgress;
    const overEnd = overStart + Math.PI * 2 * overshoot;
    ctx.beginPath();
    ctx.arc(cx, cy, r, overStart, overEnd);
    ctx.strokeStyle = overspendColor || '#EF4444';
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Label
  ctx.fillStyle = progress > 1 ? (overspendColor || '#EF4444') : color;
  ctx.font = `bold ${cssSize * 0.16}px -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy);
}

function drawRing(canvasId, progress, color, label, overspendColor) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return; // Fixed: guard against null canvas (m7)
  const ctx = canvas.getContext('2d');
  if (!ctx) return; // Fixed: guard against missing canvas context (m7)
  const tc = getThemeColors();
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const cssSize = rect.width || 160;
  const bufferSize = Math.round(cssSize * dpr);
  if (canvas.width !== bufferSize || canvas.height !== bufferSize) {
    canvas.width = bufferSize;
    canvas.height = bufferSize;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const prevRaf = ringRafMap.get(canvasId);
  if (prevRaf) {
    cancelAnimationFrame(prevRaf);
    ringRafMap.delete(canvasId);
  }

  const targetProgress = isFinite(progress) ? Math.max(0, progress) : 0;
  const prevProgress = ringProgressMem.has(canvasId) ? ringProgressMem.get(canvasId) : 0;
  ringProgressMem.set(canvasId, targetProgress);

  if (!canAnimateCanvas() || Math.abs(targetProgress - prevProgress) < 0.002) {
    renderRingFrame(ctx, cssSize, tc, targetProgress, color, label, overspendColor);
    return;
  }

  // Interpolate numeric percentage label smoothly alongside the arc when label ends with %
  const pctMatch = /^(-?\d+(?:\.\d+)?)%$/.exec(String(label || '').trim());
  const targetPctNum = pctMatch ? parseFloat(pctMatch[1]) : null;
  const pctDecimals = pctMatch && pctMatch[1].indexOf('.') !== -1 ? pctMatch[1].split('.')[1].length : 0;
  const startPctNum = targetPctNum !== null ? (prevProgress * 100) : null;

  const duration = 520;
  const start = performance.now();

  function step(now) {
    if (!canvas.isConnected) {
      ringRafMap.delete(canvasId);
      return;
    }
    const rawT = Math.min(1, (now - start) / duration);
    const eased = easeOutCubic(rawT);
    const curProg = prevProgress + (targetProgress - prevProgress) * eased;
    let frameLabel = label;
    if (targetPctNum !== null && rawT < 1) {
      const curPct = startPctNum + (targetPctNum - startPctNum) * eased;
      frameLabel = (pctDecimals > 0 ? curPct.toFixed(pctDecimals) : Math.round(curPct)) + '%';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderRingFrame(ctx, cssSize, tc, curProg, color, frameLabel, overspendColor);
    if (rawT < 1) {
      ringRafMap.set(canvasId, requestAnimationFrame(step));
    } else {
      ringRafMap.delete(canvasId);
    }
  }

  ringRafMap.set(canvasId, requestAnimationFrame(step));
}

function renderSparklineFrame(ctx, cw, chartH, data, reveal) {
  ctx.clearRect(0, 0, cw, chartH);
  const maxVal = Math.max(...data.map(d => d.total), 0.01);
  const minVal = 0;
  const padding = { top: 8, bottom: 8, left: 8, right: 8 };
  const plotW = cw - padding.left - padding.right;
  const plotH = chartH - padding.top - padding.bottom;
  const denom = Math.max(1, data.length - 1);

  ctx.save();
  if (reveal < 1) {
    ctx.beginPath();
    ctx.rect(0, 0, padding.left + plotW * reveal + 6, chartH);
    ctx.clip();
  }

  // Draw line
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = padding.left + (i / denom) * plotW;
    const y = padding.top + plotH - ((d.total - minVal) / (maxVal - minVal)) * plotH;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#6366F1';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Fill area
  const lastIdx = data.length - 1;
  const lastX = padding.left + (lastIdx / denom) * plotW;
  ctx.lineTo(lastX, padding.top + plotH);
  ctx.lineTo(padding.left, padding.top + plotH);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + plotH);
  grad.addColorStop(0, 'rgba(99,102,241,0.2)');
  grad.addColorStop(1, 'rgba(99,102,241,0)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Dots
  data.forEach((d, i) => {
    const x = padding.left + (i / denom) * plotW;
    const y = padding.top + plotH - ((d.total - minVal) / (maxVal - minVal)) * plotH;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#6366F1';
    ctx.fill();
  });

  ctx.restore();
}

function drawSparkline(canvasId, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !data.length) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width || 600;
  const ch = 80;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(ch * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const prevRaf = sparkRafMap.get(canvasId);
  if (prevRaf) {
    cancelAnimationFrame(prevRaf);
    sparkRafMap.delete(canvasId);
  }

  if (!canAnimateCanvas()) {
    renderSparklineFrame(ctx, w, ch, data, 1);
    return;
  }

  const duration = 420;
  const start = performance.now();
  function step(now) {
    if (!canvas.isConnected) {
      sparkRafMap.delete(canvasId);
      return;
    }
    const rawT = Math.min(1, (now - start) / duration);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderSparklineFrame(ctx, w, ch, data, easeOutCubic(rawT));
    if (rawT < 1) {
      sparkRafMap.set(canvasId, requestAnimationFrame(step));
    } else {
      sparkRafMap.delete(canvasId);
    }
  }
  sparkRafMap.set(canvasId, requestAnimationFrame(step));
}

  // === EXPORTS ===
  window.drawRing = drawRing;
  window.drawSparkline = drawSparkline;
})();
