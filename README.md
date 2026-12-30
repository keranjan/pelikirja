# Pelikirja

Mobiilisovellus jalkapallojoukkueen valmentajalle: suunnittele **kokoonpanot ja pelipaikat**,
lisää **tulevat ottelut ja tapahtumat** sekä liitä otteluihin **kokoonpano ja tulos**.

Sovellus on asennettava web-sovellus (PWA): sen voi lisätä puhelimen kotinäytölle, se toimii
ilman verkkoyhteyttä ja kaikki tiedot tallentuvat vain omaan laitteeseen.

## Käyttöliittymä

Vaalea ottelupäivä-ilme, joka erottuu myös auringossa – ja tumma vastinpari
iltapeleihin (Asetukset → Ulkoasu: järjestelmä, vaalea tai tumma).
Otsikot ja numerot Archivo, leipäteksti Instrument Sans; fontit on upotettu
sovellukseen, joten ulkoasu on sama myös ilman verkkoyhteyttä.

Sovellus avautuu **Ottelupäivä**-etusivulle, joka näyttää seuraavan ottelun
isona: lähtölaskenta, kokoonpanon täyttöaste pikkukenttänä, viimeisin tulos
ja kauden luvut. Muut näkymät ovat omina välilehtinään.

Asettelu mukautuu näytön kokoon kolmessa portaassa:

| Näyttö | Asettelu |
|---|---|
| Puhelin | Yksi sarake, välilehdet alareunassa |
| Tabletti pystyssä (≥ 720 px) | Leveämpi kehys, isompi teksti, kortit kahdessa sarakkeessa |
| Tabletti vaakassa (≥ 1000 px) | Navigaatio sivupalkkiin, kenttä ja säätimet rinnakkain, kortit kolmessa sarakkeessa |

Kenttäkuvan leveys lasketaan käytettävissä olevasta korkeudesta, joten
kokoonpano mahtuu ruudulle ilman vierittämistä myös tabletilla.

Painikkeet, välilehdet ja suodatinpainikkeet ovat vähintään 44 pikseliä
korkeita, jotta ne osuu myös kentän laidalla kiireessä. Savutesti tarkistaa
mitat jokaisella ajolla.

## Ominaisuudet

**Ottelupäivä (etusivu)**
- Tyhjä sovellus ohjaa kolmella askeleella alkuun: joukkueen nimi, pelaajat ja
  ensimmäinen tapahtuma. Kortti katoaa, kun askeleet on tehty
- Seuraava ottelu isona: vastustaja, paikka, kellonaika ja lähtölaskenta
- Kokoonpanon tila mittarina ja pikkukenttänä yhdellä silmäyksellä
- Viimeisin tulos maalintekijöineen ja videolinkkeineen
- Kauden luvut: ottelut, voitot–tasapelit–tappiot ja maalit

**Ryhmä**
- Yksi rivi pelaajaa kohden: numero, nimi ja pelipaikat. Yli kymmenen pelaajan
  ryhmässä listan yläpuolella on haku (nimi, numero tai pelipaikka)
- Pelaajakortti: nimi, pelinumero, vahvempi jalka, muistiinpanot
- Pelipaikat (MV, LP, KP, AKK, KK, YKK, LH, KH) – sovellus ehdottaa niiden perusteella sopivia pelaajia
- Merkintä "ei käytettävissä" pidempiaikaisille poissaoloille
- Joukkueesta lähtevä pelaaja arkistoidaan: hän katoaa kokoonpanovalinnoista
  ja tulevien otteluiden ryhmistä, mutta pelatut ottelut, maalit, syötöt ja
  peliajat säilyvät tilastoissa. Arkistoidun voi palauttaa ryhmään, ja hänet
  voi halutessaan poistaa myös lopullisesti – silloinkaan ottelujen tulokset
  ja tapahtumat eivät katoa, vaan niistä irtoaa vain pelaajan nimi
- Valmentajat ja toimihenkilöt omana ryhmänään: nimi, tehtävä
  (päävalmentaja, valmentaja, maalivahtivalmentaja, joukkueenjohtaja,
  huoltaja, muu), puhelin ja muistiinpanot

