/* Pure calculations: no DOM, no storage. Weights in kg, energy in kcal. */
(function (root) {
  'use strict';
  const KCAL_PER_KG = 7700;
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const dow = s => parse(s).getDay();

  const NUTS = 13; // kcal, protein, carbs, fat, fibre, sugar, sat, sodium, potassium, calcium, iron, vit C, vit D
  function totals(day) {
    const t = Array(NUTS).fill(0);
    for (const e of Object.values(day?.entries || {})) if (e) for (let i = 0; i < NUTS; i++) t[i] += +e.n[i] || 0;
    return t;
  }
  /* A day informs the expenditure estimate only when its intake is known. */
  function knownIntake(day) {
    if (!day || day.status === 'partial') return null;
    if (day.status === 'fast') return totals(day)[0];
    const k = totals(day)[0];
    return k > 0 ? k : null;
  }

  const ageOn = (p, today) => parse(today).getFullYear() - p.born;
  function formulaTdee(p, kg, today) {
    const bmr = p.bodyFat ? 370 + 21.6 * kg * (1 - p.bodyFat / 100)              // Katch-McArdle
      : 10 * kg + 6.25 * p.cm - 5 * ageOn(p, today) + (p.sex === 'm' ? 5 : -161); // Mifflin-St Jeor
    return bmr * p.activity;
  }

  /* Two-state Kalman filter. Hidden state: true body weight and daily expenditure.
     Morning weigh-ins observe weight with noise; between mornings the weight must
     move by (intake - expenditure) / 7700, which is what reveals expenditure.
     Days without a full log move the weight's uncertainty, not the expenditure. */
  function estimate({ days, start, today, kg0, tdee0, sd0 = 250 }) {
    const R = 0.7 ** 2, qw = 0.08 ** 2, qe = 12 ** 2, gap = (350 / KCAL_PER_KG) ** 2;
    let w = kg0, e = tdee0, a = R, b = 0, c = sd0 ** 2;
    const out = [];
    for (let d = start; d <= today; d = addDays(d, 1)) {
      const day = days[d], z = day?.weight;
      if (z) {
        const s = a + R, k1 = a / s, k2 = b / s, r = z - w;
        w += k1 * r; e += k2 * r;
        c -= k2 * b; b *= 1 - k1; a *= 1 - k1;
      }
      e = Math.max(800, Math.min(7000, e));
      const intake = knownIntake(day);
      out.push({ date: d, scale: z || null, trend: w, tdee: e, sd: Math.sqrt(Math.max(c, 0)), intake });
      if (d === today) break;
      if (intake !== null) {
        const h = 1 / KCAL_PER_KG;
        w += (intake - e) * h;
        a = a - 2 * h * b + h * h * c + qw; b = b - h * c; c += qe;
      } else { a += qw + gap; c += qe; }
    }
    return out;
  }

  const FAT = { balanced: .3, lowfat: .2, lowcarb: .45 };
  const floorFor = p => p.sex === 'm' ? 1500 : 1200;
  const bmi = (kg, cm) => kg / (cm / 100) ** 2;

  function macros(k, p, kg) {
    const ref = Math.min(kg, 30 * (p.cm / 100) ** 2);
    let pr = Math.min(p.protein * ref, k * .45 / 4), f, c;
    if (p.style === 'keto') { c = Math.min(30, k * .1 / 4); f = (k - 4 * pr - 4 * c) / 9; }
    else {
      f = Math.max(k * FAT[p.style], .6 * ref * 9) / 9;
      c = (k - 4 * pr - 9 * f) / 4;
      if (c < 0) { c = 0; f = (k - 4 * pr) / 9; }
    }
    return { k: Math.round(k), p: Math.round(pr), c: Math.round(c), f: Math.round(f) };
  }
  /* Returns seven targets indexed by weekday (0 = Sunday). */
  function targets(p, kg, tdee) {
    /* A target below the healthy range is an end point: once it is reached, no further loss is planned. */
    const there = p.goal === 'lose' && p.targetKg && kg <= p.targetKg && bmi(p.targetKg, p.cm) < 18.5;
    const sign = there ? 0 : p.goal === 'lose' ? -1 : p.goal === 'gain' ? 1 : 0;
    const want = tdee + sign * p.rate / 100 * kg * KCAL_PER_KG / 7;
    const floor = floorFor(p), avg = Math.max(want, floor);
    const hi = (p.highDays || []).filter((x, i, l) => l.indexOf(x) === i), n = hi.length;
    let boost = n && n < 7 ? (p.boost || 0) / 100 : 0;
    if (boost) boost = Math.max(0, Math.min(boost, (7 - (7 - n) * floor / avg) / n - 1));
    const low = n < 7 ? avg * (7 - n * (1 + boost)) / (7 - n) : avg;
    return {
      avg: Math.round(avg), floored: want < floor - 1,
      week: [0, 1, 2, 3, 4, 5, 6].map(d => macros(boost && hi.includes(d) ? avg * (1 + boost) : low, p, kg))
    };
  }
  /* Observed trend change in kg/week over the last n days. */
  function pace(series, n = 21) {
    const s = series.slice(-n - 1);
    return s.length < 8 ? null : (s[s.length - 1].trend - s[0].trend) / (s.length - 1) * 7;
  }
  /* MacroScore: up to 100 points a day for landing on the targets. Eating too little costs exactly as much as
     the same share too much. A small shortfall is free, because nobody lands exactly; every excess costs points from the start. */
  const RULES = [['k', 0, 40, .05], ['p', 1, 30, .1], ['c', 2, 15, .15], ['f', 3, 15, .15]]; // target, nutrient, points, free shortfall
  function score(t, g) {
    const parts = RULES.map(([key, i, max, tol]) => {
      const lo = g[key] - Math.max(g[key] * tol, i ? 5 : 0), v = t[i], over = v - g[key] >= .5;
      const off = v < lo ? (lo - v) / Math.max(lo, 20) : over ? (v - g[key]) / Math.max(g[key], 20) : 0;
      return { key, max, pts: Math[over ? 'floor' : 'round'](max * Math.max(0, 1 - off)), over };
    });
    return { total: parts.reduce((a, x) => a + x.pts, 0), parts };
  }
  /* Partly logged, fasting and empty days have no score: they neither earn nor cost anything. */
  const dayScore = (day, g) => { const t = totals(day); return !day || day.status || !(t[0] > 0) ? null : score(t, g); };
  /* A week is the average of its best five days. A finished week needs five scored days for its full value. */
  function weekScore(list, done) { const b = list.slice().sort((a, z) => z - a).slice(0, 5); return b.length ? Math.round(b.reduce((a, x) => a + x, 0) / (done ? 5 : b.length)) : 0; }
  /* Finished weeks add their score. Level 2 takes 75 points, and each further level 75 more than the one before. */
  function level(xp) { let n = 1, from = 0, step = 75; while (xp >= from + step) { from += step; step += 75; n++; } return { n, got: xp - from, need: step }; }
  const monday = d => addDays(d, -((dow(d) + 6) % 7));
  function game(days, targetOn, today) {
    const w = {}; let bestDay = 0;
    for (const d of Object.keys(days)) { if (d > today) continue; const s = dayScore(days[d], targetOn(d)); if (!s) continue; const m = monday(d); (w[m] ||= {})[d] = s.total; if (d < today) bestDay = Math.max(bestDay, s.total); }
    const cur = monday(today), weeks = Object.keys(w).filter(m => m < cur).sort().map(m => ({ start: m, score: weekScore(Object.values(w[m]), true) }));
    let xp = 0, best = 0; for (const x of weeks) { x.record = best > 0 && x.score > best; best = Math.max(best, x.score); const a = level(xp).n; xp += x.score; x.up = level(xp).n > a ? level(xp).n : 0; }
    const now = w[cur] || {}, past = Object.entries(now).filter(x => x[0] < today).map(x => x[1]), t = now[today];
    const a = weekScore(past), use = t !== undefined && (!past.length || t >= a) ? [...past, t] : past; // an unfinished day never pulls the week down
    return { weeks, best, bestDay, xp, level: level(xp), week: use.length ? weekScore(use) : null };
  }
  root.Engine = { KCAL_PER_KG, NUTS, iso, parse, addDays, diffDays, dow, totals, knownIntake, ageOn, formulaTdee, estimate, targets, floorFor, bmi, pace, score, dayScore, weekScore, level, game, monday };
})(typeof window === 'undefined' ? globalThis : window);
