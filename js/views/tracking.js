// Otteluseuranta: ottelukello, maalit, kortit, vaihdot ja peliaika.
import { h, add, sheet, toast, confirmSheet, pressable, videoInfo } from '../ui.js';
import {
  matchById, update, playerById, getState, ownTeamName,
  startTiming, pauseTiming, endTiming, resetTiming, substitute, startNextPeriod,
  removeTimingEvents, moveTimingEvents, updateTimingEvent, ensureTiming, recordGoal, recordCard,
  removeResultEvent,
} from '../store.js';
import {
  clockSeconds, playingTimes, onField, substitutions, totalSeconds, clockParts,
  matchEvents, goalsFrom, CARDS, fmtClock, fmtMinutes, fmtExtra, fmtEventClock,
  subPlan, planSettings,
} from '../timing.js';
import { getFormation } from '../formations.js';

// Kello päivittyy sekunnin välein ilman koko näkymän uudelleenpiirtoa.
let ticker = null;

export function trackingTab(match) {
  clearInterval(ticker);
  const wrap = h('div', { class: 'stack' });
  const timing = match.timing;
  const commit = (fn) => update(() => fn(matchById(match.id)));

  if (!timing || (timing.status === 'idle' && !timing.events.length)) {
    return startCard(match, wrap, commit);
  }

  const live = [];                    // sekunnin välein päivittyvät solmut
  const at = () => clockSeconds(matchById(match.id)?.timing);

  /* --- Kello --- */
  const parts = clockParts(timing, at());
  const clockEl = h('div', { class: 'clock', text: fmtClock(parts.shown) });
  // Jakson yli menevä aika näkyy erikseen lisäaikana, ei kellon lukemassa.
  const extraEl = h('div', { class: 'extratime', text: parts.extra ? fmtExtra(parts.extra) : '' });
  const periodEl = h('div', { class: 'tiny muted bold', text: periodText(timing, at()) });
  const running = timing.status === 'running';

  // Seuraava jakso alkaa vasta valmentajan napautuksesta, jotta edellisen
  // jakson lisäaika pysyy lisäaikana eikä valu seuraavan jakson puolelle.
  const nextBtn = h('button', {
    class: 'btn primary',
    style: parts.canStartNext ? '' : 'display:none',
    onclick: () => commit(startNextPeriod),
  }, `Aloita ${Math.min(timing.periods, parts.period + 1)}. jakso`);

  // Unohtunut kello: varoitus, jos aikaa on kulunut selvästi otteluaikaa enemmän.
  const forgotten = timing.status === 'running' && at() > totalSeconds(timing) + 30 * 60;

  const score = goalsFrom(match);
  // Ottelun oma joukkue, ei seuran oletusnimi: sama ottelupäivä voi olla
  // kahdella eri joukkueella.
  const teamName = ownTeamName(match);

  wrap.append(h('div', { class: 'card center stack', style: 'gap:10px' },
    h('div', { class: 'row', style: 'justify-content:center;gap:14px' },
      h('span', { class: 'small bold ellip', style: 'max-width:38%', text: match.home ? teamName : (match.opponent || 'Vastustaja') }),
      h('span', { class: 'score tnum', text: match.home ? `${score.us}–${score.them}` : `${score.them}–${score.us}` }),
      h('span', { class: 'small bold ellip', style: 'max-width:38%', text: match.home ? (match.opponent || 'Vastustaja') : teamName })),
    periodEl,
    clockEl,
    extraEl,
    forgotten
      ? h('span', { class: 'badge draw', text: 'Kello on käynyt pitkään – muista päättää ottelu' })
      : null,
    timing.status === 'ended' ? null : nextBtn,
    timing.status === 'ended'
      ? h('span', { class: 'badge', text: 'Ottelu päättynyt' })
      : h('div', { class: 'btn-row' },
          h('button', {
            // Kun jakso on täynnä, pääteko on jakson vaihto – ei pelkkä jatkaminen.
            class: running || parts.canStartNext ? 'btn' : 'btn primary',
            onclick: () => commit(running ? pauseTiming : startTiming),
          }, running ? 'Tauko' : (timing.status === 'paused' ? 'Jatka' : 'Käynnistä')),
          h('button', {
            class: 'btn ghost',
            onclick: async () => {
              if (await confirmSheet('Päätä ottelu', 'Kello pysähtyy ja peliajat jäävät talteen.', 'Päätä')) {
                commit(endTiming);
              }
            },
          }, 'Päätä ottelu'))));

  /* --- Tapahtumien kirjaus --- */
  if (timing.status !== 'ended') {
    wrap.append(h('div', { class: 'btn-row' },
      pressable(h('button', { class: 'btn action' }, '⚽ Maali'), () => openGoalSheet(match, commit)),
      pressable(h('button', { class: 'btn action' }, '🟨 Kortti'), () => openCardSheet(match, commit))));
  }

  /* --- Kentällä ja penkillä --- */
  const field = onField(timing, at());
  const squad = [...match.lineup.slots.filter(Boolean), ...match.lineup.bench];
  const times = playingTimes(timing, at());
  const bench = squad.filter((id) => !field.has(id));
  // Vähiten pelannut koko ryhmästä – myös kentällä oleva voi olla vähiten
  // pelannut, joten merkkiä ei voi päätellä pelkästä vaihtopenkistä. Tasatilanne
  // jätetään merkitsemättä, koska silloin merkki ei kertoisi mitään.
  const secondsOf = (id) => times.get(id) || 0;
  const least = squad.length ? Math.min(...squad.map(secondsOf)) : null;
  const atLeast = squad.filter((id) => secondsOf(id) === least);
  const leastPlayed = atLeast.length === 1 ? atLeast[0] : null;

  /* --- Vaihtosuunnitelma --- */
  const settings = planSettings(timing);
  // Maalivahti ei oletuksena kierrä: hänen aikansa ei kuulu kenttäpelaajien jakoon.
  const gkId = settings.gkRotates ? null : goalkeeperId(match);
  const planAt = (seconds = at()) => subPlan(matchById(match.id)?.timing || timing, {
    squad, fixed: gkId ? [gkId] : [], at: seconds,
    mode: settings.mode, minMinutes: settings.minMinutes,
  });
  let plan = planAt(at());
  const paceEls = new Map();

  const row = (playerId, isOn) => {
    const p = playerById(playerId);
    if (!p) return null;
    const timeEl = h('span', { class: 'tnum bold', text: fmtMinutes(times.get(playerId) || 0) });
    live.push({ el: timeEl, playerId });
    // Ero tasaiseen tahtiin: −4 tarkoittaa neljää minuuttia jäljessä.
    const paceEl = h('span', { class: 'pace', text: paceText(plan.by(playerId)) });
    paceEls.set(playerId, paceEl);
    return h('div', { class: 'card row' },
      h('span', { class: `numchip${isOn ? ' accent' : ''}`, text: p.number ?? '–' }),
      h('span', { class: 'grow' },
        h('div', { class: 'bold ellip', text: p.name }),
        playerId === leastPlayed
          ? h('span', { class: 'badge draw', text: 'vähiten peliaikaa' })
          : null),
      // Peliaika ja tahtiero samaan sarakkeeseen, jotta nimelle jää tilaa.
      h('span', { class: 'timecol' }, timeEl, paceEl),
      h('button', {
        class: isOn ? 'btn sm' : 'btn sm primary',
        disabled: timing.status === 'ended',
        onclick: () => openSwap(match, playerId, isOn, commit),
      }, isOn ? 'Vaihda' : 'Kentälle'));
  };

  const planCard = planBox(match, plan, planAt, commit, settings);
  if (planCard) wrap.append(planCard.el);

  wrap.append(h('div', { class: 'section-title', text: `Kentällä (${field.size})` }));
  const byNumber = (a, b) => (playerById(a)?.number ?? 999) - (playerById(b)?.number ?? 999);
  const onList = [...field].filter((id) => squad.includes(id)).sort(byNumber);
  if (!onList.length) {
    wrap.append(h('div', { class: 'card small muted', text: 'Ei pelaajia kentällä.' }));
  } else {
    onList.forEach((id) => add(wrap, row(id, true)));
  }

  wrap.append(h('div', { class: 'section-title', text: `Vaihtopenkillä (${bench.length})` }));
  if (!bench.length) {
    wrap.append(h('div', { class: 'card small muted', text: 'Ei vaihtopelaajia. Lisää heidät kokoonpanoon.' }));
  } else {
    [...bench]
      .sort((a, b) => secondsOf(a) - secondsOf(b))
      .forEach((id) => add(wrap, row(id, false)));
  }

  /* --- Tapahtumat --- */
  wrap.append(h('div', { class: 'section-title', text: 'Tapahtumat' }));
  wrap.append(eventList(match, commit, { editable: true }));

  wrap.append(h('button', {
    class: 'btn danger', style: 'margin-top:12px',
    onclick: async () => {
      if (await confirmSheet('Nollaa peliaika', 'Kello, vaihdot ja peliajat poistetaan tästä ottelusta.', 'Nollaa')) {
        commit(resetTiming);
      }
    },
  }, 'Nollaa peliaikaseuranta'));

  /* --- Sekuntipäivitys --- */
  if (timing.status === 'running') {
    ticker = setInterval(() => {
      if (!document.body.contains(clockEl)) { clearInterval(ticker); return; }
      const live_ = matchById(match.id);
      if (!live_) { clearInterval(ticker); return; }
      const seconds = clockSeconds(live_.timing);
      const live2 = clockParts(live_.timing, seconds);
      clockEl.textContent = fmtClock(live2.shown);
      extraEl.textContent = live2.extra ? fmtExtra(live2.extra) : '';
      periodEl.textContent = periodText(live_.timing, seconds);
      nextBtn.style.display = live2.canStartNext ? '' : 'none';
      nextBtn.textContent = `Aloita ${Math.min(live_.timing.periods, live2.period + 1)}. jakso`;
      const current = playingTimes(live_.timing, seconds);
      for (const item of live) item.el.textContent = fmtMinutes(current.get(item.playerId) || 0);
      // Vaihtosuunnitelma elää kellon mukana: tahti, takaraja ja ehdotus.
      plan = planAt(seconds);
      for (const [playerId, el] of paceEls) el.textContent = paceText(plan.by(playerId));
      if (planCard) planCard.update(plan);
    }, 1000);
  }

  return wrap;
}

