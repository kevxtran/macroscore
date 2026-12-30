/* o.dots: v, color, now (the colour of the latest one), text (writes a value). Every dot carries its value when there is room, else only the latest. */
/* o.marks: the dates below, as {i, a, b}: a in the first line (on two levels when they stand too close), b in the line under it. o.grid: {step, span, room} for an axis of at least span that starts and ends on a line. */
/* Time-series chart: lines, dots, a band, stacked bars. null leaves a gap, and a value without neighbours is a point. o.room: free space above and below the values. One y axis, crosshair with tooltip, arrow keys. */
(function () {
  'use strict';
  const seen = new Map();
  const ro = new ResizeObserver(es => { for (const e of es) { const o = seen.get(e.target); if (o && e.contentRect.width !== o.w) draw(e.target, o); } });
  const nice = (lo, hi, n = 4) => { const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(x => x * p >= raw) * p, t = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) t.push(+v.toFixed(6)); return t; };
  function draw(el, o) {
    const w = o.w = el.clientWidth, L = 46, I = o.bars ? 0 : 8, R = 10, T = 12, n = o.dates.length; if (!w) return;
    const vals = []; for (const s of o.lines || []) vals.push(...s.v.filter(v => v != null)); if (o.dots) vals.push(...o.dots.v.filter(v => v != null)); if (o.band) vals.push(...[...o.band.lo, ...o.band.hi].filter(v => v != null));
    if (o.bars) vals.push(0, ...o.dates.map((_, i) => o.bars.reduce((a, b) => a + (b.v[i] || 0), 0)));
    let lo = Math.min(...vals), hi = Math.max(...vals); const padv = o.room || (hi - lo) * .08 || 1; if (!o.bars) lo -= padv; hi += padv; let lines = null;
    if (o.grid) { lo += padv; hi -= padv; const { step: q, span, room } = o.grid; let s = Math.max(span, Math.ceil((hi - lo + 2 * room + 1) / q) * q); const by = q * Math.ceil(s / q / 5); s = Math.ceil(s / by) * by; lo = Math.round((lo + hi) / 2 - s / 2); hi = lo + s; lines = []; for (let v = lo; v <= hi; v += by) lines.push(v); }
    const step = (w - L - I - R) / (o.bars ? n : Math.max(n - 1, 1)), size = w < 330 ? 11 : 12, long = t => (t.length - (t.match(/[.,/]/g) || []).length / 2) * size * .6, M = o.marks, gap = Math.min(...M.map((m, j) => j ? (m.i - M[j - 1].i) * step : Infinity)), two = gap < Math.max(...M.map(m => long(m.a))) + 2, B = 24 + (two ? 13 : 0) + (M.some(m => m.b) ? 14 : 0), H = 204 + B, x = i => L + I + (o.bars ? (i + .5) : i) * step, y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    let g = (lines || nice(lo, hi)).map(t => `<line x1="${L}" x2="${w - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${o.tick ? o.tick(t) : t.toLocaleString()}</text>`).join('');
    const put = (t, i, y, c) => { const h = long(t) / 2; g += `<text class="${c}" style="font-size:${size}px" x="${Math.max(h, Math.min(w - h, x(i)))}" y="${y}" text-anchor="middle">${t}</text>`; }, low = M.filter(m => m.b);
    M.forEach((m, j) => { const down = two && j % 2; g += `<line x1="${x(m.i)}" x2="${x(m.i)}" y1="${H - B}" y2="${H - B + (down ? 17 : 4)}" stroke="var(--line)"/>`; put(m.a, m.i, H - B + 17 + (down ? 13 : 0), 'ax'); });
    low.forEach((m, j) => { const z = low[j + 1]; if (!z || (z.i - m.i) * step > (long(m.b) + long(z.b)) / 2 + 3) put(m.b, m.i, H - 5, 'ax bx'); });
    if (o.bars) { const bw = Math.max(1, Math.min(24, step - 2)); o.dates.forEach((_, i) => { let acc = 0; o.bars.forEach(b => { const v = b.v[i] || 0; if (!v) return; const y0 = y(acc), y1 = y(acc += v), gap = acc > v && y0 - y1 > 3 ? 2 : 0; g += `<rect x="${x(i) - bw / 2}" width="${bw}" y="${y1}" height="${Math.max(.5, y0 - y1 - gap)}" fill="${b.color}" rx="${bw > 6 ? 2 : 0}"/>`; }); }); }
    if (o.band) { const at = o.band.hi.flatMap((v, i) => v == null ? [] : [i]); if (at.length === 1) g += `<rect x="${x(at[0]) - 5}" width="10" y="${y(o.band.hi[at[0]])}" height="${y(o.band.lo[at[0]]) - y(o.band.hi[at[0]])}" rx="3" fill="${o.band.color}" opacity=".16"/>`; else if (at.length) g += `<path d="M${at.map(i => x(i) + ' ' + y(o.band.hi[i])).join('L')}L${at.map(i => x(i) + ' ' + y(o.band.lo[i])).reverse().join('L')}Z" fill="${o.band.color}" opacity=".16"/>`; }
    for (const s of o.lines || []) { let d = '', up = true; s.v.forEach((v, i) => { if (v == null) { up = true; return; } d += (up ? 'M' : 'L') + x(i) + ' ' + y(v); up = false; }); if (o.bars) g += `<path d="${d}" fill="none" stroke="var(--card)" stroke-width="6" stroke-linejoin="round"/>`; g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round"/>`; s.v.forEach((v, i) => { if (v != null && s.v[i - 1] == null && s.v[i + 1] == null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.color}"/>`; }); }
    if (o.dots) { // above the line, each with a rim in the colour of the page
      const { v, color, now, text } = o.dots, end = v.findLastIndex(q => q != null), wide = q => q.length * 7.3, most = Math.max(0, ...v.map(q => q == null ? 0 : wide(text(q)))), all = step >= most * 11 / 13 + 6, small = all && step < most + 9, few = step >= 14;
      v.forEach((q, i) => { if (q == null || i === end) return; g += `<circle cx="${x(i)}" cy="${y(q)}" r="${few ? 5 : n > 200 ? 1.3 : n > 120 ? 2 : n > 45 ? 2.6 : step < 8 ? 3.2 : 3.8}" fill="${few ? now : color}" class="pt${n > 45 ? ' fine' : ''}"/>`; });
      if (end >= 0) g += `<circle cx="${x(end)}" cy="${y(v[end])}" r="6" fill="${now}" class="pt"/>`;
      v.forEach((q, i) => { if (q == null || !all && i !== end) return; const s = text(q), h = wide(s) / (small ? 26 / 11 : 2); g += `<text class="cap" x="${Math.max(L + h - (small ? 5 : 0), Math.min(w - h, x(i)))}" y="${y(q) - 13}" text-anchor="middle"${small ? ' style="font-size:11px;stroke-width:2px"' : ''}>${s}</text>`; });
    }
    el.innerHTML = `<svg style="height:${H}px" tabindex="0" role="img" aria-label="${o.label}">${g}<line class="x" y1="${T}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/></svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, tip = el.lastChild, cross = svg.querySelector('.x'); let at = n - 1;
    const show = i => { at = Math.max(0, Math.min(n - 1, i)); cross.setAttribute('x1', x(at)); cross.setAttribute('x2', x(at)); cross.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${o.fmtDate(o.dates[at])}</b><br>` + o.tip(at); tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x(at) - tip.offsetWidth / 2)) + 'px'; };
    const hide = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    const read = px => show(Math.round((px - svg.getBoundingClientRect().left - L - I) / step - (o.bars ? .5 : 0)));
    svg.onpointermove = svg.onpointerdown = e => read(e.clientX);
    /* A finger that rests on the chart takes hold of the line: from then on it moves only the line, not the page, and marks no text. */
    let wait = 0, held = false, sx = 0, sy = 0; const free = () => { clearTimeout(wait); if (held) hide(); held = false; };
    svg.addEventListener('touchstart', e => { free(); if (e.touches.length > 1) return; const t = e.touches[0]; sx = t.clientX; sy = t.clientY; wait = setTimeout(() => { held = true; read(sx); }, 160); }, { passive: true });
    svg.addEventListener('touchmove', e => { const t = e.touches[0]; if (!held) { if (Math.hypot(t.clientX - sx, t.clientY - sy) > 5) clearTimeout(wait); return; } if (e.cancelable) e.preventDefault(); e.stopPropagation(); read(t.clientX); }, { passive: false });
    svg.addEventListener('touchend', free); svg.addEventListener('touchcancel', free); svg.oncontextmenu = e => e.preventDefault();
    svg.onpointerleave = () => held || hide(); svg.onblur = hide; svg.onfocus = () => svg.matches(':focus-visible') && show(at);
    svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(at + d); } };
  }
  window.chart = (el, o) => { for (const k of seen.keys()) if (!k.isConnected) { ro.unobserve(k); seen.delete(k); } seen.set(el, o); draw(el, o); ro.observe(el); };
})();
