#!/usr/bin/env python3
"""Tecnogames: calendario de estrenos (videojuegos y películas de cine).

Lo usa peticiones.py cuando el issue trae uno de estos tipos:

    tipo: estreno-juego      nombre: Grand Theft Auto VI
    tipo: estreno-pelicula   nombre: Dune: Parte Tres
    tipo: estreno-eliminar   juego: <id del estreno>   nombre: <título>

  - estreno-juego:    IGDB (si están las claves IGDB_CLIENT_ID e IGDB_CLIENT_SECRET) y, si no hay claves o no
                      lo encuentra, Steam y después PlayStation Store. Todo en español (lo que venga en inglés
                      se traduce).
  - estreno-pelicula: Filmaffinity (ficha, fecha de estreno en España, póster y tráiler).

Los datos se guardan en data/estrenos.js y las portadas en img/estrenos/.
"""
import datetime as dt
import io
import json
import html
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

import peticiones as P

DATOS = P.RAIZ / 'data' / 'estrenos.js'
IMG = P.RAIZ / 'img' / 'estrenos'
FA = 'https://www.filmaffinity.com'
UA_NAV = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
          'Chrome/126.0.0.0 Safari/537.36')

CABECERA = '''/* Tecnogames: calendario de estrenos (videojuegos y películas).
   Lo normal es no tocar este archivo a mano: el botón «Añadir» del calendario lo actualiza solo
   (.github/workflows/peticiones.yml). Tiene que seguir siendo JSON válido.
   "fecha" va en formato AAAA-MM-DD; "precision" dice si la fecha es exacta ("dia") o aproximada ("mes", "trim", "anio", "tbd"). */
'''


def log(*a):
    P.log(*a)


def hoy():
    return dt.date.today()


# ---------------------------------------------------------------- datos

def leer():
    if not DATOS.exists():
        return []
    t = DATOS.read_text(encoding='utf-8')
    k = t.index('window.TG_ESTRENOS')
    i = t.index('[', k)
    j = t.rindex(']') + 1
    return json.loads(t[i:j])


