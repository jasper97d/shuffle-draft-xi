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
| Competitie, blessures, ranglijst | `js/core/league.js` |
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

## Drie vijvers

`data/players.json` (spelers van nu), `data/eredivisie.json` (alle 18 clubs) en `data/legends.json` (all time). `settings.era` in de spelstand bepaalt welke hoort bij het spel.
De legendes staan leesbaar in `tools/legends.txt`: pas daar een rating, topjaar of speler aan en draai `node tools/build_legends.mjs`.
Keuze en ratings zijn eigen oordeel. Geboortejaren, landen en (vanaf 2013) clubs zijn vergeleken met WK-selecties en Transfermarkt.
De Eredivisie heeft dezelfde bron en ratings als de spelers van nu, maar zonder ondergrens; alleen wie niet speelde en onder de 68 zit, valt af.
Er zijn te weinig linksbacks voor 18 sets. De generator houdt daarom verdedigers en middenvelders apart die daar ook echt speelden.
Tests per vijver: `ERA=altijd npm test` en `ERA=eredivisie npm test`.

## Database

Bron: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0), stand 6 juli 2026, clubs van seizoen 2025/26.

- Feitelijk: naam, geboortedatum, nationaliteit, club, competitie, lengte, posities (nevenpositie = minstens 12% van de basisplaatsen) en seizoenscijfers.
- Schatting: rating, potentie en eigenschappen. Berekend uit marktwaarde met correctie voor leeftijd, positie en competitie, plus speeltijd, goals, assists, kaarten en lengte. Geen toeval en geen cijfers uit andere games.
- Competities buiten Europa hebben geen wedstrijdcijfers in de bron; die profielen steunen op marktwaarde, leeftijd, lengte en positie.
- Bijwerken: download de vier csv.gz-bestanden, pas zo nodig `LEAGUES` aan en draai `python3 tools/build_players.py <map>`.
- De CC0-verklaring komt van de samensteller, niet van Transfermarkt. Laat rechten op data en spelersnamen toetsen voor een publieke of commerciele uitgave.