/* ---------- Vaihtosuunnitelma ---------- */

/** Avauskokoonpanon maalivahti. Hän ei oletuksena kierrä muiden kanssa. */
function goalkeeperId(match) {
  const formation = getFormation(match.lineup?.formation);
  const i = formation.slots.findIndex((slot) => slot.pos === 'MV');
  return i >= 0 ? (match.lineup.slots[i] || null) : null;
}

/** Ero tasaiseen tahtiin minuutteina: −4 on jäljessä, +3 edellä. */
function paceText(entry) {
  if (!entry || entry.fixed) return '';
  const minutes = Math.round(entry.pace / 60);
  if (!minutes) return '';
  // Miinusmerkki typografisena, jotta se erottuu yhdysmerkistä.
  return minutes > 0 ? `+${minutes}` : `\u2212${Math.abs(minutes)}`;
}

const planTargetText = (plan, settings) => (settings.mode === 'min'
  ? `Tavoite vähintään ${Math.round(plan.target / 60)} min / pelaaja`
  : `Tavoite ${Math.round(plan.target / 60)} min / pelaaja`);

function planStatusText(plan) {
  const parts = [];
  if (plan.suggestion && plan.deadline !== null) {
    if (!plan.reachable) {
      parts.push(`Tavoitteeseen ei enää ehdi – noin ${fmtMinutes(plan.shortfall)} jää vajaaksi`);
    } else if (plan.deadline <= plan.elapsed) {
      parts.push('Vaihto nyt, jotta peliaika tasaantuu');
    } else {
      parts.push(`Vaihto viimeistään ${fmtClock(plan.deadline)}`);
    }
  } else if (!plan.suggestion) {
    parts.push('Peliajat ovat tasassa');
  }
  if (plan.sinceLastSub !== null) {
    parts.push(plan.sinceLastSub < 60 ? 'edellinen vaihto juuri nyt' : `edellisestä vaihdosta ${fmtClock(plan.sinceLastSub)}`);
  }
  return parts.join(' · ');
}

