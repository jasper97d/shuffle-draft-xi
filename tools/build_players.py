#!/usr/bin/env python3
"""Bouwt data/players.json en data/eredivisie.json uit transfermarkt-datasets (CC0, github.com/dcaribou/transfermarkt-datasets).

Gebruik:  python3 tools/build_players.py <map met players/clubs/appearances/game_lineups .csv.gz> <map met NED_1_eredivisie.csv enz.> <people.csv> [--report]

Wie nu waar speelt (clubs, competities, minuten, goals en assists van 2026/27) komt uit players_2627.csv per competitie van
github.com/oladeeayo/open-matchday (vrij voor niet-commercieel gebruik). De koppeling tussen beide bronnen loopt via speler-id's uit
github.com/withqwerty/reep (CC0), en anders via de naam. Wie in de Eredivisie bij een selectie hoort zonder te spelen (reservekeepers,
geblesseerden) en wie er weg is, komt uit eredivisie-bootstrap.json van github.com/TopMarx/eredivisie; zet dat bestand in dezelfde map.

Feitelijk uit de bron: naam, geboortedatum, nationaliteit, club, competitie, lengte, posities (uit echte opstellingen), seizoenscijfers.
Modelschatting (geen officiele cijfers, geen toeval): rating, potentie en de tien eigenschappen.
"""
import json, re, sys, unicodedata
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np, pandas as pd

ROOT = Path(__file__).resolve().parent.parent
SRC, NOW, REEP = map(Path, sys.argv[1:4])
SNAPSHOT = pd.Timestamp('2026-07-01')
SEASON = '2025-07-01'
TOP_LEAGUES, MIN_TOP, MIN_REST = {'GB1', 'ES1', 'L1', 'IT1', 'FR1'}, 76, 74   # houdt de vijver herkenbaar
MIN_NL = 72                                                                 # Eredivisie iets ruimer
LEAGUES = {  # code: (naam in het spel, correctie op log10-marktwaarde, want niet elke markt prijst hetzelfde)
    'GB1': ('Premier League', -0.10), 'ES1': ('La Liga', 0.03), 'L1': ('Bundesliga', 0), 'IT1': ('Serie A', 0.04), 'FR1': ('Ligue 1', 0),
    'NL1': ('Eredivisie', 0), 'PO1': ('Primeira Liga', 0), 'BRA1': ('Brasileirão', 0), 'BE1': ('Pro League (België)', 0), 'TR1': ('Süper Lig', 0),
    'SA1': ('Saudi Pro League', -0.12), 'MLS1': ('Major League Soccer', -0.08), 'ARG1': ('Primera División (Argentinië)', 0), 'MEX1': ('Liga MX', 0), 'SC1': ('Scottish Premiership', 0),
}
NATIONAL = {'FIWC', 'AFCN', 'EURO', 'COPA', 'AFAC', 'GOCU', 'EM24', 'CAM4'}
EXCLUDE = {340950}  # Diogo Jota, overleden in juli 2025
NAT = dict(l.split('=') for l in """England=Engeland|Spain=Spanje|Germany=Duitsland|Italy=Italië|France=Frankrijk|Netherlands=Nederland|Portugal=Portugal|Brazil=Brazilië|Belgium=België|Türkiye=Turkije|Turkey=Turkije|Saudi Arabia=Saoedi-Arabië|United States=Verenigde Staten|Argentina=Argentinië|Mexico=Mexico|Scotland=Schotland|Wales=Wales|Ireland=Ierland|Chile=Chili|Comoros=Comoren|Malaysia=Maleisië|Mauritania=Mauritanië|Moldova=Moldavië|New Caledonia=Nieuw-Caledonië|Palestine=Palestina|Uganda=Oeganda|Northern Ireland=Noord-Ierland|Croatia=Kroatië|Serbia=Servië|Switzerland=Zwitserland|Austria=Oostenrijk|Denmark=Denemarken|Sweden=Zweden|Norway=Noorwegen|Finland=Finland|Iceland=IJsland|Poland=Polen|Czech Republic=Tsjechië|Slovakia=Slowakije|Slovenia=Slovenië|Hungary=Hongarije|Romania=Roemenië|Bulgaria=Bulgarije|Greece=Griekenland|Ukraine=Oekraïne|Russia=Rusland|Belarus=Belarus|Georgia=Georgië|Armenia=Armenië|Albania=Albanië|Bosnia-Herzegovina=Bosnië|North Macedonia=Noord-Macedonië|Montenegro=Montenegro|Luxembourg=Luxemburg|Cyprus=Cyprus|Israel=Israël|Morocco=Marokko|Algeria=Algerije|Tunisia=Tunesië|Egypt=Egypte|Cote d'Ivoire=Ivoorkust|Ivory Coast=Ivoorkust|Cameroon=Kameroen|DR Congo=DR Congo|Congo=Congo|Guinea=Guinee|Guinea-Bissau=Guinee-Bissau|The Gambia=Gambia|Cape Verde=Kaapverdië|South Africa=Zuid-Afrika|Central African Republic=Centr.-Afr. Republiek|Mozambique=Mozambique|Equatorial Guinea=Equatoriaal-Guinea|Korea, South=Zuid-Korea|Japan=Japan|Australia=Australië|New Zealand=Nieuw-Zeeland|Indonesia=Indonesië|Uzbekistan=Oezbekistan|Jordan=Jordanië|Iraq=Irak|Syria=Syrië|Colombia=Colombia|Canada=Canada|Haiti=Haïti|Dominican Republic=Dominicaanse Rep.|Suriname=Suriname|Curacao=Curaçao|Trinidad and Tobago=Trinidad en Tobago|Kenya=Kenia|Chad=Tsjaad|Madagascar=Madagaskar|Estonia=Estland|Latvia=Letland|Lithuania=Litouwen|Azerbaijan=Azerbeidzjan|Kazakhstan=Kazachstan|Lebanon=Libanon|Libya=Libië|Philippines=Filipijnen|French Guiana=Frans-Guyana""".split('|'))