**Kokoonpanot ja pelipaikat**
- Kenttäkuva, jossa pelaajat asetellaan paikoilleen napauttamalla
- 22 valmista pelisysteemiä – pelaajat säilyvät systeemiä vaihdettaessa:
  11 vs 11 (4-4-2, 4-3-3, 4-2-3-1, 4-5-1, 3-5-2, 3-4-3, 5-3-2),
  9 vs 9 (3-3-2, 3-2-3, 2-3-3), 8 vs 8 (2-3-2, 2-4-1, 3-2-2, 3-3-1, 2-2-3, 3-1-3),
  7 vs 7 (2-3-1, 3-2-1, 2-1-2-1) ja 5 vs 5 (1-2-1, 2-1-1, 1-1-2)
- Automaattitäyttö, joka sijoittaa pelaajat heidän pelipaikkojensa mukaan
- Ottelun ryhmä valitaan napauttamalla pelaajat vihreiksi: kentällä, penkillä
  ja poissa päätellään valinnasta ja kenttäkokoonpanosta
- Kun ryhmä on valittu, kentälle ehdotetaan ja automaattitäyttö käyttää vain
  mukaan merkittyjä pelaajia
- Valmentajat merkitään mukaan ottelukohtaisesti ja he näkyvät myös
  jaettavassa kokoonpanossa
- Kokoonpanopohjat: tallenna vakioasetelmat ja hae ne otteluun yhdellä napautuksella
- Kokoonpanon jakaminen: mukana kuva kentästä, jossa pelaajat ovat paikoillaan,
  sekä sama kokoonpano tekstinä esimerkiksi joukkueen WhatsApp-ryhmään
  ("Näytä kuvana" avaa esikatselun)

**Alkulämmittely ja harjoitukset**
- Oma välilehti harjoitusten suunnitteluun: kenttäalueeksi kolmannes,
  puoli kenttää tai koko kenttä
- Neljä työkalupainiketta: siirto, merkkivalikko, piirtovalikko ja poisto –
  loput valinnat ovat valikoiden takana, jotta kenttäkuva on mahdollisimman iso
- Merkkivalikko: pelaajat kolmella värillä (vihreät, siniset, oranssit;
  numeroituvat väreittäin) sekä pallo, tötsä ja maali pieninä ikoneina –
  napauta kenttää
- Piirtovalikko: vapaa kynä sekä neliö, ympyrä ja kolmio neljällä värillä
- Merkkien siirto raahaamalla, poistotyökalu yksittäisille merkeille ja
  vedoille, Kumoa ja Tyhjennä
- Kaksoisnapautus ei zoomaa näkymää
- Muistiinpanot harjoitukselle; harjoitukset tallentuvat ja synkronoituvat
  laitteiden välillä

**Taktiikkataulu**
- Sama kenttäkuva vaihtuu Taktiikka-tilaan, jossa voi piirtää sormella ottelun aikana
- Koko ruudun taulu, jossa kenttä täyttää puhelimen näytön – toimii sekä pysty- että vaaka-asennossa
- Neljä työkalua: syöttö (viiva), kuljetus (katkoviiva), laukaus (paksu nuoli) ja siirto
- Neljä väriä: musta, valkoinen, punainen ja keltainen; jokaisessa vedossa on
  kevyt reunus, joten viivat erottuvat sekä vaalealta että tummalta nurmelta
- Piirtotyökaluilla veto saa alkaa myös pelaajan päältä: kosketus menee pelaajamerkkien läpi
- Siirto-työkalulla pelaajia raahataan kentällä; "Palauta paikat" palauttaa pelisysteemin mukaiset paikat
- Kumoa viimeisin veto tai tyhjennä koko piirros
- Piirrokset ja siirretyt paikat tallentuvat ottelun tai kokoonpanopohjan mukana ja
  näkyvät myös kokoonpanotilassa

**Turnaukset**
- Uutta tapahtumaa luodessa valitaan ensin tyyppi; turnaus avaa oman
  lomakkeensa (nimi, alku- ja loppupäivä, paikka)
- Turnaus voi kestää useita päiviä ja siihen kuuluu omat ottelunsa
- Lohkot sarjataulukkoina turnauksen etusivulla: ottelut, voitot, tasapelit,
  tappiot, tehdyt ja päästetyt maalit sekä pisteet – oma joukkue korostettuna