def escribir(lista):
    out = [CABECERA.rstrip('\n'), 'window.TG_ESTRENOS = [']
    for i, e in enumerate(lista):
        out.append('  %s%s' % (json.dumps(e, ensure_ascii=False), ',' if i < len(lista) - 1 else ''))
    out.append('];')
    DATOS.parent.mkdir(parents=True, exist_ok=True)
    DATOS.write_text('\n'.join(out) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- fechas

DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']


def _mes(nombre):
    k = P.norm(nombre)[:3]
    return P.MESES.get(k)


def fin_de_periodo(y, m=None, trim=None):
    """Último día del mes, trimestre o año (para ordenar las fechas aproximadas detrás de las exactas)."""
    if trim:
        m = trim * 3
    if m is None:
        return dt.date(y, 12, 31)
    nxt = dt.date(y + (m == 12), m % 12 + 1, 1)
    return nxt - dt.timedelta(days=1)


def parsear_fecha(txt):
    """Texto de fecha (en español o en inglés) -> (AAAA-MM-DD, precisión). Precisión: dia, mes, trim, anio, tbd."""
    s = (txt or '').strip()
    if not s:
        return '', 'tbd'
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', s)
    if m:
        try:
            return dt.date(int(m.group(3)), int(m.group(2)), int(m.group(1))).isoformat(), 'dia'
        except ValueError:
            pass
    m = re.search(r'(\d{1,2})\s+(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóú]+)\.?,?\s+(?:de\s+)?(\d{4})', s)
    if m and _mes(m.group(2)):
        try:
            return dt.date(int(m.group(3)), _mes(m.group(2)), int(m.group(1))).isoformat(), 'dia'
        except ValueError:
            pass
    m = re.search(r'([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})', s)
    if m and _mes(m.group(1)):
        try:
            return dt.date(int(m.group(3)), _mes(m.group(1)), int(m.group(2))).isoformat(), 'dia'
        except ValueError:
            pass
    m = re.search(r'\bQ([1-4])\s+(\d{4})', s, re.I) or re.search(r'(\d)\.?\S{0,3}\s+trimestre\s+(?:de\s+)?(\d{4})', s, re.I)
    if m:
        return fin_de_periodo(int(m.group(2)), trim=int(m.group(1))).isoformat(), 'trim'
    m = re.search(r'([A-Za-zÁÉÍÓÚáéíóú]+)\.?\s+(?:de\s+)?(\d{4})', s)
    if m and _mes(m.group(1)):
        return fin_de_periodo(int(m.group(2)), m=_mes(m.group(1))).isoformat(), 'mes'
    m = re.search(r'\b(20\d\d)\b', s)
    if m:
        return fin_de_periodo(int(m.group(1))).isoformat(), 'anio'
    return '', 'tbd'


def texto_fecha(f, precision):
    if not f or precision == 'tbd':
        return 'Por anunciar'
    y, m, d = (int(x) for x in f.split('-'))
    if precision == 'dia':
        return '%d de %s de %d' % (d, P.NOMBRES[m - 1], y)
    if precision == 'mes':
        return '%s de %d' % (P.NOMBRES[m - 1], y)
    if precision == 'trim':
        return '%s trimestre de %d' % (['Primer', 'Segundo', 'Tercer', 'Cuarto'][(m - 1) // 3], y)
    return str(y)


def fecha_de_cabecera(txt, ref=None, futura=True):
    """'viernes, 11 de diciembre' -> fecha completa. Sin año en el texto: se elige el año por el día de la semana
    (si viene) o, si no, la ocurrencia más cercana a hoy (la próxima si 'futura')."""
    ref = ref or hoy()
    m = re.search(r'(?:(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo),?\s*)?(\d{1,2})\s+de\s+([a-záéíóú]+)', (txt or '').lower())
    if not m or not _mes(m.group(3)):
        return None
    wd = DIAS.index(P.norm(m.group(1))) if m.group(1) else None
    mes, dia = _mes(m.group(3)), int(m.group(2))
    cand = []
    for y in range(ref.year - 1, ref.year + 3):
        try:
            f = dt.date(y, mes, dia)
        except ValueError:
            continue
        if wd is not None and f.weekday() != wd:
            continue
        cand.append(f)
    if not cand:
        return None
    if wd is None and futura:
        fut = [f for f in cand if f >= ref - dt.timedelta(days=7)]
        if fut:
            return min(fut)
    return min(cand, key=lambda f: abs((f - ref).days))


# ---------------------------------------------------------------- texto y traducción

_GOOGLE_MAL = [False]


def _traducir_mymemory(texto):
    """Respaldo: MyMemory (gratuito, frases de hasta ~450 caracteres). Devuelve None si no pudo."""
    out = []
    try:
        for frase in re.split(r'(?<=[.!?])\s+', texto[:1200]):
            if not frase.strip():
                continue
            u = 'https://api.mymemory.translated.net/get?' + urllib.parse.urlencode({'q': frase[:450], 'langpair': 'en|es'})
            r = json.loads(P.http(u, tries=2).decode('utf-8'))
            t = (r.get('responseData') or {}).get('translatedText') or ''
            if not t or 'MYMEMORY' in t.upper() or 'QUERY LENGTH' in t.upper():
                return None
            out.append(html.unescape(t))
            time.sleep(0.4)
    except Exception as e:  # noqa: BLE001
        log('  MyMemory tampoco:', e)
        return None
    return ' '.join(out) or None


def traducir(texto, origen='auto'):
    """Traduce al español: primero con el traductor público de Google y, si corta (429) o falla, con MyMemory.
    Si ninguno responde devuelve el texto como estaba."""
    texto = (texto or '').strip()
    if not texto:
        return ''
    partes, actual = [], ''
    for frase in re.split(r'(?<=[.!?])\s+', texto):
        if len(actual) + len(frase) > 900 and actual:
            partes.append(actual)
            actual = ''
        actual = (actual + ' ' + frase).strip()
    if actual:
        partes.append(actual)
    if not _GOOGLE_MAL[0]:
        out = []
        try:
            for p in partes[:5]:
                u = 'https://translate.googleapis.com/translate_a/single?' + urllib.parse.urlencode(
                    {'client': 'gtx', 'sl': origen, 'tl': 'es', 'dt': 't', 'q': p})
                r = json.loads(P.http(u, tries=1).decode('utf-8'))
                out.append(''.join(x[0] for x in r[0] if x and x[0]))
            return ' '.join(out)
        except Exception as e:  # noqa: BLE001
            log('  Google no traduce (se usa el respaldo):', str(e)[:120])
            _GOOGLE_MAL[0] = True
    es = _traducir_mymemory(texto)
    return es if es else texto


def recortar(s, n):
    return P.limpio(s, n)


# ---------------------------------------------------------------- imágenes

def bajar(urls, headers=None):
    from PIL import Image
    for u in urls:
        try:
            im = Image.open(io.BytesIO(P.http(u, headers=headers, tries=2))).convert('RGB')
            if im.width >= 120:
                log('  imagen', u[:110], im.size)
                return im
        except Exception as e:  # noqa: BLE001
            log('  sin imagen en', u[:110], e)
    return None


def guardar_portada(im, eid):
    """Portada grande (máx. 640 px de ancho) y miniatura 3:4 para los círculos del calendario."""
    from PIL import ImageOps
    grande = im.copy()
    grande.thumbnail((640, 960))
    mini = ImageOps.fit(im, (150, 200), method=1, centering=(0.5, 0.3))
    if not P.PRUEBA:
        IMG.mkdir(parents=True, exist_ok=True)
        grande.save(IMG / ('%s.jpg' % eid), quality=84, optimize=True, progressive=True)
        mini.save(IMG / ('%s-mini.jpg' % eid), quality=82, optimize=True, progressive=True)
    return 'img/estrenos/%s.jpg' % eid, 'img/estrenos/%s-mini.jpg' % eid


def id_libre(lista, base):
    ids = {e['id'] for e in lista}
    eid, n = base, 2
    while eid in ids:
        eid = '%s-%d' % (base, n)
        n += 1
    return eid


# ---------------------------------------------------------------- videojuegos: IGDB

PLATAFORMAS = {
    'pc (microsoft windows)': 'PC', 'mac': 'Mac', 'linux': 'Linux', 'playstation 5': 'PS5', 'playstation 4': 'PS4',
    'playstation vr2': 'PS VR2', 'xbox series x|s': 'Xbox Series X|S', 'xbox one': 'Xbox One',
    'nintendo switch': 'Switch', 'nintendo switch 2': 'Switch 2', 'ios': 'iOS', 'android': 'Android',
}
GENEROS = {
    'role-playing (rpg)': 'Rol', 'shooter': 'Disparos', 'adventure': 'Aventura', 'strategy': 'Estrategia',
    'real time strategy (rts)': 'Estrategia en tiempo real', 'turn-based strategy (tbs)': 'Estrategia por turnos',
    'simulator': 'Simulación', 'sport': 'Deportes', 'racing': 'Carreras', 'fighting': 'Lucha',
    'platform': 'Plataformas', 'puzzle': 'Puzle', "hack and slash/beat 'em up": 'Acción y combate',
    'indie': 'Indie', 'arcade': 'Arcade', 'tactical': 'Táctico', 'visual novel': 'Novela visual',
    'card & board game': 'Cartas y tablero', 'music': 'Música', 'moba': 'MOBA', 'point-and-click': 'Point-and-click',
    'quiz/trivia': 'Preguntas y respuestas',
}


def igdb_claves():
    cid = os.environ.get('IGDB_CLIENT_ID', '').strip()
    sec = os.environ.get('IGDB_CLIENT_SECRET', '').strip()
    return (cid, sec) if cid and sec else (None, None)


def igdb_token(cid, sec):
    u = 'https://id.twitch.tv/oauth2/token?' + urllib.parse.urlencode(
        {'client_id': cid, 'client_secret': sec, 'grant_type': 'client_credentials'})
    return json.loads(P.http(u, data=b'', tries=2).decode('utf-8'))['access_token']


def igdb_buscar(nombre):
    """Mejor resultado de IGDB para el nombre, o None si no hay claves o no aparece."""
    cid, sec = igdb_claves()
    if not cid:
        log('  sin claves de IGDB (IGDB_CLIENT_ID / IGDB_CLIENT_SECRET): salto este paso')
        return None
    try:
        tok = igdb_token(cid, sec)
    except Exception as e:  # noqa: BLE001
        log('  IGDB no me deja entrar:', e)
        return None
    campos = ('name,summary,first_release_date,cover.image_id,videos.video_id,videos.name,genres.name,platforms.name,'
              'involved_companies.developer,involved_companies.publisher,involved_companies.company.name,'
              'release_dates.date,release_dates.human,hypes,rating_count,url,version_parent')
    mejor, mejor_n = None, 0
    for term in P.variantes(nombre):
        q = 'search "%s"; fields %s; limit 12;' % (term.replace('"', ' '), campos)
        try:
            res = json.loads(P.http('https://api.igdb.com/v4/games', data=q.encode('utf-8'), headers={
                'Client-ID': cid, 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json',
                'Content-Type': 'text/plain'}, tries=2).decode('utf-8'))
        except Exception as e:  # noqa: BLE001
            log('  IGDB no responde:', e)
            return None
        for g in res:
            n = P.puntuacion(g.get('name', ''), nombre)
            if g.get('version_parent'):
                n -= 0.15
            if any(w in P.norm(g.get('name', '')).split() for w in P.EDICIONES):
                n -= 0.08
            n += min(0.05, ((g.get('hypes') or 0) + (g.get('rating_count') or 0)) / 4000)
            log('  igdb candidato %.2f · %s (%s) [%s]' % (n, g.get('name'), g.get('id'), term))
            if n > mejor_n:
                mejor, mejor_n = g, n
        if mejor and mejor_n >= 0.85:
            break
    return mejor if mejor and mejor_n >= 0.5 else None


def igdb_datos(g):
    """IGDB -> dict común de estreno de videojuego (sin imágenes descargadas)."""
    fr = g.get('first_release_date')
    human, f_iso = '', ''
    if fr:
        f_iso = dt.datetime.fromtimestamp(fr, dt.timezone.utc).date().isoformat()
        for r in g.get('release_dates') or []:
            if r.get('date') == fr and r.get('human'):
                human = r['human']
                break
    fecha_, prec = parsear_fecha(human) if human else (f_iso, 'dia' if f_iso else 'tbd')
    if human and prec == 'tbd' and f_iso:
        fecha_, prec = f_iso, 'dia'
    if not fr:
        h = next((r.get('human') for r in g.get('release_dates') or [] if r.get('human')), '')
        fecha_, prec = parsear_fecha(h)
    emp = g.get('involved_companies') or []
    devs = [e['company']['name'] for e in emp if e.get('developer') and (e.get('company') or {}).get('name')]
    pubs = [e['company']['name'] for e in emp if e.get('publisher') and (e.get('company') or {}).get('name')]
    plats, vistos = [], set()
    for x in g.get('platforms') or []:
        n = PLATAFORMAS.get((x.get('name') or '').lower(), x.get('name'))
        if n and n not in vistos:
            vistos.add(n)
            plats.append(n)
    gens = []
    for x in g.get('genres') or []:
        n = GENEROS.get((x.get('name') or '').lower(), x.get('name'))
        if n and n not in gens:
            gens.append(n)
    vids = g.get('videos') or []
    vid = next((v for v in vids if re.search(r'trailer|tr[aá]iler|reveal|gameplay', v.get('name') or '', re.I)), vids[0] if vids else None)
    cover = (g.get('cover') or {}).get('image_id')
    return {
        'titulo': P.limpio(g.get('name', '')), 'fecha': fecha_, 'precision': prec, 'devs': devs[:2], 'pubs': pubs[:2],
        'generos': gens[:3], 'plataformas': plats[:6],
        'sinopsis': g.get('summary') or '', 'sinopsis_en_ingles': True,
        'portadas': ['https://images.igdb.com/igdb/image/upload/t_cover_big_2x/%s.jpg' % cover,
                     'https://images.igdb.com/igdb/image/upload/t_cover_big/%s.jpg' % cover] if cover else [],
        'trailer': {'tipo': 'youtube', 'id': vid['video_id'], 'titulo': vid.get('name') or 'Tráiler'} if vid and vid.get('video_id') else None,
        'enlace': g.get('url') or '', 'fuente': 'IGDB', 'ref': {'igdb': g.get('id')},
    }


# ---------------------------------------------------------------- videojuegos: Steam y PlayStation (si no hay IGDB)

def steam_estreno(nombre):
    s = P.steam_buscar(nombre)
    ficha = P.steam_ficha(s['id']) if s else None
    if not ficha:
        return None
    d = P.steam_datos(s, ficha)
    f_iso, prec = parsear_fecha((ficha.get('release_date') or {}).get('date', ''))
    if (ficha.get('release_date') or {}).get('coming_soon') and prec == 'tbd':
        f_iso, prec = '', 'tbd'
    mov = ficha.get('movies') or []
    m0 = next((m for m in mov if m.get('highlight')), mov[0] if mov else None)
    trailer = None
    if m0:
        url = (m0.get('mp4') or {}).get('max') or (m0.get('webm') or {}).get('max')
        if url:
            trailer = {'tipo': 'mp4', 'url': url.replace('http://', 'https://'), 'poster': (m0.get('thumbnail') or '').replace('http://', 'https://'),
                       'titulo': P.limpio(m0.get('name') or 'Tráiler')}
    return {
        'titulo': d['titulo'], 'fecha': f_iso, 'precision': prec, 'devs': d['devs'], 'pubs': d['pubs'], 'generos': d['generos'],
        'plataformas': d['plataformas'], 'sinopsis': d['desc'], 'sinopsis_en_ingles': False, 'portadas': d['imagenes']['capsula'],
        'trailer': trailer, 'enlace': 'https://store.steampowered.com/app/%s/' % d['valor'], 'fuente': 'Steam',
        'ref': {'steam': d['valor']},
    }


def ps_estreno(nombre):
    x = P.ps_buscar(nombre)
    if not x:
        return None
    d = P.ps_datos(x)
    f_iso, prec = parsear_fecha(d.get('largo') or '')
    return {
        'titulo': d['titulo'], 'fecha': f_iso, 'precision': prec, 'devs': d['devs'], 'pubs': d['pubs'], 'generos': d['generos'],
        'plataformas': d['plataformas'], 'sinopsis': d['desc'], 'sinopsis_en_ingles': False, 'portadas': d['imagenes']['capsula'],
        'trailer': None, 'enlace': P.PS_WEB + urllib.parse.quote(d['valor']), 'fuente': 'PlayStation Store', 'ref': {'playstation': d['valor']},
    }


# ---------------------------------------------------------------- videojuegos y eventos: Releases.com

RL = 'https://www.releases.com'
GENEROS_RL = {
    'action': 'Acción', 'adventure': 'Aventura', 'rpg': 'Rol', 'jrpg': 'JRPG', 'indie': 'Indie', 'metroidvania': 'Metroidvania',
    'platformer': 'Plataformas', 'open world': 'Mundo abierto', 'hack and slash': 'Hack and slash', 'horror': 'Terror',
    'simulation': 'Simulación', 'strategy': 'Estrategia', 'puzzle': 'Puzles', 'racing': 'Carreras', 'sports': 'Deportes',
    'shooter': 'Disparos', 'fps': 'Disparos en primera persona', 'fighting': 'Lucha', 'roguelike': 'Roguelike',
    'survival': 'Supervivencia', 'stealth': 'Sigilo', 'arcade': 'Arcade', 'sandbox': 'Sandbox', 'card game': 'Cartas',
    'visual novel': 'Novela visual', 'dating sim': 'Simulación de citas', 'crafting': 'Crafteo', 'soulslike': 'Soulslike',
    'souls like': 'Soulslike', 'city builder': 'Construcción de ciudades', 'tower defense': 'Defensa de torres',
    'rhythm': 'Ritmo', 'music': 'Música', 'party': 'Fiesta', 'turn based': 'Por turnos', 'tactical': 'Táctico',
    'beat em up': 'Beat em up', 'farming': 'Granjas', 'driving': 'Conducción', 'mmo': 'MMO', 'moba': 'MOBA',
    'comedy': 'Comedia', 'drama': 'Drama', 'thriller': 'Suspense', 'sci fi': 'Ciencia ficción', 'fantasy': 'Fantasía',
}
PLAT_RL = {
    'switch 2': 'Nintendo Switch 2', 'switch': 'Nintendo Switch', 'xbox series x': 'Xbox Series X|S', 'xbox series s': 'Xbox Series X|S',
    'pc early access': 'PC (acceso anticipado)', 'ps5': 'PlayStation 5', 'ps4': 'PlayStation 4',
}
ORDEN_PLAT = ['PC', 'PC (acceso anticipado)', 'PlayStation 5', 'PlayStation 4', 'Xbox Series X|S', 'Xbox One', 'Nintendo Switch 2', 'Nintendo Switch']


def rl_abrir(ruta):
    url = ruta if ruta.startswith('http') else RL + ruta
    ultimo = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA_NAV, 'Accept': 'text/html,application/xhtml+xml',
                                                       'Accept-Language': 'en-US,en;q=0.8'})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as ex:
            ultimo = ex
            log('  Releases.com HTTP', ex.code, url[:110])
            if ex.code in (403, 404):
                break
        except Exception as ex:  # noqa: BLE001
            ultimo = ex
            log('  error de red', url[:110], ex)
        time.sleep(2 + i * 3)
    raise RuntimeError('No se pudo abrir Releases.com (%s)' % ultimo)


def rl_slug_de(nombre):
    """Si el usuario pega una dirección de Releases.com, devuelve el slug; si no, ''."""
    m = re.search(r'releases\.com/p/([a-z0-9\-]+)', nombre or '', re.I)
    return m.group(1).lower() if m else ''


def rl_candidatos(nombre):
    s = rl_slug_de(nombre)
    if s:
        return [s]
    base = re.sub(r'[\'’`]', '', nombre.lower())
    base = re.sub(r'[^a-z0-9]+', '-', base).strip('-')
    c = [base]
    if base.startswith('the-'):
        c.append(base[4:])
    else:
        c.append('the-' + base)
    sin_subt = re.sub(r'[^a-z0-9]+', '-', re.sub(r'[\'’`]', '', re.split(r'[:\-–]', nombre.lower())[0])).strip('-')
    if sin_subt and sin_subt not in c:
        c.append(sin_subt)
    return [x for x in c if x][:4]


def _plataforma_rl(n):
    k = P.norm(n)
    if k in PLAT_RL:
        return PLAT_RL[k]
    return n.strip()


def rl_ficha(h):
    """Ficha de un producto de Releases.com (juego o evento) -> dict, o None si no existe."""
    sp = soup(h)
    t = sp.select_one('h1.RWP-Product-MainInfoView-Name') or sp.find('h1')
    nombre = P.limpio(t.get_text()) if t else ''
    if not nombre or nombre.lower() == 'product not found':
        return None
    tipo = P.limpio((sp.select_one('.RWP-Product-MainInfoView-MetaType') or sp.new_tag('x')).get_text())
    fechas, plats = [], []
    for it in sp.select('.RWP-Product-ReleaseInfoView-DateListItem'):
        n = it.select_one('.RWP-Product-ReleaseInfoView-Item')
        d = it.select_one('.RWP-Product-ReleaseInfoView-ItemReleaseDate')
        if not n or not d:
            continue
        pn = P.limpio(n.get_text())
        txt = P.limpio(d.get_text()).replace('*', '').strip()
        if re.search(r'pre-?order|reserva', pn, re.I):
            continue
        iso, prec = parsear_fecha(txt)
        fechas.append((iso, prec, txt))
        plats.append(_plataforma_rl(pn))
    dias = sorted(f for f in fechas if f[1] == 'dia')
    if dias:
        fecha, prec = dias[0][0], 'dia'
    else:
        otros = sorted((f for f in fechas if f[0]), key=lambda f: f[0])
        fecha, prec = (otros[0][0], otros[0][1]) if otros else ('', 'tbd')
    vistos = []
    for pn in plats:
        if pn not in vistos:
            vistos.append(pn)
    vistos.sort(key=lambda x: ORDEN_PLAT.index(x) if x in ORDEN_PLAT else 99)
    etiquetas = [P.limpio(a.get_text()) for a in sp.select('.RWP-Product-MainInfoView-Tag')]
    generos = []
    for e in etiquetas:
        g = GENEROS_RL.get(P.norm(e))
        if g and g not in generos:
            generos.append(g)
    res = sp.select_one('.RWP-Product-MainInfoView-SummaryLong') or sp.select_one('.RWP-Product-MainInfoView-SummaryShort')
    resumen = P.limpio(res.get_text()) if res else ''
    img = sp.select_one('img.RWP-Product-MainInfoView-Img')
    portada = ''
    if img:
        portada = img.get('src') or img.get('data-src') or ''
    if not portada:
        m = re.search(r'https://cdn\.releases\.com/img/image/[0-9a-f\-]+\.(?:jpg|jpeg|png|webp)(?:/\d+)?', h)
        portada = m.group(0) if m else ''
    portadas = []
    if portada:
        base = re.sub(r'/\d+$', '', portada.split('?')[0])
        portadas = [base + '/600', base + '/400', base]
    videos = []
    for m in re.finditer(r'ytimg\.com/vi/([\w-]{11})/', h):
        if m.group(1) not in videos:
            videos.append(m.group(1))
    enlaces = {}
    for a in sp.select('.RWP-Product-MainInfoView-LinksPanel a'):
        href = a.get('href') or ''
        if href.startswith('http'):
            enlaces[P.limpio(a.get_text())] = href
    return {'titulo': nombre, 'tipo': tipo, 'fecha': fecha, 'precision': prec, 'plataformas': vistos, 'generos': generos,
            'etiquetas': etiquetas, 'resumen': resumen, 'portadas': portadas, 'videos': videos[:5], 'enlaces': enlaces}


def yt_titulo(vid):
    try:
        u = 'https://www.youtube.com/oembed?format=json&url=' + urllib.parse.quote('https://www.youtube.com/watch?v=' + vid, safe='')
        return json.loads(P.http(u, tries=1, timeout=12).decode('utf-8')).get('title') or ''
    except Exception:  # noqa: BLE001
        return ''


def rl_trailer(videos):
    if not videos:
        return None
    mejor = None
    for v in videos[:4]:
        t = yt_titulo(v)
        if t and re.search(r'trailer|tr[aá]iler|teaser|reveal|launch|gameplay|announce', t, re.I) and not re.search(r'review|reaction|análisis', t, re.I):
            return {'tipo': 'youtube', 'id': v, 'titulo': recortar(t, 80)}
        if mejor is None:
            mejor = {'tipo': 'youtube', 'id': v, 'titulo': recortar(t, 80) if t else 'Tráiler'}
    return mejor


def rl_estreno(nombre):
    """Busca el juego en Releases.com por su dirección (slug) y devuelve los datos como los demás orígenes."""
    for slug in rl_candidatos(nombre):
        try:
            h = rl_abrir('/p/' + slug)
        except Exception as ex:  # noqa: BLE001
            log('  Releases.com:', ex)
            return None
        f = rl_ficha(h)
        if not f or not re.search(r'game', f['tipo'], re.I):
            log('  Releases.com: no hay juego en /p/%s' % slug)
            continue
        if not rl_slug_de(nombre) and P.parecido(f['titulo'], nombre) < 0.5:
            log('  Releases.com: «%s» no se parece a «%s»' % (f['titulo'], nombre))
            continue
        return {
            'titulo': f['titulo'], 'fecha': f['fecha'], 'precision': f['precision'], 'devs': [], 'pubs': [], 'generos': f['generos'],
            'plataformas': f['plataformas'], 'sinopsis': f['resumen'], 'sinopsis_en_ingles': True, 'portadas': f['portadas'],
            'trailer': rl_trailer(f['videos']), 'enlace': RL + '/p/' + slug, 'fuente': 'Releases.com', 'ref': {'releases': slug},
        }
    return None



def _fila(k, v):
    return [k, v] if v else None


def montar_juego(lista, nombre, d):
    eid = id_libre(lista, P.slug(d['titulo']))
    sinopsis = d['sinopsis']
    if sinopsis and d.get('sinopsis_en_ingles'):
        en = recortar(sinopsis, 900)
        sinopsis = traducir(en)
        d['sin_traducir'] = sinopsis.strip() == en.strip()
    sinopsis = recortar(sinopsis, 700)
    ficha = [_fila('Lanzamiento', texto_fecha(d['fecha'], d['precision'])),
             _fila('Plataformas', ', '.join(d['plataformas'])),
             _fila('Género', ', '.join(d['generos'])),
             _fila('Desarrolla', P.y_lista(d['devs'])),
             _fila('Edita', P.y_lista([p for p in d['pubs'] if p not in d['devs']]) if d['pubs'] and set(d['pubs']) != set(d['devs']) else ''),
             _fila('Datos de', d['fuente'])]
    e = {'id': eid, 'tipo': 'juego', 'titulo': d['titulo'], 'fecha': d['fecha'], 'precision': d['precision'],
         'fechaTxt': texto_fecha(d['fecha'], d['precision']), 'generos': d['generos'], 'plataformas': d['plataformas'],
         'sinopsis': sinopsis, 'ficha': [f for f in ficha if f]}
    im = bajar(d['portadas'])
    if im is not None:
        e['img'], e['mini'] = guardar_portada(im, eid)
    if d.get('trailer'):
        e['trailer'] = d['trailer']
    e['enlace'] = d['enlace']
    e['fuente'] = d['fuente']
    e.update(d['ref'])
    e['pedido'] = nombre
    e['anadido'] = hoy().isoformat()
    return e


def duplicado(lista, tipo, titulo, ref=None):
    for e in lista:
        if e.get('tipo') != tipo:
            continue
        if ref and any(e.get(k) == v for k, v in ref.items() if v):
            return e
        if P.norm(e.get('titulo', '')) == P.norm(titulo) or P.norm(e.get('pedido', '')) == P.norm(titulo):
            return e
    return None


_EN = set('the and of to is in a for with on as by that it its from his her their who an are be this at or has have will'.split())
_ES = set('el la los las de del que y en un una con por para su sus es se al lo como más pero'.split())


def parece_ingles(texto):
    pal = re.findall(r"[a-zA-Z\u00c0-\u00ff']+", (texto or '').lower())
    if len(pal) < 8:
        return False
    return sum(p in _EN for p in pal) > 1.5 * sum(p in _ES for p in pal) + 1


def retraducir(e):
    """Si la sinopsis de un estreno se quedó en inglés (el traductor no respondió), lo intenta de nuevo."""
    if not parece_ingles(e.get('sinopsis')):
        return False
    es = traducir(recortar(e['sinopsis'], 900))
    if es.strip() == e['sinopsis'].strip() or parece_ingles(es):
        return False
    e['sinopsis'] = recortar(es, 700)
    return True


def pedir_juego(lista, nombre):
    dup0 = duplicado(lista, 'juego', nombre)
    if dup0:
        if retraducir(dup0):
            return 'Traducir sinopsis: %s' % dup0['titulo'], 'Sinopsis de **%s** traducida al español.' % dup0['titulo']
        return None, '«%s» ya estaba en el calendario.' % nombre
    d = rl_estreno(nombre)
    if not d:
        g = igdb_buscar(nombre)
        if g:
            d = igdb_datos(g)
    if not d:
        log('  pruebo en Steam')
        d = steam_estreno(nombre)
    if not d:
        log('  pruebo en PlayStation Store')
        d = ps_estreno(nombre)
    if not d:
        return None, ('No he encontrado «%s» en Releases.com, IGDB, Steam ni PlayStation Store. Prueba con el nombre completo o en inglés.' % nombre)
    dup = duplicado(lista, 'juego', d['titulo'], d['ref'])
    if dup:
        return None, '«%s» ya estaba en el calendario.' % d['titulo']
    e = montar_juego(lista, nombre, d)
    lista.insert(0, e)
    log('  estreno:', json.dumps(e, ensure_ascii=False)[:900])
    msg = 'Añadido al calendario: **%s** (%s). Datos de %s%s.' % (
        e['titulo'], e['fechaTxt'], d['fuente'], ', sinopsis en inglés (el traductor no respondió)' if d.get('sin_traducir') else ', en español')
    if d['fuente'] in ('Steam', 'PlayStation Store') and not igdb_claves()[0]:
        msg += '\n\nNota: no estaba en Releases.com ni hay claves de IGDB configuradas en el repositorio, así que he usado %s.' % d['fuente']
    return 'Añadir estreno: %s' % e['titulo'], msg


# ---------------------------------------------------------------- películas: Filmaffinity

def fa_abrir(ruta):
    """(url final, html) de una página de Filmaffinity. La url final sirve porque la búsqueda salta directa a la ficha si solo hay un resultado."""
    url = ruta if ruta.startswith('http') else FA + ruta
    ultimo = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA_NAV, 'Accept': 'text/html,application/xhtml+xml',
                                                       'Accept-Language': 'es-ES,es;q=0.9,en;q=0.5'})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.geturl(), r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as ex:
            ultimo = ex
            log('  Filmaffinity HTTP', ex.code, url[:110])
            if ex.code in (403, 404):
                break
        except Exception as ex:  # noqa: BLE001
            ultimo = ex
            log('  error de red', url[:110], ex)
        time.sleep(2 + i * 3)
    raise RuntimeError('No se pudo abrir Filmaffinity (%s)' % ultimo)


