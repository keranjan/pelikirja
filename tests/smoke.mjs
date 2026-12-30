// Savutesti: käy läpi sovelluksen päävirran oikeassa selaimessa.
// Käyttö: npm test  (kuvakaappaukset: npm test -- <hakemisto>)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml',
};
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8777, '127.0.0.1', r));

const SHOT = process.argv[2] || path.join(ROOT, '.screenshots');
fs.mkdirSync(SHOT, { recursive: true });
const exe = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'fi-FI',
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const VEO = 'https://app.veo.co/matches/20260824-ilves-keltainen-vs-pjk-v40f1ec0/';
/** Etsii ruudulta irrallisen "null"- tai "undefined"-tekstin (DOM:n append-ansa). */
const strayText = (where) => page.evaluate((sel) => {
  const root = document.querySelector(sel);
  if (!root) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim();
    if (text === 'null' || text === 'undefined' || text === 'false') return text;
  }
  return null;
}, where);

const shot = (n) => page.screenshot({ path: `${SHOT}/${n}.png` });
const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(120); };
const tapText = async (t) => { await page.getByText(t, { exact: false }).first().click(); await page.waitForTimeout(120); };

await page.goto('http://localhost:8777/index.html');
await page.waitForTimeout(400);

// --- Tyhjä tila: jokainen näkymä piirtyy ilman virheitä ---
for (const hash of ['#/ottelupaiva', '#/ottelut', '#/kokoonpanot', '#/lammittely', '#/pelaajat', '#/tilastot', '#/asetukset']) {
  await page.evaluate((hh) => { location.hash = hh; }, hash);
  await page.waitForTimeout(180);
  const title = (await page.locator('#topbar h1').textContent()).trim();
  const content = (await page.locator('#view').textContent()).trim();
  if (title.startsWith('Virhe') || !content) {
    console.error(`Näkymä ${hash} ei piirtynyt (otsikko: ${title})`);
    process.exit(1);
  }
}
console.log('tyhjät näkymät piirtyvät');

// --- Pelaajat ---
await tap('#tabbar a[href="#/pelaajat"]');
const players = [
  ['Aku Ahonen', '1', 'MV'], ['Bertta Broman', '2', 'LP'], ['Cecil Cronberg', '4', 'KP'],
  ['Daniela Dahl', '5', 'KP'], ['Eemil Eskola', '3', 'LP'], ['Fanni Forsman', '6', 'AKK'],
  ['Gustav Grönroos', '8', 'KK'], ['Hilla Hakala', '10', 'YKK'], ['Iiro Ilves', '7', 'LH'],
  ['Jonna Järvi', '11', 'LH'], ['Kalle Koski', '9', 'KH'], ['Lumi Laine', '14', 'KK'],
  ['Mikael Mäki', '12', 'MV'],
];
for (const [name, num, role] of players) {
  await tap('#topbar .iconbtn[aria-label="Lisää pelaaja"], .empty .btn.primary');
  const strayNew = await strayText('#overlay');
  if (strayNew) { console.error(`Uusi pelaaja -lomakkeella lukee "${strayNew}"`); process.exit(1); }
  await page.locator('.sheet input[type=text]').fill(name);
  await page.locator('.sheet input[type=number]').fill(num);
  if (name === players[0][0]) {
    // Pelinumero ja vahvempi jalka ovat samalla rivillä samalta korkeudelta.
    const boxes = await page.locator('.sheet .field-row > label').evaluateAll(
      (els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    if (boxes.length !== 2 || boxes[0] !== boxes[1]) {
      console.error('Pelinumero ja jalka eivät ole samalla tasolla: ' + JSON.stringify(boxes));
      process.exit(1);
    }
    const chips = await page.locator('.sheet .chip').allTextContents();
    if (!chips.some((c) => c.startsWith('AKK')) || !chips.some((c) => c.startsWith('YKK'))) {
      console.error('Pelipaikkoja AKK/YKK ei löydy: ' + chips.join(' | '));
      process.exit(1);
    }
  }
  await page.locator('.sheet .chip', { hasText: new RegExp('^' + role + ' ') }).first().click();
  await page.locator('.sheet .btn.primary').click();
  await page.waitForTimeout(80);
}
// Valmentajat samalla välilehdellä
await tapText('Lisää valmentaja');
await page.waitForTimeout(250);
await page.locator('.sheet input[type=text]').first().fill('Väinö Valmentaja');
await page.locator('.sheet select').first().selectOption('paavalmentaja');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(250);
const staffCount = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).staff.length);
if (staffCount !== 1) { console.error('Valmentaja ei tallentunut'); process.exit(1); }

await shot('01-pelaajat');

// Muokkausnäkymässä on poistopainike eikä irrallista tekstiä
await page.locator('#view .card').first().click();
await page.waitForTimeout(250);
const strayEdit = await strayText('#overlay');
if (strayEdit) { console.error(`Pelaajan muokkauksessa lukee "${strayEdit}"`); process.exit(1); }
if (!(await page.locator('#overlay .btn.danger', { hasText: 'Arkistoi pelaaja' }).count())) {
  console.error('Arkistoi pelaaja -painike puuttuu muokkauksesta'); process.exit(1);
}
await page.locator('#overlay .iconbtn').first().click();
await page.waitForTimeout(200);
console.log('lomakkeissa ei irrallisia null-tekstejä');

// --- Ottelu ---
await tap('#tabbar a[href="#/ottelut"]');
await tap('#topbar .iconbtn[aria-label="Lisää tapahtuma"], .empty .btn.primary');
await page.locator('.sheet input[type=text]').first().fill('FC Naapuri');
const d = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
await page.locator('.sheet input[type=date]').first().fill(d);
await page.locator('.sheet input[type=time]').fill('14:30');
await page.locator('.sheet input[type=text]').nth(1).fill('Ilves Beta');   // oma joukkue
await page.locator('.sheet input[type=text]').nth(2).fill('Keskuskenttä 2');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(300);
const savedTeam = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].team);
if (savedTeam !== 'Ilves Beta') { console.error('Ottelun oma joukkue ei tallentunut: ' + savedTeam); process.exit(1); }
await shot('02-ottelu-kokoonpano-tyhja');

// 8 vs 8 -systeemit ovat valittavissa
const formationSelect = page.locator('#view select').first();
const options = await formationSelect.locator('option').evaluateAll((els) => els.map((e) => e.value));
for (const id of ['8-2-3-2', '8-2-4-1']) {
  if (!options.includes(id)) { console.error('Pelisysteemi puuttuu: ' + id); process.exit(1); }
}
await formationSelect.selectOption('8-2-3-2');
await page.waitForTimeout(200);
const slots8 = await page.locator('#view .slot').count();
if (slots8 !== 8) { console.error('8 vs 8 -kentällä ' + slots8 + ' paikkaa'); process.exit(1); }
console.log('8 vs 8 -systeemit kunnossa');

// Systeemi + automaattitäyttö
await page.locator('#view select').first().selectOption('4-3-3');
await page.waitForTimeout(150);
await tapText('Automaattitäyttö');
await page.waitForTimeout(200);
await shot('03-kokoonpano-taytetty');

// Pelaajien nimet näkyvät kentällä kokonaisina eivätkä mene päällekkäin
{
  const namesOnPitch = await page.evaluate(() => {
    const els = [...document.querySelectorAll('#view .slot .nm')];
    const boxes = els.map((e) => e.getBoundingClientRect());
    let overlaps = 0;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]; const b = boxes[j];
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps++;
      }
    }
    return {
      overlaps,
      clipped: els.filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      // Rivien määrä: korkeus jaettuna rivinkorkeudella.
      lines: els.map((e) => Math.round(e.getBoundingClientRect().height
        / (parseFloat(getComputedStyle(e).fontSize) * 1.25))),
      sizes: [...new Set(els.map((e) => Math.round(parseFloat(getComputedStyle(e).fontSize) * 10) / 10))],
      texts: els.map((e) => e.textContent),
    };
  });
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.slots
      .filter(Boolean)
      .map((id) => JSON.parse(localStorage.getItem('pelikirja.v1')).players.find((p) => p.id === id)?.name));
  const missing = stored.filter((name) => !namesOnPitch.texts.includes(name));
  if (missing.length) {
    console.error('Kentällä ei näy koko nimeä: ' + JSON.stringify({ missing, näkyy: namesOnPitch.texts }));
    process.exit(1);
  }
  if (namesOnPitch.clipped || namesOnPitch.overlaps) {
    console.error('Nimet katkeavat tai menevät päällekkäin: ' + JSON.stringify(namesOnPitch));
    process.exit(1);
  }
  if (namesOnPitch.lines.some((n) => n > 1)) {
    console.error('Nimi jakautui usealle riville: ' + JSON.stringify(namesOnPitch.lines));
    process.exit(1);
  }
  console.log(`kentän nimet yhdellä rivillä kokonaisina (${namesOnPitch.texts.length} kpl,`
    + ` kirjasin ${namesOnPitch.sizes.join('/')} px, ei päällekkäisyyksiä)`);
}

// Vaihda pelaaja paikkaan käsin
await page.locator('.slot').nth(9).click();
await page.waitForTimeout(200);
await shot('04-pelaajavalinta');
await page.locator('.sheet .list-item').first().click();
await page.waitForTimeout(200);

// Ryhmä: napautus vihreäksi vie pelaajan mukaan otteluun (penkille)
await page.locator('#view button.btn', { hasText: 'Hallitse ryhmää' }).first().click();
await page.waitForTimeout(250);
const benchBefore = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.bench.length);
const offCard = page.locator('#overlay .card.pick:not(.on)').first();
if (!(await offCard.count())) { console.error('Ryhmässä ei ole valitsematonta pelaajaa'); process.exit(1); }
const offName = (await offCard.locator('.bold').textContent()).trim();
await offCard.click();
await page.waitForTimeout(200);
const picked = page.locator('#overlay .card.pick', { hasText: offName }).first();
if (!(await picked.evaluate((el) => el.classList.contains('on')))) {
  console.error('Napautettu pelaaja ei muuttunut vihreäksi'); process.exit(1);
}
if (await page.locator('#overlay .segmented button', { hasText: 'Vaihtopenkki' }).count()) {
  console.error('Vanha Vaihtopenkki/Poissa-valinta on yhä näkyvissä'); process.exit(1);
}
await shot('05-ryhma-valinta');
const state1 = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup);
if (state1.bench.length !== benchBefore + 1) {
  console.error('Vihreäksi napautettu pelaaja ei siirtynyt vaihtopenkille'); process.exit(1);
}
// Toinen napautus palauttaa pelaajan poissaoleviin.
await picked.click();
await page.waitForTimeout(200);
const state2 = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup);
if (state2.bench.length !== benchBefore) {
  console.error('Toinen napautus ei poistanut pelaajaa ryhmästä'); process.exit(1);
}
await picked.click();
await page.waitForTimeout(200);
await page.locator('#overlay .iconbtn').first().click();
await page.waitForTimeout(200);
console.log('ryhmävalinta toimii napautuksella');
await shot('05-penkki');

// Kentältä vaihtopelaajaan vaihtaminen jättää edellisen penkille, ei poissaoleviin
{
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup);
  const replaced = before.slots[2];
  const comingIn = before.bench[0];
  if (!replaced || !comingIn) {
    console.error('Vaihtotestiin tarvitaan pelaaja kentällä ja penkillä'); process.exit(1);
  }
  await page.locator('#view .slot').nth(2).click();
  await page.waitForTimeout(250);
  await page.locator('.sheet .list-item', { hasText: 'penkki' }).first().click();
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup);
  if (!after.bench.includes(replaced)) {
    console.error('Kentältä vaihdettu pelaaja ei siirtynyt penkille'); process.exit(1);
  }
  if (after.slots.includes(replaced)) {
    console.error('Vaihdettu pelaaja jäi myös kentälle'); process.exit(1);
  }
  if (after.bench.includes(after.slots[2]) || !after.slots[2]) {
    console.error('Sisään tullut pelaaja ei mennyt kentälle'); process.exit(1);
  }
  console.log('vaihto kentältä penkille: pelaajamäärä ryhmässä säilyi',
    before.slots.filter(Boolean).length + before.bench.length, '->',
    after.slots.filter(Boolean).length + after.bench.length);

  // Kentän tyhjennys ei myöskään pudota pelaajia pois ryhmästä.
  await page.locator('#view .btn', { hasText: 'Tyhjennä' }).first().click();
  await page.waitForTimeout(250);
  const cleared = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup);
  if (cleared.slots.filter(Boolean).length !== 0) {
    console.error('Tyhjennys ei tyhjentänyt kenttää'); process.exit(1);
  }
  if (cleared.bench.length !== after.slots.filter(Boolean).length + after.bench.length) {
    console.error('Tyhjennys pudotti pelaajia ryhmästä: penkillä ' + cleared.bench.length); process.exit(1);
  }
  console.log('kentän tyhjennys siirsi kaikki penkille:', cleared.bench.length, 'pelaajaa');
  await tapText('Automaattitäyttö');
  await page.waitForTimeout(250);
}

// Paikkavalinta ehdottaa vain ryhmään merkittyjä pelaajia
{
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')));
  const lineup = st.matches[0].lineup;
  const squad = new Set([...lineup.slots.filter(Boolean), ...lineup.bench]);
  const outside = st.players.filter((p) => !squad.has(p.id)).map((p) => p.name);
  if (!outside.length) { console.error('Testiin tarvitaan ryhmän ulkopuolinen pelaaja'); process.exit(1); }
  await page.locator('#view .slot').first().click();
  await page.waitForTimeout(250);
  const listed = await page.locator('.sheet .list-item .bold').allTextContents();
  const wrong = listed.filter((n) => outside.includes(n.trim()));
  if (wrong.length) {
    console.error('Paikkavalinta ehdotti ryhmän ulkopuolisia: ' + JSON.stringify(wrong)); process.exit(1);
  }
  if (listed.length !== squad.size) {
    console.error('Paikkavalinnasta puuttuu ryhmän pelaajia: ' + listed.length + '/' + squad.size); process.exit(1);
  }
  if (!(await page.locator('.sheet .btn', { hasText: 'Hallitse ryhmää' }).count())) {
    console.error('Paikkavalinnasta puuttuu Hallitse ryhmää -oikopolku'); process.exit(1);
  }
  await shot('05-paikkavalinta-ryhma');
  await page.locator('#overlay .iconbtn').first().click();
  await page.waitForTimeout(200);
  console.log('paikkavalinta ehdottaa vain ryhmää:', listed.length, 'pelaajaa,', outside.length, 'jätetty pois');
}


// Ryhmä-välilehti mahtuu ruudulle myös pitkillä nimillä.
await page.evaluate(() => { location.hash = '#/pelaajat'; });
await page.waitForTimeout(250);
const overflow = await page.evaluate(() => {
  const view = document.querySelector('#view');
  return {
    view: view.scrollWidth - view.clientWidth,
    doc: document.documentElement.scrollWidth - window.innerWidth,
  };
});
if (overflow.view > 1 || overflow.doc > 1) {
  console.error('Ryhmä-näkymää voi vierittää sivusuunnassa: ' + JSON.stringify(overflow));
  process.exit(1);
}
console.log('ryhmälista mahtuu ruudulle');
await page.evaluate(() => { history.back(); });
await page.waitForTimeout(300);

// --- Taktiikkataulu ---
await page.locator('#view .mode-switch button', { hasText: 'Taktiikka' }).click();
await page.waitForTimeout(250);

// Veto pitää aloittaa kohdasta, jossa ei ole pelaajaa – muuten se on siirto.
const freeStartOn = (target, skip = 0) => target.evaluate((n) => {
  const pitch = document.querySelector('#view .pitch');
  const r = pitch.getBoundingClientRect();
  const taken = [...pitch.querySelectorAll('.slot')].map((el) => el.getBoundingClientRect());
  const found = [];
  for (let y = 8; y < 92; y += 3) {
    for (let x = 8; x < 92; x += 3) {
      const px = r.left + (r.width * x) / 100;
      const py = r.top + (r.height * y) / 100;
      const hit = taken.some((b) => px > b.left - 8 && px < b.right + 8 && py > b.top - 8 && py < b.bottom + 8);
      if (!hit) found.push({ x: px, y: py });
    }
  }
  return found[Math.min(n * 7, found.length - 1)];
}, skip);
const freeStart = (skip = 0) => freeStartOn(page, skip);

const drawStroke = async (start, dx, dy) => {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(start.x + (dx * i) / steps, start.y + (dy * i) / steps);
  }
  await page.mouse.up();
  await page.waitForTimeout(200);
};

const drawings = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.drawings);