/**
 * Kortti, joka ehdottaa seuraavaa vaihtoa peliaikojen mukaan. Palauttaa myös
 * update-funktion, jolla kortti pysyy kellon tahdissa ilman uudelleenpiirtoa.
 */
function planBox(match, plan, planAt, commit, settings) {
  if (plan.pool < 2) return null;
  // Päättyneestä ottelusta näytetään enää se, miten peliaika jakautui.
  if (match.timing?.status === 'ended') {
    const rotating = plan.players.filter((p) => !p.fixed);
    const low = Math.min(...rotating.map((p) => p.played));
    const high = Math.max(...rotating.map((p) => p.played));
    return {
      el: h('div', { class: 'card stack plan', style: 'gap:6px' },
        h('span', { class: 'eyebrow', text: 'Peliajan jakautuminen' }),
        h('div', { class: 'bold', text: `${fmtMinutes(low)} – ${fmtMinutes(high)}` }),
        h('div', { class: 'tiny muted', text: `Ero ${fmtMinutes(high - low)}${plan.players.some((p) => p.fixed) ? ' · maalivahti ei mukana' : ''}` })),
      update() {},
    };
  }

  // Ohitetut ehdotukset: valmentaja voi haluta pitää pelaajan kentällä.
  const skipped = new Set();
  const key = (s) => `${s.outId}>${s.inId}`;
  const pick = (p) => p.suggestions.find((s) => !skipped.has(key(s))) || null;

  const targetEl = h('div', { class: 'tiny muted', text: planTargetText(plan, settings) });
  const statusEl = h('div', { class: 'tiny muted', text: planStatusText(plan) });
  const body = h('div', { class: 'stack', style: 'gap:8px' });

  const el = h('div', { class: 'card stack plan', style: 'gap:10px' },
    h('div', { class: 'row between' },
      h('span', { class: 'eyebrow', text: 'Vaihtosuunnitelma' }),
      h('button', { class: 'btn sm ghost', onclick: () => openPlanSheet(match, commit, settings) }, 'Tavoite')),
    targetEl,
    body,
    statusEl);

  let shown = null;              // nyt näytetty ehdotus
  const sideRow = (entry, label, cls) => {
    const p = playerById(entry.id);
    return h('div', { class: 'row' },
      h('span', { class: `numchip${cls === 'in' ? ' accent' : ''}`, text: p?.number ?? '–' }),
      h('span', { class: 'grow' },
        h('div', { class: 'bold ellip', text: p?.name || 'Pelaaja' }),
        h('div', { class: 'tiny muted', text: `${fmtMinutes(entry.played)}${entry.needed ? ` · puuttuu ${fmtMinutes(entry.needed)}` : ''}` })),
      h('span', { class: `tag ${cls}`, text: label }));
  };

  const draw = (p) => {
    const next = pick(p);
    shown = next;
    body.replaceChildren();
    if (!next) {
      add(body, h('div', { class: 'tiny muted', text: 'Ei vaihtotarvetta juuri nyt.' }));
      return;
    }
    add(body,
      sideRow(p.by(next.outId), 'Ulos', 'out'),
      sideRow(p.by(next.inId), 'Sisään', 'in'),
      h('div', { class: 'btn-row', style: 'margin-top:2px' },
        h('button', {
          class: 'btn primary',
          onclick: () => commit((m) => substitute(m, next.outId, next.inId)),
        }, 'Tee vaihto'),
        h('button', {
          class: 'btn ghost',
          onclick: () => { skipped.add(key(next)); draw(planAt()); },
        }, 'Ohita')));
  };
  draw(plan);

  return {
    el,
    update(p) {
      targetEl.textContent = planTargetText(p, settings);
      statusEl.textContent = planStatusText(p);
      const next = pick(p);
      // Rivit piirretään uudelleen vain, kun ehdotus vaihtuu – muuten
      // napautus osuisi juuri vaihtuneeseen painikkeeseen.
      if ((next && key(next)) !== (shown && key(shown))) draw(p);
    },
  };
}