def soup(h):
    from bs4 import BeautifulSoup
    return BeautifulSoup(h, 'html.parser')


def fa_buscar(nombre):
    """Id de Filmaffinity de la película que mejor encaja con el nombre. Devuelve (id, html_de_la_ficha_si_ya_la_tenemos)."""
    m0 = re.search(r'filmaffinity\.com/[a-z]{2}/film(\d+)\.html', nombre or '', re.I)
    if m0:
        return m0.group(1), None
    ultimo_error = None
    for term in dict.fromkeys([nombre, nombre.replace(':', ' ')]):
        try:
            url, h = fa_abrir('/es/search.php?' + urllib.parse.urlencode({'stext': term, 'stype': 'title'}))
        except RuntimeError as ex:
            ultimo_error = ex
            continue
        m = re.search(r'/film(\d+)\.html', url)
        if m:
            return m.group(1), h
        s = soup(h)
        cand, vistos = [], set()
        for a in s.select('a[href*="film"]'):
            mm = re.search(r'/film(\d+)\.html', a.get('href', ''))
            titulo = P.limpio(a.get('title') or a.get_text())
            if not mm or not titulo or mm.group(1) in vistos:
                continue
            vistos.add(mm.group(1))
            caja = a.find_parent(class_=re.compile(r'movie-card|se-it')) or a.parent
            ym = re.search(r'\b(19|20)\d\d\b', caja.get_text(' ')) if caja else None
            cand.append((mm.group(1), titulo, int(ym.group(0)) if ym else 0))
        for c in cand[:6]:
            log('  filmaffinity candidato · %s (%s) id %s' % (c[1], c[2] or '?', c[0]))
        if cand:
            def nota(c):
                n = P.parecido(c[1], nombre)
                if c[2] >= hoy().year - 1:
                    n += 0.05  # son estrenos: mejor las películas recientes
                return n
            mejor = max(cand[:8], key=lambda c: (nota(c), -cand.index(c)))
            if P.parecido(mejor[1], nombre) >= 0.35 or len(cand) == 1:
                return mejor[0], None
    if ultimo_error:
        raise ultimo_error
    return None, None


