// Sovelluksen käynnistys ja reititys.
import { h, clear } from './ui.js';
import { icon } from './icons.js';
import { getState, subscribe, applyTheme, matchTeams, activeTeam, setActiveTeam } from './store.js';
import { setRenderer } from './router.js';
import { homeView } from './views/home.js';
import { matchesView } from './views/matches.js';
import { matchView } from './views/match.js';
import { lineupsView, lineupView } from './views/lineups.js';
import { drillsView, drillView } from './views/drills.js';
import { tournamentView } from './views/tournaments.js';
import { playersView } from './views/players.js';
import { statsView } from './views/stats.js';
import { settingsView } from './views/settings.js';
import { startMatchWatch } from './views/tracking.js';
import { navigate } from './router.js';
import { startAutoSync } from './sync.js';

const TABS = [
  { href: '#/ottelupaiva', ic: 'ball', label: 'Ottelupäivä' },
  { href: '#/ottelut', ic: 'calendar', label: 'Ottelut' },
  { href: '#/kokoonpanot', ic: 'lineup', label: 'Kokoonpanot' },
  { href: '#/lammittely', ic: 'cone', label: 'Lämmittely' },
  { href: '#/pelaajat', ic: 'players', label: 'Ryhmä' },
  { href: '#/tilastot', ic: 'chart', label: 'Tilastot' },
];

const ROUTES = [
  { re: /^#?\/?$/,                 view: () => homeView(),            tab: '#/ottelupaiva' },
  { re: /^#\/ottelupaiva$/,        view: () => homeView(),            tab: '#/ottelupaiva' },
  { re: /^#\/ottelut$/,            view: () => matchesView(),         tab: '#/ottelut' },
  { re: /^#\/ottelu\/([\w-]+)$/,   view: (m) => matchView(m[1]),      tab: '#/ottelut' },
  { re: /^#\/turnaus\/([\w-]+)$/,  view: (m) => tournamentView(m[1]),  tab: '#/ottelut' },
  { re: /^#\/kokoonpanot$/,        view: () => lineupsView(),         tab: '#/kokoonpanot' },
  { re: /^#\/kokoonpano\/([\w-]+)$/, view: (m) => lineupView(m[1]),   tab: '#/kokoonpanot' },
  { re: /^#\/lammittely$/,         view: () => drillsView(),          tab: '#/lammittely' },
  { re: /^#\/harjoitus\/([\w-]+)$/, view: (m) => drillView(m[1]),      tab: '#/lammittely' },
  { re: /^#\/pelaajat$/,           view: () => playersView(),         tab: '#/pelaajat' },
  { re: /^#\/tilastot$/,           view: () => statsView(),           tab: '#/tilastot' },
  { re: /^#\/asetukset$/,          view: () => settingsView(),        tab: '#/ottelupaiva' },
];

function resolve() {
  const hash = location.hash || '#/ottelupaiva';
  for (const r of ROUTES) {
    const m = hash.match(r.re);
    if (m) return { spec: r, params: m };
  }
  return { spec: ROUTES[1], params: null };
}

let currentTab = '#/ottelupaiva';
let renderedHash = null;

function renderTabs() {
  const nav = clear(document.getElementById('tabbar'));
  for (const t of TABS) {
    nav.append(h('a', { href: t.href, class: t.href === currentTab ? 'active' : '' },
      h('span', { class: 'ic' }, icon(t.ic, 21)), h('span', { text: t.label })));
  }
}

// Joukkueen valinta näkyy niillä välilehdillä, joiden sisältö on
// joukkuekohtaista – ei alasivuilla, joissa joukkue on jo valittu ottelun
// mukaan. Yhden joukkueen käyttäjä ei näe valitsinta lainkaan.
const TEAM_TABS = ['#/ottelupaiva', '#/ottelut', '#/tilastot'];

function teamPicker() {
  const here = (location.hash || '').replace(/\/$/, '');
  if (!TEAM_TABS.includes(currentTab) || !TEAM_TABS.includes(here)) return null;
  const teams = matchTeams();
  if (teams.length < 2) return null;
  const current = activeTeam();
  const chip = (name, label) => h('button', {
    class: `chip${current === name ? ' on' : ''}`,
    'aria-pressed': current === name ? 'true' : 'false',
    onclick: () => setActiveTeam(name),
  }, label);
  return h('div', { class: 'teambar chips scroll-x' },
    chip('', 'Kaikki joukkueet'),
    ...teams.map((name) => chip(name, name)));
}

function render() {
  applyTheme();
  const { spec, params } = resolve();
  currentTab = spec.tab;

  let page;
  try {
    page = spec.view(params);
  } catch (err) {
    console.error(err);
    page = { title: 'Virhe', body: h('div', { class: 'empty' }, String(err.message || err)) };
  }

  const top = clear(document.getElementById('topbar'));
  const bar = h('div', { class: 'bar' });
  top.append(bar);
  if (page.back) {
    bar.append(h('button', { class: 'iconbtn', 'aria-label': 'Takaisin', onclick: () => navigate(page.back) }, icon('back', 22)));
  }
  bar.append(h('h1', {},
    page.title,
    page.subtitle ? h('span', { class: 'sub', text: page.subtitle }) : null));
  for (const a of page.actions || []) {
    bar.append(h('button', {
      class: a.label ? 'iconbtn wide' : 'iconbtn',
      'aria-label': a.aria || a.label || 'toiminto',
      onclick: a.onClick,
    }, a.icon || '', a.label || ''));
  }

  // Joukkuevalinta on osa yläpalkkia, jotta se ei peitä vieritettävää sisältöä.
  const picker = teamPicker();
  if (picker) top.append(picker);

  // Näkymä piirretään uudelleen jokaisesta tilamuutoksesta. Vierityskohta
  // säilytetään, kun sivu pysyy samana – muuten painikkeen painallus hyppäisi
  // näkymän alkuun ja vaikuttaisi siltä ettei mitään tapahtunut.
  const view = document.getElementById('view');
  const keepScroll = location.hash === renderedHash;
  const scrollTop = view.scrollTop;
  clear(view);
  view.append(page.body);
  view.scrollTop = keepScroll ? scrollTop : 0;
  renderedHash = location.hash;
  renderTabs();
  document.title = `${page.title} · Pelikirja`;
}

// iOS:n Safari jättää :active-tilan piirtämättä, ellei sivulla ole yhtään
// kosketuskuuntelijaa. Tyhjä kuuntelija riittää.
document.addEventListener('touchstart', () => {}, { passive: true });

setRenderer(render);
startAutoSync();
// Taustaseuranta: unohtunut kello pysäytetään ja vaihtomuistutus annetaan
// myös silloin, kun seurantanäkymä ei ole auki.
startMatchWatch();
window.addEventListener('hashchange', render);
subscribe(() => render());

// Ensimmäinen piirto
if (!location.hash) location.hash = '#/ottelupaiva';
render();

// Näytä joukkueen nimi dokumentin otsikossa heti alussa
void getState;

// Service worker (offline-tuki)
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.__PELIKIRJA_YKSITIEDOSTO__) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW:', e));
  });
}
