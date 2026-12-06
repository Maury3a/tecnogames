#!/usr/bin/env python3
"""Tecnogames: reseñas de Steam (sin spoilers) y nota de Metacritic para las fichas de los videojuegos del calendario.
Se ejecuta solo, cada pocas horas, desde .github/workflows/resenas.yml y deja los datos en data/resenas.js.

Para cada videojuego de data/estrenos.js (calendario) y de data/juegos.js (portada) que ya ha salido:
  - Busca su página de Steam (por el enlace de la ficha o, si no, por el nombre).
  - Nota de Metacritic: la que publica Steam en la ficha del juego.
  - Resumen de reseñas de Steam («Muy positivas», porcentaje y total).
  - Las reseñas más recientes de la comunidad de Steam, en español (si hay pocas, también en inglés, traducidas):
    foto de perfil, nombre de usuario, si lo recomienda, horas jugadas y fecha. Se descarta cualquier reseña que
    Steam marque con spoilers (o que lo mencione) y las que no dicen nada (memes, texto suelto, solo símbolos).

Si Steam no responde se conserva lo que ya había.
"""
import datetime as dt
import hashlib
import json
import re
import sys
import time
import unicodedata
import urllib.parse

import peticiones as P
import estrenos as E

DATOS = P.RAIZ / 'data' / 'resenas.js'
MAX_RESENAS = 6
MIN_ES = 3                       # menos que esto en español → se completa con inglés traducido
MAX_TRADUCIR = 4                 # traducciones nuevas como máximo por juego y ejecución
COOKIES = 'birthtime=568022401; lastagecheckage=1-0-1988; wants_mature_content=1; Steam_Language=spanish'
CAB = {
    'User-Agent': E.UA_NAV,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.5',
    'Cookie': COOKIES,
}
CABECERA = '''/* Tecnogames: reseñas de Steam (sin spoilers) y nota de Metacritic de los videojuegos del calendario.
   Lo actualiza solo la Action .github/workflows/resenas.yml; no hace falta tocarlo a mano.
   Tiene que seguir siendo JSON válido. Clave = id del estreno en data/estrenos.js. */
'''
MESES_CORTOS = {
    'enero': 'ene', 'febrero': 'feb', 'marzo': 'mar', 'abril': 'abr', 'mayo': 'may', 'junio': 'jun', 'julio': 'jul',
    'agosto': 'ago', 'septiembre': 'sep', 'setiembre': 'sep', 'octubre': 'oct', 'noviembre': 'nov', 'diciembre': 'dic',
}


def log(*a):
    P.log(*a)


def hoy():
    return dt.date.today()


# ---------------------------------------------------------------- datos

def leer():
    if not DATOS.exists():
        return {}
    t = DATOS.read_text(encoding='utf-8')
    try:
        i = t.index('{', t.index('window.TG_RESENAS'))
        return json.loads(t[i:t.rindex('}') + 1])
    except Exception:  # noqa: BLE001
        return {}