def fa_ficha(h):
    """Datos de una página de película de Filmaffinity."""
    s = soup(h)
    d = {}
    t = s.select_one('h1 [itemprop=name]') or s.select_one('h1')
    d['titulo'] = P.limpio(t.get_text()) if t else ''
    info = {}
    for dt_ in s.select('dl.movie-info dt'):
        dd = dt_.find_next_sibling('dd')
        if dd is not None:
            info[P.limpio(dt_.get_text())] = dd
    txt = lambda k: P.limpio(info[k].get_text(' ')) if k in info else ''  # noqa: E731
    d['original'] = txt('Título original')
    d['anio'] = txt('Año')
    d['duracion'] = txt('Duración')
    d['pais'] = txt('País')
    d['direccion'] = txt('Dirección')
    if 'Reparto' in info:
        nombres = [P.limpio(a.get_text()) for a in info['Reparto'].select('a') if P.limpio(a.get_text()) and 'créditos' not in a.get_text().lower()]
        d['reparto'] = nombres[:5] or [x.strip() for x in txt('Reparto').split(',')][:5]
    else:
        d['reparto'] = []
    g = txt('Género')
    g = g.split('|')[0]
    d['generos'] = [x.strip() for x in re.split(r'\.\s+|\.$', g) if x.strip()][:3]
    sin = s.select_one('dd[itemprop=description]') or info.get('Sinopsis')
    sin = P.limpio(sin.get_text(' ')) if sin else ''
    d['sinopsis'] = re.sub(r'\s*\(FILMAFFINITY\)\s*$', '', sin).strip()
    nota = s.select_one('#movie-rat-avg')
    d['nota'] = P.limpio(nota.get_text()) if nota else ''
    og = s.select_one('meta[property="og:image"]')
    img = og.get('content', '') if og else ''
    if not img:
        im = s.select_one('#movie-main-image-container img')
        img = (im.get('src') if im else '') or ''
    d['portadas'] = [img.replace('-mmed.jpg', '-large.jpg'), img] if img else []
    cuerpo = s.get_text(' ')
    m = re.search(r'Pr[oó]x\.\s*estrenos\s+Espa[ñn]a\s+(\d{1,2}\s+de\s+[a-záéíóú]+)', cuerpo, re.I)
    d['estreno_badge'] = m.group(1) if m else ''
    m = re.search(r'Estreno:\s*([A-Za-záéíóú]+\s+(?:de\s+)?\d{4})', cuerpo)
    d['estreno_mes'] = m.group(1) if m else ''
    return d