/** Tavoitteen asetukset: tasan vai vähintään, ja kiertääkö maalivahti. */
function openPlanSheet(match, commit, settings) {
  sheet('Peliajan tavoite', (body, close) => {
    let mode = settings.mode;
    const minI = h('input', {
      type: 'number', value: settings.minMinutes, min: '1', max: '120', inputmode: 'numeric',
    });
    const minField = h('label', { class: 'field', style: mode === 'min' ? '' : 'display:none' },
      h('span', { text: 'Vähintään minuuttia / pelaaja' }), minI);
    const seg = h('div', { class: 'segmented' },
      h('button', { type: 'button', class: mode === 'tasan' ? 'on' : '', onclick: (e) => setMode('tasan', e) }, 'Tasan kaikille'),
      h('button', { type: 'button', class: mode === 'min' ? 'on' : '', onclick: (e) => setMode('min', e) }, 'Vähintään'));
    function setMode(v, e) {
      mode = v;
      [...seg.children].forEach((b) => b.classList.remove('on'));
      e.currentTarget.classList.add('on');
      minField.style.display = v === 'min' ? '' : 'none';
    }
    let gkRotates = settings.gkRotates;
    const gkBtn = h('button', { class: `chip${gkRotates ? ' on' : ''}`, type: 'button' }, 'Maalivahti kiertää');
    gkBtn.onclick = () => { gkRotates = !gkRotates; gkBtn.classList.toggle('on', gkRotates); };

    add(body,
      h('p', { class: 'tiny muted', style: 'margin:0 0 10px' },
        'Tasan jakaa peliajan kaikkien kesken. Vähintään varmistaa, että jokainen saa oman minuuttimääränsä.'),
      seg,
      minField,
      h('p', { class: 'tiny muted', style: 'margin:12px 0 6px' },
        'Maalivahdin peliaika ei oletuksena kuulu kenttäpelaajien jakoon.'),
      gkBtn,
      h('button', {
        class: 'btn primary', style: 'margin-top:16px',
        onclick: () => {
          const minMinutes = Math.max(1, Number(minI.value) || settings.minMinutes);
          commit((m) => { ensureTiming(m).plan = { mode, minMinutes, gkRotates }; });
          close();
          toast('Tavoite tallennettu');
        },
      }, 'Tallenna'));
  });
}

const periodText = (timing, seconds) => {
  const p = clockParts(timing, seconds);
  if (p.full && p.last) return 'Peliaika täynnä';
  if (p.full) return `${p.period}. jakso täynnä`;
  return `${p.period}. jakso / ${timing.periods}`;
};

/* ---------- Aloitusnäkymä ---------- */

