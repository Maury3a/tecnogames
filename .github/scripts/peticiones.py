#!/usr/bin/env python3
"""Tecnogames: atiende las peticiones «Añadir mod», «Añadir juego», «Eliminar juego» y las del calendario de estrenos.

La web abre un issue de GitHub con un bloque como este:

    <!-- tecnogames -->
    tipo: mod            (o: juego, eliminar, estreno-juego, estreno-pelicula, estreno-eliminar)
    juego: kingdom-come-2  (para mods y para eliminar)
    nombre: Nombre del mod o del juego

La GitHub Action .github/workflows/peticiones.yml ejecuta este script, que:
  - mod:   busca el mod en Nexus Mods dentro del juego y lo añade al final de su lista;
  - juego: busca el juego en Steam y, si no está, en PlayStation Store; saca ficha, fecha, estudio e ilustraciones y lo añade al carrusel;
  - eliminar: quita el juego del carrusel y borra sus imágenes (img/juegos). No toca la carpeta guias/.
  - estreno-juego / estreno-pelicula / estreno-eliminar: calendario de estrenos (ver estrenos.py), datos en data/estrenos.js.
Después guarda data/juegos.js (y las imágenes), responde en el issue y lo cierra.

También se puede lanzar a mano desde la pestaña Actions (workflow_dispatch) en modo prueba,
que solo muestra lo que haría sin guardar nada.
"""
import colorsys
import datetime as dt
import difflib
import html
import io
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parents[2]
DATOS = RAIZ / 'data' / 'juegos.js'
IMG = RAIZ / 'img' / 'juegos'
UA = 'Tecnogames/1.0 (+https://maury3a.github.io/tecnogames/)'
NEXUS_GQL = 'https://api.nexusmods.com/v2/graphql'
STEAM_CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/'
PS_API = 'https://web.np.playstation.com/api/graphql/v1/op'
PS_HASH = '4df6284f982e57bec70f23c77e2c219dc792eb19af7fb3d3a81767aa3f1958aa'
PS_WEB = 'https://store.playstation.com/es-es/product/'

PRUEBA = os.environ.get('IN_PRUEBA', '').lower() in ('true', '1', 'si', 'sí')
LOG = []


def log(*a):
    s = ' '.join(str(x) for x in a)
    LOG.append(s)
    print(s, flush=True)


# ---------------------------------------------------------------- red

def http(url, data=None, headers=None, tries=3, timeout=25):
    h = {'User-Agent': UA, 'Accept': '*/*'}
    h.update(headers or {})
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            body = e.read()[:400]
            log('  HTTP', e.code, url[:120], body.decode('utf-8', 'replace'))
            if e.code in (400, 401, 403, 404):
                break
        except Exception as e:  # noqa: BLE001
            last = e
            log('  error de red', url[:120], e)
        time.sleep(2 + i * 3)
    raise RuntimeError('No se pudo abrir %s (%s)' % (url[:120], last))


def get_json(url, **kw):
    return json.loads(http(url, headers={'Accept': 'application/json'}, **kw).decode('utf-8'))


def gql(query, variables=None):
    """Devuelve (data, errores). No lanza si la API responde con errores de GraphQL."""
    body = json.dumps({'query': query, 'variables': variables or {}}).encode()
    try:
        raw = http(NEXUS_GQL, data=body, headers={'Content-Type': 'application/json', 'Accept': 'application/json'}, tries=2)
    except RuntimeError as e:
        return None, [str(e)]
    r = json.loads(raw.decode('utf-8'))
    return r.get('data'), r.get('errors')


# ---------------------------------------------------------------- texto

def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def slug(s):
    return norm(s).replace(' ', '-')[:60].strip('-') or 'juego'


def parecido(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    r = difflib.SequenceMatcher(None, a, b).ratio()
    ta, tb = set(a.split()), set(b.split())
    jac = len(ta & tb) / max(1, len(ta | tb))
    if a in b or b in a:
        r = max(r, 0.82)
    return max(r, jac)


def limpio(s, n=None):
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))
    s = re.sub(r'\s+', ' ', s).strip()
    if n and len(s) > n:
        s = s[:n - 1].rsplit(' ', 1)[0].rstrip(',.;:') + '…'
    return s


MESES = {
    'ene': 1, 'jan': 1, 'feb': 2, 'mar': 3, 'abr': 4, 'apr': 4, 'may': 5, 'jun': 6, 'jul': 7,
    'ago': 8, 'aug': 8, 'sep': 9, 'set': 9, 'oct': 10, 'nov': 11, 'dic': 12, 'dec': 12,
}
NOMBRES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']


def fecha(s):
    """'19 MAY 2015', '19 may. 2015', 'May 19, 2015' -> ('19 may 2015', '19 de mayo de 2015', 2015)."""
    s = (s or '').strip()
    m = re.search(r'(\d{1,2})\s+(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóú]+)\.?,?\s+(?:de\s+)?(\d{4})', s)
    if m:
        d, mes, a = int(m.group(1)), m.group(2), int(m.group(3))
    else:
        m = re.search(r'([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})', s)
        if not m:
            y = re.search(r'(\d{4})', s)
            return (s, s, int(y.group(1)) if y else None)
        mes, d, a = m.group(1), int(m.group(2)), int(m.group(3))
    k = norm(mes)[:3]
    if k not in MESES:
        return (s, s, a)
    n = MESES[k]
    return ('%d %s %d' % (d, CORTOS[n - 1], a), '%d de %s de %d' % (d, NOMBRES[n - 1], a), a)