// Syöttö mustalla (oletustyökalu)
const onPlayer = await page.locator('#view .slot').nth(4).boundingBox();
await drawStroke({ x: onPlayer.x + onPlayer.width / 2, y: onPlayer.y + 18 }, 90, -70);
let strokes = await drawings();
if (strokes.length !== 1 || strokes[0].tool !== 'pass' || strokes[0].color !== 'black' || strokes[0].points.length < 3) {
  console.error('Syöttöviiva ei tallentunut: ' + JSON.stringify(strokes)); process.exit(1);
}

// Laukaus punaisella
await page.locator('#view .toolbtn', { hasText: 'Laukaus' }).click();
await page.locator('#view .swatch[aria-label="Punainen"]').click();
await page.waitForTimeout(200);
await drawStroke(await freeStart(3), 60, -90);
strokes = await drawings();
if (strokes.length !== 2 || strokes[1].tool !== 'shot' || strokes[1].color !== 'red') {
  console.error('Laukausnuoli ei tallentunut: ' + JSON.stringify(strokes[1])); process.exit(1);
}
if (!(await page.locator('#view .tactics-layer polygon').count())) {
  console.error('Laukauksen nuolenkärki puuttuu'); process.exit(1);
}

// Kuljetus on katkoviiva
await page.locator('#view .toolbtn', { hasText: 'Kuljetus' }).click();
await page.waitForTimeout(150);
await drawStroke(await freeStart(6), -40, -80);
strokes = await drawings();
if (strokes[2].tool !== 'dribble') { console.error('Kuljetusviiva puuttuu'); process.exit(1); }
const dashed = await page.locator('#view .tactics-layer path[stroke-dasharray]').count();
if (dashed < 2) { console.error('Katkoviivaa ei piirretty'); process.exit(1); }

// Pelaajan siirto onnistuu vain Siirrä-työkalulla
await page.locator('#view .toolbtn', { hasText: 'Siirrä' }).click();
await page.waitForTimeout(200);
const token = page.locator('#view .slot').nth(5);
const tb = await token.boundingBox();
await page.mouse.move(tb.x + tb.width / 2, tb.y + 20);
await page.mouse.down();
await page.mouse.move(tb.x + tb.width / 2 + 40, tb.y - 30, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(250);
const positions = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.positions);
if (!Object.keys(positions).length) { console.error('Pelaajan siirto ei tallentunut'); process.exit(1); }
if ((await drawings()).length !== 3) { console.error('Siirto lisäsi ylimääräisen vedon'); process.exit(1); }
console.log('taktiikka: 3 vetoa (yksi aloitettu pelaajan päältä), siirretty pelaaja', Object.keys(positions)[0]);

// Takaisin piirtotyökaluun
await page.locator('#view .toolbtn', { hasText: 'Syöttö' }).click();
await page.waitForTimeout(200);

// Kaksoisnapautuksen zoomaus on estetty ja valittu työkalu erottuu selvästi
const touchRules = await page.evaluate(() => {
  const style = (sel) => getComputedStyle(document.querySelector(sel)).touchAction;
  const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
  const tools = [...document.querySelectorAll('#view .toolbtn')];
  const on = tools.find((t) => t.classList.contains('on'));
  const off = tools.find((t) => !t.classList.contains('on'));
  return {
    body: style('body'),
    button: style('#view .toolbtn'),
    pitch: style('#view .pitch'),
    onBg: bg('#view .toolbtn.on'),
    offBg: off ? getComputedStyle(off).backgroundColor : '',
    pressed: on?.getAttribute('aria-pressed'),
  };
});
if (touchRules.body !== 'manipulation' || touchRules.button !== 'manipulation') {
  console.error('Kaksoisnapautuksen zoomausta ei ole estetty: ' + JSON.stringify(touchRules));
  process.exit(1);
}
if (touchRules.pitch !== 'none') {
  console.error('Piirtoalustalla on yhä selaimen eleet käytössä: ' + touchRules.pitch);
  process.exit(1);
}
if (touchRules.onBg === touchRules.offBg || touchRules.pressed !== 'true') {
  console.error('Valittu työkalu ei erotu: ' + JSON.stringify(touchRules));
  process.exit(1);
}
console.log(`eleet: body=${touchRules.body}, kenttä=${touchRules.pitch}; valittu työkalu ${touchRules.onBg}`);

await shot('12-taktiikka');

// --- Koko ruudun taktiikkataulu ---
await page.locator('#view .btn', { hasText: 'Koko ruutu' }).click();
await page.waitForTimeout(400);
const board = await page.locator('.board .pitch').boundingBox();
const view = page.viewportSize();
if (board.height < view.height * 0.55) {
  console.error('Taulun kenttä jäi pieneksi: ' + JSON.stringify(board)); process.exit(1);
}
const viewportLocked = await page.evaluate(() =>
  document.querySelector('meta[name="viewport"]').content);
if (!/user-scalable=no/.test(viewportLocked)) {
  console.error('Koko ruudun taulu ei lukinnut zoomausta: ' + viewportLocked);
  process.exit(1);
}
await shot('13-taktiikkataulu');
await page.mouse.move(board.x + board.width * 0.3, board.y + board.height * 0.7);
await page.mouse.down();
for (let i = 1; i <= 6; i++) {
  await page.mouse.move(board.x + board.width * (0.3 + i * 0.05), board.y + board.height * (0.7 - i * 0.05));
}
await page.mouse.up();
await page.waitForTimeout(250);
if ((await drawings()).length !== 4) {
  console.error('Koko ruudun taululla piirtäminen ei tallentunut'); process.exit(1);
}
await page.locator('.board .board-close').click();
await page.waitForTimeout(300);
if (await page.locator('.board').count()) { console.error('Taulu ei sulkeutunut'); process.exit(1); }
const viewportRestored = await page.evaluate(() =>
  document.querySelector('meta[name="viewport"]').content);
if (/user-scalable=no/.test(viewportRestored)) {
  console.error('Zoomaus jäi lukituksi taulun sulkemisen jälkeen: ' + viewportRestored);
  process.exit(1);
}
console.log('koko ruudun taulu: kenttä ' + Math.round(board.height) + 'px, piirto tallentui');
await page.locator('#view .btn', { hasText: 'Kumoa' }).click();
await page.waitForTimeout(200);

// Kumoa toimii ensimmäisellä painauksella eikä näkymä hyppää alkuun
await page.evaluate(() => { const v = document.getElementById('view'); v.scrollTop = v.scrollHeight; });
await page.waitForTimeout(200);
const scrollBefore = await page.evaluate(() => document.getElementById('view').scrollTop);
if (scrollBefore < 50) { console.error('Testiä varten pitäisi olla vieritettävää sisältöä'); process.exit(1); }
await page.locator('#view .btn', { hasText: 'Kumoa' }).click();
await page.waitForTimeout(250);
if ((await drawings()).length !== 2) { console.error('Kumoa ei toiminut'); process.exit(1); }
const scrollAfter = await page.evaluate(() => document.getElementById('view').scrollTop);
if (Math.abs(scrollAfter - scrollBefore) > 4) {
  console.error(`Näkymä hyppäsi painalluksesta: ${scrollBefore} -> ${scrollAfter}`);
  process.exit(1);
}
console.log(`kumoa toimi kerralla, vierityskohta säilyi (${scrollAfter} px)`);
await page.locator('#view .btn', { hasText: 'Tyhjennä' }).click();
await page.waitForTimeout(200);
if ((await drawings()).length !== 0) { console.error('Tyhjennys ei toiminut'); process.exit(1); }
await page.locator('#view .btn', { hasText: 'Palauta paikat' }).click();
await page.waitForTimeout(200);
const cleared = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.positions);
if (Object.keys(cleared).length) { console.error('Paikkojen palautus ei toiminut'); process.exit(1); }

await page.locator('#view .mode-switch button', { hasText: 'Kentällä' }).click();
await page.waitForTimeout(250);

// Valmentaja mukaan otteluun
await page.locator('#view .btn', { hasText: 'Valmentajat' }).click();
await page.waitForTimeout(250);
await page.locator('#overlay .list-item').first().click();
await page.waitForTimeout(250);
await page.locator('#overlay .iconbtn').first().click();
await page.waitForTimeout(250);
const inLineup = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.staff);
if (inLineup.length !== 1) { console.error('Valmentaja ei tullut kokoonpanoon: ' + JSON.stringify(inLineup)); process.exit(1); }

// Kokoonpanokuva: esikatselu piirtyy kentän mittasuhteissa eikä ole tyhjä
await page.locator('#view .btn', { hasText: 'Näytä kuvana' }).click();
await page.waitForTimeout(500);
const preview = await page.locator('#overlay img').first().evaluate((el) => new Promise((done) => {
  const check = () => {
    const cv = document.createElement('canvas');
    cv.width = el.naturalWidth; cv.height = el.naturalHeight;
    const c2 = cv.getContext('2d');
    c2.drawImage(el, 0, 0);
    // Keskiympyrän kohdalta pitää löytyä nurmen väri, ei paperia.
    const mid = c2.getImageData(Math.round(cv.width * 0.5), Math.round(cv.height * 0.55), 1, 1).data;
    // Yksi pelaajamerkki: hae vihreä levy vasemmalta puolustuslinjalta.
    const counts = { pitch: 0, token: 0 };
    const px = c2.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 0; i < px.length; i += 4 * 37) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      if (g > r + 10 && g > b + 5 && g > 180) counts.pitch++;
      if (r < 60 && g > 90 && g < 160 && b < 100) counts.token++;
    }
    done({ w: cv.width, h: cv.height, mid: [mid[0], mid[1], mid[2]], ...counts });
  };
  if (el.complete && el.naturalWidth) check();
  else el.addEventListener('load', check, { once: true });
}));
if (preview.w < 900 || preview.h < preview.w) {
  console.error('Kokoonpanokuva ei ole pystysuuntainen: ' + JSON.stringify(preview)); process.exit(1);
}
if (preview.pitch < 500) {
  console.error('Kokoonpanokuvasta puuttuu kenttä: ' + JSON.stringify(preview)); process.exit(1);
}
if (preview.token < 20) {
  console.error('Kokoonpanokuvasta puuttuvat pelaajamerkit: ' + JSON.stringify(preview)); process.exit(1);
}
console.log(`kokoonpanokuva: ${preview.w}×${preview.h}, nurmi- ja pelaajapisteitä ${preview.pitch}/${preview.token}`);
await shot('05-kokoonpanokuva');
await page.locator('#overlay .iconbtn').first().click();
await page.waitForTimeout(200);

// Jaettu kokoonpano sisältää valmennuksen ja kuvan
await page.locator('#view .btn', { hasText: 'Jaa kokoonpano' }).click();
// Kuva piirretään ja pakataan taustalla, joten odotetaan sen valmistumista.
try {
  await page.locator('#overlay img').first().waitFor({ state: 'attached', timeout: 20000 });
} catch {
  console.error('Jakonäkymästä puuttuu kokoonpanokuva'); process.exit(1);
}
await page.locator('#overlay .btn', { hasText: 'Kopioi teksti' }).click();
await page.waitForTimeout(250);
const shared = await page.evaluate(async () => {
  try { return await navigator.clipboard.readText(); }
  catch { return document.querySelector('#overlay textarea')?.value || ''; }
});
if (!/Valmennus: Väinö Valmentaja \(Päävalmentaja\)/.test(shared)) {
  console.error('Jaettu kokoonpano ei sisällä valmennusta:\n' + shared);
  process.exit(1);
}
if (await page.locator('#overlay .sheet').count()) {
  await page.locator('#overlay .iconbtn').first().click();
  await page.waitForTimeout(200);
}
console.log('valmentaja kokoonpanossa ja jaetussa tekstissä');

// Tallenna pohjaksi
await tapText('Tallenna pohjaksi');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(200);

// --- Otteluseuranta ---
await page.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
await page.waitForTimeout(300);
await page.locator('#view input#periods').fill('2');
await page.locator('#view input#plen').fill('25');
await page.locator('#view .btn.primary', { hasText: 'Käynnistä ottelukello' }).click();
await page.waitForTimeout(300);

const timing = () => page.evaluate(() =>
  JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing);
let t = await timing();
const starters = t.events.filter((e) => e.type === 'in' && e.at === 0).length;
if (t.status !== 'running' || starters < 5) {
  console.error('Kello ei käynnistynyt oikein: ' + JSON.stringify({ status: t.status, starters }));
  process.exit(1);
}

// Kello etenee
const firstClock = await page.locator('#view .clock').textContent();
await page.waitForTimeout(2200);
const laterClock = await page.locator('#view .clock').textContent();
if (firstClock === laterClock) { console.error(`Kello ei edennyt (${firstClock})`); process.exit(1); }

// Peliaika karttuu kentällä olevalle
const fieldRowTime = await page.locator('#view .card.row .tnum').first().textContent();

// Vaihto: ensimmäinen kentältä ulos, penkiltä tilalle
await page.locator('#view .btn', { hasText: 'Vaihda' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .list-item').first().click();
await page.waitForTimeout(400);
t = await timing();
const subs = t.events.filter((e) => e.at > 0);
if (subs.length !== 2 || !subs.some((e) => e.type === 'out') || !subs.some((e) => e.type === 'in')) {
  console.error('Vaihtoa ei kirjattu: ' + JSON.stringify(subs));
  process.exit(1);
}

// Tauko pysäyttää kellon
await page.locator('#view .btn', { hasText: 'Tauko' }).click();
await page.waitForTimeout(300);
t = await timing();
if (t.status !== 'paused' || !(t.elapsed > 0)) {
  console.error('Tauko ei pysäyttänyt kelloa: ' + JSON.stringify({ status: t.status, elapsed: t.elapsed }));
  process.exit(1);
}
const pausedClock = await page.locator('#view .clock').textContent();
await page.waitForTimeout(1500);
if ((await page.locator('#view .clock').textContent()) !== pausedClock) {
  console.error('Kello jatkoi käyntiä tauolla'); process.exit(1);
}

await shot('14-peliaika');

// --- Jakson lisäaika: kello ei vieri jakson yli, vaan ylimenevä aika on lisäaikaa ---
{
  const saved = await timing();
  // Kello 27 min, jakson pituus 25 min, ensimmäinen jakso yhä kesken.
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
    const t = st.matches[0].timing;
    Object.assign(t, { status: 'paused', startedAt: null, elapsed: 27 * 60, periods: 2, periodMinutes: 25, periodStarts: [0] });
    const sub = t.events.find((e) => e.at > 0);
    if (sub) sub.at = 26 * 60;   // tapahtuma lisäajalla
    localStorage.setItem('pelikirja.v1', JSON.stringify(st));
  });
  await page.reload();
  await page.waitForTimeout(700);
  await page.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await page.waitForTimeout(400);

  const shown = (await page.locator('#view .clock').textContent()).trim();
  const extra = (await page.locator('#view .extratime').textContent()).trim();
  if (shown !== '25:00' || extra !== '+2:00') {
    console.error(`Lisäaikaa ei eroteltu: kello ${shown}, lisäaika ${extra}`); process.exit(1);
  }
  const chips = await page.locator('#view .card.event .numchip').allTextContents();
  if (!chips.some((c) => c.trim() === '25+1:00')) {
    console.error('Lisäajan tapahtuma ei näy muodossa 25+1:00: ' + JSON.stringify(chips)); process.exit(1);
  }
  const nextPeriod = page.locator('#view .btn', { hasText: 'Aloita 2. jakso' }).first();
  if (!(await nextPeriod.isVisible())) {
    console.error('Jakson vaihtopainike puuttuu, vaikka jakso on täynnä'); process.exit(1);
  }
  await shot('16-lisaaika');

  // Toinen jakso jatkaa jakson rajalta, ei lisäajan päältä.
  await nextPeriod.click();
  await page.waitForTimeout(500);
  const t2 = await timing();
  if (!Array.isArray(t2.periodStarts) || t2.periodStarts.length !== 2
      || Math.abs(t2.periodStarts[1] - 27 * 60) > 5 || t2.status !== 'running') {
    console.error('Jakson vaihto ei tallentunut: ' + JSON.stringify(t2.periodStarts) + ' ' + t2.status);
    process.exit(1);
  }
  const second = (await page.locator('#view .clock').textContent()).trim();
  if (!second.startsWith('25:0')) {
    console.error('Toinen jakso ei jatkanut jakson rajalta: ' + second); process.exit(1);
  }
  if ((await page.locator('#view .extratime').textContent()).trim() !== '') {
    console.error('Lisäaika jäi näkyviin jakson vaihdon jälkeen'); process.exit(1);
  }
  console.log('lisäaika: kello', shown, extra, '-> 2. jakso', second);

  // Palautetaan kello ennalleen, jotta loput tarkistukset jatkuvat samasta tilanteesta.
  await page.evaluate((prev) => {
    const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
    st.matches[0].timing = prev;
    localStorage.setItem('pelikirja.v1', JSON.stringify(st));
  }, saved);
  await page.reload();
  await page.waitForTimeout(700);
  await page.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await page.waitForTimeout(400);
}

