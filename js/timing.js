// Peliajan laskenta. Kaikki tässä on puhdasta laskentaa, jotta sen voi testata
// ilman selainta: kello, pelaajakohtaiset peliajat ja kentällä olevat.
//
// Tapahtumaloki on lista { id, at, type: 'in' | 'out', playerId }, jossa `at`
// on ottelukellon sekuntiluku. Avauskokoonpano saa 'in'-tapahtuman hetkellä 0.

export const DEFAULT_PERIODS = 2;
export const DEFAULT_PERIOD_MINUTES = 30;

export const emptyTiming = (periods = DEFAULT_PERIODS, periodMinutes = DEFAULT_PERIOD_MINUTES) => ({
  status: 'idle',        // idle | running | paused | ended
  startedAt: null,       // seinäkellon hetki, jolloin kello käynnistettiin
  elapsed: 0,            // kertynyt aika sekunteina ennen nykyistä käyntijaksoa
  periods,
  periodMinutes,
  periodStarts: [0],     // ottelukellon hetket, joista kukin jakso alkoi
  events: [],
});

/**
 * Suurin lisäaika, jonka kello saa kerätä jakson päälle. Unohtunut kello ei
 * kerrytä peliaikaa loputtomiin: lukema pysähtyy tähän rajaan.
 */
export const MAX_EXTRA_MINUTES = 10;
const MAX_EXTRA = MAX_EXTRA_MINUTES * 60;

/** Kellon lukema ilman lisäajan rajausta. */
function runningSeconds(timing, now = Date.now()) {
  if (!timing) return 0;
  const base = timing.elapsed || 0;
  if (timing.status === 'running' && timing.startedAt) {
    return base + Math.max(0, Math.floor((now - timing.startedAt) / 1000));
  }
  return base;
}

/**
 * Lukema, johon käyvä kello voi enintään edetä: kuluvan jakson loppu ja sen
 * päälle MAX_EXTRA_MINUTES lisäaikaa. Jo tallennettua lukemaa ei lyhennetä,
 * joten vanhat ottelut näkyvät entisellään.
 */
export function clockLimit(timing, raw = runningSeconds(timing)) {
  const len = Math.max(1, (timing?.periodMinutes || DEFAULT_PERIOD_MINUTES) * 60);
  const starts = periodStarts(timing, raw);
  const start = starts[starts.length - 1] || 0;
  return Math.max(timing?.elapsed || 0, start + len + MAX_EXTRA);
}

/** Onko kello jo rajattu eli unohtunut päälle? */
export function clockCapped(timing, now = Date.now()) {
  if (timing?.status !== 'running') return false;
  const raw = runningSeconds(timing, now);
  return raw > clockLimit(timing, raw);
}

/** Ottelukellon lukema sekunteina, lisäajan rajaus huomioiden. */
export function clockSeconds(timing, now = Date.now()) {
  if (!timing) return 0;
  const raw = runningSeconds(timing, now);
  if (timing.status !== 'running' || !timing.startedAt) return raw;
  return Math.min(raw, clockLimit(timing, raw));
}

/** Vaihtotapahtumat aikajärjestyksessä; samalla sekunnilla ulos ennen sisään. */
const ordered = (events = []) =>
  events
    .filter((e) => e.type === 'in' || e.type === 'out')
    .sort((a, b) => a.at - b.at || (a.type === b.type ? 0 : a.type === 'out' ? -1 : 1));

/**
 * Pelaajakohtaiset peliajat sekunteina hetkellä `at`.
 * @returns {Map<string, number>}
 */
export function playingTimes(timing, at = clockSeconds(timing)) {
  const open = new Map();
  const total = new Map();

  for (const e of ordered(timing?.events)) {
    if (e.at > at) break;
    if (e.type === 'in') {
      if (!open.has(e.playerId)) open.set(e.playerId, e.at);
    } else {
      const from = open.get(e.playerId);
      if (from === undefined) continue;
      total.set(e.playerId, (total.get(e.playerId) || 0) + Math.max(0, e.at - from));
      open.delete(e.playerId);
    }
  }
  for (const [playerId, from] of open) {
    total.set(playerId, (total.get(playerId) || 0) + Math.max(0, at - from));
  }
  return total;
}

/** Kentällä juuri nyt olevat pelaajat. */
export function onField(timing, at = clockSeconds(timing)) {
  const open = new Set();
  for (const e of ordered(timing?.events)) {
    if (e.at > at) break;
    if (e.type === 'in') open.add(e.playerId);
    else open.delete(e.playerId);
  }
  return open;
}