def fa_listas(fid):
    """Busca la película en las listas de estrenos de Filmaffinity (con fechas) y devuelve la fecha o None."""
    h0 = hoy()
    urls = ['/es/rdcat.php?id=upc_th_es', '/es/rdcat.php?id=new_th_es']
    for k in range(1, 9):
        y, m = h0.year + (h0.month - 1 + k) // 12, (h0.month - 1 + k) % 12 + 1
        urls.append('/es/rdcat.php?id=upc_th_es&date=%04d-%02d' % (y, m))
    for k in range(1, 4):
        y, m = h0.year + (h0.month - 1 - k) // 12, (h0.month - 1 - k) % 12 + 1
        urls.append('/es/rdcat.php?id=new_th_es&date=%04d-%02d' % (y, m))
    for u in urls:
        try:
            _, h = fa_abrir(u)
        except RuntimeError:
            continue
        for bloque in soup(h).select('.rdate-cat'):
            cab = bloque.select_one('.card-header')
            f = fecha_de_cabecera(cab.get_text(' ') if cab else '')
            if f and any(c.get('data-movie-id') == fid for c in bloque.select('.movie-card')):
                log('  la encontré en la lista', u)
                return f
        time.sleep(0.6)
    return None


def fa_trailer(fid):
    """Tráiler (Dailymotion) de la página de vídeos. Prefiere el doblado/en español de España."""
    try:
        _, h = fa_abrir('/es/evideos.php?movie_id=%s' % fid)
    except RuntimeError:
        return None
    s = soup(h)
    vids = []
    for v in s.find_all(attrs={'itemtype': re.compile('VideoObject')}):
        link = v.find(attrs={'itemprop': 'embedUrl'})
        href = (link.get('href') or link.get('content') or '') if link else ''
        m = re.search(r'video=([a-z0-9]+)', href) or re.search(r'/video/([a-z0-9]+)', str((v.find(attrs={'itemprop': 'contentUrl'}) or {}).get('content', '')))
        nm = v.find(attrs={'itemprop': 'name'})
        titulo = P.limpio((nm.get('content') or nm.get_text()) if nm else '')
        if m:
            vids.append((m.group(1), titulo))
    if not vids:
        for m in re.finditer(r'video=([a-z0-9]{6,8})', h):
            vids.append((m.group(1), ''))
    if not vids:
        return None

    def prio(v):
        t = v[1].lower()
        p = 0
        if 'trailer' in t or 'tráiler' in t:
            p += 2
        if 'español' in t and 'latino' not in t:
            p += 3
        if 'teaser' in t:
            p -= 1
        return -p
    mejor = sorted(vids, key=prio)[0]
    return {'tipo': 'dailymotion', 'id': mejor[0], 'titulo': mejor[1] or 'Tráiler'}


