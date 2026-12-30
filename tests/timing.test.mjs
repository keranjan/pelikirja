// Peliajan laskennan yksikkötestit. Käyttö: node tests/timing.test.mjs
import assert from 'node:assert/strict';
import {
  emptyTiming, clockSeconds, playingTimes, onField, substitutions, periodOf, fmtClock,
  clockParts, fmtExtra, fmtEventClock, periodStarts, subPlan, planSettings, currentStint, subReminder,
  clockLimit, clockCapped, MAX_EXTRA_MINUTES,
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


/* ---------- Unohtunut kello ---------- */

const running = (minutesAgo, extra = {}) => ({
  ...emptyTiming(2, 25), status: 'running', startedAt: Date.now() - minutesAgo * 60 * 1000,
  elapsed: 0, ...extra,
});

check('unohtunut kello pysähtyy kymmenen minuutin lisäajan jälkeen', () => {
  assert.equal(MAX_EXTRA_MINUTES, 10);
  const t = running(180);                       // kolme tuntia päällä
  assert.equal(clockSeconds(t), 35 * 60);       // 25 min jakso + 10 min lisäaikaa
  assert.equal(clockCapped(t), true);
  const p = clockParts(t);
  assert.equal(p.shown, 25 * 60);
  assert.equal(p.extra, 10 * 60);
});

check('kello juoksee normaalisti rajan alapuolella', () => {
  const t = running(30);
  assert.equal(clockSeconds(t), 30 * 60);
  assert.equal(clockCapped(t), false);
  assert.equal(clockLimit(t), 35 * 60);
});

check('seuraavan jakson alku siirtää rajaa', () => {
  // Toinen jakso alkoi 27 minuutin kohdalla: raja on 27 + 25 + 10 = 62 min.
  const t = running(180, { periodStarts: [0, 27 * 60] });
  assert.equal(clockLimit(t), 62 * 60);
  assert.equal(clockSeconds(t), 62 * 60);
});

check('peliaika ei kerry rajan yli', () => {
  const t = running(180, { events: [ev(0, 'in', 'a')] });
  assert.equal(playingTimes(t).get('a'), 35 * 60);
});

check('tallennettua lukemaa ei lyhennetä jälkikäteen', () => {
  // Vanha ottelu, jonka kello ehti käydä pitkään ennen rajausta.
  const old = { ...emptyTiming(2, 25), status: 'ended', elapsed: 90 * 60, events: [ev(0, 'in', 'a')] };
  assert.equal(clockSeconds(old), 90 * 60);
  assert.equal(playingTimes(old).get('a'), 90 * 60);
  assert.equal(clockCapped(old), false);
  // Myös tauolla oleva kello näkyy sellaisena kuin se tallennettiin.
  const pausedLong = { ...old, status: 'paused' };
  assert.equal(clockSeconds(pausedLong), 90 * 60);
});

check('vanha ottelu ilman jaksotietoa ei kierrä kehää rajauksessa', () => {
  const t = { ...emptyTiming(2, 35), status: 'running', startedAt: Date.now() - 200 * 60 * 1000, elapsed: 0 };
  delete t.periodStarts;
  // Jaksot päätellään jakson pituudesta: toinen jakso alkaa 35 min kohdalla.
  assert.equal(clockLimit(t), (35 + 35 + 10) * 60);
  assert.equal(clockSeconds(t), 80 * 60);
});

/* ---------- Vaihtosuunnittelu ---------- */

// Ottelu: 2 x 25 min, kentällä 8 (maalivahti + 7 kiertävää), ryhmässä 11.
const SQUAD = ['mv', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const START = ['mv', 'a', 'b', 'c', 'd', 'e', 'f', 'g'];
const game = (events, elapsed) => ({ ...emptyTiming(2, 25), status: 'paused', elapsed, events });
const kickoff = START.map((id) => ev(0, 'in', id));

check('tavoiteaika jaetaan kiertävien pelaajien kesken', () => {
  // 50 min x 7 kiertävää kenttäpaikkaa / 10 kiertävää pelaajaa = 35 min.
  const plan = subPlan(game(kickoff, 0), { squad: SQUAD, fixed: ['mv'] });
  assert.equal(plan.slots, 7);
  assert.equal(plan.pool, 10);
  assert.equal(plan.target, 35 * 60);
  // Maalivahti ei kierrä eikä hänelle lasketa tavoitetta.
  assert.equal(plan.by('mv').fixed, true);
  assert.equal(plan.by('mv').needed, 0);
});

check('ilman kiinteää maalivahtia koko ryhmä kiertää', () => {
  const plan = subPlan(game(kickoff, 0), { squad: SQUAD });
  assert.equal(plan.slots, 8);
  assert.equal(plan.pool, 11);
  // 50 min x 8 / 11 = 36:22
  assert.equal(plan.target, Math.round((50 * 60 * 8) / 11));
});

check('jäljessä oleva tunnistetaan tahdista', () => {
  // Puoliajalla kentällä olleilla on 25 min, penkillä 0 min.
  const plan = subPlan(game(kickoff, 25 * 60), { squad: SQUAD, fixed: ['mv'] });
  const onPitch = plan.by('a');
  const bench = plan.by('h');
  assert.equal(onPitch.played, 25 * 60);
  // Tahdin mukaan pitäisi olla 17:30, joten kentällä ollut on 7:30 edellä.
  assert.equal(onPitch.pace, 7.5 * 60);
  assert.equal(bench.pace, -17.5 * 60);
  assert.equal(bench.needed, 35 * 60);
});

check('ehdotus vaihtaa eniten pelanneen tilalle eniten jäljessä olevan', () => {
  const plan = subPlan(game(kickoff, 25 * 60), { squad: SQUAD, fixed: ['mv'] });
  assert.ok(plan.suggestion, 'ehdotus puuttuu');
  assert.ok(START.includes(plan.suggestion.outId), 'ulos ehdotettu ei ole kentällä');
  assert.ok(!START.includes(plan.suggestion.inId), 'sisään ehdotettu on jo kentällä');
  // Maalivahtia ei ehdoteta vaihdettavaksi, kun hän ei kierrä.
  assert.ok(plan.suggestions.every((s) => s.outId !== 'mv'));
});

check('tasaisessa tilanteessa ei ehdoteta vaihtoa', () => {
  // Alkuvihellyksellä kukaan ei ole vielä pelannut, joten vaihdolle ei ole syytä.
  assert.equal(subPlan(game(kickoff, 0), { squad: SQUAD, fixed: ['mv'] }).suggestion, null);
  // Kun kentällä olleille on kertynyt aikaa, ehdotus syntyy.
  assert.ok(subPlan(game(kickoff, 10 * 60), { squad: SQUAD, fixed: ['mv'] }).suggestion);
  // Jos kaikki ovat pelanneet saman verran, ehdotusta ei tule.
  const even = game([...kickoff, ev(1500, 'out', 'a'), ev(1500, 'in', 'h'),
    ev(1500, 'out', 'b'), ev(1500, 'in', 'i')], 1500);
  const plan = subPlan(even, { squad: ['a', 'b', 'h', 'i'], at: 1500 });
  assert.equal(plan.by('a').played, plan.by('b').played);
  assert.ok(plan.suggestions.every((s) => s.gain > 60));
});

check('takaraja kertoo, milloin vaihto on viimeistään tehtävä', () => {
  const plan = subPlan(game(kickoff, 10 * 60), { squad: SQUAD, fixed: ['mv'] });
  // Penkkiläinen tarvitsee 35 min, ottelua on 50 min: viimeistään 15:00.
  assert.equal(plan.deadline, 15 * 60);
  assert.equal(plan.reachable, true);
  assert.equal(plan.shortfall, 0);
  // Jos samassa tilanteessa on jo 20 min pelattu, tasaus ei enää onnistu:
  // penkkiläinen tarvitsee 35 min, mutta peliaikaa on jäljellä 30 min.
  const late = subPlan(game(kickoff, 20 * 60), { squad: SQUAD, fixed: ['mv'] });
  assert.equal(late.reachable, false);
  assert.equal(late.shortfall, 5 * 60);
});

check('ero kertoo, mihin peliajat päätyvät ilman vaihtoja', () => {
  const plan = subPlan(game(kickoff, 10 * 60), { squad: SQUAD, fixed: ['mv'] });
  // Kentällä olevat päätyisivät 50 minuuttiin, penkkiläiset nollaan.
  assert.equal(plan.gap, 50 * 60);
  const t = game([...kickoff, ev(600, 'out', 'a'), ev(600, 'in', 'h')], 10 * 60);
  const after = subPlan(t, { squad: SQUAD, fixed: ['mv'] });
  assert.equal(after.sinceLastSub, 0);
  assert.equal(after.by('a').played, 10 * 60);
  assert.equal(after.by('h').played, 0);
});

check('tasatilanteessa vaihtuu pisimpään kentällä ollut', () => {
  // d on käynyt penkillä välillä, joten hän on ollut kentällä lyhyimmän ajan.
  const t = game([...kickoff, ev(300, 'out', 'd'), ev(300, 'in', 'h'),
    ev(900, 'out', 'h'), ev(900, 'in', 'd')], 20 * 60);
  const plan = subPlan(t, { squad: SQUAD, fixed: ['mv'] });
  assert.equal(plan.by('d').stint, 20 * 60 - 900);
  assert.equal(plan.by('a').stint, 20 * 60);
  // h on odottanut penkillä pisimpään ja i,j koko ottelun – heillä on vähiten aikaa.
  assert.equal(currentStint(t, 'i', 20 * 60).onField, false);
  // Ulos ehdotetaan se, jolla on eniten peliaikaa ja pisin yhtäjaksoinen pätkä.
  assert.ok(plan.suggestion.outId !== 'd', 'juuri kentälle tullutta ei vaihdeta ensin');
  assert.ok(['i', 'j'].includes(plan.suggestion.inId), 'pisimpään odottanut sisään');
});

check('vähimmäisminuutit tavoitteena', () => {
  const plan = subPlan(game(kickoff, 25 * 60), { squad: SQUAD, fixed: ['mv'], mode: 'min', minMinutes: 20 });
  assert.equal(plan.target, 20 * 60);
  // Kentällä ollut on jo yli tavoitteen, penkkiläiseltä puuttuu koko 20 min.
  assert.equal(plan.by('a').needed, 0);
  assert.equal(plan.by('h').needed, 20 * 60);
  assert.equal(plan.suggestion.inId !== undefined, true);
});

check('lisäaika ei kasvata jaettavaa peliaikaa', () => {
  const plan = subPlan(game(kickoff, 56 * 60), { squad: SQUAD, fixed: ['mv'] });
  assert.equal(plan.elapsed, 50 * 60);
  assert.equal(plan.remaining, 0);
});

check('suunnitelman asetukset saavat oletukset', () => {
  assert.deepEqual(planSettings(null),
    { mode: 'tasan', minMinutes: 20, gkRotates: false, remindMinutes: 0, sound: true });
  assert.equal(planSettings({ plan: { mode: 'min' } }).mode, 'min');
  assert.equal(planSettings({ plan: { mode: 'min' } }).minMinutes, 20);
});

check('vaihtomuistutus tulee vaihtovälin mukaan', () => {
  // Ei vielä vaihtoja: ensimmäinen muistutus 10 minuutin kohdalla.
  const early = subReminder(subPlan(game(kickoff, 8 * 60), { squad: SQUAD, fixed: ['mv'] }), 10);
  assert.equal(early.enabled, true);
  assert.equal(early.at, 10 * 60);
  assert.equal(early.due, false);
  assert.equal(early.reason, 'vali');

  const due = subReminder(subPlan(game(kickoff, 10 * 60), { squad: SQUAD, fixed: ['mv'] }), 10);
  assert.equal(due.due, true);

  // Vaihdon jälkeen väli alkaa alusta. Tavoitteena vähintään 10 min, jolloin
  // takaraja on vasta 40:00 eikä se ehdi väliin.
  const afterSub = game([...kickoff, ev(600, 'out', 'a'), ev(600, 'in', 'h')], 12 * 60);
  const next = subReminder(
    subPlan(afterSub, { squad: SQUAD, fixed: ['mv'], mode: 'min', minMinutes: 10 }), 10);
  assert.equal(next.at, 20 * 60);
  assert.equal(next.due, false);
  assert.equal(next.reason, 'vali');
});

check('muistutus tulee viimeistään takarajalla', () => {
  // Takaraja on 15:00, joten 30 minuutin väli ei saa viivästyttää muistutusta.
  const plan = subPlan(game(kickoff, 14 * 60), { squad: SQUAD, fixed: ['mv'] });
  const rem = subReminder(plan, 30);
  assert.equal(rem.at, 15 * 60);
  assert.equal(rem.reason, 'takaraja');
  assert.equal(rem.due, false);
  assert.equal(subReminder(subPlan(game(kickoff, 15 * 60), { squad: SQUAD, fixed: ['mv'] }), 30).due, true);
});

check('ilman vaihtotarvetta ei muistuteta', () => {
  const plan = subPlan(game(kickoff, 0), { squad: SQUAD, fixed: ['mv'] });
  assert.equal(plan.suggestion, null);
  assert.equal(subReminder(plan, 10).due, false);
  // Nollaväli tarkoittaa, ettei muistutusta käytetä lainkaan.
  assert.equal(subReminder(subPlan(game(kickoff, 20 * 60), { squad: SQUAD }), 0).enabled, false);
});

console.log(`OK – peliajan laskenta (${checks} tarkistusta)`);