def y_lista(xs):
    xs = [x for x in xs if x]
    return xs[0] if len(xs) == 1 else ', '.join(xs[:-1]) + ' y ' + xs[-1] if xs else ''


# ---------------------------------------------------------------- datos

CABECERA = '''/* Tecnogames: lista de juegos de la portada.
   Lo normal es no tocar este archivo a mano: los botones «Añadir juego» y «Añadir mod» de la web
   lo actualizan solos (.github/workflows/peticiones.yml).
   Si se edita a mano, tiene que seguir siendo JSON válido: comillas dobles y sin coma tras el último elemento.
   Un mod: { "nombre": "Nombre", "url": "https://www.nexusmods.com/...", "version": "1.2", "nota": "Para qué lo uso" }
   Solo "nombre" y "url" son obligatorios. El orden de la lista es el orden de instalación. */
'''


def leer():
    t = DATOS.read_text(encoding='utf-8')
    k = t.index('window.TG_JUEGOS')
    i = t.index('[', k)
    j = t.rindex(']') + 1
    return json.loads(t[i:j])


def _v(v):
    return json.dumps(v, ensure_ascii=False)


def escribir(juegos):
    out = [CABECERA.rstrip('\n'), 'window.TG_JUEGOS = [']
    for gi, g in enumerate(juegos):
        out.append('  {')
        keys = list(g.keys())
        for ki, k in enumerate(keys):
            v = g[k]
            coma = ',' if ki < len(keys) - 1 else ''
            if isinstance(v, list) and v and all(isinstance(x, (list, dict)) for x in v):
                out.append('    %s: [' % _v(k))
                for xi, x in enumerate(v):
                    out.append('      %s%s' % (_v(x), ',' if xi < len(v) - 1 else ''))
                out.append('    ]%s' % coma)
            else:
                out.append('    %s: %s%s' % (_v(k), _v(v), coma))
        out.append('  }%s' % (',' if gi < len(juegos) - 1 else ''))
    out.append('];')
    DATOS.write_text('\n'.join(out) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- Nexus Mods

CAMPOS_MOD = 'modId name summary version author adultContent thumbnailUrl pictureUrl endorsements downloads updatedAt uploader { name } game { domainName name }'
CAMPOS_MOD_MIN = 'modId name summary version author thumbnailUrl endorsements updatedAt game { domainName name }'


def esquema():
    """Muestra en el registro los tipos de la API de Nexus que usa el script (solo en modo prueba)."""
    tipos = ['ModsFilter', 'ModsSort', 'BaseFilterValue', 'BaseFilterValueEqualsWildcard', 'BaseFilterValueEqualsMatch',
             'GamesSearchFilter', 'GamesFilter', 'GamesSort']
    for t in tipos:
        d, e = gql('query($n:String!){ __type(name:$n){ name inputFields{ name type{ name kind ofType{ name kind ofType{ name kind ofType{name}}}} } } }', {'n': t})
        if d and d.get('__type'):
            log('esquema', t, ', '.join(f['name'] for f in d['__type']['inputFields'] or []))
        else:
            log('esquema', t, 'sin datos', e)
    d, e = gql('{ __schema { queryType { fields { name args { name } } } } }')
    if d:
        for f in d['__schema']['queryType']['fields']:
            if f['name'] in ('mods', 'game', 'games', 'gamesSearch', 'mod', 'legacyMods'):
                log('esquema query', f['name'], [a['name'] for a in f['args']])
    else:
        log('esquema query: sin datos', e)
    d, e = gql('{ __type(name:"Mod"){ fields{ name } } }')
    log('esquema Mod', [f['name'] for f in (d or {}).get('__type', {}).get('fields', [])] if d and d.get('__type') else e)
    d, e = gql('{ __type(name:"Game"){ fields{ name } } }')
    log('esquema Game', [f['name'] for f in (d or {}).get('__type', {}).get('fields', [])] if d and d.get('__type') else e)


def nexus_buscar_mods(termino, dominio=None, n=20):
    """Prueba varias formas de filtrar; junta lo que devuelvan las que funcionen."""
    vistas, res = set(), []
    filtros = []
    base = {'gameDomainName': [{'value': dominio, 'op': 'EQUALS'}]} if dominio else {}
    filtros.append((dict(base, nameStemmed=[{'value': termino, 'op': 'MATCHES'}]), [{'relevance': {'direction': 'DESC'}}]))
    filtros.append((dict(base, nameStemmed=[{'value': termino, 'op': 'MATCHES'}]), [{'endorsements': {'direction': 'DESC'}}]))
    filtros.append((dict(base, name=[{'value': '*%s*' % termino, 'op': 'WILDCARD'}]), [{'endorsements': {'direction': 'DESC'}}]))
    filtros.append((dict(base, name=[{'value': termino, 'op': 'EQUALS'}]), None))
    for campos in (CAMPOS_MOD, CAMPOS_MOD_MIN):
        ok = False
        for f, s in filtros:
            q = 'query($f: ModsFilter, $s: [ModsSort!], $n: Int){ mods(filter: $f, sort: $s, count: $n){ nodes { %s } } }' % campos
            d, e = gql(q, {'f': f, 's': s, 'n': n})
            if e:
                log('  nexus: la consulta %s falló: %s' % (list(f.keys()), str(e)[:300]))
                continue
            ok = True
            for m in (d or {}).get('mods', {}).get('nodes', []) or []:
                k = (m.get('game') or {}).get('domainName', ''), m.get('modId')
                if k not in vistas:
                    vistas.add(k)
                    res.append(m)
            if len(res) >= 5:
                break
        if ok:
            break
    return res


def nexus_dominio(juego):
    """Dominio de Nexus del juego (p. ej. witcher3). Lo deduce buscando mods por el título si no lo tiene."""
    titulo = juego['titulo']
    # 1) consulta directa de juegos, si la API la admite
    for q, v in (
        ('query($n:String!){ games(filter:{ name:[{ value:$n, op:WILDCARD }] }, count: 20){ nodes { name domainName } } }', {'n': '*%s*' % titulo}),
        ('query($n:String!){ games(filter:{ name:[{ value:$n, op:WILDCARD }] }, count: 20){ nodes { name domainName } } }', {'n': '*%s*' % titulo.split(':')[0].strip()}),
        ('query($n:String!){ games(filter:{ name:[{ value:$n, op:MATCHES }] }, count: 20){ nodes { name domainName } } }', {'n': titulo}),
    ):
        d, e = gql(q, v)
        nodos = ((d or {}).get('games') or {}).get('nodes') or []
        if nodos:
            mejor = max(nodos, key=lambda g: parecido(g.get('name'), titulo))
            if parecido(mejor.get('name'), titulo) >= 0.6:
                log('  nexus: dominio por búsqueda de juegos:', mejor['domainName'], '(%s)' % mejor['name'])
                return mejor['domainName']
        elif e:
            log('  nexus: búsqueda de juegos no disponible:', str(e)[:200])
    # 2) mods cuyo juego se llame como el nuestro
    cuenta = {}
    for t in (titulo, titulo.split(':')[0]):
        for m in nexus_buscar_mods(t, None, 50):
            g = m.get('game') or {}
            if g.get('domainName') and parecido(g.get('name'), titulo) >= 0.6:
                cuenta[g['domainName']] = cuenta.get(g['domainName'], 0) + 1
    if cuenta:
        dom = max(cuenta, key=cuenta.get)
        log('  nexus: dominio deducido de los mods:', dom)
        return dom
    return None


def reciente(m, dias=400):
    try:
        f = dt.datetime.fromisoformat(str(m.get('updatedAt') or '').replace('Z', '+00:00'))
        return (dt.datetime.now(dt.timezone.utc) - f).days <= dias
    except ValueError:
        return False


def puntuar(m, termino):
    """Parecido del nombre; a igualdad, pesa algo la popularidad y bastante que esté actualizado (versiones nuevas del juego)."""
    import math
    p = parecido(m.get('name'), termino)
    if norm(m.get('name')) == norm(termino):
        p += 0.2
    p += min(0.05, math.log10((m.get('endorsements') or 0) + 1) / 100)
    if reciente(m):
        p += 0.03
    if m.get('adultContent') or m.get('adult'):
        p -= 0.15
    return p


def pedir_mod(juegos, juego_id, nombre):
    juego = next((g for g in juegos if g['id'] == juego_id), None)
    if not juego:
        return None, 'No encuentro el juego «%s» en la lista de Tecnogames.' % juego_id
    mods = juego.setdefault('mods', [])
    if any(norm(m.get('pedido') or m.get('nombre')) == norm(nombre) for m in mods):
        return None, '«%s» ya estaba en la lista de mods de %s.' % (nombre, juego['titulo'])

    dominio = juego.get('nexus')
    encontrados = nexus_buscar_mods(nombre, dominio) if dominio else []
    if not encontrados:
        nuevo = nexus_dominio(juego)
        if nuevo and nuevo != dominio:
            dominio = nuevo
            juego['nexus'] = nuevo
            encontrados = nexus_buscar_mods(nombre, dominio)
    if dominio:
        encontrados = [m for m in encontrados if (m.get('game') or {}).get('domainName', dominio) == dominio]
    for m in sorted(encontrados, key=lambda m: -puntuar(m, nombre))[:5]:
        log('  candidato %.2f · %s (id %s, %s apoyos)' % (puntuar(m, nombre), m.get('name'), m.get('modId'), m.get('endorsements')))

    entrada = {'nombre': nombre}
    otros = []
    if encontrados:
        mejor = max(encontrados, key=lambda m: puntuar(m, nombre))
        if parecido(mejor.get('name'), nombre) >= 0.55:
            url = 'https://www.nexusmods.com/%s/mods/%s' % (dominio, mejor['modId'])
            if any(m.get('url') == url for m in mods):
                return None, '«%s» ya estaba en la lista de mods de %s.' % (mejor['name'], juego['titulo'])
            entrada = {'nombre': mejor['name'].strip(), 'url': url}
            if mejor.get('version'):
                entrada['version'] = str(mejor['version']).strip()[:24]
            autor = mejor.get('author') or (mejor.get('uploader') or {}).get('name')
            if autor:
                entrada['autor'] = limpio(autor, 60)
            if mejor.get('summary'):
                entrada['resumen'] = limpio(mejor['summary'], 170)
            img = mejor.get('thumbnailUrl') or mejor.get('pictureUrl')
            if img and img.startswith('https://') and not (mejor.get('adultContent') or mejor.get('adult')):
                entrada['img'] = img
            otros = [m for m in sorted(encontrados, key=lambda m: -puntuar(m, nombre)) if m is not mejor and parecido(m.get('name'), nombre) >= 0.8][:3]
            if norm(mejor.get('name')) != norm(nombre):
                entrada['aprox'] = True
    if 'url' not in entrada:
        q = urllib.parse.quote_plus('%s %s' % (juego['titulo'], nombre))
        entrada['url'] = 'https://duckduckgo.com/?q=site%3Anexusmods.com+' + q
        entrada['sinEnlace'] = True
    entrada['pedido'] = nombre
    entrada['fecha'] = dt.date.today().isoformat()
    mods.append(entrada)

    if entrada.get('sinEnlace'):
        msg = ('No he encontrado «%s» en Nexus Mods para %s, así que lo he apuntado con un enlace de búsqueda. '
               'Si me pasas el enlace correcto, lo cambio.' % (nombre, juego['titulo']))
    else:
        msg = 'Apuntado en %s: [%s](%s)' % (juego['titulo'], entrada['nombre'], entrada['url'])
        if entrada.get('version'):
            msg += ', versión %s' % entrada['version']
        if entrada.get('aprox'):
            msg += '. El nombre no coincide exactamente con «%s»: revisa que sea el mod que buscabas.' % nombre
            if otros:
                msg += ' Otros parecidos: ' + '; '.join('[%s](https://www.nexusmods.com/%s/mods/%s)' % (m['name'], dominio, m['modId']) for m in otros) + '.'
        else:
            msg += '.'
    return 'Añadir mod: %s (%s)' % (entrada['nombre'], juego['titulo']), msg


# ---------------------------------------------------------------- nombres

ROMANOS = {'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9, 'x': 10,
           'xi': 11, 'xii': 12, 'xiii': 13, 'xiv': 14, 'xv': 15, 'xvi': 16}
INV_ROMANOS = {v: k for k, v in ROMANOS.items()}


def numeros(s):
    """Números de una secuencia (2, II, 6, VI...) como enteros, para no confundir GTA V con GTA VI."""
    out = set()
    for t in norm(s).split():
        if t.isdigit() and int(t) < 30:
            out.add(int(t))
        elif t in ROMANOS and t not in ('i', 'x', 'v'):
            out.add(ROMANOS[t])
        elif t in ('v', 'x') and len(norm(s).split()) > 1:
            out.add(ROMANOS[t])
    return out


def variantes(nombre):
    """El nombre tal cual y formas parecidas: siglas desplegadas y números en romano o en cifras."""
    base = ' '.join(nombre.split())
    v = [base]

    def add(x):
        if x and norm(x) not in [norm(y) for y in v]:
            v.append(x)
    exp = re.sub(r'\bgta\b', 'Grand Theft Auto', base, flags=re.I)
    add(exp)
    for t in list(v):
        add(re.sub(r'\b(\d{1,2})\b', lambda m: INV_ROMANOS.get(int(m.group(1)), m.group(1)).upper(), t))
        add(re.sub(r'\b(i{1,3}|iv|v|vi{1,3}|ix|x|xi{1,3}|xiv|xv|xvi)\b', lambda m: str(ROMANOS[m.group(1).lower()]), t, flags=re.I))
    return v[:5]


def puntuacion(candidato, nombre):
    """Parecido entre el nombre buscado (o sus variantes) y el de un resultado; 0 si el número de la saga no coincide."""
    nq, nc = numeros(nombre), numeros(candidato)
    if nq and nq != nc:
        return 0.0
    p = max(parecido(candidato, v) for v in variantes(nombre))
    if not nq and nc:
        p -= 0.12  # 'Hades' antes que 'Hades II'
    return p


# ---------------------------------------------------------------- Steam

def steam_buscar(nombre):
    for term in variantes(nombre):
        try:
            r = get_json('https://store.steampowered.com/api/storesearch/?' + urllib.parse.urlencode({'term': term, 'l': 'spanish', 'cc': 'ES'}))
        except RuntimeError as e:
            log('  steam no responde:', e)
            return None
        items = [i for i in r.get('items') or [] if i.get('type', 'app') == 'app']
        for i in items[:6]:
            log('  steam candidato %.2f · %s (%s) [%s]' % (puntuacion(i['name'], nombre), i['name'], i['id'], term))
        if not items:
            continue
        mejor = max(items[:8], key=lambda i: (puntuacion(i['name'], nombre), -items.index(i)))
        if puntuacion(mejor['name'], nombre) >= 0.5:
            return mejor
    return None


def steam_ficha(appid):
    r = get_json('https://store.steampowered.com/api/appdetails?' + urllib.parse.urlencode({'appids': appid, 'l': 'spanish', 'cc': 'ES'}))
    d = r.get(str(appid)) or {}
    return d.get('data') if d.get('success') else None


def steam_assets(appid):
    q = {'ids': [{'appid': int(appid)}], 'context': {'language': 'spanish', 'country_code': 'ES'}, 'data_request': {'include_assets': True}}
    try:
        r = get_json('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + urllib.parse.quote(json.dumps(q)))
        it = (r.get('response') or {}).get('store_items') or []
        a = (it[0] if it else {}).get('assets') or {}
    except RuntimeError:
        a = {}
    fmt = a.get('asset_url_format')

    def url(*claves, por_defecto=None):
        for k in claves:
            if fmt and a.get(k):
                return STEAM_CDN + fmt.replace('${FILENAME}', a[k])
        return por_defecto

    vieja = 'https://cdn.akamai.steamstatic.com/steam/apps/%s/' % appid
    return {
        'hero': [u for u in (url('library_hero_2x', 'library_hero'), vieja + 'library_hero.jpg') if u],
        'capsula': [u for u in (url('library_capsule_2x', 'library_capsule'), vieja + 'library_600x900_2x.jpg', vieja + 'library_600x900.jpg') if u],
    }


# ---------------------------------------------------------------- PlayStation Store

EDICIONES = ('edition', 'edicion', 'bundle', 'pack', 'upgrade', 'deluxe', 'ultimate', 'premium', 'collection', 'coleccion', 'dlc', 'season', 'pase')
TIPOS_JUEGO = ('FULL_GAME', 'PREMIUM_EDITION', 'GAME_BUNDLE', 'GAME', 'PSN_GAME', 'UNKNOWN')


def ps_busqueda(termino, n=14):
    v = {'countryCode': 'ES', 'languageCode': 'es', 'nextCursor': '', 'pageOffset': 0, 'pageSize': n, 'searchTerm': termino}
    e = {'persistedQuery': {'version': 1, 'sha256Hash': PS_HASH}}
    u = PS_API + '?' + urllib.parse.urlencode({'operationName': 'getSearchResults', 'variables': json.dumps(v), 'extensions': json.dumps(e)})
    r = json.loads(http(u, headers={'Content-Type': 'application/json', 'x-apollo-operation-name': 'getSearchResults',
                                    'x-psn-store-locale-override': 'es-ES', 'Accept': 'application/json'}, tries=2).decode('utf-8'))
    return ((r.get('data') or {}).get('universalSearch') or {}).get('results') or []


def ps_buscar(nombre):
    """Mejor juego (no DLC ni suscripciones) de PlayStation Store para ese nombre, o None."""
    for term in variantes(nombre):
        try:
            res = ps_busqueda(term)
        except (RuntimeError, ValueError) as e:
            log('  playstation no responde:', e)
            return None
        juegos = [x for x in res if x.get('storeDisplayClassification') in TIPOS_JUEGO and x.get('id') and x.get('name')]

        def nota(x):
            n = puntuacion(x['name'], nombre)
            if any(w in norm(x['name']).split() for w in EDICIONES):
                n -= 0.08  # 'Hades' antes que 'Hades: Deluxe Edition'
            if x.get('storeDisplayClassification') != 'FULL_GAME':
                n -= 0.02
            return n
        for x in juegos[:6]:
            log('  playstation candidato %.2f · %s (%s) [%s]' % (nota(x), x['name'], x['id'], term))
        if not juegos:
            continue
        mejor = max(juegos, key=lambda x: (nota(x), -juegos.index(x)))
        if puntuacion(mejor['name'], nombre) >= 0.5:
            return mejor
    return None


def ps_pagina(pid):
    """Fecha, editora, géneros y descripción de la página del juego (si no se puede leer, devuelve lo que haya)."""
    d = {}
    try:
        h = http(PS_WEB + urllib.parse.quote(pid), headers={'Accept': 'text/html', 'Accept-Language': 'es-ES,es;q=0.9'}, tries=2).decode('utf-8', 'replace')
    except RuntimeError as e:
        log('  no pude abrir la página de PlayStation:', e)
        return d

    def dq(clave):
        m = re.search(r'data-qa="%s"[^>]*>(.*?)</(?:span|div|dd|p|a)>' % re.escape(clave), h, re.S)
        return limpio(m.group(1)) if m else ''
    d['fecha'] = dq('gameInfo#releaseInformation#releaseDate-value')
    d['editor'] = dq('gameInfo#releaseInformation#publisher-value')
    d['genero'] = dq('gameInfo#releaseInformation#genre-value')
    d['plataforma'] = dq('gameInfo#releaseInformation#platform-value')
    m = re.search(r'data-qa="mfe-game-overview#description"[^>]*>(.*?)</p>', h, re.S) or re.search(r'data-qa="mfe-game-overview#description"[^>]*>(.*?)</(?:div|span)>', h, re.S)
    d['desc'] = limpio(m.group(1)) if m else ''
    if not d['desc']:
        m = re.search(r'<meta[^>]+name="description"[^>]+content="([^"]+)"', h) or re.search(r'<meta[^>]+property="og:description"[^>]+content="([^"]+)"', h)
        d['desc'] = limpio(m.group(1)) if m else ''
    return d


def ps_imagenes(media):
    """URLs de la ilustración grande y de la portada vertical, según el papel de cada imagen."""
    def de(*roles, ancho):
        out = []
        for r in roles:
            for m in media or []:
                if m.get('role') == r and m.get('type') == 'IMAGE' and m.get('url'):
                    out.append(m['url'] + ('&' if '?' in m['url'] else '?') + 'w=%d' % ancho)
        return out
    hero = de('BACKGROUND', 'SIXTEEN_BY_NINE_BANNER', 'EDITION_KEY_ART', 'SCREENSHOT', 'FOUR_BY_THREE_BANNER', ancho=1920)
    capsula = de('PORTRAIT_BANNER', 'GAMEHUB_COVER_ART', 'FOUR_BY_THREE_BANNER', ancho=700)
    return {'hero': hero, 'capsula': capsula}


def ps_futuro(txt):
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', (txt or '').strip())
    if not m:
        return False
    return (int(m.group(3)), int(m.group(2)), int(m.group(1))) > (time.gmtime().tm_year, time.gmtime().tm_mon, time.gmtime().tm_mday)


def ps_datos(x):
    """Datos comunes (los mismos que saco de Steam) a partir de un resultado de PlayStation Store."""
    pg = ps_pagina(x['id'])
    titulo = limpio(x['name']).replace('™', '').replace('®', '').strip()
    corto, largo, anio = fecha(re.sub(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', lambda m: '%d %s %s' % (int(m.group(1)), NOMBRES[int(m.group(2)) - 1] if 1 <= int(m.group(2)) <= 12 else '', m.group(3)), pg.get('fecha', '')))
    pubs = [pg['editor']] if pg.get('editor') else []
    generos = [limpio(t) for t in re.split(r'[,/]', pg.get('genero', '')) if limpio(t)][:3]
    plat = [t for t in (x.get('platforms') or []) if t] or [t for t in re.split(r'[,/]', pg.get('plataforma', '')) if t.strip()]
    return {
        'titulo': titulo, 'corto': corto, 'largo': largo, 'anio': anio, 'devs': [], 'pubs': pubs, 'generos': generos,
        'plataformas': [y.strip() for y in plat] or ['PlayStation'], 'desc': pg.get('desc') or '',
        'proximo': ps_futuro(pg.get('fecha', '')),
        'imagenes': ps_imagenes(x.get('media')), 'fuente': 'PlayStation Store', 'clave': 'playstation', 'valor': x['id'],
        'nota_plat': 'puede que también esté en otras plataformas',
    }


def bajar_imagen(urls):
    from PIL import Image
    for u in urls:
        try:
            im = Image.open(io.BytesIO(http(u, tries=2))).convert('RGB')
            if im.width >= 200:
                log('  imagen', u[:110], im.size)
                return im
        except Exception as e:  # noqa: BLE001
            log('  sin imagen en', u[:110], e)
    return None


def foco_x(im):
    """Busca en qué parte horizontal de la ilustración está lo interesante (bordes y color)."""
    from PIL import ImageFilter
    w = 240
    h = max(40, round(im.height * w / im.width))
    p = im.resize((w, h))
    bordes = p.convert('L').filter(ImageFilter.FIND_EDGES)
    hsv = p.convert('HSV')
    col = []
    for x in range(w):
        s = 0
        for y in range(h):
            s += bordes.getpixel((x, y)) + hsv.getpixel((x, y))[1] * 0.35
        col.append(s)
    ventana = max(8, min(w, round(h * 1.1)))
    mejor, xm = -1, w // 2
    for x0 in range(0, w - ventana + 1, 2):
        v = sum(col[x0:x0 + ventana])
        v *= 1 - 0.3 * abs((x0 + ventana / 2) / w - 0.5) * 2  # algo de preferencia por el centro
        if v > mejor:
            mejor, xm = v, x0 + ventana / 2
    if w == ventana:
        return 50
    return round(max(0, min(100, (xm - ventana / 2) / (w - ventana) * 100)))


def tinte(im):
    p = im.resize((80, max(20, round(im.height * 80 / im.width)))).convert('RGB')
    sx = sy = peso = 0.0
    import math
    px = p.load()
    for r, g, b in (px[x, y] for y in range(p.height) for x in range(p.width)):
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s > 0.25 and v > 0.2:
            wgt = s * v
            sx += math.cos(h * 2 * math.pi) * wgt
            sy += math.sin(h * 2 * math.pi) * wgt
            peso += wgt
    if peso < 1:
        return '#14182a'
    h = (math.atan2(sy, sx) / (2 * math.pi)) % 1
    r, g, b = colorsys.hsv_to_rgb(h, 0.62, 0.16)
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))


def steam_datos(s, ficha):
    """Datos comunes a partir de la ficha de Steam."""
    appid = int(ficha.get('steam_appid') or s['id'])
    titulo = limpio(ficha['name']).replace('™', '').replace('®', '').strip()
    corto, largo, anio = fecha((ficha.get('release_date') or {}).get('date', ''))
    generos = [limpio(x.get('description')) for x in ficha.get('genres') or [] if x.get('description')]
    generos = [x for x in generos if norm(x) not in ('indie', 'acceso anticipado', 'early access', 'free to play')][:3] or generos[:2]
    plat = ['PC (Steam)']
    if (ficha.get('platforms') or {}).get('mac'):
        plat.append('Mac')
    if (ficha.get('platforms') or {}).get('linux'):
        plat.append('Linux')
    a = steam_assets(appid)
    return {
        'titulo': titulo, 'corto': corto, 'largo': largo, 'anio': anio,
        'devs': [limpio(x) for x in ficha.get('developers') or []][:2],
        'pubs': [limpio(x) for x in ficha.get('publishers') or []][:2],
        'generos': generos, 'plataformas': plat, 'desc': limpio(ficha.get('short_description'), 420),
        'proximo': bool((ficha.get('release_date') or {}).get('coming_soon')),
        'imagenes': {'hero': a['hero'] + ([ficha['background_raw']] if ficha.get('background_raw') else []), 'capsula': a['capsula']},
        'fuente': 'Steam', 'clave': 'steam', 'valor': appid,
        'nota_plat': 'puede que también esté en consolas',
    }


def pedir_juego(juegos, nombre):
    if any(norm(g.get('pedido') or '') == norm(nombre) or norm(g['titulo']) == norm(nombre) for g in juegos):
        return None, '«%s» ya estaba en Tecnogames.' % nombre
    # 1) Steam, por defecto; 2) si no está, PlayStation Store
    d = None
    s = steam_buscar(nombre)
    ficha = steam_ficha(s['id']) if s else None
    if ficha:
        d = steam_datos(s, ficha)
    else:
        log('  no está en Steam; pruebo en PlayStation Store')
        x = ps_buscar(nombre)
        if x:
            d = ps_datos(x)
    if not d:
        g = {'id': slug(nombre), 'titulo': nombre, 'sub': '', 'fecha': '', 'generos': '',
             'desc': 'Ficha pendiente: no he encontrado este juego en Steam ni en PlayStation Store.',
             'ficha': [['Estado', 'Ficha pendiente de completar']], 'escena': 'hub', 'color': '#14182a',
             'pedido': nombre, 'mods': []}
        ids = {x['id'] for x in juegos}
        while g['id'] in ids:
            g['id'] += '-2'
        juegos.insert(0, g)
        return ('Añadir juego: %s (ficha pendiente)' % nombre,
                'No he encontrado «%s» ni en Steam ni en PlayStation Store. Lo he añadido al carrusel con una ficha provisional; '
                'pídeme en el chat que la complete.' % nombre)

    if any(g.get(d['clave']) == d['valor'] for g in juegos):
        return None, '«%s» ya estaba en Tecnogames.' % d['titulo']
    titulo = d['titulo']
    ids = {x['id'] for x in juegos}
    gid = slug(titulo)
    while gid in ids:
        gid += '-2'

    largo = d['largo']
    if d['proximo']:
        largo = (largo or 'Por anunciar') + ' (aún no ha salido)'
    devs, pubs, generos = d['devs'], d['pubs'], d['generos']
    sub = y_lista(devs)
    if pubs and set(pubs) != set(devs):
        sub += (' · ' if sub else '') + y_lista(pubs)
    if d['anio']:
        sub += ' (%s)' % d['anio']
    filas = [['Lanzamiento', largo or 'Por anunciar']]
    if devs and pubs and set(devs) == set(pubs):
        filas.append(['Desarrolla y edita', y_lista(devs)])
    else:
        if devs:
            filas.append(['Desarrolla', y_lista(devs)])
        if pubs:
            filas.append(['Edita', y_lista(pubs)])
    if generos:
        filas.append(['Género', y_lista(generos)])
    filas.append(['Plataformas', y_lista(d['plataformas']) + '; ' + d['nota_plat']])
    filas.append(['Ficha', 'Creada automáticamente con los datos de %s' % d['fuente']])

    g = {'id': gid, 'titulo': titulo, 'sub': sub, 'fecha': d['corto'] or '', 'generos': ', '.join(generos),
         'desc': d['desc'], 'ficha': filas}

    hero = bajar_imagen(d['imagenes']['hero'])
    capsula = bajar_imagen(d['imagenes']['capsula'])
    if hero is not None:
        if hero.height > 1000:
            hero = hero.resize((round(hero.width * 1000 / hero.height), 1000))
        if not PRUEBA:
            IMG.mkdir(parents=True, exist_ok=True)
            hero.save(IMG / ('%s.jpg' % gid), quality=82, optimize=True, progressive=True)
        g['img'] = 'img/juegos/%s.jpg' % gid
        g['foco'] = '%d%% 35%%' % foco_x(hero)
        g['color'] = tinte(hero)
    else:
        g['escena'] = 'hub'
        g['color'] = '#14182a'
    fuente_mini = capsula or hero
    if fuente_mini is not None:
        im = fuente_mini
        w, h = im.size
        if w / h > 0.75:
            nw = round(h * 0.75)
            cx = round(w * int(g.get('foco', '50%').split('%')[0]) / 100) if fuente_mini is hero else w // 2
            x0 = max(0, min(w - nw, cx - nw // 2))
            im = im.crop((x0, 0, x0 + nw, h))
        else:
            nh = round(w / 0.75)
            y0 = max(0, (h - nh) // 2)
            im = im.crop((0, y0, w, y0 + nh))
        if not PRUEBA:
            IMG.mkdir(parents=True, exist_ok=True)
            im.resize((300, 400)).save(IMG / ('%s-mini.jpg' % gid), quality=84, optimize=True, progressive=True)
        g['mini'] = 'img/juegos/%s-mini.jpg' % gid
    g[d['clave']] = d['valor']
    g['pedido'] = nombre
    g['mods'] = []
    juegos.insert(0, g)
    log('  ficha:', json.dumps(g, ensure_ascii=False)[:900])
    msg = 'Añadido al carrusel: **%s** (%s). Ficha, fecha, estudio e imágenes sacados de %s.' % (
        titulo, g['fecha'] or 'sin fecha', 'su página de Steam' if d['clave'] == 'steam' else 'PlayStation Store (no estaba en Steam)')
    return 'Añadir juego: %s' % titulo, msg


def pedir_eliminar(juegos, juego_id, nombre):
    """Quita un juego de la lista y borra sus imágenes. Las guías (carpeta guias/) no se tocan."""
    j = None
    for g in juegos:
        if g['id'] == juego_id:
            j = g
            break
    if j is None:
        for g in juegos:
            if norm(g['titulo']) == norm(nombre) or norm(g.get('pedido') or '') == norm(nombre):
                j = g
                break
    if j is None:
        return None, '«%s» ya no estaba en Tecnogames.' % nombre
    juegos.remove(j)
    borradas = []
    for clave in ('img', 'mini'):
        ruta = j.get(clave) or ''
        # solo imágenes de img/juegos/ y que no use otro juego
        if not ruta.startswith('img/juegos/') or '..' in ruta:
            continue
        if any(o.get(c) == ruta for o in juegos for c in ('img', 'mini')):
            continue
        f = RAIZ / ruta
        if f.is_file():
            if not PRUEBA:
                f.unlink()
            borradas.append(ruta)
    aviso = ''
    if j.get('guia') and j['guia'] != 'pronto':
        aviso = ' Su guía (`%s`) sigue en el repositorio; bórrala a mano si ya no la quieres.' % j['guia']
    log('  eliminado:', j['id'], borradas)
    return ('Eliminar juego: %s' % j['titulo'],
            'Eliminado de Tecnogames: **%s**%s.%s' % (j['titulo'], ' (imágenes borradas: %d)' % len(borradas) if borradas else '', aviso))


# ---------------------------------------------------------------- petición

def separar_nombres(texto):
    """Varios nombres en una misma línea se separan con punto y coma."""
    return [re.sub(r'\s+', ' ', x).strip()[:120] for x in re.split(r'\s*;\s*', texto or '') if x.strip()]


def leer_peticion():
    if os.environ.get('EVENTO') == 'workflow_dispatch':
        nom = os.environ.get('IN_NOMBRE', '')
        return {'tipo': os.environ.get('IN_TIPO', ''), 'nombre': nom, 'nombres': separar_nombres(nom.replace('\n', ';')),
                'juego': os.environ.get('IN_JUEGO', '')}
    cuerpo = os.environ.get('ISSUE_BODY', '')
    p = {'nombres': []}
    for linea in cuerpo.splitlines():
        m = re.match(r'^\s*(tipo|juego|nombre)\s*:\s*(.+?)\s*$', linea, re.I)
        if not m:
            continue
        k = m.group(1).lower()
        if k == 'nombre':
            p['nombres'] += separar_nombres(m.group(2))
        if k not in p:
            p[k] = m.group(2)
    return p


def sh(*cmd, check=True):
    log('$', ' '.join(cmd))
    return subprocess.run(cmd, cwd=RAIZ, check=check)


def guardar(mensaje, rehacer=None):
    """Commit + push. Si otra petición se ha colado antes (conflicto), vuelve a partir de
    lo último que hay en el repo y repite el cambio con `rehacer()` (que reescribe los ficheros)."""
    sh('git', 'config', 'user.name', 'github-actions[bot]')
    sh('git', 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
    for i in range(6):
        sh('git', 'add', 'data', 'img')
        if subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=RAIZ).returncode == 0:
            log('Sin cambios que guardar.')
            return
        sh('git', 'commit', '-m', mensaje)
        if subprocess.run(['git', 'push'], cwd=RAIZ).returncode == 0:
            return
        time.sleep(2 + i * 2)
        if rehacer:
            sh('git', 'rebase', '--abort', check=False)
            sh('git', 'fetch', 'origin')
            sh('git', 'reset', '--hard', 'origin/main')
            rehacer()
        else:
            sh('git', 'pull', '--rebase', check=False)
    raise RuntimeError('No se pudo subir el cambio.')


def responder(texto, cerrar=True):
    n = os.environ.get('ISSUE_NUMBER')
    if not n or os.environ.get('EVENTO') != 'issues':
        return
    sh('gh', 'issue', 'comment', n, '--body', texto, check=False)
    if cerrar:
        sh('gh', 'issue', 'close', n, check=False)


def main_estrenos(tipo, nombres, eid):
    """Calendario de estrenos: lo hace estrenos.py y aquí solo se guarda y se responde. Admite varios nombres de golpe."""
    import estrenos
    lista = estrenos.leer()
    mensajes, commits, fallos = [], [], 0
    for n in nombres:
        try:
            commit, msg = estrenos.atender(tipo, lista, n, eid)
        except Exception as e:  # noqa: BLE001
            log('ERROR', n, repr(e))
            mensajes.append('No he podido completar «%s» (%s).' % (n, e))
            fallos += 1
            continue
        log('Resultado:', msg)
        mensajes.append(msg)
        if commit:
            commits.append(commit)
        else:
            fallos += 1 if not re.search(r'ya estaba|Quitado', msg) else 0
    msg = '\n\n'.join(mensajes)
    if PRUEBA:
        log('Modo prueba: no se guarda nada.')
        return 0
    if commits:
        estrenos.escribir(lista)
        if len(commits) == 1:
            mensaje = commits[0]
        else:
            tit = [c.split(': ', 1)[-1] for c in commits]
            mensaje = ('Añadir estrenos: ' + ', '.join(tit))[:140]

        def rehacer():
            nueva = estrenos.leer()
            for n in nombres:
                try:
                    estrenos.atender(tipo, nueva, n, eid)
                except Exception as e:  # noqa: BLE001
                    log('ERROR al rehacer', n, repr(e))
            estrenos.escribir(nueva)

        guardar(mensaje, rehacer)
        msg += '\n\nSe verá en el calendario en un par de minutos.'
    responder(msg, cerrar=bool(commits) or not fallos)
    return 1 if fallos and not commits else 0


def main():
    p = leer_peticion()
    tipo = norm(p.get('tipo'))
    nombre = re.sub(r'\s+', ' ', p.get('nombre') or '').strip()[:120]
    log('Petición:', json.dumps(p, ensure_ascii=False), '· prueba' if PRUEBA else '')
    if PRUEBA:
        esquema()
    if tipo not in ('mod', 'juego', 'eliminar', 'estreno juego', 'estreno pelicula', 'estreno eliminar') or not nombre:
        responder('No entiendo esta petición: falta el tipo (mod, juego, eliminar, estreno-juego, estreno-pelicula o estreno-eliminar) o el nombre.', cerrar=False)
        return 1
    if tipo.startswith('estreno'):
        return main_estrenos(tipo, p.get('nombres') or [nombre], (p.get('juego') or '').strip())
    juegos = leer()
    try:
        if tipo == 'mod':
            commit, msg = pedir_mod(juegos, (p.get('juego') or '').strip(), nombre)
        elif tipo == 'eliminar':
            commit, msg = pedir_eliminar(juegos, (p.get('juego') or '').strip(), nombre)
        else:
            commit, msg = pedir_juego(juegos, nombre)
    except Exception as e:  # noqa: BLE001
        log('ERROR', repr(e))
        responder('No he podido completar la petición (%s). Vuelve a intentarlo en un rato o pídemelo en el chat.' % e, cerrar=False)
        return 1
    log('Resultado:', msg)
    if PRUEBA:
        log('Modo prueba: no se guarda nada.')
        return 0
    if commit:
        escribir(juegos)
        guardar(commit)
        msg += '\n\nSe verá en la web en un par de minutos.'
    responder(msg)
    return 0


if __name__ == '__main__':
    sys.exit(main())