def pedir_pelicula(lista, nombre):
    fid, h = fa_buscar(nombre)
    if not fid:
        return None, 'No he encontrado «%s» en Filmaffinity. Prueba con el título en español o el original completo.' % nombre
    if h is None:
        _, h = fa_abrir('/es/film%s.html' % fid)
    d = fa_ficha(h)
    if not d['titulo']:
        return None, 'He abierto la ficha de Filmaffinity pero no he podido leerla (cambió su formato).'
    dup = duplicado(lista, 'pelicula', d['titulo'], {'fa': fid})
    if dup:
        return None, '«%s» ya estaba en el calendario.' % d['titulo']
    f, prec = None, 'tbd'
    if d['estreno_badge']:
        f = fecha_de_cabecera(d['estreno_badge'])
    if not f:
        f = fa_listas(fid)
    if f:
        prec = 'dia'
        f = f.isoformat()
    elif d['estreno_mes']:
        f, prec = parsear_fecha(d['estreno_mes'])
    else:
        f = ''
    eid = id_libre(lista, P.slug(d['titulo']))
    ficha = [_fila('Estreno en cines (España)', texto_fecha(f, prec)),
             _fila('Género', ', '.join(d['generos'])),
             _fila('Duración', d['duracion']),
             _fila('Dirección', d['direccion']),
             _fila('Reparto', ', '.join(d['reparto'])),
             _fila('País', d['pais']),
             _fila('Título original', d['original'] if P.norm(d['original']) != P.norm(d['titulo']) else ''),
             _fila('Datos de', 'Filmaffinity')]
    e = {'id': eid, 'tipo': 'pelicula', 'titulo': d['titulo'], 'fecha': f, 'precision': prec, 'fechaTxt': texto_fecha(f, prec),
         'generos': d['generos'], 'plataformas': ['Cine'], 'sinopsis': recortar(d['sinopsis'], 700), 'ficha': [x for x in ficha if x]}
    if d['nota']:
        e['nota'] = d['nota']
    im = bajar(d['portadas'], headers={'User-Agent': UA_NAV, 'Referer': FA + '/'})
    if im is not None:
        e['img'], e['mini'] = guardar_portada(im, eid)
    tr = fa_trailer(fid)
    if tr:
        e['trailer'] = tr
    e['enlace'] = '%s/es/film%s.html' % (FA, fid)
    e['fuente'] = 'Filmaffinity'
    e['fa'] = fid
    e['pedido'] = nombre
    e['anadido'] = hoy().isoformat()
    lista.insert(0, e)
    log('  estreno:', json.dumps(e, ensure_ascii=False)[:900])
    msg = 'Añadida al calendario: **%s** (%s). Datos, sinopsis, póster y tráiler de Filmaffinity.' % (e['titulo'], e['fechaTxt'])
    if prec == 'tbd':
        msg += '\n\nFilmaffinity aún no da una fecha de estreno en España para esta película; la he dejado como «Por anunciar».'
    return 'Añadir estreno: %s' % e['titulo'], msg


