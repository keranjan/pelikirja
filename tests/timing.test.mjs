// Peliajan laskennan yksikkötestit. Käyttö: node tests/timing.test.mjs
import assert from 'node:assert/strict';
import {
  emptyTiming, clockSeconds, playingTimes, onField, substitutions, periodOf, fmtClock,
  clockParts, fmtExtra, fmtEventClock, periodStarts,
} from '../js/timing.js';

let checks = 0;
const check = (name, fn) => { fn(); checks++; console.log('  ✓ ' + name); };

const ev = (at, type, playerId, id = `${type}-${playerId}-${at}`) => ({ id, at, type, playerId });

const paused = (events, elapsed) => ({ ...emptyTiming(), status: 'paused', elapsed, events });

check('avauskokoonpano kerryttää peliaikaa kellon mukaan', () => {
  const t = paused([ev(0, 'in', 'a'), ev(0, 'in', 'b')], 1800);
  const times = playingTimes(t);
  assert.equal(times.get('a'), 1800);
  assert.equal(times.get('b'), 1800);
});

check('vaihto jakaa peliajan oikein', () => {
  const t = paused([ev(0, 'in', 'a'), ev(600, 'out', 'a'), ev(600, 'in', 'b')], 1800);
  assert.equal(playingTimes(t).get('a'), 600);
  assert.equal(playingTimes(t).get('b'), 1200);
});

check('sama pelaaja voi käydä kentällä useasti', () => {
  const t = paused([
    ev(0, 'in', 'a'), ev(300, 'out', 'a'), ev(900, 'in', 'a'), ev(1200, 'out', 'a'),
  ], 1800);
  assert.equal(playingTimes(t).get('a'), 300 + 300);
});

check('kentällä olevat päivittyvät vaihtojen mukaan', () => {
  const t = paused([ev(0, 'in', 'a'), ev(0, 'in', 'b'), ev(600, 'out', 'a'), ev(600, 'in', 'c')], 1800);
  assert.deepEqual([...onField(t)].sort(), ['b', 'c']);
});

check('pysäytetty kello ei kerrytä aikaa', () => {
  const t = paused([ev(0, 'in', 'a')], 900);
  const first = clockSeconds(t);
  assert.equal(first, 900);
  assert.equal(clockSeconds(t, Date.now() + 60000), 900);
});

check('käyvä kello etenee seinäkellon mukaan', () => {
  const started = Date.now() - 65000;
  const t = { ...emptyTiming(), status: 'running', startedAt: started, elapsed: 100, events: [] };
  assert.equal(clockSeconds(t, started + 65000), 165);
});

check('vaihdot pariutuvat esitystä varten', () => {
  const t = paused([
    ev(0, 'in', 'a'), ev(600, 'out', 'a'), ev(600, 'in', 'b'), ev(1200, 'in', 'c'),
  ], 1800);
  const subs = substitutions(t);
  assert.equal(subs.length, 2);
  assert.deepEqual({ at: subs[0].at, outId: subs[0].outId, inId: subs[0].inId }, { at: 600, outId: 'a', inId: 'b' });
  assert.deepEqual({ at: subs[1].at, outId: subs[1].outId, inId: subs[1].inId }, { at: 1200, outId: null, inId: 'c' });
});

check('menneisyyden hetkellä laskettu peliaika ei katso tulevia tapahtumia', () => {
  const t = paused([ev(0, 'in', 'a'), ev(600, 'out', 'a')], 1800);
  assert.equal(playingTimes(t, 300).get('a'), 300);
});

check('jaksot lasketaan jakson pituudesta', () => {
  const t = { ...emptyTiming(2, 25) };
  assert.equal(periodOf(0, t), 1);
  assert.equal(periodOf(1499, t), 1);
  assert.equal(periodOf(1500, t), 2);
  assert.equal(periodOf(9999, t), 2);
});