A = ['pac', 'sho', 'pas', 'dri', 'def', 'phy', 'tec', 'ins', 'fin', 'gk']
W = json.loads(re.search(r'/\*WEIGHTS\*/(.*?)/\*END\*/', (ROOT / 'js/core/positions.js').read_text(), re.S)[1])
# Typisch profiel per positie, als afwijking van de algemene rating.
SHAPE = {p: np.array(v, float) for p, v in {
    'ST': [0, 1, -10, -2, -42, -1, -2, -1, 3, -75], 'RW': [5, -4, -4, 4, -38, -14, 1, -4, -4, -75], 'AM': [-3, -2, 1, 2, -30, -14, 3, 1, -5, -75],
    'CM': [-7, -6, 2, -1, -8, -5, 2, 2, -13, -75], 'DM': [-9, -12, -1, -6, 2, 2, -2, 2, -21, -75], 'RB': [4, -18, -2, -2, 0, -2, -3, -2, -25, -75],
    'RWB': [5, -14, 0, 1, -4, -3, -1, -3, -20, -75], 'CB': [-9, -35, -9, -14, 3, 3, -10, 1, -40, -75], 'GK': [-28, -65, -20, -45, -60, -5, -22, -2, -70, 1]}.items()}
for a, b in [('LW', 'RW'), ('LB', 'RB'), ('LWB', 'RWB')]: SHAPE[a] = SHAPE[b]
SUB = {'Goalkeeper': 'GK', 'Centre-Back': 'CB', 'Sweeper': 'CB', 'Right-Back': 'RB', 'Left-Back': 'LB', 'Defensive Midfield': 'DM', 'Central Midfield': 'CM',
       'Attacking Midfield': 'AM', 'Right Winger': 'RW', 'Left Winger': 'LW', 'Centre-Forward': 'ST', 'Second Striker': 'ST', 'Right Midfield': 'RM', 'Left Midfield': 'LM'}
DEFENDERS = {'CB', 'RB', 'LB'}
# Marktwaarde zakt met de leeftijd sneller dan kwaliteit, en jeugd wordt op belofte geprijsd. Dit corrigeert beide.
AGE_X = [16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 42]
AGE_Y = [-.42, -.32, -.20, -.09, 0, .02, .10, .27, .47, .67, .84, .95, 1.0]
VAL_X = [5.0, 5.7, 6.0, 6.3, 6.7, 7.0, 7.4, 7.7, 8.0, 8.3, 8.6]
VAL_Y = [58, 65, 68, 71, 75, 78, 82, 85, 88, 91, 93]