# ---------------------------------------------------------------- quitar

def pedir_eliminar(lista, eid, nombre):
    e = next((x for x in lista if x['id'] == eid), None) or next((x for x in lista if P.norm(x.get('titulo', '')) == P.norm(nombre)), None)
    if not e:
        return None, 'No he encontrado «%s» en el calendario (puede que ya estuviera quitado).' % nombre
    lista.remove(e)
    if not P.PRUEBA:
        for k in ('img', 'mini'):
            if e.get(k):
                try:
                    (P.RAIZ / e[k]).unlink()
                except OSError:
                    pass
    return 'Quitar estreno: %s' % e['titulo'], 'Quitado del calendario: **%s**.' % e['titulo']


def es_enlace(t):
    return bool(re.match(r'\s*(https?://|www\.)\S+\s*$', t or '', re.I))


_RUIDO_TITULO = [
    r'^save \d+% on ', r'^comprar ', r'^buy ', r'\s+on steam$', r'\s+en steam$', r'\s+en la tienda de steam$',
    r'\s*[-|–—·]\s*(imdb|filmaffinity|metacritic|wikipedia|steam|playstation store|xbox|nintendo|epic games store|gamefaqs|howlongtobeat|igdb|letterboxd|rotten tomatoes|themoviedb|the movie database).*$',
    r'\s*\((video game|videojuego|película|film|movie|tv series)[^)]*\)', r'\s*\(\d{4}\)\s*$',
    r'\s+(for|para) (playstation ?\d|ps\d|xbox.*|nintendo switch.*|pc)\b.*$', r'\s+(release date|fecha de lanzamiento|reviews?|trailer|tráiler).*$',
]


