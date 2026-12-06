#!/usr/bin/env python3
"""Tecnogames: atiende las peticiones «Añadir mod», «Añadir juego» y «Eliminar juego» de la web.

La web abre un issue de GitHub con un bloque como este:

    <!-- tecnogames -->
    tipo: mod            (o: juego, eliminar)
    juego: kingdom-come-2  (para mods y para eliminar)
    nombre: Nombre del mod o del juego

La GitHub Action .github/workflows/peticiones.yml ejecuta este script, que:
  - mod:   busca el mod en Nexus Mods dentro del juego y lo añade al final de su lista;
  - juego: busca el juego en Steam, saca ficha, fecha, estudio e ilustraciones y lo añade al carrusel;
  - eliminar: quita el juego del carrusel y borra sus imágenes (img/juegos). No toca la carpeta guias/.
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


# ---------------------------------------------------------------- Steam

def steam_buscar(nombre):
    r = get_json('https://store.steampowered.com/api/storesearch/?' + urllib.parse.urlencode({'term': nombre, 'l': 'spanish', 'cc': 'ES'}))
    items = [i for i in r.get('items') or [] if i.get('type', 'app') == 'app']
    for i in items[:6]:
        log('  steam candidato %.2f · %s (%s)' % (parecido(i['name'], nombre), i['name'], i['id']))
    if not items:
        return None
    mejor = max(items[:8], key=lambda i: (parecido(i['name'], nombre), -items.index(i)))
    return mejor if parecido(mejor['name'], nombre) >= 0.5 else None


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


def pedir_juego(juegos, nombre):
    if any(norm(g.get('pedido') or '') == norm(nombre) or norm(g['titulo']) == norm(nombre) for g in juegos):
        return None, '«%s» ya estaba en Tecnogames.' % nombre
    s = steam_buscar(nombre)
    ficha = steam_ficha(s['id']) if s else None
    if not ficha:
        g = {'id': slug(nombre), 'titulo': nombre, 'sub': '', 'fecha': '', 'generos': '',
             'desc': 'Ficha pendiente: no he encontrado este juego en Steam.',
             'ficha': [['Estado', 'Ficha pendiente de completar']], 'escena': 'hub', 'color': '#14182a',
             'pedido': nombre, 'mods': []}
        ids = {x['id'] for x in juegos}
        while g['id'] in ids:
            g['id'] += '-2'
        juegos.insert(0, g)
        return ('Añadir juego: %s (ficha pendiente)' % nombre,
                'No he encontrado «%s» en Steam. Lo he añadido al carrusel con una ficha provisional; '
                'pídeme en el chat que la complete.' % nombre)

    appid = int(ficha.get('steam_appid') or s['id'])
    if any(g.get('steam') == appid for g in juegos):
        return None, '«%s» ya estaba en Tecnogames.' % ficha['name']
    titulo = limpio(ficha['name']).replace('™', '').replace('®', '').strip()
    ids = {x['id'] for x in juegos}
    gid = slug(titulo)
    while gid in ids:
        gid += '-2'

    corto, largo, anio = fecha((ficha.get('release_date') or {}).get('date', ''))
    if (ficha.get('release_date') or {}).get('coming_soon'):
        largo = (largo or 'Por anunciar') + ' (aún no ha salido)'
    devs = [limpio(x) for x in ficha.get('developers') or []][:2]
    pubs = [limpio(x) for x in ficha.get('publishers') or []][:2]
    generos = [limpio(x.get('description')) for x in ficha.get('genres') or [] if x.get('description')]
    generos = [x for x in generos if norm(x) not in ('indie', 'acceso anticipado', 'early access', 'free to play')][:3] or generos[:2]
    plat = ['PC (Steam)']
    if (ficha.get('platforms') or {}).get('mac'):
        plat.append('Mac')
    if (ficha.get('platforms') or {}).get('linux'):
        plat.append('Linux')

    sub = y_lista(devs)
    if pubs and set(pubs) != set(devs):
        sub += ' · ' + y_lista(pubs)
    if anio:
        sub += ' (%s)' % anio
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
    filas.append(['Plataformas', y_lista(plat) + '; puede que también esté en consolas'])
    filas.append(['Ficha', 'Creada automáticamente con los datos de Steam'])

    g = {'id': gid, 'titulo': titulo, 'sub': sub, 'fecha': corto or '', 'generos': ', '.join(generos),
         'desc': limpio(ficha.get('short_description'), 420), 'ficha': filas}

    a = steam_assets(appid)
    hero = bajar_imagen(a['hero'])
    if hero is None and ficha.get('background_raw'):
        hero = bajar_imagen([ficha['background_raw']])
    capsula = bajar_imagen(a['capsula'])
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
            im.resize((300, 400)).save(IMG / ('%s-mini.jpg' % gid), quality=84, optimize=True, progressive=True)
        g['mini'] = 'img/juegos/%s-mini.jpg' % gid
    g['steam'] = appid
    g['pedido'] = nombre
    g['mods'] = []
    juegos.insert(0, g)
    log('  ficha:', json.dumps(g, ensure_ascii=False)[:900])
    msg = 'Añadido al carrusel: **%s** (%s). Ficha, fecha, estudio e imágenes sacados de su página de Steam.' % (titulo, g['fecha'] or 'sin fecha')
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

def leer_peticion():
    if os.environ.get('EVENTO') == 'workflow_dispatch':
        return {'tipo': os.environ.get('IN_TIPO', ''), 'nombre': os.environ.get('IN_NOMBRE', ''), 'juego': os.environ.get('IN_JUEGO', '')}
    cuerpo = os.environ.get('ISSUE_BODY', '')
    p = {}
    for linea in cuerpo.splitlines():
        m = re.match(r'^\s*(tipo|juego|nombre)\s*:\s*(.+?)\s*$', linea, re.I)
        if m and m.group(1).lower() not in p:
            p[m.group(1).lower()] = m.group(2)
    return p


def sh(*cmd, check=True):
    log('$', ' '.join(cmd))
    return subprocess.run(cmd, cwd=RAIZ, check=check)


def guardar(mensaje):
    sh('git', 'config', 'user.name', 'github-actions[bot]')
    sh('git', 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
    sh('git', 'add', 'data', 'img')
    if subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=RAIZ).returncode == 0:
        log('Sin cambios que guardar.')
        return
    sh('git', 'commit', '-m', mensaje)
    for i in range(4):
        if subprocess.run(['git', 'push'], cwd=RAIZ).returncode == 0:
            return
        sh('git', 'pull', '--rebase', check=False)
        time.sleep(3)
    raise RuntimeError('No se pudo subir el cambio.')


def responder(texto, cerrar=True):
    n = os.environ.get('ISSUE_NUMBER')
    if not n or os.environ.get('EVENTO') != 'issues':
        return
    sh('gh', 'issue', 'comment', n, '--body', texto, check=False)
    if cerrar:
        sh('gh', 'issue', 'close', n, check=False)


def main():
    p = leer_peticion()
    tipo = norm(p.get('tipo'))
    nombre = re.sub(r'\s+', ' ', p.get('nombre') or '').strip()[:120]
    log('Petición:', json.dumps(p, ensure_ascii=False), '· prueba' if PRUEBA else '')
    if PRUEBA:
        esquema()
    if tipo not in ('mod', 'juego', 'eliminar') or not nombre:
        responder('No entiendo esta petición: falta el tipo (mod, juego o eliminar) o el nombre.', cerrar=False)
        return 1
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