CLUB = dict(l.split('=') for l in '''Associazione Sportiva Roma=AS Roma|Società Sportiva Lazio S.p.A.=Lazio|Pisa Sporting Club=Pisa|1. Fußballclub Heidenheim 1846=1. FC Heidenheim|Fortuna Sittardia Combinatie=Fortuna Sittard|Bologna Football Club 1909=Bologna|Real Betis Balompié=Real Betis|Royal Charleroi Sporting Club=Charleroi|Sport Club Internacional=Internacional|S. A. F. Botafogo=Botafogo|Red Bull Bragantino=RB Bragantino|Sport Club Corinthians Paulista=Corinthians|Grêmio Foot-Ball Porto Alegrense=Grêmio|Sociedade Esportiva Palmeiras=Palmeiras|Associação Chapecoense de Futebol=Chapecoense|Fluminense Football Club=Fluminense|Clube Atlético Mineiro=Atlético Mineiro|Clube Atlético Paranaense=Athletico Paranaense|Mirasol Futebol Clube=Mirassol|Coritiba Foot Ball Club=Coritiba|Club de Regatas Vasco da Gama=Vasco da Gama|Clube de Regatas do Flamengo=Flamengo|Clube do Remo=Remo|Santos Futebol Clube=Santos|São Paulo Futebol Clube=São Paulo|Cruzeiro Esporte Clube=Cruzeiro|Beşiktaş Jimnastik Kulübü=Beşiktaş|Gençlerbirliği Spor Kulübü=Gençlerbirliği|Al-Khaleej Club (Saihat)=Al-Khaleej|Club Internacional de Fútbol Miami=Inter Miami|Football Club Cincinnati=FC Cincinnati|Club de Foot Montréal=CF Montréal|Asociación Atlética Argentinos Juniors=Argentinos Juniors|Club de Gimnasia y Esgrima La Plata=Gimnasia La Plata|Club Atlético Gimnasia y Esgrima de Mendoza=Gimnasia Mendoza|Club Sportivo Independiente Rivadavia=Independiente Rivadavia|Club Atlético Independiente de Avellaneda=Independiente|Racing Club Asociación Civil de Avellaneda=Racing Club|Asociación Atlética Estudiantes=Estudiantes Río Cuarto|Club Atlético San Lorenzo de Almagro=San Lorenzo|Instituto Atlético Central Córdoba=Instituto|Asociación de Fomento Deportivo Riestra Barrio Colón=Deportivo Riestra|Club Social y Deportivo Defensa y Justicia=Defensa y Justicia|Club Estudiantes de La Plata=Estudiantes|Club Atlético Tucumán=Atlético Tucumán|Neom Sports Club=Neom SC|Los Angeles Football Club=Los Angeles FC|New York City Football Club=New York City FC|Tottenham Hotspur=Tottenham'''.split('|'))


def club_name(n):
    n = n.strip()
    if n in CLUB: return CLUB[n]
    n = re.sub(r'^(Club Atlético|Esporte Clube) ', '', n)
    n = re.sub(r' (Saudi )?(Football Club|Soccer Club|Sport Club|Sports Club)$| Saudi Club$', '', n)
    return re.sub(r'^(Al-[^ ]+|Damac) (Club|FC)$', r'\1', n)


def positions(sub, starts):
    """Hoofdpositie uit het profiel, nevenposities uit minstens 12% (en 4) van de basisplaatsen sinds zomer 2024."""
    main = SUB[sub]
    n = {SUB[k]: v for k, v in starts.items() if k in SUB}
    tot = sum(n.values()) or 1
    back = lambda s: main in DEFENDERS or n.get(s + 'B', 0) / tot > .1
    if main in ('RM', 'LM'): main = main[0] + ('WB' if back(main[0]) else 'W')
    out, share = [main], {}
    for k, v in n.items():
        if k in ('RM', 'LM'): k = k[0] + ('WB' if back(k[0]) else 'W')
        share[k] = share.get(k, 0) + v
    for k, v in sorted(share.items(), key=lambda x: -x[1]):
        if k not in out and (k == 'GK') == (main == 'GK') and v / tot >= .12 and v >= 4: out.append(k)
    if sub == 'Second Striker' and 'AM' not in out: out.insert(1, 'AM')
    return out[:4], {k: v / tot for k, v in share.items()}


FILES = {'GB1': 'ENG_1_premier-league', 'ES1': 'ESP_1_la-liga', 'L1': 'GER_1_bundesliga', 'IT1': 'ITA_1_serie-a', 'FR1': 'FRA_1_ligue-1', 'NL1': 'NED_1_eredivisie',
         'PO1': 'POR_1_primeira-liga', 'BRA1': 'BRA_1_serie-a', 'BE1': 'BEL_1_pro-league', 'TR1': 'TUR_1_super-lig', 'SA1': 'SAU_1_pro-league', 'MLS1': 'USA_1_mls',
         'ARG1': 'ARG_1_liga-profesional', 'MEX1': 'MEX_1_liga-mx', 'SC1': 'SCO_1_premiership'}