// Maali oman joukkueen pelaajalle
await page.locator('#view .btn', { hasText: 'Maali' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .btn.primary').first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .list-item').first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .list-item').nth(1).click();
await page.waitForTimeout(400);
t = await timing();
const goal = t.events.find((e) => e.type === 'goal');
if (!goal || goal.team !== 'us' || !goal.playerId || !goal.assistId) {
  console.error('Maalia ei kirjattu oikein: ' + JSON.stringify(goal));
  process.exit(1);
}
let score = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result);
if (!score || score.gf !== 1) { console.error('Tulos ei päivittynyt maalista: ' + JSON.stringify(score)); process.exit(1); }

// Vastustajan maali
await page.locator('#view .btn', { hasText: 'Maali' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .btn', { hasText: 'teki maalin' }).nth(1).click();
await page.waitForTimeout(400);
score = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result);
if (score.ga !== 1) { console.error('Vastustajan maali ei kirjautunut: ' + JSON.stringify(score)); process.exit(1); }

// Keltainen kortti omalle pelaajalle
await page.locator('#view .btn', { hasText: 'Kortti' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay .btn', { hasText: 'Keltainen' }).click();
await page.waitForTimeout(300);
await page.locator('#overlay .list-item').first().click();
await page.waitForTimeout(400);
t = await timing();
const card = t.events.find((e) => e.type === 'card');
if (!card || card.card !== 'yellow' || !card.playerId) {
  console.error('Korttia ei kirjattu: ' + JSON.stringify(card)); process.exit(1);
}

// Tapahtuman ajan korjaus yhteisestä listasta
await page.locator('#view .card.event', { hasText: '▲' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay input[type=number]').fill('12');
await page.locator('#overlay .btn.primary').click();
await page.waitForTimeout(300);
t = await timing();
if (!t.events.some((e) => e.at === 720)) {
  console.error('Tapahtuman ajan korjaus ei tallentunut: ' + JSON.stringify(t.events.map((e) => e.at)));
  process.exit(1);
}
console.log('seuranta: maali syöttäjineen, vastustajan maali, kortti ja ajan korjaus');
console.log(`peliaika: kello ${firstClock} -> ${laterClock}, ensimmäinen pelaaja ${fieldRowTime}`);

// --- Tulos ---
await page.locator('#view .segmented button', { hasText: 'Tulos' }).click();
await page.waitForTimeout(300);

// Seurannan tapahtumat näkyvät tuloksissa aikajärjestyksessä
const timelineTimes = await page.locator('#view .card.event .numchip').allTextContents();
if (timelineTimes.length < 3) {
  console.error('Tapahtumalista jäi vajaaksi: ' + JSON.stringify(timelineTimes));
  process.exit(1);
}
const asSeconds = timelineTimes.map((t2) => {
  const [mm, ss] = t2.split(':').map(Number);
  return mm * 60 + ss;
});
if (asSeconds.some((v, i) => i > 0 && v < asSeconds[i - 1])) {
  console.error('Tapahtumat eivät ole aikajärjestyksessä: ' + JSON.stringify(timelineTimes));
  process.exit(1);
}
// Oman joukkueen maalit on korostettu, vastustajan ei
const goalRows = await page.locator('#view .card.event').evaluateAll((els) => els.map((el) => ({
  text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 40),
  ourgoal: el.classList.contains('ourgoal'),
  away: el.classList.contains('away'),
})));
const ourGoalRows = goalRows.filter((r) => r.ourgoal);
if (ourGoalRows.length !== 1 || !ourGoalRows[0].text.includes('⚽')) {
  console.error('Oman joukkueen maalia ei korostettu: ' + JSON.stringify(goalRows)); process.exit(1);
}
if (goalRows.some((r) => r.away && r.ourgoal)) {
  console.error('Vastustajan maali korostettiin omana: ' + JSON.stringify(goalRows)); process.exit(1);
}
const goalStyle = await page.locator('#view .card.event.ourgoal').first()
  .evaluate((el) => getComputedStyle(el).backgroundColor);
if (goalStyle === 'rgba(0, 0, 0, 0)' || goalStyle === 'rgb(255, 255, 255)') {
  console.error('Korostuksen tausta ei erotu: ' + goalStyle); process.exit(1);
}
console.log('oman joukkueen maali korostettu:', ourGoalRows[0].text, '| tausta', goalStyle);

// Tapahtumaa voi muokata myös Tulos-välilehdellä: pelaajat ja aika
await page.locator('#view .card.event.ourgoal').first().click();
await page.waitForTimeout(350);
const sheetLabels = await page.locator('#overlay .field > span').allTextContents();
for (const want of ['Maalintekijä', 'Syöttäjä', 'Minuutti']) {
  if (!sheetLabels.some((t) => t.startsWith(want))) {
    console.error(`Tapahtuman muokkauksesta puuttuu "${want}": ` + JSON.stringify(sheetLabels));
    process.exit(1);
  }
}
const scorerSelect = page.locator('#overlay select').first();
const otherScorer = await scorerSelect.locator('option').evaluateAll((els) => {
  const free = els.filter((e) => e.value && !e.selected);
  return free.length ? free[free.length - 1].value : null;
});
if (!otherScorer) { console.error('Vaihtoehtoista maalintekijää ei löytynyt'); process.exit(1); }
await scorerSelect.selectOption(otherScorer);
await page.locator('#overlay input[type=number]').fill('23');
await page.locator('#overlay .btn.primary').click();
await page.waitForTimeout(350);
const editedGoal = await page.evaluate(() => {
  const m = JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0];
  return (m.timing.events || []).find((e) => e.type === 'goal' && e.team !== 'them');
});
if (editedGoal.playerId !== otherScorer || editedGoal.at !== 23 * 60) {
  console.error('Maalin muokkaus ei tallentunut: ' + JSON.stringify(editedGoal)); process.exit(1);
}
// Maalille voi tallentaa oman videolinkin, joka avautuu omaan ikkunaansa
const GOAL_CLIP = 'https://app.veo.co/matches/20260824-ilves-keltainen-vs-pjk-v40f1ec0/#t=1234';
await page.locator('#view .card.event.ourgoal').first().click();
await page.waitForTimeout(350);
const clipInput = page.locator('#overlay input[type=text]').last();
await clipInput.fill('ei-mikaan-osoite');
await page.locator('#overlay .btn.primary').click();
await page.waitForTimeout(250);
if (!(await page.locator('#overlay .sheet').count())) {
  console.error('Kelvoton maalin videolinkki hyväksyttiin'); process.exit(1);
}
await clipInput.fill(GOAL_CLIP);
await page.locator('#overlay .btn.primary').click();
await page.waitForTimeout(350);
const storedClip = await page.evaluate(() => {
  const m = JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0];
  return (m.timing.events || []).find((e) => e.type === 'goal' && e.team !== 'them')?.videoUrl;
});
if (storedClip !== GOAL_CLIP) { console.error('Maalin videolinkki ei tallentunut: ' + storedClip); process.exit(1); }
const clipBtn = page.locator('#view .card.event.ourgoal .videobtn');
if (await clipBtn.count() !== 1) { console.error('Video-emoji puuttuu maalin kohdalta'); process.exit(1); }
if ((await clipBtn.textContent()).trim() !== '🎥') {
  console.error('Video-emoji väärä: ' + await clipBtn.textContent()); process.exit(1);
}
// Napautus avaa linkin omaan ikkunaansa eikä muokkauspaneelia.
// window.open korvataan, koska verkkoon ei testissä päästä.
await page.evaluate(() => {
  window.__opened = [];
  window.open = (url, target, features) => { window.__opened.push([url, target, features]); return {}; };
});
await clipBtn.click();
await page.waitForTimeout(250);
const opened = await page.evaluate(() => window.__opened);
if (opened.length !== 1 || opened[0][0] !== GOAL_CLIP || opened[0][1] !== '_blank') {
  console.error('Video ei avautunut omaan ikkunaan: ' + JSON.stringify(opened)); process.exit(1);
}
if (await page.locator('#overlay .sheet').count()) {
  console.error('Videopainike avasi myös muokkauspaneelin'); process.exit(1);
}
// Vastustajan maalilla ei ole videolinkkiä
if (await page.locator('#view .card.event.away .videobtn').count()) {
  console.error('Vastustajan maalilla on videopainike'); process.exit(1);
}
console.log('maalin videolinkki: 🎥 avaa', new URL(GOAL_CLIP).hostname, 'omaan ikkunaan');

// Poisto vie tapahtuman aikajanalta ja korjaa tuloksen (vastustajan maali)
const beforeDelete = await page.locator('#view .card.event').count();
const scoreBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result.ga);
await page.locator('#view .card.event.away').first().click();
await page.waitForTimeout(350);
await page.locator('#overlay .btn.danger').click();
await page.waitForTimeout(400);
const afterDelete = await page.locator('#view .card.event').count();
const scoreAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result.ga);
if (afterDelete !== beforeDelete - 1 || scoreAfter !== scoreBefore - 1) {
  console.error(`Tapahtuman poisto ei toiminut: rivejä ${beforeDelete}->${afterDelete}, maaleja ${scoreBefore}->${scoreAfter}`);
  process.exit(1);
}
console.log(`tuloksen aikajana: maalintekijä ja aika muokattavissa, poisto vie vastustajan maalin (${scoreBefore}->${scoreAfter})`);

// Tulostaulu näyttää molemmat puolet oikein päin eikä leikkaudu kapealla näytöllä.
const shownScore = await page.locator('#view .scoreside-value').allTextContents();
const storedScore = await page.evaluate(() => {
  const m = JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0];
  return { gf: m.result.gf, ga: m.result.ga, home: m.home };
});
const wantScore = storedScore.home
  ? [String(storedScore.gf), String(storedScore.ga)]
  : [String(storedScore.ga), String(storedScore.gf)];
if (shownScore.join('–') !== wantScore.join('–')) {
  console.error(`Tulostaulu näyttää ${shownScore.join('–')}, pitäisi olla ${wantScore.join('–')}`);
  process.exit(1);
}
const scoreFit = await page.evaluate(() => {
  const card = document.querySelector('#view .scorebox').getBoundingClientRect();
  const steps = [...document.querySelectorAll('#view .scoreside-steps .iconbtn')];
  const rects = steps.map((b) => b.getBoundingClientRect());
  return {
    left: Math.round(Math.min(...rects.map((r) => r.left))),
    right: Math.round(Math.max(...rects.map((r) => r.right))),
    card: [Math.round(card.left), Math.round(card.right)],
    vw: window.innerWidth, count: steps.length,
  };
});
// Painikkeiden pitää mahtua sekä ruudulle että tulostaulun sisään.
if (scoreFit.count !== 4 || scoreFit.left < 0 || scoreFit.right > scoreFit.vw
  || scoreFit.left < scoreFit.card[0] || scoreFit.right > scoreFit.card[1]) {
  console.error(`Tulostaulun painikkeet eivät mahdu: ${JSON.stringify(scoreFit)}`);
  process.exit(1);
}
console.log(`tulokset: ${timelineTimes.length} tapahtumaa aikajärjestyksessä, tulos ${shownScore.join('–')}, painikkeet ruudulla`);
// Veo-videolinkki
await tapText('Lisää videolinkki');
await page.waitForTimeout(200);
const strayVideo = await strayText('#overlay');
if (strayVideo) { console.error(`Videolinkki-ikkunassa lukee "${strayVideo}"`); process.exit(1); }
await page.locator('.sheet input[type=text]').fill('ei-mikaan-osoite');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(200);
if (!(await page.locator('#overlay .sheet').count())) { console.error('Kelvoton videolinkki hyväksyttiin'); process.exit(1); }
await page.locator('.sheet input[type=text]').fill(VEO);
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(250);
const videoLink = page.locator('#view a.btn.primary');
const videoHref = await videoLink.getAttribute('href');
console.log('videonappi:', (await videoLink.textContent()).trim(), '->', videoHref);
if (videoHref !== VEO) { console.error('Videolinkki ei tallentunut'); process.exit(1); }

// Valmentajan arvio: arvosana asteikolla 4–10 ja sanallinen analyysi
const rating = () => page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result.rating);
const grades = page.locator('#view .grades .grade');
const gradeText = await grades.allTextContents();
if (gradeText.join(',') !== '4,5,6,7,8,9,10') {
  console.error('Arvosana-asteikko ei ole 4–10: ' + gradeText.join(',')); process.exit(1);
}
await grades.nth(4).click();          // 8
await page.waitForTimeout(250);
if (await rating() !== 8) { console.error('Arvosana ei tallentunut: ' + await rating()); process.exit(1); }
await page.locator('#view .btn', { hasText: '＋ 0,5' }).click();
await page.waitForTimeout(250);
if (await rating() !== 8.5) { console.error('Puolikas ei toiminut: ' + await rating()); process.exit(1); }
const reviewCard = await page.locator('#view .grades').locator('..').textContent();
if (!reviewCard.includes('8,5') || !reviewCard.includes('Hyvä +')) {
  console.error('Arvosanan kuvaus tai lukema puuttuu: ' + reviewCard.slice(0, 100)); process.exit(1);
}
// Asteikon ylä- ja alarajat pitävät
await page.locator('#view .grades .grade', { hasText: '10' }).click();
await page.waitForTimeout(200);
if (await page.locator('#view .btn', { hasText: '＋ 0,5' }).isEnabled()) {
  console.error('Arvosana yli kympin on mahdollinen'); process.exit(1);
}
const ANALYYSI = 'Puolustus piti hyvin, keskikentän paineistus parani toisella jaksolla.';
await page.locator('#view textarea').last().fill(ANALYYSI);
await page.locator('#view .grades .grade').nth(4).click();   // vie fokuksen pois -> change
await page.waitForTimeout(250);
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].result);
if (stored.notes !== ANALYYSI) { console.error('Analyysi ei tallentunut: ' + stored.notes); process.exit(1); }
if (stored.rating !== 8) { console.error('Arvosanan vaihto ei toiminut: ' + stored.rating); process.exit(1); }
// Saman numeron napautus uudestaan poistaa arvosanan.
await page.locator('#view .grades .grade').nth(4).click();
await page.waitForTimeout(250);
if (await rating() !== null) { console.error('Arvosanan poisto ei toiminut'); process.exit(1); }
await page.locator('#view .grades .grade').nth(4).click();
await page.locator('#view .btn', { hasText: '＋ 0,5' }).click();
await page.waitForTimeout(250);
console.log('valmentajan arvio: arvosana', await rating(), 'ja analyysi tallessa');
await shot('06-tulos');

// --- Turnaus: monipäiväinen tapahtuma, lohkot ja jatkopelit ---
await tap('#tabbar a[href="#/ottelut"]');
await tap('#topbar .iconbtn[aria-label="Lisää tapahtuma"]');
await page.waitForTimeout(300);
// Tyyppi on lomakkeen ensimmäinen kenttä
const firstField = await page.locator('.sheet .field > span').first().textContent();
if (!firstField.startsWith('Tapahtuman tyyppi')) {
  console.error('Tapahtuman tyyppi ei ole ensimmäisenä: ' + firstField); process.exit(1);
}
await page.locator('.sheet .segmented button', { hasText: 'Turnaus' }).first().click();
await page.waitForTimeout(250);
// Lomake muuttuu turnauksen muotoiseksi
const tourLabels = await page.locator('.sheet .field > span:first-child').evaluateAll(
  (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent));
for (const want of ['Turnauksen nimi', 'Alkaa', 'Päättyy']) {
  if (!tourLabels.includes(want)) {
    console.error(`Turnauslomakkeelta puuttuu "${want}": ` + JSON.stringify(tourLabels)); process.exit(1);
  }
}
if (tourLabels.includes('Vastustaja')) {
  console.error('Turnauslomakkeella näkyy yhä ottelun kentät'); process.exit(1);
}
const cupStart = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
const cupEnd = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
// Turnaustilassa ottelun kentät ovat piilossa, joten käytetään näkyviä.
await page.locator('.sheet input[type=text]:visible').first().fill('Ilves Cup');
await page.locator('.sheet input[type=date]:visible').first().fill(cupStart);
await page.locator('.sheet input[type=date]:visible').nth(1).fill(cupEnd);
await page.locator('.sheet input[type=text]:visible').nth(1).fill('Vuores');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(400);

const tournament = () => page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).tournaments[0]);
let cup = await tournament();
if (!cup || cup.name !== 'Ilves Cup') { console.error('Turnausta ei luotu: ' + JSON.stringify(cup)); process.exit(1); }
if (cup.endDate <= cup.startDate) { console.error('Turnaus ei ole monipäiväinen'); process.exit(1); }
if (!page.url().includes('/turnaus/')) { console.error('Turnausnäkymä ei auennut: ' + page.url()); process.exit(1); }