check('kello muotoillaan mm:ss', () => {
  assert.equal(fmtClock(0), '00:00');
  assert.equal(fmtClock(65), '01:05');
  assert.equal(fmtClock(3725), '62:05');
});

/* ---------- Jaksot ja lisäaika ---------- */

// 2 x 35 min: kello pysähtyy jakson rajalle ja yli menevä aika on lisäaikaa.
const half = (elapsed, starts = [0]) =>
  ({ ...emptyTiming(2, 35), status: 'paused', elapsed, periodStarts: starts });

check('kesken jakson kello juoksee normaalisti', () => {
  const p = clockParts(half(20 * 60));
  assert.deepEqual([p.period, p.shown, p.extra, p.full], [1, 1200, 0, false]);
});

check('ensimmäisen jakson yli mennyt aika on lisäaikaa', () => {
  const p = clockParts(half(37 * 60));
  assert.equal(p.period, 1);
  assert.equal(fmtClock(p.shown), '35:00');
  assert.equal(fmtExtra(p.extra), '+2:00');
  assert.equal(p.canStartNext, true);
});

check('tasan jakson lopussa lisäaikaa ei vielä ole', () => {
  const p = clockParts(half(35 * 60));
  assert.equal(p.extra, 0);
  assert.equal(p.full, true);
});

check('toinen jakso jatkuu jakson rajalta, ei lisäajan päältä', () => {
  // Toinen jakso aloitettiin 37 minuutin kohdalla; 80 s myöhemmin kello on 36:20.
  const t = half(37 * 60 + 80, [0, 37 * 60]);
  const p = clockParts(t);
  assert.equal(p.period, 2);
  assert.equal(fmtClock(p.shown), '36:20');
  assert.equal(p.extra, 0);
});

check('ottelun lopussa lisäaika lasketaan samalla tavalla', () => {
  const t = half(37 * 60 + 37 * 60, [0, 37 * 60]);
  const p = clockParts(t);
  assert.equal(p.period, 2);
  assert.equal(fmtClock(p.shown), '70:00');
  assert.equal(fmtExtra(p.extra), '+2:00');
  assert.equal(p.last, true);
  assert.equal(p.canStartNext, false);   // viimeisen jakson jälkeen ei uutta jaksoa
});

check('tapahtuman hetki näkyy lisäaikana', () => {
  const t = half(40 * 60, [0]);
  assert.equal(fmtEventClock(36 * 60 + 11, t), '35+1:11');
  assert.equal(fmtEventClock(20 * 60, t), '20:00');
});

check('toisen jakson tapahtuma näkyy jakson rajalta laskettuna', () => {
  const t = half(50 * 60, [0, 37 * 60]);
  assert.equal(fmtEventClock(38 * 60, t), '36:00');
  assert.equal(fmtEventClock(36 * 60, t), '35+1:00');
});

check('jaksojen alut siivotaan ja rajataan jaksojen määrään', () => {
  const t = { ...emptyTiming(2, 35), periodStarts: [2220, 0, 4000, null] };
  assert.deepEqual(periodStarts(t), [0, 2220]);
});

check('vanha ottelu ilman jaksotietoa näkyy entisellään', () => {
  // Ennen jaksokirjausta kello juoksi yhtenäisenä: 40 min on toisen jakson 40:00.
  const t = { ...emptyTiming(2, 35), status: 'paused', elapsed: 40 * 60 };
  delete t.periodStarts;
  const p = clockParts(t);
  assert.equal(p.period, 2);
  assert.equal(p.shown, 40 * 60);
  assert.equal(p.extra, 0);
  assert.deepEqual(periodStarts(t), [0, 35 * 60]);
});

check('lisäaika muotoillaan minuutteina ja sekunteina', () => {
  assert.equal(fmtExtra(0), '+0:00');
  assert.equal(fmtExtra(131), '+2:11');
});

console.log(`OK – peliajan laskenta (${checks} tarkistusta)`);