SPOT = {'G': 'GK', 'CD': 'CB', 'SW': 'CB', 'D': 'CB', 'LB': 'LB', 'RB': 'RB', 'LWB': 'LWB', 'RWB': 'RWB', 'DM': 'DM', 'CM': 'CM', 'M': 'CM', 'AM': 'AM', 'LM': 'LW', 'RM': 'RW', 'LW': 'LW', 'RW': 'RW', 'LF': 'LW', 'RF': 'RW', 'F': 'ST', 'CF': 'ST'}


TEAM = {'Internazionale': 'Inter', 'LAFC': 'Los Angeles FC', 'Lyon': 'Olympique Lyon', 'Brest': 'Stade Brest', 'Deportivo': 'Deportivo La Coruña', 'Málaga': 'Málaga CF', 'Maritimo': 'Marítimo', 'SC Paderborn 07': 'SC Paderborn',
        'Erzurum BB': 'Erzurumspor', 'Al Diriyah': 'Al-Diriyah', 'Al Faisaly': 'Al-Faisaly', 'León': 'Club León', 'Schalke 04': 'FC Schalke 04'}
FANTASY = {'AZ': 'AZ Alkmaar', 'Ajax': 'Ajax Amsterdam', 'FC Twente': 'FC Twente Enschede', 'Feyenoord': 'Feyenoord Rotterdam', 'N.E.C.': 'NEC Nijmegen', 'PSV': 'PSV Eindhoven', 'sc Heerenveen': 'SC Heerenveen',
           'Telstar': 'SC Telstar', 'Excelsior': 'Excelsior Rotterdam', 'Willem II': 'Willem II Tilburg'}


def norm(s):
    for a, b in [('ø', 'o'), ('Ø', 'O'), ('ł', 'l'), ('Ł', 'L'), ('ı', 'i'), ('ð', 'd'), ('Þ', 'Th'), ('þ', 'th'), ('ß', 'ss'), ('æ', 'ae')]: s = s.replace(a, b)
    return ' '.join(re.sub('[^a-z ]', ' ', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).split())