// Lohko ja sen joukkueet
await page.locator('#view .btn', { hasText: 'Lisää lohko' }).click();
await page.waitForTimeout(300);
await page.locator('.sheet input[type=text]').first().fill('A');
await page.locator('.sheet textarea').fill(
  ['Ilves Beta', 'FC Inter', 'TPV', 'KaaPo', 'Pato', 'JanPa'].join('\n'));
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(350);
cup = await tournament();
if (cup.groups.length !== 1 || cup.groups[0].teams.length !== 6) {
  console.error('Lohko ei tallentunut: ' + JSON.stringify(cup.groups)); process.exit(1);
}

// Lohkopeli
await page.locator('#view .btn', { hasText: 'Lohkopeli' }).click();
await page.waitForTimeout(300);
await page.locator('.sheet input[type=text]').first().fill('FC Inter');
await page.locator('.sheet select').first().selectOption({ index: 1 });   // Lohko A
await page.locator('.sheet input[type=time]').fill('09:30');
await page.locator('.sheet input[type=text]').nth(2).fill('Ilves Beta');   // oma joukkue
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(400);
if (!page.url().includes('/ottelu/')) { console.error('Lohkopeli ei avautunut'); process.exit(1); }
const gameSub = await page.locator('#topbar .sub').textContent();
if (!gameSub.includes('Ilves Cup') || !gameSub.includes('Lohko A')) {
  console.error('Turnausottelun otsikossa ei näy turnausta ja lohkoa: ' + gameSub); process.exit(1);
}
await page.locator('#topbar .iconbtn').first().click();   // takaisin turnaukseen
await page.waitForTimeout(400);

// Jatkopeli lisätään turnauksen edetessä
await page.locator('#view .btn', { hasText: 'Jatkopeli' }).click();
await page.waitForTimeout(300);
await page.locator('.sheet input[type=text]').first().fill('MuSa');
await page.locator('.sheet input[type=text]').nth(1).fill('Välierä');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(400);
await page.locator('#topbar .iconbtn').first().click();
await page.waitForTimeout(400);

const cupGames = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
  return st.matches.filter((m) => m.tournamentId === st.tournaments[0].id)
    .map((m) => `${m.stage}:${m.opponent}${m.label ? '/' + m.label : ''}`);
});
if (cupGames.length !== 2 || !cupGames.includes('lohko:FC Inter') || !cupGames.includes('jatko:MuSa/Välierä')) {
  console.error('Turnausottelut eivät tallentuneet: ' + JSON.stringify(cupGames)); process.exit(1);
}
const programme = await page.locator('#view .cards .card').allTextContents();
if (programme.length !== 2) {
  console.error('Turnauksen ohjelmassa väärä määrä otteluita: ' + JSON.stringify(programme)); process.exit(1);
}
// Lohkotaulukko näkyy turnauksen etusivulla
const headers = await page.locator('#view table.standings th').allTextContents();
if (headers.join(',') !== 'Lohko A,O,V,T,H,TM,PM,P') {
  console.error('Lohkotaulukon sarakkeet väärin: ' + JSON.stringify(headers)); process.exit(1);
}
// Numerosarakkeet ovat samanlevyisiä: TM ja PM eivät saa levitä muita isommiksi
const colWidths = await page.locator('#view table.standings thead th')
  .evaluateAll((els) => els.slice(1).map((e) => Math.round(e.getBoundingClientRect().width)));
if (new Set(colWidths).size !== 1) {
  console.error('Lohkotaulukon numerosarakkeet eri levyisiä: ' + JSON.stringify(colWidths));
  process.exit(1);
}
const tableTeams = await page.locator('#view table.standings tbody td:first-child').allTextContents();
if (tableTeams.length !== 6 || !tableTeams.includes('Ilves Beta')) {
  console.error('Lohkotaulukossa väärä määrä joukkueita: ' + JSON.stringify(tableTeams)); process.exit(1);
}
if (!(await page.locator('#view table.standings tr.own').count())) {
  console.error('Omaa joukkuetta ei korostettu lohkotaulukossa'); process.exit(1);
}

// Muiden joukkueiden tulos päivittää taulukon
await page.locator('#view .btn', { hasText: 'Muu tulos' }).first().click();
await page.waitForTimeout(300);
await page.locator('#overlay select').first().selectOption('TPV');
await page.locator('#overlay select').nth(1).selectOption('KaaPo');
// Maalikentät ovat tyhjiä ja 0 on vain vihje, jottei luku liimaudu nollan perään
const hgInput = page.locator('#overlay input[type=number]').first();
const agInput = page.locator('#overlay input[type=number]').nth(1);
for (const inp of [hgInput, agInput]) {
  if (await inp.inputValue() !== '') {
    console.error('Maalikenttä ei ole tyhjä: ' + await inp.inputValue()); process.exit(1);
  }
  if (await inp.getAttribute('placeholder') !== '0') {
    console.error('Maalikentästä puuttuu 0-vihje'); process.exit(1);
  }
}
await hgInput.pressSequentially('3');
await agInput.pressSequentially('1');
if (await hgInput.inputValue() !== '3' || await agInput.inputValue() !== '1') {
  console.error('Maalimäärä ei tallentunut oikein: '
    + await hgInput.inputValue() + '-' + await agInput.inputValue()); process.exit(1);
}
await page.locator('#overlay .btn.primary').click();
await page.waitForTimeout(350);
await page.locator('#overlay .btn', { hasText: 'Valmis' }).click();
await page.waitForTimeout(350);
const tpvRow = await page.locator('#view table.standings tbody tr', { hasText: 'TPV' }).first()
  .locator('td').allTextContents();
if (tpvRow.slice(1).join(',') !== '1,1,0,0,3,1,3') {
  console.error('Kirjattu tulos ei päivittänyt taulukkoa: ' + JSON.stringify(tpvRow)); process.exit(1);
}
const order = await page.locator('#view table.standings tbody td:first-child').allTextContents();
if (order[0] !== 'TPV') {
  console.error('Taulukko ei järjestynyt pisteiden mukaan: ' + JSON.stringify(order)); process.exit(1);
}
await shot('14-turnaus');
console.log('turnaus:', cupGames.join(' | '), '| lohkotaulukko:', order.join(' > '));

// Ottelulistassa turnaus näkyy yhtenä korttina, ei kahtena otteluna
await tap('#tabbar a[href="#/ottelut"]');
await page.locator('#view .segmented button', { hasText: 'Tulevat' }).click();
await page.waitForTimeout(300);
const cards = await page.locator('#view .cards .card').allTextContents();
const cupCards = cards.filter((c) => c.includes('Ilves Cup'));
if (cupCards.length !== 1) {
  console.error('Turnaus ei näy yhtenä korttina: ' + JSON.stringify(cards)); process.exit(1);
}
if (cards.some((c) => c.includes('FC Inter') || c.includes('MuSa'))) {
  console.error('Turnausottelut näkyvät erikseen listassa: ' + JSON.stringify(cards)); process.exit(1);
}
console.log('ottelulistassa turnaus on yksi kortti:', cupCards[0].replace(/\s+/g, ' ').slice(0, 60));

// Vertailukohdaksi listaan tavallinen tuleva ottelu turnauksen rinnalle
await tap('#topbar .iconbtn[aria-label="Lisää tapahtuma"]');
await page.locator('.sheet input[type=text]:visible').first().fill('FC Vertailu');
await page.locator('.sheet input[type=date]:visible').first()
  .fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
await page.locator('.sheet input[type=time]:visible').first().fill('12:00');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(400);
await tap('#tabbar a[href="#/ottelut"]');
await page.waitForTimeout(300);

// Turnauskortti erottuu ottelukorteista: oma luokka, pokaali, tunnus ja taustaväri
const cupLook = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('#view .cards .card')];
  const cup = cards.find((c) => c.classList.contains('tourney'));
  const game = cards.find((c) => !c.classList.contains('tourney'));
  if (!cup || !game) return { debug: cards.map((c) => c.className) };
  const bar = getComputedStyle(cup, '::before');
  return {
    eyebrow: cup.querySelector('.eyebrow')?.textContent || '',
    trophy: !!cup.querySelector('.tico svg'),
    bar: parseFloat(bar.width) || 0,
    barColor: bar.backgroundColor,
    cupBg: getComputedStyle(cup).backgroundImage,
    gameBg: getComputedStyle(game).backgroundImage,
    cupBorder: getComputedStyle(cup).borderTopColor,
    gameBorder: getComputedStyle(game).borderTopColor,
  };
});
if (cupLook.debug) { console.error('Ottelulistasta puuttuu turnaus- tai ottelukortti: ' + JSON.stringify(cupLook.debug)); process.exit(1); }
if (cupLook.eyebrow !== 'Turnaus' || !cupLook.trophy) {
  console.error('Turnauskortista puuttuu tunnus tai pokaali: ' + JSON.stringify(cupLook)); process.exit(1);
}
if (cupLook.bar < 4 || cupLook.barColor === 'rgba(0, 0, 0, 0)') {
  console.error('Turnauskortin reunapalkki puuttuu: ' + JSON.stringify(cupLook)); process.exit(1);
}
if (cupLook.cupBg === cupLook.gameBg || cupLook.cupBorder === cupLook.gameBorder) {
  console.error('Turnauskortti ei erotu ottelukortista: ' + JSON.stringify(cupLook)); process.exit(1);
}
await shot('15-ottelulista-turnaus');
console.log('turnauskortti erottuu: palkki', cupLook.bar + 'px', cupLook.barColor, '| reuna', cupLook.cupBorder, 'vs', cupLook.gameBorder);

// --- Alkulämmittelyn suunnittelu ---
await tap('#tabbar a[href="#/lammittely"]');
await page.waitForTimeout(250);
await tapText('＋ Uusi harjoitus');
await page.waitForTimeout(300);
await page.locator('.sheet input[type=text]').fill('Lämmittely – syöttöruudut');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(400);

const drill = () => page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).drills[0]);
const areaNames = await page.locator('#view .segmented button').allTextContents();
if (!areaNames.includes('Kolmannes') || !areaNames.includes('Puoli kenttää') || !areaNames.includes('Koko kenttä')) {
  console.error('Kenttäalueen valinnat puuttuvat: ' + JSON.stringify(areaNames)); process.exit(1);
}
await page.locator('#view .segmented button', { hasText: 'Puoli kenttää' }).click();
await page.waitForTimeout(250);
if ((await drill()).area !== 'puolikas') { console.error('Kenttäalue ei vaihtunut'); process.exit(1); }

// Työkalurivi on tiivis: neljä painiketta, valinnat valikoiden takana
const toolCount = await page.locator('#view .toolbtn').count();
if (toolCount !== 4) {
  console.error('Työkalurivillä pitäisi olla neljä painiketta, oli ' + toolCount); process.exit(1);
}

// Merkkien lisääminen kentälle valikon kautta
const surface = page.locator('#view .drill-surface');
const dropAt = async (label, xPct, yPct) => {
  await page.locator('#view .toolbtn[aria-label="Valitse lisättävä merkki"]').click();
  await page.waitForTimeout(250);
  await page.locator('#overlay .list-item', { hasText: label }).first().click();
  await page.waitForTimeout(250);
  const box = await surface.boundingBox();
  await page.mouse.click(box.x + box.width * xPct, box.y + box.height * yPct);
  await page.waitForTimeout(200);
};
await dropAt('vihreät', 0.25, 0.3);
await dropAt('vihreät', 0.35, 0.3);
await dropAt('siniset', 0.65, 0.3);
await dropAt('oranssit', 0.5, 0.7);
await dropAt('Pallo', 0.5, 0.5);
await dropAt('Tötsä', 0.2, 0.6);
await dropAt('Maali', 0.5, 0.12);

let dd = await drill();
const kinds = dd.elements.map((e) => e.kind + (e.color ? ':' + e.color + e.label : ''));
if (kinds.join(' ') !== 'pelaaja:vihrea1 pelaaja:vihrea2 pelaaja:sininen1 pelaaja:oranssi1 pallo totsa maali') {
  console.error('Merkkejä ei lisätty odotetusti: ' + JSON.stringify(kinds)); process.exit(1);
}
if (await page.locator('#view .mark').count() !== 7) {
  console.error('Merkkejä ei piirretty kentälle'); process.exit(1);
}
// Pallo ja tötsä ovat pieniä ikoneita
const icons = await page.locator('#view .mark.pallo .ico, #view .mark.totsa .ico')
  .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
if (icons.length !== 2 || icons.some((w) => w < 12 || w > 24)) {
  console.error('Pallo ja tötsä eivät ole pieniä ikoneita: ' + JSON.stringify(icons)); process.exit(1);
}

// Piirtotyökalut: kynä ja kolme kuviota
const drawShape = async (label, from, to) => {
  await page.locator('#view .toolbtn[aria-label="Valitse piirtotyökalu"]').click();
  await page.waitForTimeout(250);
  await page.locator('#overlay .list-item', { hasText: label }).first().click();
  await page.waitForTimeout(250);
  const box = await surface.boundingBox();
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) {
    await page.mouse.move(
      box.x + box.width * (from[0] + ((to[0] - from[0]) * i) / 6),
      box.y + box.height * (from[1] + ((to[1] - from[1]) * i) / 6));
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  await page.waitForTimeout(250);
};
// Piirtovalikossa värivalinta ei saa osua työkalulistan päälle
{
  await page.locator('#view .toolbtn[aria-label="Valitse piirtotyökalu"]').click();
  await page.waitForTimeout(300);
  const gap = await page.evaluate(() => {
    const on = document.querySelector('#overlay .swatch.on') || document.querySelector('#overlay .swatch');
    const item = document.querySelector('#overlay .list-item');
    return Math.round(item.getBoundingClientRect().top - on.getBoundingClientRect().bottom);
  });
  if (gap < 4) {
    console.error('Värivalikko osuu työkaluvalikkoon: väli ' + gap + ' px'); process.exit(1);
  }
  await page.locator('#overlay .iconbtn').first().click();
  await page.waitForTimeout(250);
  console.log('piirtovalikko: värien ja työkalujen väli', gap, 'px');
}

await drawShape('Kynä', [0.1, 0.8], [0.4, 0.9]);
await drawShape('Neliö', [0.55, 0.75], [0.85, 0.92]);
await drawShape('Ympyrä', [0.1, 0.35], [0.25, 0.5]);
await drawShape('Kolmio', [0.7, 0.5], [0.9, 0.65]);

dd = await drill();
const shapes = dd.elements.filter((e) => e.kind === 'stroke').map((e) => e.shape);
if (shapes.join(',') !== 'kyna,nelio,ympyra,kolmio') {
  console.error('Piirrokset puuttuvat: ' + JSON.stringify(shapes)); process.exit(1);
}
const pen = dd.elements.find((e) => e.shape === 'kyna');
if (pen.points.length < 4) { console.error('Vapaa veto tallensi liian vähän pisteitä'); process.exit(1); }
if (await page.locator('#view .drill-surface .ink path, #view .drill-surface .ink rect, #view .drill-surface .ink ellipse, #view .drill-surface .ink polygon').count() < 8) {
  console.error('Piirroksia ei renderöity kentälle'); process.exit(1);
}
// Mustalla värillä kuvakkeissa on reunus, jotta ne erottuvat myös tummassa teemassa
const inkShadow = await page.locator('#view .toolbtn[aria-label="Valitse piirtotyökalu"] .gl')
  .evaluate((node) => getComputedStyle(node).textShadow);
if (!inkShadow || inkShadow === 'none') {
  console.error('Piirtokuvakkeelta puuttuu reunus: ' + inkShadow); process.exit(1);
}
await shot('12-lammittely');