def escribir(d):
    out = [CABECERA.rstrip('\n'), 'window.TG_RESENAS = {']
    claves = sorted(d)
    for i, k in enumerate(claves):
        out.append('  %s: %s%s' % (json.dumps(k), json.dumps(d[k], ensure_ascii=False, separators=(',', ':')),
                                  ',' if i < len(claves) - 1 else ''))
    out.append('};')
    DATOS.parent.mkdir(parents=True, exist_ok=True)
    DATOS.write_text('\n'.join(out) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- Steam: buscar el juego

def steam_buscar_en(titulo):
    """Busca en Steam con los nombres en inglés (en español algunos juegos se llaman distinto). Devuelve el resultado o None."""
    mejor = None
    for term in P.variantes(titulo)[:3]:
        try:
            r = P.get_json('https://store.steampowered.com/api/storesearch/?' + urllib.parse.urlencode({'term': term, 'l': 'english', 'cc': 'US'}), tries=2)
        except RuntimeError as ex:
            log('  steam (en inglés) no responde:', str(ex)[:100])
            return None
        for i in (r.get('items') or [])[:8]:
            if i.get('type', 'app') != 'app':
                continue
            p = P.puntuacion(re.sub(r'[®™]', '', i['name']), titulo)
            log('  steam candidato %.2f · %s (%s) [%s]' % (p, i['name'], i['id'], term))
            if p >= 0.85 and (mejor is None or p > mejor[0]):
                mejor = (p, i)
        if mejor:
            break
    return mejor[1] if mejor else None


def appid_de(e, previo):
    """(appid, de_donde, metascore_de_la_busqueda). Prueba la ficha/enlace, lo ya encontrado y por último la búsqueda por nombre."""
    ref = (e.get('ref') or {}).get('steam')
    if ref and str(ref).isdigit():
        return str(ref), 'ficha', ''
    m = re.search(r'store\.steampowered\.com/app/(\d+)', e.get('enlace') or '')
    if m:
        return m.group(1), 'enlace', ''
    if previo and previo.get('appid'):
        return str(previo['appid']), 'previo', ''
    s = steam_buscar_en(e['titulo'])
    if s:
        return str(s['id']), 'busqueda', str(s.get('metascore') or '')
    return None, '', ''


def ya_salio(e):
    f = e.get('fecha') or ''
    return bool(f) and f <= hoy().isoformat()


# ---------------------------------------------------------------- Steam: nota, resumen y reseñas

def metacritic(appid, html_tienda=None):
    """{'n': 94, 'u': url} o None. Steam la publica en la ficha del juego."""
    try:
        r = P.get_json('https://store.steampowered.com/api/appdetails?' + urllib.parse.urlencode(
            {'appids': appid, 'filters': 'metacritic', 'l': 'spanish', 'cc': 'ES'}), tries=2)
        mc = ((r.get(str(appid)) or {}).get('data') or {}).get('metacritic')
        if mc and mc.get('score'):
            return {'n': int(mc['score']), 'u': (mc.get('url') or '').split('?')[0]}
    except Exception as ex:  # noqa: BLE001
        log('  appdetails (metacritic):', str(ex)[:120])
    if html_tienda:
        s = E.soup(html_tienda)
        el = s.select_one('#game_area_metascore .score') or s.select_one('#game_area_metascore')
        if el:
            m = re.search(r'\d{2,3}', el.get_text())
            if m:
                a = s.select_one('#game_area_metacritic a[href], #game_area_metascore a[href]')
                return {'n': int(m.group(0)), 'u': ((a or {}).get('href') or '').split('?')[0]}
    return None


def slugs_metacritic(titulo, enlace=''):
    out = []

    def add(x):
        x = re.sub(r'-+', '-', x).strip('-')
        if x and x not in out:
            out.append(x)
    t = unicodedata.normalize('NFD', titulo or '')
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn').lower()
    t = re.sub(r"['’`´]", '', t)
    add(re.sub(r'[^a-z0-9]+', '-', t))
    add(re.sub(r'[^a-z0-9]+', '-', re.sub(r'^the ', '', t)))
    add(re.sub(r'[^a-z0-9]+', '-', t.split(':')[0]))
    m = re.search(r'releases\.com/p/([a-z0-9-]+)', enlace or '')
    if m:
        add(m.group(1))
    return out[:4]


def metacritic_web(titulo, enlace=''):
    """Metascore (críticos, todas las plataformas) leído de la ficha de metacritic.com: {'n', 'u', 'c'} o None."""
    for sl in slugs_metacritic(titulo, enlace):
        url = 'https://www.metacritic.com/game/%s/' % sl
        try:
            h = P.http(url, headers=CAB, tries=1).decode('utf-8', 'replace')
        except Exception as ex:  # noqa: BLE001
            log('  metacritic.com/%s: %s' % (sl, str(ex)[:90]))
            if '403' in str(ex) or '429' in str(ex):
                return None
            continue
        for m in re.finditer(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', h, re.S):
            try:
                j = json.loads(m.group(1))
            except ValueError:
                continue
            for x in (j if isinstance(j, list) else [j]):
                if not isinstance(x, dict) or 'VideoGame' not in str(x.get('@type')):
                    continue
                ar = x.get('aggregateRating') or {}
                try:
                    n = int(float(ar.get('ratingValue')))
                except (TypeError, ValueError):
                    continue
                if P.puntuacion(x.get('name') or '', titulo) < 0.8:
                    log('  metacritic.com/%s es «%s»: no coincide' % (sl, x.get('name')))
                    continue
                return {'n': n, 'u': url, 'c': int(ar.get('reviewCount') or 0)}
    return None


def pagina_tienda(appid):
    try:
        return P.http('https://store.steampowered.com/app/%s/?l=spanish' % appid, headers=CAB, tries=2).decode('utf-8', 'replace')
    except Exception as ex:  # noqa: BLE001
        log('  página de la tienda:', str(ex)[:120])
        return None


def resumen(h):
    """{'d': 'Muy positivas', 'p': 97, 't': 28003} del resumen de reseñas de la página de la tienda, o None."""
    if not h:
        return None
    s = E.soup(h)
    filas = s.select('.user_reviews_summary_row')
    fila = next((f for f in filas if 'todas las reseñas' in f.get_text(' ').lower()), None)
    el = (fila or s).select_one('.game_review_summary')
    if not el:
        return None
    d = el.get_text(' ', strip=True)
    if not d or 'sin reseñas' in d.lower():
        return None
    out = {'d': d}
    txt = (fila.get_text(' ') if fila else '') + ' ' + (el.get('data-tooltip-html') or '')
    m = re.search(r'(\d{1,3})\s*%\s*de\s*(?:las\s*)?([\d.,]+)', txt)
    if m:
        out['p'] = int(m.group(1))
        out['t'] = int(re.sub(r'\D', '', m.group(2)) or 0)
    return out


def _horas(t):
    """'1,234.5 h registradas' → '1235 h'; '3.4 h registradas' → '3,4 h'."""
    m = re.search(r'([\d.,]+)\s*h\b', t or '')
    if not m:
        return ''
    try:
        v = float(m.group(1).replace(',', ''))
    except ValueError:
        return ''
    if v >= 10:
        return '%d h' % int(v + 0.5)
    txt = ('%.1f' % v).replace('.', ',')
    return '%s h' % (txt[:-2] if txt.endswith(',0') else txt)


def _fecha(t):
    m = re.search(r'(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de\s+(\d{4}))?', (t or '').lower())
    if not m:
        return ''
    mes = MESES_CORTOS.get(m.group(2), m.group(2)[:3])
    return '%s %s%s' % (m.group(1), mes, ' ' + m.group(3) if m.group(3) else '')


_PREFIJOS = re.compile(r'^(?:\s*(?:Reseña de acceso anticipado|Early Access Review|Producto recibido de forma gratuita|Product received for free|'
                       r'Producto recibido de forma gratuita en un sorteo|Reseña de acceso anticipado de)\s*[:.\-–—]?\s*)+', re.I)


def limpiar_texto(t):
    t = re.sub(r'https?://\S+', ' ', t or '')
    t = re.sub(r'\[/?[a-z0-9*]+(?:=[^\]]*)?\]', ' ', t, flags=re.I)  # restos de BBCode: [b], [h1], [url=...]
    t = re.sub(r'\s+', ' ', t).strip()
    t = _PREFIJOS.sub('', t)
    t = re.sub(r'\*{1,3}|^#{1,6}\s*|_{2,}', '', t).strip()
    return t


def texto_vale(t):
    """Descarta lo que no dice nada: demasiado corto, solo símbolos/arte ASCII, letras repetidas, mayúsculas gritadas."""
    if len(t) < 28:
        return False
    letras = sum(c.isalpha() for c in t)
    if letras / len(t) < 0.65:
        return False
    if re.search(r'(.)\1{6,}', t):
        return False
    pal = t.split()
    if len(pal) < 5:
        return False
    if len(set(p.lower() for p in pal)) < max(4, len(pal) // 3):
        return False
    return True


def cartas(html_pagina):
    """Reseñas de la página de la comunidad: lista de dicts + nº de descartadas por spoilers."""
    s = E.soup(html_pagina)
    out, spoilers = [], 0
    for c in s.select('.apphub_Card'):
        if 'spoiler' in str(c).lower():
            spoilers += 1
            continue
        tx = c.select_one('.apphub_CardTextContent')
        if not tx:
            continue
        f = ''
        for d in tx.select('.date_posted'):
            f = d.get_text(' ', strip=True)
            d.extract()
        texto = limpiar_texto(tx.get_text(' ', strip=True))
        titulo = (c.select_one('.vote_header .title') or c.select_one('.title'))
        titulo = titulo.get_text(' ', strip=True).lower() if titulo else ''
        pulgar = c.select_one('.vote_header .thumb img')
        src_p = ((pulgar or {}).get('src') or '').lower()
        ok = not (titulo.startswith('no ') or 'thumbsdown' in src_p)
        av = c.select_one('.apphub_friend_block img') or c.select_one('.appHubIconHolder img')
        avatar = (av or {}).get('src') or ''
        if avatar.endswith('.jpg') and not avatar.endswith(('_medium.jpg', '_full.jpg')):
            avatar = avatar[:-4] + '_medium.jpg'
        nom = c.select_one('.apphub_CardContentAuthorName')
        enlace = ''
        nombre = ''
        if nom:
            links = [a for a in nom.select('a') if a.get_text(strip=True)]
            if links:
                nombre = links[-1].get_text(' ', strip=True)
                enlace = links[-1].get('href') or ''
            else:
                nombre = nom.get_text(' ', strip=True)
        if not nombre or not avatar.startswith('http'):
            continue
        out.append({'u': nombre[:40], 'a': avatar, 'p': enlace.split('?')[0], 'ok': ok,
                    'h': _horas((c.select_one('.hours') or {}).get_text(' ', strip=True) if c.select_one('.hours') else ''),
                    'f': _fecha(f), 't': texto})
    return out, spoilers


def bajar_resenas(appid, idioma):
    u = 'https://steamcommunity.com/app/%s/reviews/?%s' % (appid, urllib.parse.urlencode(
        {'browsefilter': 'mostrecent', 'filterLanguage': idioma, 'l': 'spanish', 'p': 1}))
    h = P.http(u, headers=CAB, tries=2).decode('utf-8', 'replace')
    return cartas(h)


def reunir(appid, previo):
    """Hasta MAX_RESENAS reseñas recientes, sin spoilers. Devuelve (lista, ok_red)."""
    elegidas, vistos = [], set()
    ok_red = True
    cache = {}
    for r in (previo or {}).get('r', []):
        if r.get('en') and r.get('o'):
            cache[r['o']] = r['t']

    def anadir(lista, ingles):
        nuevas = 0
        for r in lista:
            if len(elegidas) >= MAX_RESENAS:
                break
            clave = (r['u'], r['t'][:40])
            if clave in vistos or not texto_vale(r['t']):
                continue
            vistos.add(clave)
            if ingles:
                orig = r['t']
                huella = hashlib.sha1(orig.encode('utf-8')).hexdigest()[:12]
                if huella in cache:
                    r['t'] = cache[huella]
                elif nuevas < MAX_TRADUCIR:
                    r['t'] = E.traducir(orig, 'en')
                    nuevas += 1
                else:
                    continue
                r['en'] = 1
                r['o'] = huella
            r['t'] = P.limpio(r['t'], 260)
            elegidas.append(r)

    try:
        es, sp = bajar_resenas(appid, 'spanish')
        log('  reseñas en español: %d (descartadas por spoilers: %d)' % (len(es), sp))
        anadir(es, False)
    except Exception as ex:  # noqa: BLE001
        log('  comunidad (español):', str(ex)[:120])
        ok_red = False
    if ok_red and len(elegidas) < MIN_ES:
        time.sleep(1)
        try:
            en, sp = bajar_resenas(appid, 'english')
            log('  reseñas en inglés: %d (descartadas por spoilers: %d)' % (len(en), sp))
            anadir(en, True)
        except Exception as ex:  # noqa: BLE001
            log('  comunidad (inglés):', str(ex)[:120])
    return elegidas, ok_red


# ---------------------------------------------------------------- principal

def procesar(e, previo):
    """Datos de un juego. Si falla la red conserva lo anterior."""
    previo = previo or {}
    salio = ya_salio(e)
    appid, de, ms_busqueda = appid_de(e, previo)
    d = {}
    if appid:
        log('  Steam %s (%s)' % (appid, de))
        d['appid'] = appid
    else:
        log('  sin página en Steam')
        d['sinSteam'] = 1
    if not salio:
        if appid:
            d['pendiente'] = 1
        return d
    tienda = pagina_tienda(appid) if appid else None
    res = resumen(tienda) if appid else None
    resenas, ok_red = reunir(appid, previo) if appid else ([], True)
    mc = metacritic_web(e['titulo'], e.get('enlace') or '')
    if not mc and appid:
        mc = metacritic(appid, tienda)
    if not mc and ms_busqueda.isdigit():
        mc = {'n': int(ms_busqueda), 'u': ''}
    if appid and not ok_red and not tienda and previo.get('appid'):
        log('  Steam no responde: conservo lo anterior')
        return previo
    if res:
        d['s'] = res
    elif previo.get('s') and appid and not tienda:
        d['s'] = previo['s']
    if mc:
        d['m'] = mc
    elif previo.get('m'):
        d['m'] = previo['m']
    if resenas:
        d['r'] = resenas
    elif previo.get('r') and appid and not ok_red:
        d['r'] = previo['r']
    d['act'] = hoy().isoformat()
    return d


def lista_de_juegos():
    """Todo lo que lleva reseñas: [(clave, ficha)]. Los estrenos del calendario con su id; los juegos de la portada como «juego:id»."""
    out = [(e['id'], e) for e in E.leer() if e.get('tipo') == 'juego' and e.get('id') and e.get('titulo')]
    try:
        for g in P.leer():
            if not g.get('id') or not g.get('titulo') or not g.get('steam'):
                continue  # sin página en Steam (p. ej. juegos clásicos de consola) no hay reseñas que buscar
            f, _ = E.parsear_fecha(g.get('fecha') or '')
            e = {'id': g['id'], 'titulo': g['titulo'], 'fecha': f or '2000-01-01', 'ref': {'steam': str(g['steam'])}}
            out.append(('juego:' + g['id'], e))
    except Exception as ex:  # noqa: BLE001
        log('No he podido leer data/juegos.js:', ex)
    return out


def main():
    juegos = lista_de_juegos()
    previos = leer()
    nuevo = {}
    for clave, e in juegos:
        log('· %s (%s)' % (e['titulo'], e.get('fecha') or 's/f'))
        try:
            d = procesar(e, previos.get(clave))
        except Exception as ex:  # noqa: BLE001
            log('  fallo inesperado:', ex)
            d = previos.get(clave)
        if d:
            nuevo[clave] = d
        time.sleep(1.2)
    log('Resultado: %d juegos; con reseñas: %d; con Metacritic: %d' % (
        len(nuevo), sum(1 for v in nuevo.values() if v.get('r')), sum(1 for v in nuevo.values() if v.get('m'))))
    if P.PRUEBA:
        log('Modo prueba: no se guarda nada.')
        return 0
    if nuevo != previos:
        escribir(nuevo)
        log('Guardado data/resenas.js')
    else:
        log('Sin cambios.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