def current(P, C):
    """Elke speler die in 2026/27 speelde: nieuwste club, minuten, goals, assists, en zo mogelijk het Transfermarkt-id."""
    parts = []
    for code, f in FILES.items():
        d = pd.read_csv(NOW / f'{f}.csv'); d = d[~d.team.str.contains('All-Stars')].copy(); d['code'] = code; parts.append(d)
    d = pd.concat(parts).sort_values('date')
    last = d.groupby('player_id').agg(name=('name', 'last'), team=('team', 'last'), code=('code', 'last'))
    own = d.merge(last[['code']].rename(columns={'code': 'lc'}), left_on='player_id', right_index=True); own = own[own.code == own.lc]
    cur = last.join(own.groupby('player_id')[['minutes', 'goals', 'assists']].sum())
    st = d[(d.starter == 1) & (d.position != 'SUB')].copy(); st['p'] = st.position.str.split('-').str[0].map(SPOT)
    cur['spots'] = pd.Series({k: g.value_counts().to_dict() for k, g in st.dropna(subset=['p']).groupby('player_id').p}); cur['gk'] = cur.spots.map(lambda x: isinstance(x, dict) and x.get('GK', 0) > 0)
    R = pd.read_csv(REEP, usecols=['type', 'date_of_birth', 'nationality', 'height_cm', 'key_transfermarkt', 'key_espn'], dtype=str)
    R = R[(R.type == 'player') & R.key_espn.notna()].drop_duplicates('key_espn').set_index('key_espn')
    cur['bio'] = [R.loc[str(i)].to_dict() if str(i) in R.index else None for i in cur.index]
    X = P[P.last_season >= 2022].copy(); X['k'] = X.name.map(norm); by = X.groupby('k').player_id.agg(list); X = X.set_index('player_id')
    old = X.current_club_id.map(C.name)
    tm = {}
    for i, q in cur.iterrows():
        t = q.bio and q.bio['key_transfermarkt']; k = norm(q['name'])
        if isinstance(t, str) and int(t) in X.index: tm[i] = int(t); continue
        c = [x for x in by.get(k, []) if (X.sub_position[x] == 'Goalkeeper') == q.gk or not q.spots == q.spots]
        if len(c) > 1: c = [x for x in c if X.current_club_domestic_competition_id[x] == q.code] or c
        if len(c) == 1 and (' ' in k or X.current_club_domestic_competition_id[c[0]] == q.code): tm[i] = c[0]
    # Elke club krijgt de naam die hij al had: de oude club van de meeste gekoppelde spelers.
    cur['tm'] = pd.Series(tm); cur['old'] = cur.tm.map(old)
    names = {}
    for (code, team), g in cur.groupby(['code', 'team']):
        v = g.old.dropna().value_counts()
        names[code, team] = next((n for n in v.index[:3] if SequenceMatcher(None, norm(club_name(n)), norm(team)).ratio() > .62 or set(norm(n).split()) & {w for w in norm(team).split() if len(w) > 4}), None)
    cur['club'] = [TEAM.get(t) or (club_name(names[c, t]) if names[c, t] else t) for c, t in zip(cur.code, cur.team)]
    if '--report' in sys.argv: print('clubnamen zonder koppeling:', sorted(t for (_, t), n in names.items() if not n and t not in TEAM))
    # Rest: bijna dezelfde naam, en vorig seizoen al bij dezelfde club of in dezelfde competitie.
    used = set(tm.values()); near = {}
    for i, q in cur[cur.tm.isna()].iterrows():
        k = norm(q['name']); pool = X[~X.index.isin(used) & (X.last_season >= 2024) & ((X.current_club_domestic_competition_id == q.code) | (old == names[q.code, q.team]))]
        sc = sorted(((max(SequenceMatcher(None, k, y).ratio(), .9 * (set(k.split()) <= set(y.split()) or set(y.split()) <= set(k.split())) if ' ' in k and ' ' in y else 0), x) for x, y in pool.k.items()), reverse=True)
        if sc and sc[0][0] >= .84 and (len(sc) < 2 or sc[0][0] - sc[1][0] > .04) and ((X.sub_position[sc[0][1]] == 'Goalkeeper') == q.gk or not isinstance(q.spots, dict)): near[i] = sc[0][1]; used.add(sc[0][1])
    if '--report' in sys.argv: print('op bijna gelijke naam gekoppeld:', len(near), [(cur.name[i], X.name[x]) for i, x in near.items() if cur.code[i] == 'NL1'])
    cur['tm'] = cur.tm.fillna(pd.Series(near, dtype=float))
    # Eredivisie: wie hoort bij een selectie zonder minuten, en wie is alweer weg?
    B = json.loads((NOW / 'eredivisie-bootstrap.json').read_text()); club = {t['id']: FANTASY.get(t['name'], t['name']) for t in B['teams']}
    assert set(club.values()) == set(cur.club[cur.code == 'NL1']), set(club.values()) ^ set(cur.club[cur.code == 'NL1'])
    nl = cur[cur.code == 'NL1']; key = {(norm(n), c) for n, c in zip(nl.name, nl.club)} | {(X.k[int(t)], c) for t, c in zip(nl.tm, nl.club) if t == t}; seen, extra, left = set(cur.tm.dropna()), {}, set()
    for e in B['elements']:
        k, c = norm(e['first_name'] + ' ' + e['second_name']), club[e['team']]
        if e['status'] == 'u': left.add((k, c)); continue
        if e['minutes'] or (k, c) in key: continue
        m = [x for x in by.get(k, []) if x not in seen and (X.sub_position[x] == 'Goalkeeper') == (e['element_type'] == 1)]
        if len(m) == 1: extra[9 * 10 ** 6 + e['id']] = {'name': X.name[m[0]], 'team': c, 'code': 'NL1', 'minutes': 0, 'goals': 0, 'assists': 0, 'gk': e['element_type'] == 1, 'tm': m[0], 'club': c, 'spots': None, 'bio': None}; seen.add(m[0])
    cur['left'] = [q.code == 'NL1' and ((norm(q['name']), q.club) in left or (q.tm == q.tm and (X.k[int(q.tm)], q.club) in left)) for _, q in cur.iterrows()]
    if '--report' in sys.argv: print('selectie zonder minuten:', len(extra), [(v['name'], v['team']) for v in extra.values()], '\nvertrokken:', cur[cur.left].name.tolist())
    return pd.concat([cur[~cur.left], pd.DataFrame.from_dict(extra, orient='index')])