def nombre_de_enlace(url):
    """Abre una dirección cualquiera y saca el nombre del juego o película del título de la página."""
    u = url.strip()
    if not u.lower().startswith('http'):
        u = 'https://' + u
    try:
        h = P.http(u, headers={'User-Agent': UA_NAV, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'}, tries=2).decode('utf-8', 'replace')
    except RuntimeError as e:
        log('  no pude abrir el enlace:', e)
        return ''
    m = (re.search(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)', h, re.I)
         or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:title', h, re.I)
         or re.search(r'<title[^>]*>([^<]+)</title>', h, re.I | re.S))
    t = html.unescape(m.group(1)).strip() if m else ''
    for pat in _RUIDO_TITULO:
        t = re.sub(pat, '', t, flags=re.I).strip()
    t = re.sub(r'\s+', ' ', t).strip(' -|–—·')
    log('  título sacado del enlace:', t)
    return t


def atender(tipo, lista, nombre, eid):
    original = nombre
    if tipo in ('estreno juego', 'estreno pelicula') and es_enlace(nombre):
        propio = (tipo == 'estreno pelicula' and 'filmaffinity.com' in nombre.lower()) or \
                 (tipo == 'estreno juego' and 'releases.com/p/' in nombre.lower())
        if not propio:
            t = nombre_de_enlace(nombre)
            if not t:
                return None, 'No he podido leer el enlace «%s». Prueba a escribir el nombre.' % nombre
            nombre = t
    if tipo in ('estreno juego', 'estreno pelicula'):
        orig_n = len(lista)
        r = pedir_juego(lista, nombre) if tipo == 'estreno juego' else pedir_pelicula(lista, nombre)
        if len(lista) > orig_n and nombre != original and lista[0].get('pedido') == nombre:
            lista[0]['pedido'] = original  # así la página reconoce su petición aunque fuera un enlace
        return r
    return pedir_eliminar(lista, eid, nombre)
