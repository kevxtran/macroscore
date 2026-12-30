// node engine.test.js
require('./engine.js'); const E = Engine, assert = require('assert');
let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
function run({ real, guess, eat, miss = 0, n = 60, shift }) {
  const days = {}; let w = 80, d = '2026-01-01';
  for (let i = 0; i < n; i++, d = E.addDays(d, 1)) {
    const t = shift && i >= shift[0] ? shift[1] : real, k = eat + gauss() * 250;
    days[d] = { weight: rnd() < miss ? null : w + gauss() * .6, entries: rnd() < miss ? {} : { a: { n: [k] } } };
    w += (k - t) / 7700;
  }
  const s = E.estimate({ days, start: '2026-01-01', today: E.addDays(d, -1), kg0: days['2026-01-01'].weight || 80, tdee0: guess });
  return { s, w, last: s[s.length - 1] };
}
const rms = (o, n = 200) => { let q = 0, bias = 0; for (let i = 0; i < n; i++) { const r = run(o).last.tdee - (o.shift ? o.shift[1] : o.real); q += r * r; bias += r; } return [Math.sqrt(q / n), bias / n].map(Math.round); };
for (const [name, o, lim] of [
  ['21 days, guess 300 low', { real: 2600, guess: 2300, eat: 2100, n: 21 }, 220],
  ['60 days, guess 300 low', { real: 2600, guess: 2300, eat: 2100 }, 150],
  ['60 days, 30% of weigh-ins and logs missing', { real: 2600, guess: 2300, eat: 2100, miss: .3 }, 200],
  ['expenditure drops 250 at day 45, 100 days', { real: 2600, guess: 2600, eat: 2100, n: 100, shift: [45, 2350] }, 170]]) {
  const [r, b] = rms(o); console.log(name, '| rms error', r, 'kcal, bias', b); assert(r < lim, name);
}
const p = { sex: 'm', born: 1990, cm: 180, activity: 1.5, goal: 'lose', rate: .5, protein: 1.8, style: 'balanced', highDays: [1, 3], boost: 15 };
const t = E.targets(p, 80, 2600); console.log(t);
assert(Math.abs(t.week.reduce((a, x) => a + x.k, 0) / 7 - t.avg) < 2);
for (const style of ['balanced', 'lowfat', 'lowcarb', 'keto']) for (const kg of [45, 80, 160]) for (const x of E.targets({ ...p, style, rate: 1 }, kg, 1900).week) {
  assert(x.c >= 0 && x.f > 0); assert(Math.abs(x.p * 4 + x.c * 4 + x.f * 9 - x.k) < 12); assert(x.k >= 1499); }
{ // a target below the healthy range ends the loss once it is reached; another target only makes the app suggest it
  const q = { goal: 'lose', rate: .5, cm: 170, sex: 'm', style: 'balanced', protein: 1.8, targetKg: 52 }, avg = (kg, x) => E.targets({ ...q, ...x }, kg, 2400).avg;
  assert(avg(53) < 2200); assert.equal(avg(52), 2400); assert.equal(avg(51), 2400); assert(avg(60, { targetKg: 60 }) < 2200); }
assert.equal(E.addDays('2026-03-28', 2), '2026-03-30'); assert.equal(E.diffDays('2026-10-24', '2026-10-27'), 3);
assert.equal(E.knownIntake({ status: 'partial', entries: { a: { n: [500] } } }), null); assert.equal(E.knownIntake({ status: 'fast' }), 0);
console.log('ok');
/* MacroScore */
{
  const E = globalThis.Engine, A = (c, m) => { if (!c) { console.error('FAIL ' + m); process.exit(1); } };
  const g = { k: 2000, p: 140, c: 210, f: 67 }, at = q => E.score([2000 * q, 140 * q, 210 * q, 67 * q], g).total;
  A(at(1) === 100, 'on target is 100'); A(at(.96) === 100, 'a small shortfall is free'); A(at(1.04) < 100 && at(1.04) >= 94, 'a small excess costs a few points: ' + at(1.04)); A(at(0) === 0, 'nothing eaten is 0');
  for (const q of [.1, .3, .5, .7]) A(Math.abs(at(1 - q) - at(1 + q)) <= 11, 'too little costs about as much as too much: ' + q);
  for (let q = 1.02; q < 2.2; q += .02) A(at(q) <= at(q - .02) && at(q) < 100, 'falls with every excess');
  A(E.score([2000, 140, 220, 67], g).parts.map(x => x.over + ':' + (x.max - x.pts)).join() === 'false:0,false:0,true:1,false:0', 'only the exceeded target loses points');
  for (let q = .02; q < .9; q += .02) A(at(q) >= at(q - .02), 'rises towards the target');
  for (const t of [{ k: 1500, p: 100, c: 0, f: 122 }, { k: 1800, p: 130, c: 25, f: 131 }]) A(E.score([t.k, t.p, t.c, t.f], t).total === 100, 'very low carb targets reach 100');
  const day = (k, status) => ({ status, entries: { a: { n: [2000 * k, 140 * k, 210 * k, 67 * k] } } });
  A(E.dayScore(day(1, 'partial'), g) === null && E.dayScore(day(1, 'fast'), g) === null && E.dayScore({ entries: {} }, g) === null, 'unscored days');
  A(E.weekScore([100, 100, 100, 100, 100, 0, 0], true) === 100, 'two bad days are forgiven'); A(E.weekScore([100, 100], true) === 40, 'a finished week needs five days');
  const L = [0, 74, 75, 224, 225, 449, 450].map(x => E.level(x).n).join(); A(L === '1,1,2,2,3,3,4', 'levels ' + L);
  const days = {}; for (let i = 0; i < 24; i++) days[E.addDays('2026-11-30', i)] = day(i < 7 ? .8 : 1); // Monday to Wednesday of week 4
  const r = E.game(days, () => g, '2026-12-23'); A(r.weeks.length === 3 && r.weeks[1].record && r.weeks[1].score === 100 && !r.weeks[2].record && r.week === 100, 'weeks');
  A(E.game({ ...days, '2026-12-23': day(.1) }, () => g, '2026-12-23').week === 100, 'an unfinished day does not lower the week');
  A(E.game(days, () => g, '2026-12-24').xp === r.xp, 'points stay'); console.log('MacroScore: ok, 80% of every target =', at(.8), ', 50% =', at(.5), ', 120% =', at(1.2));
}
require('./backup.test.js');
