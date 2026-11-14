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

/** Ottelukellon lukema sekunteina. */
export function clockSeconds(timing, now = Date.now()) {
  if (!timing) return 0;
  const base = timing.elapsed || 0;
  if (timing.status === 'running' && timing.startedAt) {
    return base + Math.max(0, Math.floor((now - timing.startedAt) / 1000));
  }
  return base;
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
export function periodStarts(timing) {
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
  const seconds = clockSeconds(timing);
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