- Taulukko päivittyy omista otteluista automaattisesti, ja muiden joukkueiden
  tulokset voi kirjata käsin ("Muu tulos")
- Lohkon joukkueet tulevat vastustajan valintaan uutta ottelua lisätessä
- Ottelut lisätään lohkopeleinä tai jatkopeleinä (välierä, finaali,
  sijoitusottelu) turnauksen edetessä
- Ohjelma näkyy päivittäin ryhmiteltynä ja oma saldo (V–T–H, maalit) päivittyy
- Jokainen turnausottelu on tavallinen ottelu: kokoonpano, otteluseuranta,
  peliaika ja tulos toimivat samoin kuin muissakin otteluissa
- Ottelut-välilehdellä turnaus näkyy yhtenä korttina, ei kymmenenä otteluna
- Turnauskortti erottuu ottelukorteista: pokaali, TURNAUS-tunnus,
  meripihkainen reunapalkki ja taustasävy

**Useampi joukkue**
- Sama sovellus palvelee esimerkiksi joukkueita Ilves Beta ja Ilves Keltainen:
  jokaiselle ottelulle merkitään oma joukkue
- Kun otteluita on useammalle joukkueelle, Ottelupäivä-, Ottelut- ja
  Tilastot-välilehden yläreunaan ilmestyy joukkuevalinta. Valittu joukkue
  näkyy otsikossa, ja muiden joukkueiden ottelut jäävät pois listoilta
- **Kaikki joukkueet** on päätaso, joka näyttää kaiken yhdessä näkymässä;
  tällöin ottelukorteissa on joukkuemerkki
- Valinta on laitekohtainen ja säilyy sovelluksen uudelleenavaamiseen
- Ottelun oma joukkue näkyy myös otteluseurannassa, tuloksen kirjauksessa ja
  jaettavassa kokoonpanossa – ei asetusten oletusnimeä
- Uusi tapahtuma saa oletukseksi sen joukkueen, jota ollaan katsomassa
- Pelaajat, kokoonpanopohjat ja lämmittelyt ovat yhteisiä kaikille joukkueille

**Ottelut ja tapahtumat**
- Ottelut, turnaukset ja harjoituspelit: päivä, aika, vastustaja, paikka, koti/vieras, muistiinpanot
- Tulevat tapahtumat aikajärjestyksessä, mukana lähtölaskenta ja kokoonpanon täyttöaste
- Jokaisella ottelulla oma kokoonpanonsa
- Tulos: tulostaulu, jossa oma joukkue on korostettu ja molempien maaleja
  säädetään numeron alla olevista painikkeista – taulu mahtuu kapeimmallekin
  puhelimelle. Alla ottelun tapahtumat aikajärjestyksessä
- Valmentajan arvio: ottelun arvosana kouluasteikolla 4–10 puolikkaan
  tarkkuudella (esim. 8,5) ja sanallinen analyysi; arvosana näkyy
  ottelukorteissa ja sen kauden keskiarvo Tilastot-välilehdellä
- Videolinkki otteluun (Veo, YouTube, Vimeo, Spiideo, Hudl tai mikä tahansa https-osoite):
  tallenne avautuu Tulos-välilehdeltä yhdellä napautuksella palvelun omaan sovellukseen
- Pelatut ottelut omalla välilehdellään voitto/tasapeli/tappio-merkinnöin

**Otteluseuranta**
- Ottelukello, joka käynnistetään alkuvihellyksestä; avauskokoonpano merkitään
  automaattisesti kentälle
- Kello ei vieri jakson yli: 35 minuutin jaksolla 37 minuuttia näkyy lukemana
  35:00 ja sen alla lisäaikana +2:00. Sama koskee ottelun loppua.
- Seuraava jakso alkaa Aloita 2. jakso -painikkeesta, jolloin kello jatkaa
  jakson rajalta eikä lisäaika valu seuraavaan jaksoon
- Lisäajalla kirjatut tapahtumat näkyvät aikajanalla muodossa 35+2:11
- Maalit molemmille joukkueille: omat kirjataan pelaajalle ja halutessa
  syöttäjälle, vastustajan maalit joukkueelle
- Keltaiset ja punaiset kortit; punainen kortti vie oman pelaajan myös pois
  kentältä, jolloin peliaika pysyy oikein