// Merkin siirto raahaamalla
await page.locator('#view .toolbtn[aria-label="Siirrä merkkejä"]').click();
await page.waitForTimeout(150);
const before = (await drill()).elements.find((e) => e.kind === 'pallo');
const ballBox = await page.locator('#view .mark.pallo').boundingBox();
await page.mouse.move(ballBox.x + ballBox.width / 2, ballBox.y + ballBox.height / 2);
await page.mouse.down();
await page.mouse.move(ballBox.x + 60, ballBox.y + 40, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
const after = (await drill()).elements.find((e) => e.kind === 'pallo');
if (Math.abs(after.x - before.x) < 2) {
  console.error(`Merkin raahaus ei siirtänyt palloa: ${before.x} -> ${after.x}`); process.exit(1);
}

// Poistotyökalu vie yhden merkin
await page.locator('#view .toolbtn[aria-label="Poista merkkejä"]').click();
await page.waitForTimeout(150);
const coneBox = await page.locator('#view .mark.totsa').boundingBox();
await page.mouse.click(coneBox.x + coneBox.width / 2, coneBox.y + coneBox.height / 2);
await page.waitForTimeout(300);
if ((await drill()).elements.some((e) => e.kind === 'totsa')) {
  console.error('Poistotyökalu ei poistanut tötsää'); process.exit(1);
}

// Kumoa palauttaa tilanteen ennen viimeisintä lisäystä
const countBefore = (await drill()).elements.length;
await page.locator('#view .btn', { hasText: 'Kumoa' }).click();
await page.waitForTimeout(300);
if ((await drill()).elements.length !== countBefore - 1) {
  console.error('Kumoa ei poistanut viimeisintä'); process.exit(1);
}
console.log(`lämmittely: ${countBefore} merkintää, alue puolikas, kaikki työkalut toimivat`);

// Kaksoisnapautus ei zoomaa – ei kentällä eikä työkalunapeissa
{
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await page.evaluate(() => {
    window.__drillTaps = [];
    // Kuuntelija kuplimisvaiheessa, jotta näkymän oma esto ehtii ensin.
    document.querySelector('#view').addEventListener('touchend',
      (e) => window.__drillTaps.push(e.defaultPrevented));
  });
  const box = await surface.boundingBox();
  const tx = box.x + box.width * 0.5;
  const ty = box.y + box.height * 0.5;
  await touch('touchStart', tx, ty); await touch('touchEnd', tx, ty);
  await page.waitForTimeout(120);
  await touch('touchStart', tx, ty); await touch('touchEnd', tx, ty);
  await page.waitForTimeout(200);
  const taps = await page.evaluate(() => window.__drillTaps);
  if (taps.length < 2 || taps[1] !== true) {
    console.error('Kaksoisnapautusta ei estetty lämmittelynäkymässä: ' + JSON.stringify(taps));
    process.exit(1);
  }
  console.log('kaksoisnapautus estetty lämmittelynäkymässä');
  await cdp.detach();
}

// Harjoitus näkyy listassa ja säilyy uudelleenlatauksen yli
await page.evaluate(() => { location.hash = '#/lammittely'; });
await page.waitForTimeout(300);
if (!(await page.locator('#view .card', { hasText: 'Lämmittely – syöttöruudut' }).count())) {
  console.error('Harjoitus puuttuu luettelosta'); process.exit(1);
}
await shot('13-lammittely-lista');

// --- Tilastot / kokoonpanot / asetukset ---
await tap('#tabbar a[href="#/tilastot"]');
await page.waitForTimeout(300);
const statHeaders = await page.locator('#view table.stats th').allTextContents();
if (!statHeaders.includes('Min')) {
  console.error('Peliaikasarake puuttuu tilastoista: ' + statHeaders.join(', '));
  process.exit(1);
}
const statsText = await page.locator('#view').textContent();
if (!statsText.includes('Valmentajan arvosana') || !statsText.includes('8,5')) {
  console.error('Arvosanan keskiarvo puuttuu tilastoista'); process.exit(1);
}
// Seurannassa kirjattu maali ja syöttö näkyvät pelaajan riveillä
const scored = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
  const goal = (st.matches[0].timing?.events || [])
    .find((e) => e.type === 'goal' && e.team !== 'them' && e.playerId);
  const name = (id) => st.players.find((p) => p.id === id)?.name || '';
  return goal ? { scorer: name(goal.playerId), assist: name(goal.assistId) } : null;
});
if (!scored || !scored.scorer || !scored.assist) {
  console.error('Testidatassa ei ole maalia syöttäjineen: ' + JSON.stringify(scored)); process.exit(1);
}
const statRow = async (name) => {
  const cells = await page.locator('#view table.stats tbody tr', { hasText: name }).first()
    .locator('td').allTextContents();
  return { goals: Number(cells[cells.length - 2]), assists: Number(cells[cells.length - 1]) };
};
const scorerRow = await statRow(scored.scorer);
const assistRow = await statRow(scored.assist);
if (scorerRow.goals < 1) {
  console.error(`Maalintekijän (${scored.scorer}) maalit eivät näy tilastoissa: ` + JSON.stringify(scorerRow));
  process.exit(1);
}
if (assistRow.assists < 1) {
  console.error(`Syöttäjän (${scored.assist}) syötöt eivät näy tilastoissa: ` + JSON.stringify(assistRow));
  process.exit(1);
}
console.log(`tilastot: ${scored.scorer} ${scorerRow.goals} maalia, ${scored.assist} ${assistRow.assists} syöttöä`);
await shot('07-tilastot');
await tap('#tabbar a[href="#/kokoonpanot"]');
await shot('08-kokoonpanot');
await page.evaluate(() => { location.hash = '#/asetukset'; });
await page.waitForTimeout(300);
await shot('09-asetukset');

// --- Varmuuskopion vienti ja tuonti ---
await tapText('Vie tiedot');
await page.waitForTimeout(200);
const backup = await page.locator('.sheet textarea').inputValue();
await page.locator('#overlay .iconbtn').first().click();
await tapText('Tyhjennä kaikki tiedot');
await page.waitForTimeout(200);
await page.locator('.sheet .btn.danger').click();
await page.waitForTimeout(300);
const afterReset = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).players.length);
await tapText('Tuo tiedot');
await page.waitForTimeout(200);
await page.locator('.sheet textarea').fill(backup);
await page.locator('.sheet .btn', { hasText: 'Tuo liitetty teksti' }).click();
await page.waitForTimeout(300);
const afterImport = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).players.length);
console.log('varmuuskopio: tyhjennyksen jälkeen', afterReset, 'pelaajaa, tuonnin jälkeen', afterImport);
if (afterReset !== 0 || afterImport !== players.length) { console.error('Varmuuskopion vienti/tuonti ei toimi'); process.exit(1); }

// --- Kahden joukkueen ottelut erottuvat ja suodattuvat ---
await tap('#tabbar a[href="#/ottelut"]');
await tap('#topbar .iconbtn[aria-label="Lisää tapahtuma"]');
await page.locator('.sheet input[type=text]').first().fill('Tampere United');
await page.locator('.sheet input[type=date]').first().fill(new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10));
await page.locator('.sheet input[type=text]').nth(1).fill('Ilves Keltainen');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(300);
// Toinen tuleva ottelu, jotta etusivulle syntyy myös "Tulossa myöhemmin" -lista.
await tap('#tabbar a[href="#/ottelut"]');
await tap('#topbar .iconbtn[aria-label="Lisää tapahtuma"]');
await page.locator('.sheet input[type=text]').first().fill('Ilves Alfa');
await page.locator('.sheet input[type=date]').first().fill(new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10));
await page.locator('.sheet input[type=text]').nth(1).fill('Ilves Beta');
await page.locator('.sheet .btn.primary').click();
await page.waitForTimeout(300);
await tap('#tabbar a[href="#/ottelut"]');
await page.locator('#view .segmented button', { hasText: 'Tulevat' }).click();
await page.waitForTimeout(250);
const teamChips = await page.locator('#topbar .teambar .chip').allTextContents();
if (!teamChips.includes('Ilves Beta') || !teamChips.includes('Ilves Keltainen')) {
  console.error('Joukkuesuodatin puuttuu: ' + JSON.stringify(teamChips)); process.exit(1);
}
await page.locator('#topbar .teambar .chip', { hasText: 'Ilves Keltainen' }).click();
await page.waitForTimeout(250);
const shownTeams = await page.locator('#view .cards .badge.team').allTextContents();
if (!shownTeams.length || shownTeams.some((t) => t !== 'Ilves Keltainen')) {
  console.error('Joukkuesuodatus ei rajaa otteluita: ' + JSON.stringify(shownTeams)); process.exit(1);
}
await shot('10-joukkuesuodatin');
await page.locator('#topbar .teambar .chip', { hasText: 'Kaikki' }).click();
await page.waitForTimeout(250);
console.log('joukkuesuodatin:', teamChips.join(' | '));
await page.locator('#view .card', { hasText: 'Tampere United' }).click();
await page.waitForTimeout(300);
await page.locator('#view .segmented button', { hasText: 'Tiedot' }).click();
await page.waitForTimeout(200);
const infoTeam = await page.locator('#view .card.row.between', { hasText: 'Oma joukkue' }).textContent();
if (!infoTeam.includes('Ilves Keltainen')) { console.error('Oma joukkue puuttuu ottelun tiedoista'); process.exit(1); }

// Kokoonpanoa täydennettäessä ei ole erillistä poissaolijoiden listaa.
await page.locator('#view .segmented button', { hasText: 'Kokoonpano' }).first().click();
await page.waitForTimeout(250);
const lineupSections = await page.locator('#view .section-title').allTextContents();
if (lineupSections.some((t) => t.startsWith('Poissa'))) {
  console.error('Kokoonpanossa on yhä poissa-lista: ' + JSON.stringify(lineupSections)); process.exit(1);
}
console.log('kokoonpanon osiot:', lineupSections.join(' | '));

// --- Ottelulista (pelatut) ---
await tap('#tabbar a[href="#/ottelut"]');
await page.locator('#view .segmented button', { hasText: 'Pelatut' }).click();
await page.waitForTimeout(200);
await shot('10-ottelut-pelatut');

// --- Ottelupäivä-etusivu ---
await tap('#tabbar a[href="#/ottelupaiva"]');
await page.waitForTimeout(300);
await shot('11-ottelupaiva');
const heroText = await page.locator('#view .hero').first().textContent();
if (!heroText.includes('Tampere United') || !heroText.includes('Ilves Keltainen')) {
  console.error('Etusivun ottelukortista puuttuu ottelu tai joukkue: ' + heroText.slice(0, 120));
  process.exit(1);
}
// Tulossa myöhemmin -kortti kertoo kumman joukkueen ottelu on.
const laterTeams = await page.locator('#view .card.row .badge.team').allTextContents();
if (!laterTeams.includes('Ilves Beta')) {
  console.error('Tulossa myöhemmin -kortista puuttuu joukkue: ' + JSON.stringify(laterTeams));
  process.exit(1);
}
console.log('tulossa myöhemmin:', laterTeams.join(' | '));

// Ylimääräinen ottelu pois, jotta loput tarkistukset katsovat alkuperäistä dataa.
await tap('#tabbar a[href="#/ottelut"]');
await page.locator('#view .segmented button', { hasText: 'Tulevat' }).click();
await page.waitForTimeout(250);
for (const opponent of ['Tampere United', 'Ilves Alfa']) {
  await page.locator('#view .card', { hasText: opponent }).click();
  await page.waitForTimeout(300);
  await page.locator('#view .segmented button', { hasText: 'Tiedot' }).click();
  await page.waitForTimeout(200);
  await page.locator('#view .btn.danger', { hasText: 'Poista tapahtuma' }).click();
  await page.waitForTimeout(200);
  await page.locator('#overlay .btn.danger').click();
  await page.waitForTimeout(300);
}
await tap('#tabbar a[href="#/ottelupaiva"]');
await page.waitForTimeout(250);

// --- Uudelleenlataus: pysyykö data? ---
await page.reload();
await page.waitForTimeout(500);
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')));
console.log('videolinkki tallessa:', persisted.matches[0].videoUrl === VEO);
console.log('pelaajia:', persisted.players.length, '| otteluita:', persisted.matches.length,
  '| pohjia:', persisted.lineups.length, '| tulos:', JSON.stringify(persisted.matches[0].result?.gf) + '-' + persisted.matches[0].result?.ga,
  '| kentällä:', persisted.matches[0].lineup.slots.filter(Boolean).length);

// --- Tablettiasettelu ---
for (const [label, size] of [['tabletti pysty', { width: 800, height: 1280 }],
                             ['tabletti vaaka', { width: 1280, height: 800 }]]) {
  const ctx = await browser.newContext({ viewport: size, locale: 'fi-FI', hasTouch: true });
  const tp = await ctx.newPage();
  tp.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  await tp.goto('http://localhost:8777/index.html');
  await tp.evaluate((seed) => localStorage.setItem('pelikirja.v1', JSON.stringify(seed)), {
    version: 1, team: { name: 'Tabletti', season: '2026', theme: 'light' }, matches: [],
    players: Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, name: 'Pelaaja ' + i, number: i + 1, roles: ['KK'], active: true })),
    lineups: [{ id: 'l1', name: 'Asetelma', lineup: {
      formation: '4-3-3', slots: Array(11).fill(null), bench: [], positions: {}, drawings: [] } }],
  });
  await tp.reload();
  await tp.waitForTimeout(400);

  // Sovellus käyttää käytettävissä olevan leveyden, ei jää kapeaksi palkiksi
  const appWidth = await tp.evaluate(() => document.getElementById('app').getBoundingClientRect().width);
  if (appWidth < Math.min(size.width, 780)) {
    console.error(`${label}: kehys jäi kapeaksi (${Math.round(appWidth)} px / ${size.width} px)`);
    process.exit(1);
  }

  // Pelaajakortit useassa sarakkeessa
  await tp.evaluate(() => { location.hash = '#/pelaajat'; });
  await tp.waitForTimeout(300);
  const columns = await tp.evaluate(() => {
    const cards = [...document.querySelectorAll('#view .cards > *')].slice(0, 4);
    return new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size;
  });
  if (columns < 2) { console.error(`${label}: pelaajalista jäi yhteen sarakkeeseen`); process.exit(1); }

  // Kenttäkuva mahtuu ruudulle ilman vieritystä
  await tp.evaluate(() => { location.hash = '#/kokoonpano/l1'; });
  await tp.waitForTimeout(400);
  const pitch = await tp.evaluate(() => {
    const r = document.querySelector('.pitch').getBoundingClientRect();
    return { h: Math.round(r.height), bottom: Math.round(r.bottom), vh: window.innerHeight };
  });
  if (pitch.h < 200 || pitch.bottom > pitch.vh + 8) {
    console.error(`${label}: kenttä ei mahdu ruudulle (${JSON.stringify(pitch)})`);
    process.exit(1);
  }

  // Vaaka-asennossa navigaatio on sivupalkkina kentän vasemmalla puolella
  if (size.width >= 1000) {
    const rail = await tp.evaluate(() => {
      const nav = document.getElementById('tabbar').getBoundingClientRect();
      const view = document.getElementById('view').getBoundingClientRect();
      return { navRight: Math.round(nav.right), viewLeft: Math.round(view.left), navHeight: Math.round(nav.height) };
    });
    if (rail.navRight > rail.viewLeft + 1 || rail.navHeight < 300) {
      console.error(`${label}: sivunavigaatio puuttuu (${JSON.stringify(rail)})`);
      process.exit(1);
    }
  }
  console.log(`${label}: kehys ${Math.round(appWidth)} px, ${columns} saraketta, kenttä ${pitch.h} px`);
  await ctx.close();
}