function startCard(match, wrap, commit) {
  const starters = match.lineup.slots.filter(Boolean).length;
  const timing = ensureTimingView(match);

  wrap.append(h('div', { class: 'card stack center' },
    h('div', { class: 'eyebrow', text: 'Peliaika' }),
    h('p', { class: 'small muted', style: 'margin:6px 0 0' },
      starters
        ? `Avauskokoonpanossa on ${starters} pelaajaa. Kello käynnistyy alkuvihellyksestä ja merkitsee heidät kentälle.`
        : 'Valitse ensin avauskokoonpano Kokoonpano-välilehdellä.'),
    h('div', { class: 'field-row', style: 'margin-top:14px' },
      h('label', { class: 'field' }, h('span', { text: 'Jaksoja' }),
        h('input', { type: 'number', id: 'periods', value: timing.periods, min: '1', max: '4', inputmode: 'numeric' })),
      h('label', { class: 'field' }, h('span', { text: 'Jakson pituus (min)' }),
        h('input', { type: 'number', id: 'plen', value: timing.periodMinutes, min: '5', max: '60', inputmode: 'numeric' }))),
    h('button', {
      class: 'btn primary', disabled: !starters,
      onclick: () => {
        const periods = Number(document.getElementById('periods').value) || 2;
        const periodMinutes = Number(document.getElementById('plen').value) || 30;
        commit((m) => {
          const t = ensureTiming(m);
          t.periods = Math.max(1, periods);
          t.periodMinutes = Math.max(1, periodMinutes);
          startTiming(m);
        });
      },
    }, 'Käynnistä ottelukello')));

  return wrap;
}

const ensureTimingView = (match) => match.timing || { periods: 2, periodMinutes: 30 };

/* ---------- Vaihdon tekeminen ---------- */

function openSwap(match, playerId, isOn, commit) {
  const person = playerById(playerId);
  const timing = match.timing;
  const field = onField(timing);
  const squad = [...match.lineup.slots.filter(Boolean), ...match.lineup.bench];
  const times = playingTimes(timing);
  const options = isOn
    ? squad.filter((id) => !field.has(id))
    : [...field].filter((id) => squad.includes(id));

  sheet(isOn ? `${person?.name} ulos` : `${person?.name} kentälle`, (body, close) => {
    add(body,
      h('p', { class: 'tiny muted', text: isOn ? 'Kuka tulee tilalle?' : 'Kuka jää pois?' }),
      ...options
        .sort((a, b) => (isOn ? (times.get(a) || 0) - (times.get(b) || 0) : (times.get(b) || 0) - (times.get(a) || 0)))
        .map((id) => {
          const other = playerById(id);
          if (!other) return null;
          return h('button', {
            class: 'list-item',
            onclick: () => {
              commit((m) => substitute(m, isOn ? playerId : id, isOn ? id : playerId));
              close();
              toast('Vaihto kirjattu');
            },
          },
            h('span', { class: 'numchip', text: other.number ?? '–' }),
            h('span', { class: 'grow ellip bold', text: other.name }),
            h('span', { class: 'tiny muted tnum', text: fmtMinutes(times.get(id) || 0) }));
        }),
      options.length ? null : h('p', { class: 'muted', text: 'Ei vaihdettavia pelaajia.' }),
      h('button', {
        class: 'btn ghost', style: 'margin-top:12px',
        onclick: () => {
          commit((m) => substitute(m, isOn ? playerId : null, isOn ? null : playerId));
          close();
          toast(isOn ? 'Pelaaja pois kentältä' : 'Pelaaja kentälle');
        },
      }, isOn ? 'Vain ulos (vajaa joukkue)' : 'Vain sisään'));
  });
}

/* ---------- Vaihdon korjaaminen ---------- */

function openEditSub(match, sub, commit) {
  sheet('Korjaa vaihto', (body, close) => {
    const minuteI = h('input', {
      type: 'number', value: Math.round(sub.at / 60), min: '0', max: '200', inputmode: 'numeric',
    });
    add(body,
      h('p', { class: 'small muted' },
        sub.inId ? `Sisään: ${playerById(sub.inId)?.name || '–'}. ` : '',
        sub.outId ? `Ulos: ${playerById(sub.outId)?.name || '–'}.` : ''),
      h('label', { class: 'field' }, h('span', { text: 'Minuutti' }), minuteI),
      h('button', {
        class: 'btn primary',
        onclick: () => {
          commit((m) => moveTimingEvents(m, sub.ids, (Number(minuteI.value) || 0) * 60));
          close();
          toast('Vaihdon aika korjattu');
        },
      }, 'Tallenna'),
      h('button', {
        class: 'btn danger', style: 'margin-top:10px',
        onclick: () => {
          commit((m) => removeTimingEvents(m, sub.ids));
          close();
          toast('Vaihto poistettu');
        },
      }, 'Poista vaihto'));
  });
}

/* ---------- Tapahtumalista ---------- */

const teamLabel = (match, team) =>
  (team === 'them' ? (match.opponent || 'Vastustaja') : ownTeamName(match));