- Vaihdot kirjataan napauttamalla: pelaaja ulos ja tilalle tuleva sisään
- Kaikki tapahtumat tallentuvat ottelukellon ajan kanssa ja näkyvät
  Tulos-välilehdellä aikajärjestyksessä
- Tapahtumia voi korjata jälkikäteen myös Tulos-välilehden aikajanalta:
  maalintekijä, syöttäjä, kortin saaja, vaihdon pelaajat, minuutti ja poisto
- Omalle maalille voi tallentaa oman videolinkin (esim. Veon leike siitä
  maalista): tapahtumariville tulee 🎥, josta leike avautuu omaan ikkunaansa
- Jokaisen pelaajan peliaika kertyy reaaliajassa, myös taustalla ja
  sovelluksen ollessa kiinni
- Vaihtopenkki järjestyy vähiten pelanneen mukaan ja vähiten peliaikaa saanut
  on merkitty erikseen
- Vaihdon minuuttia voi korjata jälkikäteen tai vaihdon voi poistaa
- Jaksojen määrä ja pituus asetetaan ottelukohtaisesti
- Unohtunut kello ei kerrytä peliaikaa loputtomiin: ajanlasku pysähtyy
  viimeistään 10 minuutin lisäajan jälkeen, kello siirtyy tauolle ja kortti
  kertoo syyn. Jatkaminen tapahtuu aloittamalla seuraava jakso tai päättämällä
  ottelu. Pysäytys tapahtuu myös silloin, kun seurantanäkymä ei ole auki
- Rajaus koskee vain käyvää kelloa, joten aiemmin tallennetut ottelut ja
  niiden peliajat näkyvät entisellään

**Vaihtosuunnittelija**
- Seuranta-välilehti laskee, paljonko peliaikaa kullekin kuuluu, ja ehdottaa
  seuraavaa vaihtoa: kuka ulos ja kuka tilalle
- Tavoite on joko *tasan kaikille* (ottelun peliaika jaettuna kiertävien
  pelaajien kesken) tai *vähintään* valmentajan asettama minuuttimäärä
- Maalivahti ei oletuksena kierrä, joten hänen aikansa ei vääristä muiden
  tavoitetta. Asetuksista maalivahdin voi ottaa kiertoon mukaan
- Ehdotuksen voi ohittaa, jolloin tilalle tulee seuraavaksi paras vaihto
- Tasatilanteessa vaihdetaan se, joka on ollut pisimpään yhtäjaksoisesti
  kentällä, ja sisään tulee pisimpään penkillä odottanut
- Kortti kertoo, mihin mennessä vaihto on tehtävä, jotta tavoite vielä ehtii –
  ja jos ei enää ehdi, paljonko jää vajaaksi
- Jokaisen pelaajan rivillä näkyy peliajan alla ero tasaiseen tahtiin, esim.
  +6 tai −9 minuuttia
- Ottelun päätyttyä kortti näyttää, miten peliaika lopulta jakautui

**Vaihtomuistutus**
- Valitse vaihtoväli (5, 8, 10 tai 12 min), niin sovellus muistuttaa vaihdosta
  kellon käydessä – tai aiemmin, jos peliaika ei muuten enää tasaannu
- Muistutus värisyttää puhelinta, antaa äänimerkin (voi kytkeä pois) ja kertoo
  kuka ulos ja kuka sisään; kortti korostuu ja otsikoksi tulee Vaihtovuoro
- Kun sovellus ei ole näkyvissä, muistutus tulee järjestelmäilmoituksena.
  Lupa kysytään vasta, kun muistutus otetaan käyttöön
- Muistutus toimii myös muilla välilehdillä, ei vain seurantanäkymässä
- Vaihdon jälkeen väli alkaa alusta, eikä sama muistutus toistu
- Taustalla selain hidastaa ajastimia, joten ilmoitus voi tulla enintään
  minuutin myöhässä. Sovelluksen ollessa auki muistutus tulee sekunnilleen

**Tilastot**
- Joukkue: ottelut, voitot, tasapelit, tappiot, maalit ja pisteet
- Pelaajat: avauskokoonpanot, vaihtopenkki, peliaikaminuutit, maalit ja syötöt
- Peliajan vaihteluväli kertoo yhdellä silmäyksellä, jakautuuko peliaika tasan

