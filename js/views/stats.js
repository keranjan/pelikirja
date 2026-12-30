// Kauden tilastot: joukkue ja pelaajat.
import { h } from '../ui.js';
import { icon } from '../icons.js';
import {
  getState, sortedPlayers, isPlayed, averageRating, fmtRating, activeTeam, activeTeamLabel, teamMatches,
} from '../store.js';
import { seasonPlayingTime } from './tracking.js';
import { matchEvents } from '../timing.js';

export function statsView() {
  const st = getState();
  // Yläpalkin joukkuevalinta rajaa tilastot yhteen joukkueeseen.
  const team = activeTeam();
  const matches = teamMatches(st.matches);
  const played = matches.filter(isPlayed);
  // Peliaikaa voi kertyä jo ennen kuin tulos on kirjattu.
  const tracked = matches.filter((m) => m.timing?.events?.some((e) => e.type === 'in'));
  const body = h('div', { class: 'stack' });

  if (!played.length && !tracked.length) {
    body.append(h('div', { class: 'empty' },
      h('span', { class: 'big' }, icon('chart', 30)),
      h('p', { text: 'Ei vielä tilastoja.' }),
      h('p', { class: 'small', text: 'Kirjaa otteluihin tulokset tai seuraa peliaikaa, niin tilastot kertyvät tänne.' })));
    return { title: 'Tilastot', body };
  }

  let w = 0, d = 0, l = 0, gf = 0, ga = 0;
  for (const m of played) {
    gf += m.result.gf || 0;
    ga += m.result.ga || 0;
    if (m.result.gf > m.result.ga) w++;
    else if (m.result.gf === m.result.ga) d++;
    else l++;
  }

  const kpi = (v, k) => h('div', { class: 'kpi' }, h('div', { class: 'v', text: String(v) }), h('div', { class: 'k', text: k }));

  // Pelaajatilastoihin lasketaan sekä tuloksen saaneet että seuratut ottelut.
  const counted = [...new Set([...played, ...tracked])];

  if (played.length) {
    body.append(h('div', { class: 'section-title', text: 'Joukkue' }));
    body.append(h('div', { class: 'kpi-grid' }, kpi(played.length, 'Ottelua'), kpi(w, 'Voittoa'), kpi(d, 'Tasapeliä')));
    body.append(h('div', { class: 'kpi-grid' }, kpi(l, 'Tappiota'), kpi(`${gf}–${ga}`, 'Maalit'), kpi(w * 3 + d, 'Pistettä')));
    // Valmentajan arvosanojen keskiarvo, kun arvosanoja on annettu.
    const rated = averageRating(played);
    if (rated) {
      body.append(h('div', { class: 'card row between' },
        h('span', { class: 'small muted', text: `Valmentajan arvosana (${rated.count} ottelua)` }),
        h('span', { class: 'badge rating tnum', text: fmtRating(rated.avg) })));
    }
  }

  // Pelaajakohtaiset tilastot
  const rows = sortedPlayers(st.players).map((p) => {
    let starts = 0, subs = 0, goals = 0, assists = 0;
    const minutes = Math.round(seasonPlayingTime(tracked, p.id) / 60);
    for (const m of counted) {
      if (m.lineup.slots.includes(p.id)) starts++;
      else if (m.lineup.bench.includes(p.id)) subs++;
      // Maalit tulevat otteluseurannasta ja vanhoista tulokseen kirjatuista.
      for (const ev of matchEvents(m)) {
        if (ev.type !== 'goal' || ev.team === 'them') continue;
        if (ev.playerId === p.id) goals++;
        if (ev.assistId === p.id) assists++;
      }
    }
    return { p, starts, subs, goals, assists, minutes, points: goals + assists };
  }).filter((r) => r.starts || r.subs || r.goals || r.assists || r.minutes);

  rows.sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.starts - a.starts);

  body.append(h('div', { class: 'section-title', text: 'Pelaajat' }));
  if (tracked.length) {
    const minutes = rows.map((r) => r.minutes).filter((v) => v > 0);
    if (minutes.length > 1) {
      const min = Math.min(...minutes), max = Math.max(...minutes);
      body.append(h('div', { class: 'card row between', style: 'margin-bottom:10px' },
        h('span', { class: 'small muted', text: `Peliaika ${tracked.length === 1 ? 'ottelussa' : `${tracked.length} ottelussa`}` }),
        h('span', { class: 'bold tnum', text: `${min}–${max} min` })));
    }
  }
  if (!rows.length) {
    body.append(h('div', { class: 'card small muted', text: 'Kokoonpanoja ei ole liitetty pelattuihin otteluihin.' }));
  } else {
    const table = h('table', { class: 'stats' },
      h('thead', {}, h('tr', {},
        h('th', { text: 'Pelaaja' }), h('th', { text: 'Al.' }), h('th', { text: 'Vh.' }),
        tracked.length ? h('th', { text: 'Min' }) : null,
        h('th', { text: 'M' }), h('th', { text: 'S' }))),
      h('tbody', {}, ...rows.map((r) => h('tr', {},
        h('td', {}, h('span', { class: 'bold', text: r.p.name }),
          r.p.archived ? h('div', { class: 'tiny muted', text: 'arkistoitu' }) : null),
        h('td', { text: String(r.starts) }),
        h('td', { text: String(r.subs) }),
        tracked.length ? h('td', { class: 'bold', text: String(r.minutes) }) : null,
        h('td', { class: 'bold', text: String(r.goals) }),
        h('td', { text: String(r.assists) })))));
    body.append(h('div', { class: 'card' }, table));
    body.append(h('p', { class: 'tiny muted center', text: tracked.length
      ? 'Al. = avauskokoonpanossa · Vh. = vaihtopenkillä · Min = peliaika · M = maalit · S = syötöt'
      : 'Al. = avauskokoonpanossa · Vh. = vaihtopenkillä · M = maalit · S = syötöt' }));
  }

  const season = `Kausi ${st.team.season || ''}`.trim();
  return { title: 'Tilastot', subtitle: [activeTeamLabel(), season].filter(Boolean).join(' · '), body };
}