/** Yhteinen tapahtumalista seurantaan ja tuloksiin. */
export function eventList(match, commit, { editable = false } = {}) {
  const events = matchEvents(match);
  if (!events.length) {
    return h('div', { class: 'card small muted', text: 'Ei kirjattuja tapahtumia.' });
  }

  const list = h('div', { class: 'stack', style: 'gap:8px' });
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    // Vaihto näytetään yhtenä rivinä: sisään tullut ja ulos mennyt yhdessä.
    const next = events[i + 1];
    const pairedSub = e.type === 'out' && next?.type === 'in' && next.at === e.at;
    if (pairedSub) i++;

    const ours = e.team !== 'them';
    // Oman joukkueen maalit korostetaan, jotta ne erottuvat tapahtumalistasta.
    const ourGoal = ours && e.type === 'goal';
    // Maalille voi tallentaa oman videolinkin; se avataan omaan ikkunaansa.
    // Painike on span, jottei nappia tule napin sisään.
    const clip = ourGoal ? videoInfo(e.videoUrl) : null;
    const row = h(editable ? 'button' : 'div', {
      class: `card row event${ours ? '' : ' away'}${ourGoal ? ' ourgoal' : ''}`,
      onclick: editable ? () => openEventSheet(match, e, commit) : null,
    },
      h('span', { class: 'numchip tnum', style: 'width:auto;padding:0 8px',
        text: fmtEventClock(e.at, match.timing) }),
      h('span', { class: 'grow' }, pairedSub ? subText(next.playerId, e.playerId) : eventText(match, e)),
      clip ? h('span', {
        class: 'videobtn', role: 'button', tabindex: '0',
        title: `Avaa maali ${clip.service}-palvelussa`,
        'aria-label': `Avaa maalin video ${clip.service}-palvelussa`,
        onclick: (ev) => { ev.stopPropagation(); openClip(clip); },
        onkeydown: (ev) => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          ev.preventDefault(); ev.stopPropagation(); openClip(clip);
        },
        text: '🎥',
      }) : null,
      editable ? h('span', { class: 'muted', text: '›' }) : null);
    list.append(row);
  }
  return list;
}

const subText = (inId, outId) => h('span', {},
  h('div', { class: 'bold ellip', text: `▲ ${playerById(inId)?.name || '–'}` }),
  h('div', { class: 'tiny muted ellip', text: `▼ ${playerById(outId)?.name || '–'}` }));

function eventText(match, e) {
  const name = (id) => playerById(id)?.name || null;

  if (e.type === 'goal') {
    return h('span', {},
      h('div', { class: 'bold ellip', text: `⚽ ${name(e.playerId) || teamLabel(match, e.team)}` }),
      h('div', { class: 'tiny muted ellip', text: e.assistId
        ? `Syöttö: ${name(e.assistId) || '–'}`
        : (e.playerId ? teamLabel(match, e.team) : 'Maali') }));
  }

  if (e.type === 'card') {
    return h('span', {},
      h('div', { class: 'bold ellip', text: `${e.card === 'red' ? '🟥' : '🟨'} ${name(e.playerId) || teamLabel(match, e.team)}` }),
      h('div', { class: 'tiny muted', text: `${CARDS[e.card] || 'Kortti'} · ${teamLabel(match, e.team)}` }));
  }

  const label = e.type === 'in' ? '▲ Kentälle' : '▼ Pois kentältä';
  return h('span', {},
    h('div', { class: 'bold ellip', text: `${label}: ${name(e.playerId) || '–'}` }),
    h('div', { class: 'tiny muted', text: 'Vaihto' }));
}

/* ---------- Maalin ja kortin kirjaus ---------- */

const squadOf = (match) => [...match.lineup.slots.filter(Boolean), ...match.lineup.bench];

function playerPicker(match, { onPick, allowNone, noneLabel }) {
  const rows = [];
  const field = onField(match.timing);
  const squad = squadOf(match);
  const sorted = [...squad].sort((a, b) => {
    const onA = field.has(a) ? 0 : 1, onB = field.has(b) ? 0 : 1;
    if (onA !== onB) return onA - onB;
    return (playerById(a)?.number ?? 999) - (playerById(b)?.number ?? 999);
  });

  for (const id of sorted) {
    const p = playerById(id);
    if (!p) continue;
    rows.push(pressable(h('button', { class: 'list-item' },
      h('span', { class: `numchip${field.has(id) ? ' accent' : ''}`, text: p.number ?? '–' }),
      h('span', { class: 'grow ellip bold', text: p.name }),
      field.has(id) ? h('span', { class: 'badge accent', text: 'kentällä' }) : null), () => onPick(id)));
  }
  if (allowNone) {
    rows.push(pressable(h('button', { class: 'btn ghost', style: 'margin-top:8px' }, noneLabel), () => onPick(null)));
  }
  return rows;
}

function openGoalSheet(match, commit) {
  sheet('Maali', (body, close) => {
    const own = ownTeamName(match);
    add(body,
      h('p', { class: 'tiny muted', text: 'Kummalle joukkueelle maali kirjataan?' }),
      pressable(h('button', { class: 'btn primary', style: 'margin-bottom:10px' }, `${own} teki maalin`), () => {
        close();
        openScorerSheet(match, commit);
      }),
      pressable(h('button', { class: 'btn' }, `${match.opponent || 'Vastustaja'} teki maalin`), () => {
        commit((m) => recordGoal(m, { team: 'them' }));
        close();
        toast('Vastustajan maali kirjattu');
      }));
  });
}