def estimate(P, cur, raw):
    """Eredivisiespelers zonder marktwaarde (vooral promovendi): rating uit speelminuten en clubniveau, geijkt op wie wel een marktwaarde heeft."""
    K = P[P.n_code == 'NL1']; lvl = K.groupby('n_club').ovr.apply(lambda v: v.nlargest(14).mean())
    A_ = np.c_[np.ones(len(K)), (K.n_minutes / 1500).clip(0, 1), K.n_club.map(lvl), (K.main == 'GK').astype(float)]
    w = np.linalg.lstsq(A_, K.ovr.to_numpy(float), rcond=None)[0]
    print('schatting: gemiddelde fout', round(float(np.abs(A_ @ w - K.ovr).mean()), 1))
    out = []
    for i, q in cur[(cur.code == 'NL1') & ~cur.tm.isin(P.player_id) & (cur.minutes >= 90)].iterrows():
        t = raw.loc[q.tm] if q.tm in raw.index else None; bio = q.bio or {}
        pick = lambda a, b: t[a] if t is not None and t[a] == t[a] else bio.get(b)
        born, land, h = pick('date_of_birth', 'date_of_birth'), pick('country_of_citizenship', 'nationality'), pick('height_in_cm', 'height_cm')
        if not isinstance(born, str) or not isinstance(land, str) or not isinstance(q.spots, dict) and t is None: continue      # niets verzinnen
        sub = t.sub_position if t is not None and t.sub_position in SUB else None
        sp = dict(sorted((q.spots if isinstance(q.spots, dict) else {}).items(), key=lambda x: -x[1])); n = sum(sp.values())
        if not sub and not sp: continue
        pos = positions(sub, {})[0] if sub else [next(iter(sp))]
        pos += [k for k, v in sp.items() if k not in pos and v >= 4 and v / n >= .25 and (k == 'GK') == (pos[0] == 'GK')]
        age = (SNAPSHOT - pd.Timestamp(born[:10])).days / 365.25; gk = pos[0] == 'GK'
        o = int(np.clip(round(float(w @ [1, min(1, q.minutes / 1500), lvl.get(q.club, lvl.min()), gk])), 55, 74))
        pot = max(o, round(o + np.interp(age - 3 * gk, [16, 18, 20, 22, 24, 26, 28], [15, 12, 8.5, 5.5, 2.5, .8, 0])))
        name = t['name'] if t is not None else re.sub(r'(?<= )(Van|De|Der|Den|Ten|Ter)(?= )', lambda m: m[0].lower(), q['name'])
        out.append({'player_id': q.tm if t is not None else 8000000 + i, 'name': name, 'date_of_birth': born, 'country_of_citizenship': {'Kingdom of the Netherlands': 'Netherlands', 'United Kingdom': 'England', "People's Republic of China": 'China'}.get(land, land),
                    'height_in_cm': float(h) if h and float(h) > 155 else np.nan, 'pos': pos[:4], 'share': {k: v / n for k, v in sp.items()} if n else {}, 'main': pos[0], 'age': age, 'ovr': o, 'pot': pot, 'international_caps': 0,
                    'zg': 0, 'za': 0, 'zy': 0, 'n_club': q.club, 'n_code': 'NL1', 'n_minutes': q.minutes, 'n_goals': q.goals, 'n_assists': q.assists})
    print('geschat', len(out)); return pd.DataFrame(out, index=range(10 ** 7, 10 ** 7 + len(out)))