**Tiedot**
- Toimii ilman tiliä: kaikki tallentuu laitteen selaimeen (localStorage)
- Valinnainen pilvitallennus, jolla samaa joukkuetta voi muokata useammalla
  laitteella – ks. alla
- Varmuuskopion vienti ja tuonti JSON-tiedostona tai leikepöydän kautta

## Pilvitallennus (valinnainen)

Ilman pilveä sovellus toimii täysin, mutta tiedot ovat vain yhdessä laitteessa.
Pilvitallennus käyttää omaa ilmaista Supabase-projektiasi: sovellus puhuu
suoraan sen REST-rajapintaan, joten mitään kirjastoa ei ladata eikä offline-tuki
katoa. Tiedot pysyvät edelleen laitteella, ja pilvi on synkronointipiste.

**Käyttöönotto**

1. Luo ilmainen projekti osoitteessa https://supabase.com (Free-taso riittää).
2. Avaa projektin **SQL Editor** ja aja `supabase/schema.sql` sellaisenaan.
   Se luo taulun `pelikirja` ja käyttöoikeussäännöt, joilla jokainen näkee
   vain oman rivinsä.
3. Jos et halua vahvistaa sähköpostia, ota **Authentication → Providers → Email**
   -asetuksista "Confirm email" pois päältä.
4. Kopioi **Project Settings → API** -sivulta *Project URL* ja *anon public* -avain.
5. Avaa sovelluksessa **Asetukset → Pilvitallennus**, liitä osoite ja avain,
   ja luo tunnus sähköpostilla ja salasanalla.
6. Toista kohdat 4–5 muilla laitteilla ja kirjaudu samalla tunnuksella.

Anon-avain on tarkoitettu julkiseksi: se ei anna pääsyä tietoihin ilman
kirjautumista, koska taulun käyttöoikeussäännöt rajaavat rivit käyttäjäkohtaisiksi.

**Miten synkronointi toimii**

- Muutokset lähtevät pilveen automaattisesti muutaman sekunnin viiveellä, ja
  pilven muutokset haetaan kun sovellus avataan tai palaat siihen taustalta.
- Yhdistäminen tehdään kohde kerrallaan kolmen version vertailuna (viimeksi
  synkronoitu, tämä laite, pilvi). Jos toinen laite muokkasi eri pelaajaa tai
  ottelua, molemmat muutokset säilyvät.
- Jos molemmat muokkasivat samaa kohdetta, myöhemmin synkronoineen laitteen
  versio jää voimaan ja sovellus kertoo, montako ristiriitaa ratkaistiin.
- Offline-tilassa muutokset jäävät odottamaan ja lähtevät, kun verkko palaa.
- Ulkoasuvalinta (vaalea/tumma) on laitekohtainen eikä synkronoidu.
- Synkronoinnin piirissä ovat kaikki tiedot: pelaajat, valmentajat, ottelut
  (kokoonpanot, seuranta, tulokset ja arviot), kokoonpanopohjat, harjoitukset
  ja turnaukset lohkoineen. Synkronointitesti tarkistaa jokaisen listan sekä
  sen, ettei uusi lista voi jäädä vahingossa synkronoinnin ulkopuolelle.

## Käyttöönotto puhelimessa

Sovellus tarvitsee HTTPS-osoitteen (tai `localhost`), jotta sen voi asentaa kotinäytölle.

**GitHub Pages (helpoin)**

1. Repositoryn asetukset → *Pages*
2. *Source*: `Deploy from a branch`, haara `main` (tai tämä kehityshaara), kansio `/ (root)`
3. Avaa julkaistu osoite puhelimen selaimessa
4. iPhone: *Jaa* → *Lisää Koti-valikkoon*. Android: valikko → *Asenna sovellus*

Sovellus toimii tämän jälkeen myös lentokonetilassa – kentän laidalla ei tarvita verkkoa.

## Yhden tiedoston versio

`dist/pelikirja.html` on koko sovellus yhtenä tiedostona: sen voi avata suoraan puhelimessa
tai laittaa mihin tahansa web-hotelliin ilman muita tiedostoja. Rakennus: `npm run build`.

## Otteluohjelman tuonti