// --- Sormella piirtäminen kosketusnäytöllä ---
{
  const touchCtx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  const tp = await touchCtx.newPage();
  tp.on('pageerror', (e) => errors.push('touch pageerror: ' + e.message));
  await tp.goto('http://localhost:8777/index.html');
  await tp.evaluate(() => localStorage.setItem('pelikirja.v1', JSON.stringify({
    version: 1, team: { name: 'Kosketus', season: '2026', theme: 'light' }, players: [], matches: [],
    lineups: [{ id: 'tl', name: 'Taktiikka', lineup: {
      formation: '4-3-3', slots: Array(11).fill(null), bench: [], positions: {}, drawings: [] } }],
  })));
  // Hash-navigointi ei lataa sivua uudelleen, joten tila luetaan reloadilla.
  await tp.reload();
  await tp.waitForTimeout(400);
  await tp.evaluate(() => { location.hash = '#/kokoonpano/tl'; });
  await tp.waitForTimeout(400);
  await tp.locator('#view .segmented button', { hasText: 'Taktiikka' }).click();
  await tp.waitForTimeout(300);

  const start = await freeStartOn(tp, 2);
  const cdp = await touchCtx.newCDPSession(tp);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 8, radiusY: 8, force: 1 }],
  });
  const x0 = start.x;
  const y0 = start.y;
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= 8; i++) await touch('touchMove', x0 + i * 6, y0 - i * 9);
  await touch('touchEnd', x0 + 48, y0 - 72);
  await tp.waitForTimeout(300);

  // Kaksoisnapautus: toisen napautuksen oletustoiminto (zoomaus) estetään
  await tp.evaluate(() => {
    window.__tapDefaults = [];
    document.querySelector('#view .pitch')
      .addEventListener('touchend', (e) => window.__tapDefaults.push(e.defaultPrevented));
  });
  const tapAt = async (x, y) => {
    await touch('touchStart', x, y);
    await touch('touchEnd', x, y);
  };
  await tapAt(start.x, start.y);
  await tp.waitForTimeout(120);
  await tapAt(start.x, start.y);
  await tp.waitForTimeout(200);
  const defaults = await tp.evaluate(() => window.__tapDefaults);
  if (defaults.length < 2 || defaults[0] !== false || defaults[1] !== true) {
    console.error('Kaksoisnapautusta ei estetty piirtoalustalla: ' + JSON.stringify(defaults));
    process.exit(1);
  }
  console.log('kaksoisnapautus estetty piirtoalustalla (1. napautus sallittu, 2. estetty)');

  const touchStrokes = await tp.evaluate(() =>
    JSON.parse(localStorage.getItem('pelikirja.v1')).lineups[0].lineup.drawings);
  if (touchStrokes.length !== 1 || touchStrokes[0].points.length < 3) {
    console.error('Sormella piirtäminen ei tallentunut: ' + JSON.stringify(touchStrokes));
    process.exit(1);
  }
  // Painike reagoi jo sormen osuessa ja näyttää painallustilan
  const undo = tp.locator('#view .btn', { hasText: 'Kumoa' });
  await undo.scrollIntoViewIfNeeded();
  await tp.waitForTimeout(200);
  const undoBox = await undo.boundingBox();
  const ux = undoBox.x + undoBox.width / 2;
  const uy = undoBox.y + undoBox.height / 2;
  await touch('touchStart', ux, uy);
  await tp.waitForTimeout(80);
  const pressedClass = await undo.evaluate((el) => el.className);
  await touch('touchEnd', ux, uy);
  await tp.waitForTimeout(300);
  const afterUndo = await tp.evaluate(() =>
    JSON.parse(localStorage.getItem('pelikirja.v1')).lineups[0].lineup.drawings.length);
  if (!pressedClass.includes('pressing')) {
    console.error('Painikkeen painallustila ei näkynyt: ' + pressedClass);
    process.exit(1);
  }
  if (afterUndo !== 0) {
    console.error('Kumoa ei reagoinut yhteen kosketukseen: vetoja ' + afterUndo);
    process.exit(1);
  }
  console.log('kosketus: painallustila näkyy heti ja toiminto tapahtuu sormen noustessa');

  const scrolled = await tp.evaluate(() => document.getElementById('view').scrollTop);
  if (scrolled !== 0) { console.error('Piirtäminen vieritti näkymää'); process.exit(1); }
  console.log('sormipiirto: ' + touchStrokes[0].points.length + ' pistettä, näkymä ei vierinyt');
  await touchCtx.close();
}

// --- Tulos koti–vieras-järjestyksessä ja peliaikamerkki ---
{
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const sp = await ctx3.newPage();
  sp.on('pageerror', (e) => errors.push('tulokset: ' + e.message));
  await sp.goto('http://localhost:8777/index.html');
  await sp.evaluate(() => {
    const players = Array.from({ length: 11 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + i, number: i + 1, roles: ['KK'], active: true }));
    const slots = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
    let n = 0;
    const ev = slots.map((id) => ({ id: 'e' + n++, at: 0, type: 'in', playerId: id }));
    // Vaihdot: p7 ulos 10 min, p8 sisään; p8 ulos 20 min, p9 sisään;
    // p0 ulos 25 min, p10 sisään -> p10 on kentällä ja vähiten pelannut (5 min).
    ev.push({ id: 'e' + n++, at: 600, type: 'out', playerId: 'p7' },
            { id: 'e' + n++, at: 600, type: 'in', playerId: 'p8' },
            { id: 'e' + n++, at: 1200, type: 'out', playerId: 'p8' },
            { id: 'e' + n++, at: 1200, type: 'in', playerId: 'p9' },
            { id: 'e' + n++, at: 1500, type: 'out', playerId: 'p0' },
            { id: 'e' + n++, at: 1500, type: 'in', playerId: 'p10' });
    const lineup = () => ({ formation: '8-2-3-2', slots: [...slots], bench: ['p8', 'p9', 'p10'],
      positions: {}, drawings: [], staff: [] });
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2026' }, players, staff: [], lineups: [],
      matches: [
        { id: 'koti', date: '2026-05-01', time: '12:00', opponent: 'FC Koti', home: true, venue: '',
          type: 'ottelu', videoUrl: '', notes: '', lineup: lineup(), timing: null,
          result: { gf: 3, ga: 1, events: [], rating: null, ratingMax: 10, notes: '' } },
        { id: 'vieras', date: '2026-05-08', time: '12:00', opponent: 'FC Vieras', home: false, venue: '',
          type: 'ottelu', videoUrl: '', notes: '', lineup: lineup(),
          timing: { status: 'paused', startedAt: null, elapsed: 1800, periods: 2, periodMinutes: 30, events: ev },
          result: { gf: 4, ga: 3, events: [], rating: null, ratingMax: 10, notes: '' } },
      ],
    }));
  });
  await sp.reload();
  await sp.waitForTimeout(400);
  await sp.evaluate(() => { location.hash = '#/ottelut'; });
  await sp.waitForTimeout(300);
  await sp.locator('#view .segmented button', { hasText: 'Pelatut' }).click();
  await sp.waitForTimeout(300);
  const scores = await sp.locator('#view .cards .card').evaluateAll((els) => els.map((el) => ({
    opponent: el.querySelector('.bold')?.textContent || '',
    score: el.querySelector('.badge.win, .badge.draw, .badge.loss')?.textContent.trim() || '',
  })));
  const koti = scores.find((x) => x.opponent.includes('FC Koti'));
  const vieras = scores.find((x) => x.opponent.includes('FC Vieras'));
  // Koti 3–1 voitto, vieras 3–4 voitto (koti–vieras-järjestys kuten sarjaohjelmassa).
  if (!koti?.score.startsWith('3–1') || !vieras?.score.startsWith('3–4')) {
    console.error('Tulos ei ole koti–vieras-järjestyksessä: ' + JSON.stringify(scores));
    process.exit(1);
  }
  if (!vieras.score.includes('V')) {
    console.error('Vierasvoitto ei näy voittona: ' + vieras.score); process.exit(1);
  }
  console.log('tulokset koti–vieras-järjestyksessä:', koti.score, '|', vieras.score);

  // Seuranta: "vähiten peliaikaa" osuu koko ryhmän vähiten pelanneeseen
  await sp.locator('#view .cards .card', { hasText: 'FC Vieras' }).click();
  await sp.waitForTimeout(400);
  await sp.locator('#view .segmented button', { hasText: 'Seuranta' }).click();
  await sp.waitForTimeout(500);
  const squadRows = await sp.locator('#view .card.row').evaluateAll((els) => els.map((el) => ({
    name: el.querySelector('.bold.ellip')?.textContent || '',
    minutes: Number(([...el.querySelectorAll('.tnum')].pop()?.textContent || '').replace(/\D+/g, '')),
    badge: el.querySelector('.badge')?.textContent || '',
  })).filter((r) => r.name));
  const marked = squadRows.filter((r) => r.badge.includes('vähiten'));
  const lowest = Math.min(...squadRows.map((r) => r.minutes));
  if (marked.length !== 1 || marked[0].minutes !== lowest) {
    console.error('Vähiten peliaikaa -merkki on väärällä pelaajalla: '
      + JSON.stringify({ marked, lowest, squadRows }));
    process.exit(1);
  }
  console.log(`vähiten peliaikaa: ${marked[0].name} (${marked[0].minutes} min, ryhmän pienin ${lowest})`);
  await ctx3.close();
}

// --- Vaihtosuunnittelija ehdottaa ja tekee vaihdon ---
{
  const ctx7 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const vp = await ctx7.newPage();
  vp.on('pageerror', (e) => errors.push('vaihtosuunnitelma: ' + e.message));
  await vp.goto('http://localhost:8777/index.html');
  await vp.evaluate(() => {
    const names = ['Veikko Vahti', 'Aapo Aalto', 'Bertta Broman', 'Cecilia Castrén', 'Daniel Dahl',
      'Eemil Eskola', 'Fanni Forsman', 'Gabriel Grönroos', 'Hilla Haapala', 'Into Ikonen', 'Jalo Järvinen'];
    const players = names.map((name, i) => ({
      id: 'p' + i, name, number: i + 1, roles: i === 0 ? ['MV'] : ['KK'], active: true }));
    const starters = players.slice(0, 8).map((p) => p.id);
    // Ottelu on käynnissä: 15 min pelattu, avauskokoonpano kentällä koko ajan.
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2027' }, players, staff: [], lineups: [], drills: [], tournaments: [],
      matches: [{ id: 'm1', date: '2027-05-01', time: '12:00', opponent: 'FC Vaihto', home: true,
        type: 'ottelu', venue: '', videoUrl: '', notes: '',
        lineup: { formation: '8-2-3-2', slots: starters, bench: players.slice(8).map((p) => p.id),
          positions: {}, drawings: [], staff: [] },
        timing: { status: 'paused', startedAt: null, elapsed: 900, periods: 2, periodMinutes: 25,
          periodStarts: [0], events: starters.map((id, i) => ({ id: 'in' + i, at: 0, type: 'in', playerId: id })) } }],
    }));
  });
  await vp.reload();
  await vp.waitForTimeout(500);
  await vp.evaluate(() => { location.hash = '#/ottelu/m1'; });
  await vp.waitForTimeout(450);
  await vp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await vp.waitForTimeout(500);

  const planText = () => vp.locator('#view .card.plan').textContent().then((t2) => t2.replace(/\s+/g, ' '));
  const suggestion = () => vp.locator('#view .card.plan .card, #view .card.plan .row').evaluateAll((els) => els
    .filter((el) => el.querySelector('.tag'))
    .map((el) => ({ name: el.querySelector('.bold')?.textContent || '', tag: el.querySelector('.tag')?.textContent || '' })));

  // 1. Tavoite lasketaan kiertävien kesken: 50 min x 7 paikkaa / 10 pelaajaa = 35 min
  const first = await planText();
  if (!first.includes('Tavoite 35 min / pelaaja')) {
    console.error('Vaihtosuunnitelman tavoite väärin: ' + first); process.exit(1);
  }
  // 2. Ehdotus: kentältä pois kentällä ollut, sisään penkiltä
  let pair = await suggestion();
  if (pair.length !== 2 || pair[0].tag !== 'Ulos' || pair[1].tag !== 'Sisään') {
    console.error('Vaihtoehdotus puuttuu: ' + JSON.stringify(pair)); process.exit(1);
  }
  if (!['Hilla Haapala', 'Into Ikonen', 'Jalo Järvinen'].includes(pair[1].name)) {
    console.error('Sisään ehdotettu ei ole vaihtopenkiltä: ' + pair[1].name); process.exit(1);
  }
  // 3. Maalivahtia ei ehdoteta pois, kun hän ei kierrä
  if (pair[0].name === 'Veikko Vahti') {
    console.error('Maalivahti ehdotettiin vaihdettavaksi'); process.exit(1);
  }
  // 4. Ohita vaihtaa ehdotuksen toiseen
  const skipped = pair.map((x) => x.name).join('>');
  await vp.locator('#view .card.plan .btn.ghost', { hasText: 'Ohita' }).click();
  await vp.waitForTimeout(300);
  pair = await suggestion();
  if (pair.map((x) => x.name).join('>') === skipped) {
    console.error('Ohita ei vaihtanut ehdotusta: ' + skipped); process.exit(1);
  }
  // 5. Tee vaihto kirjaa vaihdon oikeasti
  const [outName, inName] = pair.map((x) => x.name);
  await vp.locator('#view .card.plan .btn.primary', { hasText: 'Tee vaihto' }).click();
  await vp.waitForTimeout(500);
  const events = await vp.locator('#view .card.row').allTextContents();
  const subLine = events.find((t2) => t2.includes(inName) && t2.includes(outName));
  if (!subLine) {
    console.error('Vaihtoa ei kirjattu tapahtumiin: ' + JSON.stringify(events.slice(-4))); process.exit(1);
  }
  const state = await vp.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing.events);
  if (!state.some((e) => e.type === 'out' && e.at > 0) || !state.some((e) => e.type === 'in' && e.at > 0)) {
    console.error('Vaihtotapahtumat puuttuvat tallennetusta datasta'); process.exit(1);
  }
  // 6. Tavoitteen voi vaihtaa vähimmäisminuutteihin ja maalivahdin kiertoon
  await vp.locator('#view .card.plan .btn.ghost', { hasText: 'Tavoite' }).click();
  await vp.waitForTimeout(350);
  await vp.locator('#overlay .segmented button', { hasText: 'Vähintään' }).click();
  await vp.locator('#overlay input[type=number]').fill('30');
  await vp.locator('#overlay .chip', { hasText: 'Maalivahti kiertää' }).click();
  await vp.locator('#overlay .btn.primary', { hasText: 'Tallenna' }).click();
  await vp.waitForTimeout(600);
  const second = await planText();
  if (!second.includes('Tavoite vähintään 30 min / pelaaja')) {
    console.error('Tavoitetta ei tallennettu: ' + second); process.exit(1);
  }
  const rotating = await vp.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing.plan);
  if (!rotating || rotating.mode !== 'min' || rotating.minMinutes !== 30 || rotating.gkRotates !== true) {
    console.error('Tavoiteasetukset eivät tallentuneet: ' + JSON.stringify(rotating)); process.exit(1);
  }
  // Kuvakaappaus otetaan tältä sivulta: shot() on sidottu pääsivuun.
  await vp.screenshot({ path: `${SHOT}/19-vaihtosuunnitelma.png` });
  // 7. Päättyneessä ottelussa näkyy peliajan jakautuminen
  await vp.locator('#view .btn.ghost', { hasText: 'Päätä ottelu' }).click();
  await vp.waitForTimeout(300);
  await vp.locator('#overlay .btn', { hasText: 'Päätä' }).last().click();
  await vp.waitForTimeout(600);
  const ended = await planText();
  if (!ended.includes('Peliajan jakautuminen') || !ended.includes('Ero')) {
    console.error('Päättyneen ottelun yhteenveto puuttuu: ' + ended); process.exit(1);
  }
  console.log('vaihtosuunnitelma: ehdotus, ohitus, vaihto, tavoite ja yhteenveto toimivat');
  await ctx7.close();
}

