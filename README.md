# Shuffle Draft XI

Voetbaldraft in de browser: 18 vaste sets van 20 die rondgaan, 7 AI-managers, eigen opstelling, competitie en prijsuitreiking.
Geen build en geen dependencies.

    python3 -m http.server 8080     # daarna http://localhost:8080
    npm test                        # spelregels, volledige drafts, competitie, database
    node tools/balance.mjs 60       # balans van AI-stijlen en wedstrijden
    node tools/strategies.mjs plan  # levert een speelstijl iets op? (willekeurig, rating, plan, spitsen)
    node tools/strength.mjs 15      # wint de betere ploeg vaak genoeg, en klopt de voorspelling daarmee?

## Online zetten met GitHub Pages

1. Maak een nieuwe repository en upload de inhoud van deze map, met `index.html` op het hoogste niveau.
2. Ga naar Settings, Pages. Kies bij Source voor "Deploy from a branch", dan branch `main` en map `/ (root)`, en klik op Save.
3. Na een paar minuten staat het spel op `https://<gebruikersnaam>.github.io/<repository>/`.

Het spel openen door dubbel te klikken op `index.html` werkt niet: de browser laadt de spelersdata alleen via een webserver.

## Opbouw

| Onderdeel | Bestand |
| --- | --- |
| Spelersdatabase | `data/players.json`, `js/core/players.js`, gebouwd door `tools/build_players.py` |
| Posities, gewichten, formaties | `js/core/positions.js` |
| Sets-generator en garanties | `js/core/packs.js` |
| Draftmechanisme | `js/core/draft.js` |
| Selectie-eisen | `js/core/squad.js` |
| AI-keuzes, persoonlijkheden, niveaus | `js/core/ai.js` |
| Opstellingen en teamkwaliteit | `js/core/lineup.js` |
| Wedstrijdsimulatie | `js/core/sim.js` |
| Competitie, beker, blessures, ranglijst | `js/core/league.js` |
| Seizoensstatistieken | `js/core/stats.js` |
| Spelstatus, controle, opslag | `js/core/game.js`, `js/core/store.js` |
| Assistent en media | `js/core/analysis.js` |
| Schermen | `js/ui/`, regie in `js/main.js` |

`js/core` kent geen browser en geen schermen. De spelstatus is een los JSON-object met eigen toevalsgenerator, dus dezelfde
stand en dezelfde keuzes geven altijd hetzelfde vervolg. Dat is ook de basis voor multiplayer: laat een server `pick()` uitvoeren.

## De draft

- Er zijn 18 vaste sets van 20 unieke spelers. Ze gaan rond in een kring; per ronde heeft elke manager een andere set en iedereen ziet elke set een keer.
- Een set wordt nooit aangevuld. Gekozen spelers blijven er grijs in staan.
- `state.picks` is de enige bron van eigendom. `pick()` weigert dubbele keuzes, `validate()` weigert een beschadigde stand.
- Een AI laat altijd minstens een kandidaat staan voor elk gat dat de speler nog heeft, in elke set die de speler nog krijgt.
- Zijn er evenveel gaten als resterende keuzes, dan mag alleen nog een gat worden gevuld. AI's plannen hun gaten vooruit met `canFinish()`.

## Vier vijvers

| `settings.era` | Bestand | Inhoud |
| --- | --- | --- |
| `nu` | `data/players.json` | Wereld van nu, seizoen 2026/27 |
| `altijd` | `data/legends.json` | Wereld all-time |
| `eredivisie` | `data/eredivisie.json` | Volledige selecties van de 18 clubs, seizoen 2026/27 |
| `eretijd` | `data/legends_eredivisie.json` | Eredivisie all-time, vanaf 1956 |

De legendes staan leesbaar in `tools/legends.txt` en `tools/legends_eredivisie.txt`: pas daar een rating, topjaar of speler aan en draai `node tools/build_legends.mjs`.
Keuze, topjaar en ratings zijn eigen oordeel. Geboortejaren zijn vergeleken met Transfermarkt, WK-selecties en [reep](https://github.com/withqwerty/reep); clubs alleen voor topjaren vanaf 2013.
In de Eredivisie-lijst telt het beste jaar bij een Eredivisieclub, niet de beste jaren van de loopbaan.
De Eredivisie van nu heeft dezelfde ratings als de wereld van nu, maar zonder ondergrens. Er zijn daar te weinig linksbacks voor 18 sets; de generator houdt spelers apart die daar ook echt speelden.
Tests per vijver: `npm test`, en met `ERA=altijd`, `ERA=eredivisie` of `ERA=eretijd` ervoor.

## Database

- Basis: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0), stand juli 2026: naam, geboortedatum, nationaliteit, lengte, posities en marktwaarde.
- Clubs, speeltijd, goals en assists van 2026/27: [open-matchday](https://github.com/oladeeayo/open-matchday), stand 20 december 2026. Vrij voor informatief en niet-commercieel gebruik.
- Reservekeepers, geblesseerden en vertrokken spelers in de Eredivisie: [TopMarx/eredivisie](https://github.com/TopMarx/eredivisie). Koppeling van spelers: reep (CC0).
- Schatting: rating, potentie en eigenschappen. Berekend uit marktwaarde met correctie voor leeftijd, positie en competitie, plus speeltijd, goals, assists, kaarten en lengte. Geen toeval en geen cijfers uit andere games. Eredivisiespelers zonder marktwaarde krijgen een schatting uit speeltijd en clubniveau (gemiddelde fout 3,5 punt).
- Wie in de wereld van nu dit seizoen nog niet speelde in een gevolgde competitie, doet niet mee. Zulke spelers staan met `"x":1` in het bestand, zodat een spel dat al liep blijft werken.
- Bijwerken: `python3 tools/build_players.py <map transfermarkt> <map open-matchday> <people.csv> --report`; `eredivisie-bootstrap.json` hoort in de tweede map.
- De CC0-verklaring komt van de samensteller, niet van Transfermarkt. Laat rechten op data en spelersnamen toetsen voor een publieke of commerciele uitgave.