function openScorerSheet(match, commit) {
  sheet('Maalintekijä', (body, close) => {
    add(body,
      h('p', { class: 'tiny muted', text: 'Kuka teki maalin?' }),
      ...playerPicker(match, {
        allowNone: true,
        noneLabel: 'Ei tiedossa',
        onPick: (playerId) => {
          close();
          if (!playerId) {
            commit((m) => recordGoal(m, { team: 'us' }));
            toast('Maali kirjattu');
            return;
          }
          openAssistSheet(match, commit, playerId);
        },
      }));
  });
}

function openAssistSheet(match, commit, scorerId) {
  sheet('Syöttäjä', (body, close) => {
    add(body,
      h('p', { class: 'tiny muted', text: `Maalintekijä ${playerById(scorerId)?.name || ''}. Kuka syötti?` }),
      ...playerPicker(match, {
        allowNone: true,
        noneLabel: 'Ei syöttäjää',
        onPick: (assistId) => {
          commit((m) => recordGoal(m, { team: 'us', playerId: scorerId, assistId: assistId === scorerId ? null : assistId }));
          close();
          toast('Maali kirjattu');
        },
      }));
  });
}

function openCardSheet(match, commit) {
  sheet('Kortti', (body, close) => {
    const own = ownTeamName(match);
    const pick = (card) => {
      close();
      sheet(CARDS[card], (b2, close2) => {
        add(b2,
          h('p', { class: 'tiny muted', text: 'Kenelle kortti kirjataan?' }),
          ...playerPicker(match, {
            allowNone: false,
            onPick: (playerId) => {
              commit((m) => recordCard(m, { team: 'us', card, playerId }));
              close2();
              toast(`${CARDS[card]} kirjattu`);
            },
          }),
          h('div', { class: 'section-title', text: match.opponent || 'Vastustaja' }),
          pressable(h('button', { class: 'btn' }, `${match.opponent || 'Vastustaja'}: ${CARDS[card].toLowerCase()}`), () => {
            commit((m) => recordCard(m, { team: 'them', card }));
            close2();
            toast(`${CARDS[card]} kirjattu`);
          }));
      });
    };

    add(body,
      h('p', { class: 'tiny muted', text: `Kortin väri. Oman joukkueen kortti kirjataan pelaajalle (${own}).` }),
      pressable(h('button', { class: 'btn', style: 'margin-bottom:10px;border-color:var(--amber);color:var(--amber)' }, '🟨 Keltainen kortti'), () => pick('yellow')),
      pressable(h('button', { class: 'btn', style: 'border-color:var(--red);color:var(--red)' }, '🟥 Punainen kortti'), () => pick('red')));
  });
}

/* ---------- Tapahtuman muokkaus ---------- */

/** Ryhmän pelaajat valintalistaksi; mukaan myös tapahtumaan jo merkitty pelaaja. */
function playerOptions(match, selected, { emptyLabel = null } = {}) {
  const ids = [...new Set([...squadOf(match), ...(selected ? [selected] : [])])]
    .filter((id) => playerById(id))
    .sort((a, b) => (playerById(a)?.number ?? 999) - (playerById(b)?.number ?? 999));
  const sel = h('select', {},
    emptyLabel ? h('option', { value: '', text: emptyLabel, selected: !selected }) : null,
    ...ids.map((id) => {
      const p = playerById(id);
      return h('option', {
        value: id, selected: id === selected,
        text: `${p.number ?? '–'} ${p.name}`,
      });
    }));
  return sel;
}

/**
 * Tapahtuman muokkaus: pelaajat ja aika, sekä tapahtuman poisto. Käytössä sekä
 * seurannassa ottelun aikana että tuloksen aikajanalla jälkikäteen.
 */