// --- Vaihtomuistutus laukeaa vaihtovälin täytyttyä ---
{
  const ctx8 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const mp = await ctx8.newPage();
  mp.on('pageerror', (e) => errors.push('vaihtomuistutus: ' + e.message));
  await mp.goto('http://localhost:8777/index.html');
  const seedRunning = (minutes) => {
    const names = ['Veikko Vahti', 'Aapo Aalto', 'Bertta Broman', 'Cecilia Castrén', 'Daniel Dahl',
      'Eemil Eskola', 'Fanni Forsman', 'Gabriel Grönroos', 'Hilla Haapala', 'Into Ikonen'];
    const players = names.map((name, i) => ({
      id: 'p' + i, name, number: i + 1, roles: i === 0 ? ['MV'] : ['KK'], active: true }));
    const starters = players.slice(0, 8).map((p) => p.id);
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2027' }, players, staff: [], lineups: [], drills: [], tournaments: [],
      matches: [{ id: 'm1', date: '2027-05-01', time: '12:00', opponent: 'FC Muistutus', home: true,
        type: 'ottelu', venue: '', videoUrl: '', notes: '',
        lineup: { formation: '8-2-3-2', slots: starters, bench: players.slice(8).map((p) => p.id),
          positions: {}, drawings: [], staff: [] },
        // Kello käy annetun ajan verran.
        timing: { status: 'running', startedAt: Date.now() - minutes * 60 * 1000, elapsed: 0,
          periods: 2, periodMinutes: 25, periodStarts: [0], plan: null,
          events: starters.map((id, i) => ({ id: 'in' + i, at: 0, type: 'in', playerId: id })) } }],
    }));
  };
  await mp.evaluate(seedRunning, 4);
  await mp.reload();
  await mp.waitForTimeout(500);
  await mp.evaluate(() => { location.hash = '#/ottelu/m1'; });
  await mp.waitForTimeout(450);
  await mp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await mp.waitForTimeout(500);

  // Muistutus 5 minuutin välein
  await mp.locator('#view .card.plan .btn.ghost', { hasText: 'Tavoite' }).click();
  await mp.waitForTimeout(350);
  await mp.locator('#overlay .chip', { hasText: '5 min' }).click();
  await mp.locator('#overlay .btn.primary', { hasText: 'Tallenna' }).click();
  await mp.waitForTimeout(600);
  const saved = await mp.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing.plan);
  if (saved?.remindMinutes !== 5) {
    console.error('Muistutusväli ei tallentunut: ' + JSON.stringify(saved)); process.exit(1);
  }
  const waiting = await mp.locator('#view .card.plan').textContent();
  if (!waiting.includes('Muistutus 05:00')) {
    console.error('Muistutuksen aika ei näy kortissa: ' + waiting.replace(/\s+/g, ' ')); process.exit(1);
  }
  if ((await mp.locator('#view .card.plan').getAttribute('class')).includes('due')) {
    console.error('Kortti korostui ennen muistutusaikaa'); process.exit(1);
  }

  // Kello yli vaihtovälin: muistutus laukeaa
  await mp.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
    st.matches[0].timing.startedAt = Date.now() - 5 * 60 * 1000 - 3000;
    localStorage.setItem('pelikirja.v1', JSON.stringify(st));
  });
  await mp.reload();
  await mp.waitForTimeout(500);
  await mp.evaluate(() => { location.hash = '#/ottelu/m1'; });
  await mp.waitForTimeout(450);
  await mp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await mp.waitForTimeout(900);
  const due = await mp.locator('#view .card.plan');
  if (!(await due.getAttribute('class')).includes('due')) {
    console.error('Kortti ei korostunut muistutusaikana'); process.exit(1);
  }
  const dueText = (await due.textContent()).replace(/\s+/g, ' ');
  if (!dueText.includes('Vaihtovuoro') || !dueText.includes('vaihto on nyt ajankohtainen')) {
    console.error('Muistutusta ei näy kortissa: ' + dueText); process.exit(1);
  }
  const toastText = await mp.locator('#toast').textContent();
  if (!toastText.includes('Vaihtovuoro')) {
    console.error('Muistutus ei näkynyt toastina: ' + toastText); process.exit(1);
  }
  await mp.screenshot({ path: `${SHOT}/20-vaihtomuistutus.png` });

  // Vaihdon jälkeen muistutus siirtyy seuraavaan väliin eikä toistu heti
  await mp.locator('#view .card.plan .btn.primary', { hasText: 'Tee vaihto' }).click();
  await mp.waitForTimeout(800);
  const after = (await mp.locator('#view .card.plan').textContent()).replace(/\s+/g, ' ');
  if (after.includes('vaihto on nyt ajankohtainen') || !after.includes('Muistutus 10:0')) {
    console.error('Muistutus ei siirtynyt vaihdon jälkeen: ' + after); process.exit(1);
  }
  // Muistutus toimii myös muilla välilehdillä: taustatarkkailu seuraa kelloa,
  // vaikka seurantanäkymä ei olisi auki.
  await mp.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
    // Vaihto tehtiin 5. minuutilla, joten 11 min kohdalla väli on taas täynnä.
    st.matches[0].timing.startedAt = Date.now() - 11 * 60 * 1000;
    localStorage.setItem('pelikirja.v1', JSON.stringify(st));
  });
  await mp.reload();
  await mp.waitForTimeout(400);
  await mp.evaluate(() => { location.hash = '#/ottelupaiva'; });
  await mp.waitForTimeout(400);
  if (await mp.locator('#view .card.plan').count()) {
    console.error('Seurantanäkymä oli auki – taustatarkkailua ei testattu'); process.exit(1);
  }
  await mp.waitForFunction(() => (document.getElementById('toast')?.textContent || '').includes('Vaihtovuoro'),
    null, { timeout: 15000 }).catch(() => {});
  const bgToast = await mp.locator('#toast').textContent();
  if (!bgToast.includes('Vaihtovuoro')) {
    console.error('Muistutus ei tullut muulla välilehdellä: ' + bgToast); process.exit(1);
  }
  console.log('vaihtomuistutus: asetus, laukeaminen, nollaus ja taustatarkkailu toimivat');
  await ctx8.close();
}

// --- Unohtunut kello katkaisee ajanlaskun ---
{
  const ctx9 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const kp = await ctx9.newPage();
  kp.on('pageerror', (e) => errors.push('unohtunut kello: ' + e.message));
  await kp.goto('http://localhost:8777/index.html');
  const seedForgotten = (hoursAgo) => {
    const players = Array.from({ length: 10 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + (i + 1), number: i + 1, roles: i === 0 ? ['MV'] : ['KK'], active: true }));
    const starters = players.slice(0, 8).map((p) => p.id);
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2027' }, players, staff: [], lineups: [], drills: [], tournaments: [],
      matches: [{ id: 'm1', date: '2027-05-01', time: '12:00', opponent: 'FC Unohtui', home: true,
        type: 'ottelu', venue: '', videoUrl: '', notes: '',
        lineup: { formation: '8-2-3-2', slots: starters, bench: players.slice(8).map((p) => p.id),
          positions: {}, drawings: [], staff: [] },
        // Kello jäi päälle tunneiksi: 2 x 25 min ottelu.
        timing: { status: 'running', startedAt: Date.now() - hoursAgo * 3600 * 1000, elapsed: 0,
          periods: 2, periodMinutes: 25, periodStarts: [0], plan: null,
          events: starters.map((id, i) => ({ id: 'in' + i, at: 0, type: 'in', playerId: id })) } }],
    }));
  };
  await kp.evaluate(seedForgotten, 3);
  await kp.reload();
  await kp.waitForTimeout(500);
  await kp.evaluate(() => { location.hash = '#/ottelu/m1'; });
  await kp.waitForTimeout(450);
  await kp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await kp.waitForTimeout(600);

  // Kello pysähtyy jakson loppuun ja kymmeneen minuuttiin lisäaikaa
  const clock = await kp.locator('#view .clock').textContent();
  const extra = await kp.locator('#view .extratime').textContent();
  if (clock.trim() !== '25:00' || extra.trim() !== '+10:00') {
    console.error('Unohtunutta kelloa ei rajattu: ' + clock + ' ' + extra); process.exit(1);
  }
  const warn = await kp.locator('#view .badge.draw').textContent();
  if (!warn.includes('Ajanlasku pysähtyi')) {
    console.error('Rajauksesta ei kerrota: ' + warn); process.exit(1);
  }
  // Peliaika ei kerry rajan yli
  const minutes = await kp.locator('#view .card.row .tnum').first().textContent();
  if (!minutes.startsWith('35')) {
    console.error('Peliaika kertyi rajan yli: ' + minutes); process.exit(1);
  }
  // Kello myös pysäytetään, jolloin rajattu lukema jää talteen
  await kp.waitForFunction(
    () => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing.status === 'paused',
    null, { timeout: 15000 }).catch(() => {});
  const stopped = await kp.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].timing);
  if (stopped.status !== 'paused' || stopped.elapsed !== 35 * 60) {
    console.error('Kelloa ei pysäytetty rajalle: ' + JSON.stringify({ status: stopped.status, elapsed: stopped.elapsed }));
    process.exit(1);
  }
  await kp.waitForTimeout(400);
  const visible = await kp.locator('#view .btn-row .btn').evaluateAll((els) => els
    .filter((el) => el.offsetParent).map((el) => el.textContent));
  if (visible.includes('Jatka')) {
    console.error('Jatka-painike näkyy, vaikka kello ei enää etenisi: ' + JSON.stringify(visible)); process.exit(1);
  }
  await kp.screenshot({ path: `${SHOT}/21-kello-rajattu.png` });

  // Seuraava jakso jatkaa rajalta ja siirtää rajan eteenpäin
  await kp.locator('#view .btn', { hasText: 'Aloita 2. jakso' }).click();
  await kp.waitForTimeout(600);
  const after = await kp.locator('#view .clock').textContent();
  if (after.trim() !== '25:00') {
    console.error('Toinen jakso ei alkanut jakson rajalta: ' + after); process.exit(1);
  }
  if (await kp.locator('#view .badge.draw').isVisible()) {
    console.error('Rajausmerkki jäi näkyviin uuden jakson alkaessa'); process.exit(1);
  }

  // Ennen rajausta tallennettua pitkää ottelua ei lyhennetä jälkikäteen
  await kp.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('pelikirja.v1'));
    st.matches[0].timing = { ...st.matches[0].timing, status: 'ended', startedAt: null, elapsed: 90 * 60 };
    localStorage.setItem('pelikirja.v1', JSON.stringify(st));
  });
  await kp.reload();
  await kp.waitForTimeout(500);
  await kp.evaluate(() => { location.hash = '#/ottelu/m1'; });
  await kp.waitForTimeout(450);
  await kp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await kp.waitForTimeout(500);
  // Rajaus koskee vain käyvää kelloa: tallennettu 90 minuutin lukema säilyy.
  const oldMinutes = await kp.locator('#view .card.row .tnum').first().textContent();
  if (!oldMinutes.startsWith('90')) {
    console.error('Vanhan ottelun peliaika lyheni: ' + oldMinutes); process.exit(1);
  }
  console.log('unohtunut kello: ajanlasku rajattu 10 min lisäaikaan, kello pysäytetty, vanhat ottelut ennallaan');
  await ctx9.close();
}

// --- Kadonnut valmentaja näkyy silti kokoonpanossa ---
{
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const gp = await ctx4.newPage();
  gp.on('pageerror', (e) => errors.push('kadonnut valmentaja: ' + e.message));
  await gp.goto('http://localhost:8777/index.html');
  await gp.evaluate(() => {
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + i, number: i + 1, roles: ['KK'], active: true }));
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2026' }, players, lineups: [],
      // Valmentaja s1 on kadonnut ryhmästä, mutta kokoonpano viittaa häneen yhä.
      staff: [{ id: 's2', name: 'Aino Valmentaja', role: 'apuvalmentaja', active: true }],
      matches: [{ id: 'm1', date: '2026-05-01', time: '12:00', opponent: 'FC Testi', home: true,
        venue: '', type: 'ottelu', videoUrl: '', notes: '', timing: null,
        lineup: { formation: '8-2-3-2', slots: players.map((p) => p.id), bench: ['pX'],
          positions: {}, drawings: [], staff: ['s1', 's2'] },
        result: { gf: 2, ga: 0, events: [], rating: null, ratingMax: 10, notes: '' } }],
    }));
  });
  await gp.reload();
  await gp.waitForTimeout(400);
  await gp.evaluate(() => { location.hash = '#/ottelut'; });
  await gp.waitForTimeout(300);
  await gp.locator('#view .segmented button', { hasText: 'Pelatut' }).click();
  await gp.waitForTimeout(300);
  await gp.locator('#view .cards .card').first().click();
  await gp.waitForTimeout(500);
  const sections = await gp.locator('#view .section-title').allTextContents();
  const staffTitle = sections.find((t) => t.startsWith('Valmentajat'));
  const benchTitle = sections.find((t) => t.startsWith('Vaihtopenkki'));
  const rows = await gp.locator('#view .card.row').allTextContents();
  const staffRows = rows.filter((t) => t.includes('Valmentaja') || t.includes('Poistettu valmentaja'));
  if (staffTitle !== 'Valmentajat (2)' || staffRows.length !== 2) {
    console.error(`Valmentajien lukumäärä ja lista eivät täsmää: ${staffTitle}, rivejä ${staffRows.length}`);
    process.exit(1);
  }
  if (!rows.some((t) => t.includes('Poistettu valmentaja'))) {
    console.error('Kadonnut valmentaja puuttuu listalta: ' + JSON.stringify(rows)); process.exit(1);
  }
  if (benchTitle !== 'Vaihtopenkki (1)' || !rows.some((t) => t.includes('Poistettu pelaaja'))) {
    console.error(`Kadonnut vaihtopelaaja puuttuu: ${benchTitle}, ${JSON.stringify(rows)}`); process.exit(1);
  }
  // Poista siivoaa viittauksen pois
  await gp.locator('#view .card.row', { hasText: 'Poistettu valmentaja' })
    .locator('.btn', { hasText: 'Poista' }).click();
  await gp.waitForTimeout(300);
  const left = await gp.evaluate(() =>
    JSON.parse(localStorage.getItem('pelikirja.v1')).matches[0].lineup.staff);
  if (left.join(',') !== 's2') {
    console.error('Kadonneen valmentajan poisto ei toiminut: ' + JSON.stringify(left)); process.exit(1);
  }
  console.log('kadonnut valmentaja näkyy listalla ja on poistettavissa');
  await ctx4.close();
}

// --- Pelaajan arkistointi: historia säilyy, kokoonpanoon ei pääse ---
{
  const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const ap = await ctx5.newPage();
  ap.on('pageerror', (e) => errors.push('arkistointi: ' + e.message));
  await ap.goto('http://localhost:8777/index.html');
  await ap.evaluate(() => {
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + i, number: i + 1, roles: ['KK'], active: true }));
    const lineup = (slots, bench = []) => ({ formation: '8-2-3-2', slots, bench, positions: {}, drawings: [], staff: [] });
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves', season: '2026' }, players, lineups: [], staff: [], drills: [], tournaments: [],
      matches: [
        // Pelattu ottelu: maali seurannasta ja vanhan mallin maali syöttäjineen.
        { id: 'm1', date: '2026-05-01', time: '12:00', opponent: 'FC Testi', home: true,
          venue: '', type: 'ottelu', videoUrl: '', notes: '',
          lineup: lineup(players.map((p) => p.id)),
          timing: { status: 'ended', startedAt: null, elapsed: 3000, periods: 2, periodMinutes: 25,
            periodStarts: [0, 1500], events: [
              ...players.map((p, i) => ({ id: 'in' + i, at: 0, type: 'in', playerId: p.id })),
              { id: 'g1', at: 600, type: 'goal', team: 'us', playerId: 'p0', assistId: 'p1' }] },
          result: { gf: 2, ga: 0, rating: null, ratingMax: 10, notes: '',
            events: [{ id: 'l1', minute: 20, scorerId: 'p2', assistId: 'p0' }] } },
        // Tuleva ottelu: arkistoinnin pitää siivota pelaaja pois ryhmästä.
        { id: 'm2', date: '2099-05-01', time: '12:00', opponent: 'FC Tuleva', home: true,
          venue: '', type: 'ottelu', videoUrl: '', notes: '', timing: null,
          lineup: lineup(players.map((p) => p.id), []) },
      ],
    }));
  });
  await ap.reload();
  await ap.waitForTimeout(500);

  const read = () => ap.evaluate(() => JSON.parse(localStorage.getItem('pelikirja.v1')));
  const archive = async (name) => {
    await ap.evaluate(() => { location.hash = '#/pelaajat'; });
    await ap.waitForTimeout(350);
    await ap.locator('#view .card.row', { hasText: name }).first().click();
    await ap.waitForTimeout(350);
    await ap.locator('#overlay .btn', { hasText: 'Arkistoi pelaaja' }).click();
    await ap.waitForTimeout(350);
    await ap.locator('#overlay .btn.danger', { hasText: 'Arkistoi' }).click();
    await ap.waitForTimeout(400);
  };
  await archive('Pelaaja 0');

  let st5 = await read();
  const archived = st5.players.find((p) => p.id === 'p0');
  if (!archived || archived.archived !== true || st5.players.length !== 8) {
    console.error('Arkistointi ei tallentunut: ' + JSON.stringify(archived)); process.exit(1);
  }
  const played = st5.matches.find((m) => m.id === 'm1');
  const upcoming = st5.matches.find((m) => m.id === 'm2');
  if (!played.lineup.slots.includes('p0')) {
    console.error('Arkistointi poisti pelaajan pelatusta ottelusta'); process.exit(1);
  }
  if (played.timing.events.some((e) => e.type === 'goal' && e.playerId !== 'p0')
      || played.result.events.length !== 1 || played.result.events[0].assistId !== 'p0') {
    console.error('Arkistointi kosketti ottelun tapahtumia: ' + JSON.stringify(played.result.events)); process.exit(1);
  }
  if (upcoming.lineup.slots.includes('p0')) {
    console.error('Arkistoitu pelaaja jäi tulevan ottelun kokoonpanoon'); process.exit(1);
  }

  // Ryhmässä oma osio, eikä kokoonpanovalinnassa enää tarjolla
  const titles = await ap.locator('#view .section-title').allTextContents();
  if (!titles.some((t2) => t2.startsWith('Arkistoidut (1)'))) {
    console.error('Arkistoidut-osio puuttuu: ' + JSON.stringify(titles)); process.exit(1);
  }
  await ap.screenshot({ path: `${SHOT}/17-arkistoitu.png` });
  await ap.evaluate(() => { location.hash = '#/ottelu/m2'; });
  await ap.waitForTimeout(500);
  await ap.locator('#view button.btn', { hasText: 'Hallitse ryhmää' }).first().click();
  await ap.waitForTimeout(400);
  const offered = (await ap.locator('#overlay .card.pick .bold').allTextContents()).map((n) => n.trim());
  if (offered.includes('Pelaaja 0')) {
    console.error('Arkistoitu pelaaja tarjottiin ryhmään: ' + JSON.stringify(offered)); process.exit(1);
  }
  if (!offered.includes('Pelaaja 1') || offered.length !== 7) {
    console.error('Ryhmävalinnasta katosi muita pelaajia: ' + JSON.stringify(offered)); process.exit(1);
  }
  await ap.locator('#overlay .iconbtn').first().click();
  await ap.waitForTimeout(250);

  // Tilastoissa historia on tallella
  await ap.evaluate(() => { location.hash = '#/tilastot'; });
  await ap.waitForTimeout(450);
  const statRow = await ap.locator('#view table.stats tbody tr', { hasText: 'Pelaaja 0' }).first()
    .locator('td').allTextContents();
  if (!statRow.length || !statRow.some((c) => c.includes('arkistoitu'))) {
    console.error('Arkistoitu pelaaja katosi tilastoista: ' + JSON.stringify(statRow)); process.exit(1);
  }
  if (Number(statRow[statRow.length - 2]) < 1) {
    console.error('Arkistoidun maalit katosivat tilastoista: ' + JSON.stringify(statRow)); process.exit(1);
  }

  // Palautus takaisin ryhmään
  await ap.evaluate(() => { location.hash = '#/pelaajat'; });
  await ap.waitForTimeout(350);
  await ap.locator('#view .card.row', { hasText: 'Pelaaja 0' }).first().click();
  await ap.waitForTimeout(350);
  await ap.locator('#overlay .btn', { hasText: 'Palauta ryhmään' }).click();
  await ap.waitForTimeout(400);
  st5 = await read();
  if (st5.players.find((p) => p.id === 'p0').archived) {
    console.error('Palautus ryhmään ei toiminut'); process.exit(1);
  }

  // Lopullinen poisto jättää maalin paikalleen, mutta irrottaa nimen
  await archive('Pelaaja 0');
  await ap.locator('#view .card.row', { hasText: 'Pelaaja 0' }).first().click();
  await ap.waitForTimeout(350);
  await ap.locator('#overlay .btn.danger', { hasText: 'Poista lopullisesti' }).click();
  await ap.waitForTimeout(350);
  await ap.locator('#overlay .btn.danger', { hasText: 'Poista' }).last().click();
  await ap.waitForTimeout(450);
  st5 = await read();
  const gone = st5.matches.find((m) => m.id === 'm1');
  if (st5.players.some((p) => p.id === 'p0')) { console.error('Lopullinen poisto ei poistanut pelaajaa'); process.exit(1); }
  if (gone.result.events.length !== 1 || gone.result.events[0].scorerId !== 'p2'
      || gone.result.events[0].assistId !== null) {
    console.error('Lopullinen poisto hävitti maalin: ' + JSON.stringify(gone.result.events)); process.exit(1);
  }
  console.log('arkistointi: historia säilyi, kokoonpanosta poissa, palautus ja lopullinen poisto toimivat');
  await ctx5.close();
}