/** Vaihdot pareittain esitettäväksi: samalla sekunnilla tehdyt yhdistetään. */
export function substitutions(timing) {
  const out = [];
  const events = ordered(timing?.events).filter((e) => e.at > 0);
  const used = new Set();

  for (const e of events) {
    if (used.has(e.id)) continue;
    if (e.type !== 'out') continue;
    const pair = events.find((x) => x.type === 'in' && x.at === e.at && !used.has(x.id));
    used.add(e.id);
    if (pair) used.add(pair.id);
    out.push({ at: e.at, outId: e.playerId, inId: pair?.playerId || null, ids: [e.id, pair?.id].filter(Boolean) });
  }
  for (const e of events) {
    if (used.has(e.id) || e.type !== 'in') continue;
    used.add(e.id);
    out.push({ at: e.at, outId: null, inId: e.playerId, ids: [e.id] });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Jaksojen alkuhetket ottelukellossa. Ensimmäinen jakso alkaa aina nollasta,
 * seuraavat siitä hetkestä, jona valmentaja aloitti jakson.
 */
export function periodStarts(timing, seconds = runningSeconds(timing)) {
  const periods = Math.max(1, timing?.periods || DEFAULT_PERIODS);
  if (Array.isArray(timing?.periodStarts)) {
    const list = timing.periodStarts
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    return [0, ...list].slice(0, periods);
  }
  // Ennen jaksokirjausta tallennetut ottelut: kello juoksi yhtenäisenä, joten
  // jaksot päätellään jakson pituudesta eikä niiden näkymä muutu jälkikäteen.
  const len = Math.max(1, (timing?.periodMinutes || DEFAULT_PERIOD_MINUTES) * 60);
  const out = [0];
  for (let i = 1; i < periods && i * len <= seconds; i++) out.push(i * len);
  return out;
}

/**
 * Kellon lukema jaksoon suhteutettuna. Jakson yli menevä aika erotetaan
 * lisäajaksi, joten 35 minuutin jaksolla 37 minuuttia on 35:00 ja +2:00.
 * Sama koskee viimeistä jaksoa eli ottelun loppua.
 */
export function clockParts(timing, seconds = clockSeconds(timing)) {
  const len = Math.max(1, (timing?.periodMinutes || DEFAULT_PERIOD_MINUTES) * 60);
  const periods = Math.max(1, timing?.periods || DEFAULT_PERIODS);
  const starts = periodStarts(timing);
  const s = Math.max(0, Math.round(seconds));

  let i = 0;
  while (i + 1 < starts.length && starts[i + 1] <= s) i++;
  const period = i + 1;
  const inPeriod = Math.max(0, s - starts[i]);

  return {
    period,
    inPeriod,
    shown: (period - 1) * len + Math.min(inPeriod, len),
    extra: Math.max(0, inPeriod - len),
    full: inPeriod >= len,
    last: period >= periods,
    // Seuraavan jakson voi aloittaa, kun tämä jakso on täynnä eikä se ole viimeinen.
    canStartNext: inPeriod >= len && starts.length < periods,
  };
}

/** Monesko jakso on menossa. */
export function periodOf(seconds, timing) {
  const len = Math.max(1, (timing?.periodMinutes || DEFAULT_PERIOD_MINUTES) * 60);
  return Math.min(timing?.periods || DEFAULT_PERIODS, Math.floor(seconds / len) + 1);
}

export const totalSeconds = (timing) =>
  (timing?.periods || DEFAULT_PERIODS) * (timing?.periodMinutes || DEFAULT_PERIOD_MINUTES) * 60;

/* ---------- Ottelutapahtumat ---------- */

export const CARDS = { yellow: 'Keltainen kortti', red: 'Punainen kortti' };

/**
 * Onko tapahtuma sellainen, joka näytetään ottelun tapahtumalistassa?
 * Avauskokoonpanon merkinnät hetkellä 0 ovat kokoonpanoa, eivät tapahtumia.
 */
const isMatchEvent = (e) =>
  ['goal', 'card', 'in', 'out'].includes(e.type) && !(e.type === 'in' && e.at === 0);

/**
 * Kaikki ottelun tapahtumat aikajärjestyksessä. Mukaan luetaan myös vanhat
 * tulokseen kirjatut maalit, jotka tallennettiin ennen seurantaa minuutteina.
 */
export function matchEvents(match) {
  const tracked = (match?.timing?.events || []).filter(isMatchEvent);
  const legacy = (match?.result?.events || []).map((e) => ({
    id: e.id,
    at: (e.minute ?? 0) * 60,
    type: 'goal',
    team: 'us',
    playerId: e.scorerId,
    assistId: e.assistId || null,
    legacy: true,
  }));
  return [...tracked, ...legacy].sort((a, b) => a.at - b.at || order(a) - order(b));
}

// Samalla hetkellä: maali, kortti, vaihto ulos, vaihto sisään.
const order = (e) => ({ goal: 0, card: 1, out: 2, in: 3 })[e.type] ?? 9;

/** Maalit joukkueittain tapahtumista. */
export function goalsFrom(match) {
  let us = 0, them = 0;
  for (const e of matchEvents(match)) {
    if (e.type !== 'goal') continue;
    if (e.team === 'them') them++;
    else us++;
  }
  return { us, them };
}

/* ---------- Muotoilu ---------- */

export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const fmtMinutes = (seconds) => `${Math.round((seconds || 0) / 60)} min`;

/** Lisäaika kellon alle: +2:11. */
export function fmtExtra(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Tapahtuman hetki listaan: 36:20 tai lisäajalla 35+2:11. */
export function fmtEventClock(at, timing) {
  const p = clockParts(timing, at);
  if (!p.extra) return fmtClock(p.shown);
  return `${Math.round(p.shown / 60)}+${Math.floor(p.extra / 60)}:${String(Math.round(p.extra) % 60).padStart(2, '0')}`;
}

/* ---------- Vaihtosuunnittelu ---------- */

/**
 * Kuinka kauan pelaaja on ollut nykyisessä tilassaan: kentällä yhtäjaksoisesti
 * tai penkillä viime vaihdosta. Ottelun alusta penkillä ollut saa koko ajan.
 */
export function currentStint(timing, playerId, at = clockSeconds(timing)) {
  let onField = false;
  let since = 0;
  for (const e of ordered(timing?.events)) {
    if (e.at > at) break;
    if (e.playerId !== playerId) continue;
    if (e.type === 'in') { onField = true; since = e.at; }
    else if (e.type === 'out') { onField = false; since = e.at; }
  }
  return { onField, since, seconds: Math.max(0, Math.round(at - since)) };
}

export const DEFAULT_PLAN = {
  mode: 'tasan',
  minMinutes: 20,
  gkRotates: false,
  remindMinutes: 0,   // 0 = ei vaihtomuistutusta
  sound: true,
};

/** Ottelun vaihtosuunnitelman asetukset oletuksineen. */
export const planSettings = (timing) => ({ ...DEFAULT_PLAN, ...(timing?.plan || {}) });

/**
 * Vaihtosuunnitelma: paljonko kullekin ryhmän pelaajalle kuuluu peliaikaa,
 * kuka on jäljessä ja mikä vaihto tasaisi tilannetta eniten.
 *
 * Laskenta on puhdasta, jotta sen voi testata ilman selainta. Kaikki ajat ovat
 * sekunteja. Jakson yli menevä lisäaika ei kasvata jaettavaa peliaikaa.
 *
 * @param {object} timing
 * @param {object} opts
 * @param {string[]} opts.squad       ottelun ryhmä: kentällä olevat ja vaihtopenkki
 * @param {string[]} [opts.fixed]     pelaajat, jotka eivät kierrä (esim. maalivahti)
 * @param {number}  [opts.at]         ottelukellon hetki
 * @param {string}  [opts.mode]       'tasan' = sama aika kaikille, 'min' = vähintään minMinutes
 * @param {number}  [opts.minMinutes] tavoiteminuutit, kun mode on 'min'
 */
export function subPlan(timing, {
  squad = [], fixed = [], at = clockSeconds(timing),
  mode = DEFAULT_PLAN.mode, minMinutes = DEFAULT_PLAN.minMinutes,
} = {}) {
  const total = totalSeconds(timing);
  // Lisäaika ei kasvata jaettavaa peliaikaa: suunnitelma tehdään ottelun pituudelle.
  const elapsed = Math.min(Math.max(0, Math.round(at)), total);
  const remaining = Math.max(0, total - elapsed);
  const times = playingTimes(timing, at);
  const field = onField(timing, at);

  const inSquad = (id) => squad.includes(id);
  // Pelaaja ei kierrä vain, jos hän on kentällä: penkille jäänyt maalivahti
  // osallistuu kiertoon kuten muutkin.
  const fixedSet = new Set(fixed.filter((id) => inSquad(id) && field.has(id)));
  const pool = squad.filter((id) => !fixedSet.has(id));
  const onPitch = squad.filter((id) => field.has(id));
  // Kiertoon jäävät kenttäpaikat.
  const slots = Math.max(0, onPitch.length - fixedSet.size);

  // Tavoiteaika kierrossa olevalle pelaajalle koko ottelussa.
  const even = pool.length ? (total * slots) / pool.length : 0;
  const target = mode === 'min' ? Math.min(total, Math.max(0, minMinutes) * 60) : even;
  // Missä pelaajan pitäisi juuri nyt olla, jos peliaika kertyy tasaisesti.
  const paceTarget = total ? (target * elapsed) / total : 0;

  const players = squad.map((id) => {
    const played = times.get(id) || 0;
    const rotates = !fixedSet.has(id);
    return {
      id,
      played,
      onField: field.has(id),
      fixed: !rotates,
      // Kuinka kauan pelaaja on ollut yhtäjaksoisesti kentällä tai penkillä.
      stint: currentStint(timing, id, at).seconds,
      // Kuinka paljon peliaikaa vielä puuttuu tavoitteesta.
      needed: rotates ? Math.max(0, Math.round(target - played)) : 0,
      // Ero siihen, missä pelaajan pitäisi juuri nyt olla. Negatiivinen = jäljessä.
      pace: rotates ? Math.round(played - paceTarget) : 0,
    };
  });

  const by = (id) => players.find((p) => p.id === id);
  // Tasatilanteessa vaihdetaan se, joka on ollut pisimpään yhtäjaksoisesti
  // kentällä, ja sisään se, joka on odottanut penkillä pisimpään.
  const outs = players.filter((p) => p.onField && !p.fixed)
    .sort((a, b) => a.needed - b.needed || b.stint - a.stint || b.played - a.played);
  const ins = players.filter((p) => !p.onField)
    .sort((a, b) => b.needed - a.needed || b.stint - a.stint || a.played - b.played);

  // Ehdotukset paremmuusjärjestyksessä: eniten jäljessä oleva tilalle sille,
  // jolla on eniten peliaikaa. Hyöty on se, kuinka paljon ero kaventuu.
  const suggestions = [];
  for (const i of ins) {
    for (const o of outs) {
      const gain = Math.round(i.needed - o.needed);
      if (gain > 60) suggestions.push({ outId: o.id, inId: i.id, gain });
    }
  }
  suggestions.sort((a, b) => b.gain - a.gain);

  // Viimeinen hetki, jolloin eniten jäljessä oleva ehtii vielä tavoitteeseensa.
  const maxNeeded = ins.length ? Math.max(...ins.map((p) => p.needed)) : 0;
  const deadline = maxNeeded > 0 ? total - maxNeeded : null;

  // Ero ryhmän sisällä, jos vaihtoja ei enää tehtäisi.
  const ends = players.filter((p) => !p.fixed).map((p) => p.played + (p.onField ? remaining : 0));
  const gap = ends.length ? Math.round(Math.max(...ends) - Math.min(...ends)) : 0;

  const subs = substitutions(timing).filter((s) => s.at <= at);
  const lastSub = subs.length ? Math.max(...subs.map((s) => s.at)) : null;

  return {
    total, elapsed, remaining, slots, pool: pool.length,
    target: Math.round(target),
    players,
    suggestions,
    suggestion: suggestions[0] || null,
    deadline,
    // Ehtiikö eniten jäljessä oleva vielä tavoitteeseensa?
    reachable: maxNeeded <= remaining,
    // Paljonko tavoitteesta jää vajaaksi, vaikka pelaaja olisi loppuajan kentällä.
    shortfall: Math.max(0, Math.round(maxNeeded - remaining)),
    gap,
    sinceLastSub: lastSub === null ? null : Math.max(0, Math.round(at - lastSub)),
    by,
  };
}

/**
 * Vaihtomuistutus: milloin seuraava muistutus annetaan ja onko sen aika.
 * Muistutus tulee joko valitun vaihtovälin täytyttyä tai viimeistään silloin,
 * kun peliaika ei enää tasaannu ilman vaihtoa.
 *
 * @param {object} plan subPlan():n tulos
 * @param {number} remindMinutes vaihtoväli minuutteina, 0 = pois käytöstä
 */
export function subReminder(plan, remindMinutes = 0) {
  const interval = Math.max(0, Math.round(remindMinutes * 60));
  if (!interval || !plan?.suggestion) {
    return { enabled: interval > 0, due: false, at: null, reason: null };
  }
  // Edellisen vaihdon hetki: ilman vaihtoja lasketaan ottelun alusta.
  const lastSub = plan.sinceLastSub === null ? 0 : plan.elapsed - plan.sinceLastSub;
  const byInterval = lastSub + interval;
  const byDeadline = plan.deadline === null ? Infinity : plan.deadline;
  const at = Math.min(byInterval, byDeadline);
  return {
    enabled: true,
    due: plan.elapsed >= at,
    at: Number.isFinite(at) ? at : null,
    reason: byDeadline < byInterval ? 'takaraja' : 'vali',
  };
}