function openEventSheet(match, e, commit) {
  if (e.legacy) {
    sheet('Vanha maalikirjaus', (body, close) => {
      add(body,
        h('p', { class: 'small muted', text: 'Tämä maali on kirjattu ennen otteluseurantaa, joten sen aikaa ei voi muuttaa.' }),
        pressable(h('button', { class: 'btn danger' }, 'Poista maali'), () => {
          commit((m) => removeResultEvent(m, e.id));
          close();
          toast('Maali poistettu');
        }));
    });
    return;
  }

  const subIds = pairedIds(match, e);
  // Vaihdossa rivi kattaa kaksi tapahtumaa: ulos menevä ja sisään tuleva.
  const events = (match.timing?.events || []);
  const outEvent = e.type === 'out' ? e : events.find((x) => x.type === 'out' && subIds.includes(x.id));
  const inEvent = e.type === 'in' ? e : events.find((x) => x.type === 'in' && subIds.includes(x.id));

  sheet('Muokkaa tapahtumaa', (body, close) => {
    const minuteI = h('input', { type: 'number', value: Math.round(e.at / 60), min: '0', max: '200', inputmode: 'numeric' });
    add(body, h('p', { class: 'small muted' }, eventText(match, e)));

    // Pelaajakentät tapahtuman tyypin mukaan; vastustajan maalilla ei ole pelaajaa.
    const fields = [];
    let videoField = null;
    const ours = e.team !== 'them';
    if (e.type === 'goal' && ours) {
      const scorerI = playerOptions(match, e.playerId, { emptyLabel: 'Ei pelaajaa' });
      const assistI = playerOptions(match, e.assistId, { emptyLabel: 'Ei syöttäjää' });
      // Maalikohtainen videolinkki, esimerkiksi Veon leike juuri tästä maalista.
      const videoI = h('input', {
        type: 'text', value: e.videoUrl || '', autocomplete: 'off',
        inputmode: 'url', placeholder: 'https://app.veo.co/matches/...',
      });
      add(body,
        h('label', { class: 'field' }, h('span', { text: 'Maalintekijä' }), scorerI),
        h('label', { class: 'field' }, h('span', { text: 'Syöttäjä' }), assistI),
        h('label', { class: 'field' },
          h('span', { text: 'Maalin videolinkki' }), videoI,
          h('span', { class: 'tiny muted', text: 'Esimerkiksi Veon leike tästä maalista. Tapahtumalistaan tulee 🎥, josta linkki avautuu.' })));
      videoField = videoI;
      fields.push(() => ({ id: e.id, patch: {
        playerId: scorerI.value || null,
        assistId: assistI.value && assistI.value !== scorerI.value ? assistI.value : null,
        videoUrl: videoI.value.trim(),
      } }));
    } else if (e.type === 'card' && ours) {
      const playerI = playerOptions(match, e.playerId, { emptyLabel: 'Ei pelaajaa' });
      add(body, h('label', { class: 'field' }, h('span', { text: 'Pelaaja' }), playerI));
      fields.push(() => ({ id: e.id, patch: { playerId: playerI.value || null } }));
    } else if (outEvent || inEvent) {
      if (outEvent) {
        const outI = playerOptions(match, outEvent.playerId);
        add(body, h('label', { class: 'field' }, h('span', { text: 'Pois kentältä' }), outI));
        fields.push(() => ({ id: outEvent.id, patch: { playerId: outI.value || null } }));
      }
      if (inEvent) {
        const inI = playerOptions(match, inEvent.playerId);
        add(body, h('label', { class: 'field' }, h('span', { text: 'Kentälle' }), inI));
        fields.push(() => ({ id: inEvent.id, patch: { playerId: inI.value || null } }));
      }
    }

    add(body,
      h('label', { class: 'field' },
        h('span', { text: 'Minuutti' }), minuteI,
        h('span', { class: 'tiny muted', text: 'Ottelukellon minuutti, jolloin tapahtuma sattui.' })),
      pressable(h('button', { class: 'btn primary' }, 'Tallenna'), () => {
        const link = videoField ? videoField.value.trim() : '';
        if (link && !videoInfo(link)) {
          toast('Videolinkin pitää alkaa https://');
          videoField.focus();
          return;
        }
        const changes = fields.map((read) => read());
        commit((m) => {
          for (const { id, patch } of changes) updateTimingEvent(m, id, patch);
          moveTimingEvents(m, subIds, (Number(minuteI.value) || 0) * 60);
        });
        close();
        toast('Tapahtuma tallennettu');
      }),
      pressable(h('button', { class: 'btn danger', style: 'margin-top:10px' }, 'Poista tapahtuma'), () => {
        commit((m) => removeTimingEvents(m, subIds));
        close();
        toast('Tapahtuma poistettu');
      }));
  });
}

/** Vaihto poistetaan parina, muut tapahtumat yksin. */
/** Avaa maalin videon omaan ikkunaansa (selain tai palvelun oma sovellus). */
function openClip(clip) {
  const win = window.open(clip.url, '_blank', 'noopener,noreferrer');
  if (!win) toast('Selain esti ikkunan avaamisen');
}

function pairedIds(match, e) {
  if (e.type !== 'in' && e.type !== 'out') return [e.id];
  const pair = (match.timing?.events || []).find((x) =>
    x.id !== e.id && x.at === e.at && (x.type === 'in' || x.type === 'out') && x.type !== e.type);
  return pair ? [e.id, pair.id] : [e.id];
}

/* ---------- Kauden yhteenveto ---------- */

/** Pelaajan kokonaispeliaika sekunteina pelatuista otteluista. */
export function seasonPlayingTime(matches, playerId) {
  let seconds = 0;
  for (const m of matches) {
    if (!m.timing) continue;
    seconds += playingTimes(m.timing, clockSeconds(m.timing)).get(playerId) || 0;
  }
  return seconds;
}