`tools/import-torneopal.mjs` muuntaa Torneopalin (esim. `spl.torneopal.fi`)
otteluohjelman suoraan Pelikirjan muotoon:

```bash
# Ottelut sovelluksen muodossa
curl -s "<torneopalin getMatches -osoite>" | node tools/import-torneopal.mjs --team "Ilves Beta"

# Valmis SQL, joka lisää ottelut Supabase-riville muuta dataa rikkomatta
node tools/import-torneopal.mjs ohjelma.json --team "Ilves Beta" --sql
```

Oma joukkue (`--team`) ratkaisee koti- ja vierasottelut, rajaa muut sarjan
ottelut pois ja tallentuu ottelun `team`-kenttään – näin saman seuran kahden
joukkueen ottelut erottuvat toisistaan sovelluksessa. Nimen voi kirjoittaa
otteluohjelmasta poikkeavaksi valinnalla `--name`. Oletuksena mukaan tulevat
vain tulevat ottelut; `--all` ottaa myös pelatut. Kokoonpanon pelisysteemi on
oletuksena `8-2-3-2`, jonka voi vaihtaa valinnalla `--formation`.

SQL-lauseen voi ajaa turvallisesti uudelleen: jo tuodut ottelut tunnistetaan
ottelunumerosta, jolloin niiden kokoonpanot ja tulokset säilyvät ja vain
joukkuetieto päivittyy. Valmiit tuonnit ovat kansiossa `docs/tuonti/`.

Anna käyttäjätunnus valinnalla `--user <uuid>`: Supabasen SQL-editorissa ei ole
kirjautunutta käyttäjää, jolloin `auth.uid()` on `NULL` eikä lause osu yhteenkään
riviin. Lause keskeytyy virheeseen, jos se ei päivittänyt yhtään riviä.

## Kehitys

```bash
npm install      # vain testejä varten (Playwright)
npm start        # http://localhost:8080
npm test         # selainpohjainen savutesti, kuvakaappaukset .screenshots/-kansioon
npm run build    # dist/pelikirja.html (yksi tiedosto)
```

Sovelluksessa ei ole käännösvaihetta: `index.html` ja ES-moduulit toimivat sellaisenaan.

```
index.html              käyttöliittymän runko
manifest.webmanifest    PWA-määrittely
sw.js                   service worker (offline-välimuisti)
css/fonts.css           upotetut kirjasimet (Archivo, Instrument Sans)
css/styles.css          tyylit ja väriteemat
js/icons.js             viivakuvakkeet
js/tactics.js           taktiikkapiirrosten työkalut ja polut
js/drills.js            alkulämmittelyn alueet, merkit ja kuviot
js/tournaments.js       turnauksen päivät, lohkot ja saldo
js/lineup-image.js      jaettavan kokoonpanokuvan piirto (canvas)
js/timing.js            peliajan laskenta (kello, vaihdot, pelaaja-ajat)
js/sync.js              pilvitallennus (Supabasen REST-rajapinta)
js/merge.js             kolmen version yhdistäminen laitteiden välillä
supabase/schema.sql     pilvitallennuksen taulu ja käyttöoikeudet
js/app.js               reititys ja näkymien piirto
js/store.js             tila ja tallennus (localStorage)
js/formations.js        pelisysteemit ja pelipaikat
js/ui.js                UI-apurit (elementit, alapaneelit, päivämäärät)
js/views/               näkymät: ottelupäivä, ottelut, ottelu, seuranta, kokoonpanot,
                        lämmittely, turnaus, ryhmä, kenttä, tilastot, asetukset
tools/build-single.mjs  kokoaa yhden tiedoston version
tools/import-torneopal.mjs  otteluohjelman tuonti Torneopalista
docs/tuonti/            valmiiksi muunnetut otteluohjelmat (JSON ja SQL)
tests/timing.test.mjs   peliajan laskennan yksikkötestit
tests/tactics.test.mjs  taktiikkapiirrosten polkujen yksikkötestit
tests/drills.test.mjs   alkulämmittelyn logiikan yksikkötestit
tests/tournaments.test.mjs  turnauslogiikan yksikkötestit
tests/smoke.mjs         päävirran savutesti
tests/sync.test.mjs     kahden laitteen synkronointitesti
tests/fake-supabase.mjs testien jäljitelmä pilvirajapinnasta
```