def main():
    P = pd.read_csv(SRC / 'players.csv.gz'); C = pd.read_csv(SRC / 'clubs.csv.gz').set_index('club_id')
    raw, cur = P.drop_duplicates('player_id').set_index('player_id'), current(P, C)
    now = cur.dropna(subset=['tm']).sort_values('minutes', ascending=False).drop_duplicates('tm').set_index('tm')     # alleen wie dit seizoen speelde
    P = P[P.player_id.isin(now.index) & (P.last_season >= 2024) & P.market_value_in_eur.notna() & P.sub_position.isin(SUB) & P.country_of_citizenship.notna() & P.date_of_birth.notna()
          & ~P.player_id.isin(EXCLUDE)].drop_duplicates('player_id').copy()
    P['height_in_cm'] = P.height_in_cm.where(P.height_in_cm.between(155, 212))
    for c in ('club', 'code', 'minutes', 'goals', 'assists'): P['n_' + c] = P.player_id.map(now[c])
    ap = pd.read_csv(SRC / 'appearances.csv.gz', usecols=['player_id', 'date', 'competition_id', 'yellow_cards', 'goals', 'assists', 'minutes_played'])
    ap = ap[ap.player_id.isin(P.player_id) & ~ap.competition_id.isin(NATIONAL) & (ap.date >= '2024-07-01')]
    cols = ['minutes_played', 'goals', 'assists', 'yellow_cards']
    two, one = ap.groupby('player_id')[cols].sum(), ap[ap.date >= SEASON].groupby('player_id')[cols].sum()
    ln = pd.read_csv(SRC / 'game_lineups.csv.gz', usecols=['date', 'player_id', 'type', 'position'])
    ln = ln[(ln.type == 'starting_lineup') & (ln.date >= '2024-07-01') & ln.player_id.isin(P.player_id)]
    starts = {k: dict(g.value_counts()) for k, g in ln.groupby('player_id').position}

    P['age'] = (SNAPSHOT - pd.to_datetime(P.date_of_birth)).dt.days / 365.25
    ps = [positions(s, starts.get(i, {})) for i, s in zip(P.player_id, P.sub_position)]
    P['pos'], P['share'] = [x[0] for x in ps], [x[1] for x in ps]
    P['main'] = P.pos.str[0]
    for c in cols: P[c] = P.player_id.map(two[c]).fillna(0)
    P['m1'] = P.player_id.map(one.minutes_played); P['g1'] = P.player_id.map(one.goals); P['a1'] = P.player_id.map(one.assists)
    grp = P.main.str.replace(r'^[RL]', '', regex=True).replace({'WB': 'B'})
    # Frequenties per 90 minuten, richting het positiegemiddelde getrokken bij weinig speeltijd.
    n90 = P.minutes_played / 90
    for c, k in [('goals', 'zg'), ('assists', 'za'), ('yellow_cards', 'zy')]:
        mean = grp.map(P.groupby(grp)[c].sum() / (P.groupby(grp).minutes_played.sum() / 90))
        rate = (P[c] + mean * 12) / (n90 + 12)
        seen = n90 > 5
        sd = grp.map(rate[seen].groupby(grp[seen]).std())
        P[k] = np.where(seen, ((rate - mean) / sd).clip(-2.2, 2.6), 0)
    hz = ((P.height_in_cm - grp.map(P.height_in_cm.groupby(grp).mean())) / 5.8).clip(-2.5, 2.5).fillna(0)

    gk = P.main == 'GK'
    val = np.log10(P.market_value_in_eur) + np.interp(P.age - np.where(gk, 3.5, 0), AGE_X, AGE_Y) + P.current_club_domestic_competition_id.map(lambda c: LEAGUES[c][1] if c in LEAGUES else 0)
    val += np.where(gk, .16, np.where(P.main.isin(['CB', 'RB', 'LB', 'DM', 'RWB', 'LWB']), .05, 0))
    past = (np.log10(P.highest_market_value_in_eur.fillna(P.market_value_in_eur)) - np.log10(P.market_value_in_eur)).clip(0, 1.2)
    val += np.where(P.age > 29, past * .12, 0)
    base = np.interp(val, VAL_X, VAL_Y)
    known = P.current_club_domestic_competition_id.isin(ap.competition_id.unique()) & P.m1.notna()
    base += np.where(known, ((P.m1.fillna(0) / 2600).clip(0, 1.3) - .65) * 1.4, 0)
    att = P.main.isin(['ST', 'RW', 'LW', 'AM'])
    base += np.where(att, P.zg * .55 + P.za * .3, np.where(gk, 0, P.za * .2 + P.zg * .1))
    P['ovr'] = np.clip(np.round(base), 45, 94).astype(int)
    growth = np.interp(P.age - np.where(gk, 3, 0), [16, 18, 20, 22, 24, 26, 28], [15, 12, 8.5, 5.5, 2.5, .8, 0])
    P['pot'] = np.maximum(P.ovr, np.minimum(95, np.round(P.ovr + growth * np.interp(P.ovr, [60, 90], [1.05, .55])))).astype(int)

    P = pd.concat([P, estimate(P, cur, raw)]); hz = hz.reindex(P.index).fillna(0)
    # Fysieke kenmerken volgen leeftijd en lengte; het verschil met de rating wordt vooral in de vaardigheden verwerkt.
    give = np.array([.3, 1, 1, 1, 1, .5, 1, 1, 1, 1])
    rows, nl = [], []
    for (_, r), h in zip(P.iterrows(), hz):
        lg = r.n_code
        skip = r.ovr < (MIN_NL if lg == 'NL1' else MIN_TOP if lg in TOP_LEAGUES else MIN_REST)
        if skip and lg != 'NL1': continue
        # Profiel is een mix van de posities waarop iemand echt speelt; de hoofdpositie weegt minstens 55%.
        mix = {k: v for k, v in r['share'].items() if k in SHAPE and (k == 'GK') == (r.main == 'GK')}
        t = sum(mix.values()); s = SHAPE[r.main] * (.55 if t else 1)
        for k, v in mix.items(): s = s + SHAPE[k] * .45 * v / t
        d = dict.fromkeys(A, 0.0); age = r.age
        d['pac'] += -max(0, age - 27) * 1.25 + max(0, 24 - age) * .7 - h * 2.4
        d['ins'] += np.clip((age - 26) * .55, -4.5, 5) + min(3, (r.international_caps or 0) / 35 if r.international_caps == r.international_caps else 0)
        d['phy'] += h * 3.4 - max(0, 22 - age) * 1.2 - max(0, age - 33) * .8 + r.zy * 1.1
        d['dri'] += -h * 1.9 + max(0, 23 - age) * .5 - max(0, age - 31) * .6 + r.za * .8
        d['def'] += r.zy * .8 + (h * .8 if r.main == 'CB' else 0)
        d['fin'] += r.zg * 3.2; d['sho'] += r.zg * 2.3 + r.za * .4
        d['pas'] += r.za * 2.7; d['tec'] += r.za * 1.5 - h * .8
        if r.main == 'GK': d = {k: v * .5 for k, v in d.items()}; d['gk'] = 0
        x = r.ovr + s + np.array([d[k] for k in A])
        w = np.array([W[r.main].get(k, 0) for k in A]) / 100
        if r.main != 'GK': x[9] = 8
        for _ in range(30):
            x = np.clip(x, 8, 97); gap = r.ovr - w @ x
            x += gap * give * 1.1 if r.main == 'GK' else gap * np.append(give[:9], 0) * 1.1
        x = np.clip(np.round(x), 8, 97).astype(int)
        rec = {
            'id': int(r.player_id), 'n': r['name'].strip(), 'b': str(r.date_of_birth)[:10], 'nat': NAT.get(r.country_of_citizenship, r.country_of_citizenship),
            'club': r.n_club, 'lg': LEAGUES[lg][0], 'h': int(r.height_in_cm) if r.height_in_cm == r.height_in_cm else None, 'p': r.pos, 'o': int(r.ovr), 'pot': int(r.pot), 's': x.tolist(),
            'f': [int(r.n_minutes), int(r.n_goals), int(r.n_assists)]}
        if not skip: rows.append(rec)
        # Eredivisie-vijver: volledige selecties, zonder ondergrens.
        if lg == 'NL1': nl.append(rec)
    (ROOT / 'data').mkdir(exist_ok=True)
    for name, part in (('players', rows), ('eredivisie', nl)):
        part.sort(key=lambda q: (-q['o'], q['id']))
        # Wie uit de vijver verdwijnt, blijft met x=1 in het bestand: niet meer te trekken, maar lopende spellen kunnen hem nog vinden.
        f = ROOT / f'data/{name}.json'; ids = {q['id'] for q in part}
        gone = [{**q, 'x': 1} for q in (json.loads(f.read_text()) if f.exists() else []) if q['id'] not in ids]
        print(name, len(part), 'verdwenen', len(gone), [(q['n'], q['o']) for q in gone if 'x' in q][:40]); part = part + gone
        (ROOT / f'data/{name}.json').write_text('[\n' + ',\n'.join(json.dumps(q, ensure_ascii=False, separators=(',', ':')) for q in part) + '\n]\n')
    if '--report' in sys.argv:
        D = pd.DataFrame(rows); D['m'] = D.p.str[0]
        print(D.lg.value_counts().to_string()); print(D.m.value_counts().to_dict()); print(pd.Series([y for q in D.p for y in q]).value_counts().to_dict())
        print((D.o // 5 * 5).value_counts().sort_index().to_dict(), 'neven', (D.p.str.len() > 1).mean().round(2))
        for m in W: print(m, '; '.join(f"{q.n} {q.o}" for q in D[D.m == m].head(9).itertuples()))
        f = lambda n: print(D[D.n.isin(n)][['n', 'b', 'club', 'p', 'o', 'pot', 's', 'f']].to_string())
        print(A); f(['Lionel Messi', 'Cristiano Ronaldo', 'Virgil van Dijk', 'Erling Haaland', 'Mohamed Salah', 'Luka Modric', 'Cody Gakpo', 'Memphis Depay', 'Denzel Dumfries', 'Kevin De Bruyne', 'Joshua Kimmich', 'Thibaut Courtois', 'Lamine Yamal', 'Harry Kane', 'Neymar'])
        print(sorted(set(D.nat) - set(NAT.values()))); print(D.club.drop_duplicates().tolist())
        none = [q.n for q in D[(D.o > 78)].itertuples() if q.id not in starts and q.lg not in ('Major League Soccer', 'Saudi Pro League', 'Brasileirão', 'Liga MX')]; print('geen basisplaats sinds 2024:', none)


main()