// --- Kaksi joukkuetta: oikea nimi seurannassa ja joukkueen vaihto ---
{
  const ctx6 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const tp = await ctx6.newPage();
  tp.on('pageerror', (e) => errors.push('joukkueet: ' + e.message));
  await tp.goto('http://localhost:8777/index.html');
  await tp.evaluate(() => {
    const iso = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + i, number: i + 1, roles: ['KK'], active: true }));
    const lineup = () => ({ formation: '8-2-3-2', slots: players.map((p) => p.id), bench: [],
      positions: {}, drawings: [], staff: [] });
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves Beta', season: '2027' }, players,
      staff: [], lineups: [], drills: [], tournaments: [],
      matches: [
        // Keltaisen ottelu on ensin: seurannan pitää näyttää sen oma nimi.
        { id: 'k1', date: iso(2), time: '12:00', opponent: 'FC Kelta', home: true, type: 'ottelu',
          team: 'Ilves Keltainen', venue: 'Vuores', videoUrl: '', notes: '', lineup: lineup(),
          timing: { status: 'paused', startedAt: null, elapsed: 300, periods: 2, periodMinutes: 25,
            periodStarts: [0], events: players.map((p, i) => ({ id: 'in' + i, at: 0, type: 'in', playerId: p.id })) } },
        { id: 'b1', date: iso(6), time: '14:00', opponent: 'FC Beta', home: false, type: 'ottelu',
          team: 'Ilves Beta', venue: 'Kauppi', videoUrl: '', notes: '', timing: null, lineup: lineup() },
        { id: 'b2', date: iso(-4), time: '14:00', opponent: 'PJK', home: true, type: 'ottelu',
          team: 'Ilves Beta', venue: 'Kauppi', videoUrl: '', notes: '', timing: null, lineup: lineup(),
          result: { gf: 1, ga: 0, events: [], rating: null, ratingMax: 10, notes: '' } },
      ],
    }));
  });
  await tp.reload();
  await tp.waitForTimeout(600);

  // 1. Seurannassa näkyy ottelun oma joukkue, ei asetusten joukkuenimi
  await tp.evaluate(() => { location.hash = '#/ottelu/k1'; });
  await tp.waitForTimeout(500);
  await tp.locator('#view .segmented.four button', { hasText: 'Seuranta' }).click();
  await tp.waitForTimeout(400);
  const board = (await tp.locator('#view .card.center').first().textContent()).replace(/\s+/g, ' ');
  if (!board.includes('Ilves Keltainen') || board.includes('Ilves Beta')) {
    console.error('Seurannassa väärä oma joukkue: ' + board); process.exit(1);
  }
  await tp.locator('#view .btn', { hasText: 'Maali' }).first().click();
  await tp.waitForTimeout(350);
  const goalLabels = await tp.locator('#overlay .btn').allTextContents();
  if (!goalLabels.some((t2) => t2.includes('Ilves Keltainen teki maalin'))) {
    console.error('Maalin kirjauksessa väärä joukkue: ' + JSON.stringify(goalLabels)); process.exit(1);
  }
  await tp.locator('#overlay .iconbtn').first().click();
  await tp.waitForTimeout(250);

  // 2. Yläpalkin joukkuevalinta rajaa ottelupäivän ja ottelulistan
  await tp.evaluate(() => { location.hash = '#/ottelupaiva'; });
  await tp.waitForTimeout(450);
  const chips = (await tp.locator('#topbar .teambar .chip').allTextContents()).map((t2) => t2.trim());
  if (chips.join('|') !== 'Kaikki joukkueet|Ilves Beta|Ilves Keltainen') {
    console.error('Joukkuevalitsin puuttuu tai on väärässä järjestyksessä: ' + JSON.stringify(chips)); process.exit(1);
  }
  // Valitsin on yläpalkissa eikä peitä vieritettävää sisältöä.
  if (await tp.locator('#view .teambar').count()) {
    console.error('Joukkuevalitsin on sisältöalueella ja peittää sisältöä'); process.exit(1);
  }
  const barBottom = await tp.evaluate(() => {
    const b = document.querySelector('#topbar .teambar').getBoundingClientRect();
    return b.bottom - document.querySelector('#view').getBoundingClientRect().top;
  });
  if (barBottom > 1) {
    console.error('Joukkuevalitsin ulottuu sisältöalueen päälle: ' + barBottom); process.exit(1);
  }
  await tp.locator('#topbar .teambar .chip', { hasText: 'Ilves Beta' }).click();
  await tp.waitForTimeout(400);
  let hero = (await tp.locator('#view .hero').first().textContent()).replace(/\s+/g, ' ');
  if (!hero.includes('FC Beta') || hero.includes('FC Kelta')) {
    console.error('Ottelupäivä ei rajautunut joukkueen mukaan: ' + hero.slice(0, 120)); process.exit(1);
  }
  if ((await tp.locator('#topbar h1').first().textContent()).trim().indexOf('Ilves Beta') !== 0) {
    console.error('Otsikko ei kerro valittua joukkuetta'); process.exit(1);
  }
  await tp.screenshot({ path: `${SHOT}/18-joukkueen-vaihto.png` });

  await tp.evaluate(() => { location.hash = '#/ottelut'; });
  await tp.waitForTimeout(450);
  let listed = (await tp.locator('#view .cards .card').allTextContents()).map((t2) => t2.replace(/\s+/g, ' '));
  if (listed.some((t2) => t2.includes('FC Kelta')) || !listed.some((t2) => t2.includes('FC Beta'))) {
    console.error('Ottelulista ei rajautunut joukkueen mukaan: ' + JSON.stringify(listed)); process.exit(1);
  }

  // 3. Valinta säilyy sivun uudelleenlatauksessa
  await tp.reload();
  await tp.waitForTimeout(600);
  if (!(await tp.locator('#topbar .teambar .chip.on', { hasText: 'Ilves Beta' }).count())) {
    console.error('Joukkuevalinta ei säilynyt uudelleenlatauksessa'); process.exit(1);
  }

  // 4. Tilastot seuraavat valintaa
  await tp.evaluate(() => { location.hash = '#/tilastot'; });
  await tp.waitForTimeout(450);
  const sub = await tp.locator('#topbar .sub').first().textContent();
  if (!sub.includes('Ilves Beta')) {
    console.error('Tilastojen otsikko ei kerro joukkuetta: ' + sub); process.exit(1);
  }

  // 5. Päätaso näyttää kaikki ottelut
  await tp.locator('#topbar .teambar .chip', { hasText: 'Kaikki joukkueet' }).click();
  await tp.waitForTimeout(350);
  await tp.evaluate(() => { location.hash = '#/ottelut'; });
  await tp.waitForTimeout(450);
  listed = (await tp.locator('#view .cards .card').allTextContents()).map((t2) => t2.replace(/\s+/g, ' '));
  if (!listed.some((t2) => t2.includes('FC Kelta')) || !listed.some((t2) => t2.includes('FC Beta'))) {
    console.error('Päätaso ei näytä kaikkia otteluita: ' + JSON.stringify(listed)); process.exit(1);
  }
  const badges = await tp.locator('#view .cards .badge.team').allTextContents();
  if (!badges.includes('Ilves Keltainen') || !badges.includes('Ilves Beta')) {
    console.error('Joukkuemerkit puuttuvat kaikkien otteluiden listalta: ' + JSON.stringify(badges)); process.exit(1);
  }

  // 6. Uusi tapahtuma saa oletukseksi valitun joukkueen
  await tp.locator('#topbar .teambar .chip', { hasText: 'Ilves Keltainen' }).click();
  await tp.waitForTimeout(350);
  await tp.locator('#topbar .iconbtn[aria-label="Lisää tapahtuma"]').click();
  await tp.waitForTimeout(400);
  const teamValue = await tp.locator('.sheet input[type=text]:visible').nth(1).inputValue();
  if (teamValue !== 'Ilves Keltainen') {
    console.error('Uuden tapahtuman joukkue ei tullut valinnasta: ' + teamValue); process.exit(1);
  }
  await tp.locator('#overlay .iconbtn').first().click();
  await tp.waitForTimeout(200);

  // Yksittäisessä ottelussa joukkue on jo valittu, joten valitsinta ei näytetä.
  await tp.evaluate(() => { location.hash = '#/ottelu/k1'; });
  await tp.waitForTimeout(450);
  if (await tp.locator('#topbar .teambar').count()) {
    console.error('Joukkuevalitsin näkyy yksittäisen ottelun sivulla'); process.exit(1);
  }

  console.log('kaksi joukkuetta: seurannassa oikea nimi, vaihto ja päätaso toimivat');
  await ctx6.close();
}



// --- Vanha tähtiarvosana muuttuu kouluasteikolle ---
{
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const op = await ctx2.newPage();
  op.on('pageerror', (e) => errors.push('migraatio: ' + e.message));
  await op.goto('http://localhost:8777/index.html');
  await op.evaluate(() => localStorage.setItem('pelikirja.v1', JSON.stringify({
    version: 1, team: { name: 'Vanha', season: '2026' }, players: [], staff: [], lineups: [],
    matches: [1, 2, 3, 4, 5].map((star, i) => ({
      id: 'v' + i, date: '2026-05-0' + (i + 1), time: '18:00', opponent: 'Vastus ' + i,
      home: true, venue: '', type: 'ottelu', videoUrl: '', notes: '',
      lineup: { formation: '4-3-3', slots: Array(11).fill(null), bench: [], positions: {}, drawings: [] },
      result: { gf: 1, ga: 0, events: [], rating: star, notes: '' },
    })),
  })));
  await op.reload();
  await op.waitForTimeout(400);
  // Uudelleenlataus vielä kerran: migraatio ei saa muuttaa arvoja toistamiseen.
  await op.reload();
  await op.waitForTimeout(400);
  const migrated = await op.evaluate(async () => {
    const store = await import('/js/store.js');
    return store.getState().matches.map((m) => m.result.rating);
  });
  if (migrated.join(',') !== '4,5.5,7,8.5,10') {
    console.error('Tähtiarvosanojen muunnos epäonnistui: ' + JSON.stringify(migrated));
    process.exit(1);
  }
  console.log('vanhat tähtiarvosanat kouluasteikolla:', migrated.join(' · '));
  await ctx2.close();
}

// --- Aloituskortti, kosketusalueet ja ryhmän haku ---
{
  const ctx10 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fi-FI' });
  const up = await ctx10.newPage();
  up.on('pageerror', (e) => errors.push('aloitus: ' + e.message));
  await up.goto('http://localhost:8777/index.html');
  await up.evaluate(() => localStorage.clear());
  await up.reload();
  await up.waitForTimeout(500);

  // Tyhjä sovellus ohjaa kolmella askeleella eteenpäin.
  const steps = await up.locator('#view .start-step').allTextContents();
  const progress = await up.locator('#view .start-card .badge').textContent();
  if (steps.length !== 3 || progress.trim() !== '0/3') {
    console.error(`Aloituskortti puuttuu tai on vajaa: ${steps.length} askelta, ${progress}`); process.exit(1);
  }
  if (!steps.join(' ').includes('Lisää pelaajat')) {
    console.error('Aloituskortti ei ohjaa pelaajien lisäämiseen: ' + steps.join(' | ')); process.exit(1);
  }
  // Askel vie oikeaan näkymään.
  await up.locator('#view .start-step', { hasText: 'Lisää pelaajat' }).click();
  await up.waitForTimeout(400);
  if (!(await up.evaluate(() => location.hash)).includes('pelaajat')) {
    console.error('Aloituksen askel ei avannut ryhmää'); process.exit(1);
  }

  // Valmis sovellus ei näytä aloituskorttia.
  await up.evaluate(() => {
    const players = Array.from({ length: 12 }, (_, i) => ({
      id: 'p' + i, name: 'Pelaaja ' + (i + 1), number: i + 1, roles: i === 0 ? ['MV'] : ['KK'], active: true }));
    localStorage.setItem('pelikirja.v1', JSON.stringify({
      version: 1, team: { name: 'Ilves Beta', season: '2027' }, players, staff: [], lineups: [],
      drills: [], tournaments: [],
      matches: [{ id: 'm1', date: '2027-05-01', time: '12:00', opponent: 'FC Testi', home: true,
        type: 'ottelu', venue: '', videoUrl: '', notes: '',
        lineup: { formation: '8-2-3-2', slots: [], bench: [], positions: {}, drawings: [] }, timing: null }],
    }));
  });
  await up.reload();
  await up.waitForTimeout(500);
  if (await up.locator('#view .start-card').count()) {
    console.error('Aloituskortti jäi näkyviin, vaikka sovellus on käytössä'); process.exit(1);
  }

  // Kosketusalueet: kentän laidalla painikkeen pitää olla vähintään 44 px korkea.
  for (const hash of ['#/ottelupaiva', '#/ottelut', '#/pelaajat', '#/ottelu/m1']) {
    await up.evaluate((x) => { location.hash = x; }, hash);
    await up.waitForTimeout(400);
    const small = await up.evaluate(() => [...document.querySelectorAll('#topbar button, #view .segmented button, #view .chip, #topbar .chip')]
      .map((el) => ({ t: (el.textContent || '').trim().slice(0, 14), h: Math.round(el.getBoundingClientRect().height) }))
      .filter((x) => x.h > 0 && x.h < 44));
    if (small.length) {
      console.error(`Liian matalia painikkeita (${hash}): ` + JSON.stringify(small)); process.exit(1);
    }
  }

  // Ryhmän haku rajaa listan.
  await up.evaluate(() => { location.hash = '#/pelaajat'; });
  await up.waitForTimeout(450);
  const all = await up.locator('#view .player-row').count();
  await up.locator('.searchbar input').fill('Pelaaja 7');
  await up.waitForTimeout(300);
  const hit = await up.locator('#view .player-row').count();
  if (all !== 12 || hit !== 1) {
    console.error(`Ryhmän haku ei rajaa listaa: ${all} -> ${hit}`); process.exit(1);
  }
  console.log(`aloitus, kosketusalueet ja ryhmän haku kunnossa (${all} pelaajaa -> ${hit} osuma)`);
  await ctx10.close();
}

await browser.close();
server.close();
if (errors.length) { console.error('VIRHEET:\n' + errors.join('\n')); process.exit(1); }
console.log('OK – ei konsolivirheitä');
