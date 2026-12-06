#!/usr/bin/env python3
"""Tecnogames: eventos especiales de videojuegos (State of Play, Nintendo Direct, Xbox Games Showcase, Summer Game Fest,
Gamescom Opening Night Live, The Game Awards...). Se ejecuta solo, cada pocas horas, desde
.github/workflows/eventos.yml y deja los datos en data/eventos.js.

Fuentes (si una falla se usa la otra y se conserva lo que ya había):
  - Releases.com: fichas de eventos (fecha) y su calendario de eventos.
  - Gematsu (calendario de eventos, API pública de The Events Calendar): es donde aparece en cuanto se anuncia un
    State of Play, un Nintendo Direct, etc., con fecha y hora exactas.

Cada evento: {id, nombre, marca, principal, fecha, inicio, fin, todoDia, desc, enlace, url, fuente, h}
  - fecha: AAAA-MM-DD en hora de Madrid. inicio/fin: ISO en UTC (vacío si solo se conoce el día).
"""
import time
import datetime as dt
import hashlib
import html
import json
import os
import re
import sys
import urllib.parse

import peticiones as P
import estrenos as E

DATOS = P.RAIZ / 'data' / 'eventos.js'
GEMATSU = 'https://www.gematsu.com/wp-json/tribe/events/v1/events'
MAD = None
try:
    from zoneinfo import ZoneInfo
    MAD = ZoneInfo('Europe/Madrid')
except Exception:  # noqa: BLE001
    MAD = None

CABECERA = '''/* Tecnogames: eventos especiales de videojuegos.
   Lo actualiza solo la Action .github/workflows/eventos.yml (cada pocas horas); no hace falta tocarlo a mano.
   Tiene que seguir siendo JSON válido. "inicio" y "fin" van en UTC; "fecha" es el día en hora de Madrid. */
'''

# marca -> (patrón en el nombre, ¿es de los principales?)
MARCAS = [
    ('playstation', r'state of play|playstation|ps5|ps vr', True),
    ('nintendo', r'nintendo|indie world|treehouse', True),
    ('xbox', r'xbox|developer direct|id@xbox', True),
    ('sgf', r'^summer game fest|wholesome direct|future games show|pc gaming show|ubisoft forward', True),
    ('gamescom', r'gamescom|opening night live', True),
    ('tga', r'^the game awards', True),
    ('tgs', r'tokyo game show', True),
    ('e3', r'\be3\b', True),
]
# lo que Gematsu anota y no interesa (emisiones de un solo juego, actualizaciones...)
SOBRA = re.compile(r'version \d|update preview|preview special|special broadcast|special program|completion celebration|'
                   r'new year|vol\.|\bvol \d|connect #|stage event|talk show|campaign', re.I)
INTERESA = re.compile(r'state of play|nintendo direct|indie world|partner showcase|xbox|developer direct|summer game fest|'
                      r'gamescom|opening night live|game awards|tokyo game show|blizzcon|day of the devs|wholesome direct|'
                      r'future games show|pc gaming show|ubisoft forward|devcom|bitsummit|jump festa|indie live expo|\bevo\b|'
                      r'capcom spotlight|capcom showcase|square enix|annapurna|steam next fest|resident evil|sega|konami|bandai|'
                      r'playstation|nintendo|showcase|awards|expo\b|\bdirect\b|e3\b|ign live|uploadvr|lags|'
                      r'esports world|quakecon|pax |anime expo|game developers conference|\bgdc\b', re.I)
ETIQ_EVENTO = {'event', 'presentation', 'showcase', 'livestream', 'convention', 'awards', 'expo', 'live event'}


def log(*a):
    P.log(*a)


def hoy():
    return dt.date.today()


# ---------------------------------------------------------------- datos

def leer():
    if not DATOS.exists():
        return []
    t = DATOS.read_text(encoding='utf-8')
    i = t.index('[', t.index('window.TG_EVENTOS'))
    return json.loads(t[i:t.rindex(']') + 1])


def escribir(lista):
    out = [CABECERA.rstrip('\n'), 'window.TG_EVENTOS = [']
    for i, e in enumerate(lista):
        out.append('  %s%s' % (json.dumps(e, ensure_ascii=False, separators=(',', ':')), ',' if i < len(lista) - 1 else ''))
    out.append('];')
    DATOS.parent.mkdir(parents=True, exist_ok=True)
    DATOS.write_text('\n'.join(out) + '\n', encoding='utf-8')


# ---------------------------------------------------------------- utilidades

def marca_de(nombre):
    n = nombre.lower()
    for m, pat, princ in MARCAS:
        if re.search(pat, n):
            return m, princ
    return 'otros', False


def hash_corto(t):
    return hashlib.sha1((t or '').encode('utf-8')).hexdigest()[:8]


def a_utc(texto):
    """'2026-12-11 00:30:00' (UTC) -> datetime con zona UTC."""
    try:
        return dt.datetime.strptime(texto[:19], '%Y-%m-%d %H:%M:%S').replace(tzinfo=dt.timezone.utc)
    except (ValueError, TypeError):
        return None


def iso_utc(d):
    return d.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ') if d else ''


def fecha_madrid(d):
    return (d.astimezone(MAD) if MAD else d).date().isoformat()


def texto_html(h):
    h = re.sub(r'<\s*br\s*/?>|</p>', '\n', h or '', flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    return re.sub(r'[ \t\r\f\v]+', ' ', re.sub(r'\n\s*', '\n', t)).strip()


def enlace_directo(h):
    for m in re.finditer(r'href=["\']([^"\']+)["\']', h or ''):
        u = html.unescape(m.group(1))
        if re.search(r'youtube\.com/(watch|live|@|channel|c/)|youtu\.be/|twitch\.tv/', u):
            return u
    return ''


def similares(a, b):
    ta, tb = set(P.norm(a).split()) - {'2026', '2027', '2028'}, set(P.norm(b).split()) - {'2026', '2027', '2028'}
    return len(ta & tb) / max(1, len(ta | tb))


# ---------------------------------------------------------------- Gematsu

def gematsu():
    """Lista de eventos de Gematsu desde hace unos meses hasta dentro de año y medio. None si no se pudo leer."""
    d0 = (hoy() - dt.timedelta(days=260)).isoformat()
    d1 = (hoy() + dt.timedelta(days=600)).isoformat()
    out, pag = [], 1
    while pag <= 8:
        u = GEMATSU + '?' + urllib.parse.urlencode({'per_page': 50, 'page': pag, 'start_date': d0, 'end_date': d1})
        try:
            j = json.loads(P.http(u, headers={'User-Agent': E.UA_NAV, 'Accept': 'application/json'}, tries=2).decode('utf-8'))
        except Exception as ex:  # noqa: BLE001
            log('  Gematsu no responde:', ex)
            return None if not out else out
        evs = j.get('events') or []
        out += evs
        if not j.get('next_rest_url') or not evs:
            break
        pag += 1
    log('  Gematsu: %d eventos en la ventana' % len(out))
    return out


def desde_gematsu(x):
    nombre = P.limpio(html.unescape(x.get('title') or ''))
    if not nombre or SOBRA.search(nombre) or not INTERESA.search(nombre):
        return None
    ini, fin = a_utc(x.get('utc_start_date')), a_utc(x.get('utc_end_date'))
    if not ini:
        return None
    todo = bool(x.get('all_day'))
    marca, princ = marca_de(nombre)
    desc_html = x.get('description') or ''
    url = x.get('url') or ''
    return {
        'id': 'g%s' % x.get('id'), 'nombre': nombre, 'marca': marca, 'principal': princ,
        'fecha': (x.get('start_date') or '')[:10] if todo else fecha_madrid(ini),
        'inicio': '' if todo else iso_utc(ini), 'fin': '' if todo else iso_utc(fin),
        'todoDia': todo, '_desc_en': texto_html(desc_html), 'enlace': enlace_directo(desc_html) or url, 'url': url,
        'fuente': 'Gematsu',
    }


# ---------------------------------------------------------------- Releases.com

CALENDARIOS = ['/calendar?f=tags%3AEvent', '/calendar/games_youtube', '/calendar/games_twitch',
               '/calendar?f=tags%3APresentation', '/calendar?f=tags%3AShowcase']
SLUGS_FIJOS = ['nintendo-direct', 'summer-game-fest-{y}', 'xbox-games-showcase-{y}', 'the-game-awards-{y}',
               'gamescom-opening-night-live-{y}', 'gamescom-{y}', 'tokyo-game-show-{y}', 'state-of-play-{y}',
               'playstation-state-of-play-{y}', 'nintendo-direct-{y}', 'e3-{y}']


def releases():
    """Eventos de Releases.com. None si no se pudo leer nada."""
    slugs = []
    for ruta in CALENDARIOS:
        try:
            h = E.rl_abrir(ruta)
        except Exception as ex:  # noqa: BLE001
            log('  Releases.com:', ruta, ex)
            continue
        for m in re.finditer(r'href="/p/([a-z0-9\-]+)"', h):
            if m.group(1) not in slugs:
                slugs.append(m.group(1))
    y = hoy().year
    for pat in SLUGS_FIJOS:
        for yy in (y, y + 1):
            s = pat.format(y=yy)
            if s not in slugs:
                slugs.append(s)
    out, ok = [], False
    for s in slugs[:80]:
        try:
            f = E.rl_ficha(E.rl_abrir('/p/' + s))
            ok = True
        except Exception as ex:  # noqa: BLE001
            log('  Releases.com', s, ex)
            continue
        if not f:
            continue
        etiq = {P.norm(t) for t in f['etiquetas']}
        if not (etiq & ETIQ_EVENTO) and s not in [p.format(y=yy) for p in SLUGS_FIJOS for yy in (y, y + 1)]:
            continue
        if f['precision'] != 'dia':
            continue
        marca, princ = marca_de(f['titulo'])
        stream = ''
        for k, v in f['enlaces'].items():
            if re.search(r'youtube|twitch', v):
                stream = v
        out.append({
            'id': 'r-%s' % s, 'nombre': f['titulo'], 'marca': marca, 'principal': princ, 'fecha': f['fecha'], 'inicio': '', 'fin': '',
            'todoDia': True, '_desc_en': f['resumen'], 'enlace': stream or (E.RL + '/p/' + s), 'url': E.RL + '/p/' + s,
            'fuente': 'Releases.com',
        })
    log('  Releases.com: %d eventos' % len(out))
    return out if ok else None


# ---------------------------------------------------------------- unir

def mismo_evento(a, b):
    """¿Dos fichas (de fuentes distintas) hablan del mismo evento?"""
    try:
        da, db = dt.date.fromisoformat(a['fecha']), dt.date.fromisoformat(b['fecha'])
    except ValueError:
        return False
    if abs((da - db).days) > 1:
        return False
    if a['marca'] != 'otros' and a['marca'] == b['marca']:
        return True
    return similares(a['nombre'], b['nombre']) >= 0.5


def traducir(texto):
    """Google Translate y, si corta por exceso de peticiones, MyMemory. Si ninguno responde devuelve el texto tal cual."""
    es = E.traducir(texto)
    if es.strip() != texto.strip():
        return es
    try:
        out = []
        for frase in re.split(r'(?<=[.!?])\s+', texto[:900]):
            if not frase.strip():
                continue
            u = 'https://api.mymemory.translated.net/get?' + urllib.parse.urlencode({'q': frase[:450], 'langpair': 'en|es'})
            r = json.loads(P.http(u, tries=2).decode('utf-8'))
            t = (r.get('responseData') or {}).get('translatedText') or ''
            if not t or 'MYMEMORY' in t.upper():
                return texto
            out.append(html.unescape(t))
        return ' '.join(out) or texto
    except Exception as e:  # noqa: BLE001
        log('  MyMemory tampoco:', e)
        return texto


def preparar(nuevo, previo, traducciones):
    """Rellena la descripción en español (solo se traduce lo nuevo o lo que ha cambiado)."""
    en = nuevo.pop('_desc_en', '') or ''
    en = E.recortar(en, 600)
    h = hash_corto(en)
    if previo and previo.get('h') == h and previo.get('desc') is not None:
        nuevo['desc'], nuevo['h'] = previo['desc'], h
    elif en and traducciones[0] > 0 and traducciones[1] < 2:
        traducciones[0] -= 1
        time.sleep(1.2)  # el traductor público corta con 429 si se le pide muy deprisa
        es = traducir(en)
        if es.strip() == en.strip():  # no tradujo: se deja en inglés y se reintenta en la próxima pasada
            traducciones[1] += 1
            nuevo['desc'], nuevo['h'] = E.recortar(en, 420), ''
        else:
            traducciones[1] = 0
            nuevo['desc'], nuevo['h'] = E.recortar(es, 420), h
    elif en:
        nuevo['desc'], nuevo['h'] = (previo or {}).get('desc') or E.recortar(en, 420), ''
    else:
        nuevo['desc'], nuevo['h'] = (previo or {}).get('desc', ''), ''
    return nuevo


def unir(previos, gem, rel):
    hoy_s = hoy().isoformat()
    mapa = {e['id']: e for e in previos}
    trad = [25, 0]  # [traducciones que quedan, fallos seguidos]
    vistos_g = set()
    if gem is not None:
        for x in gem:
            n = desde_gematsu(x)
            if not n:
                continue
            vistos_g.add(n['id'])
            mapa[n['id']] = preparar(n, mapa.get(n['id']), trad)
        # eventos de Gematsu que ya no están (cancelados o movidos): fuera si eran futuros
        for i, e in list(mapa.items()):
            if e.get('fuente') == 'Gematsu' and i not in vistos_g and e['fecha'] >= hoy_s:
                log('  se quita (ya no aparece en Gematsu):', e['nombre'])
                del mapa[i]
    vistos_r = set()
    if rel is not None:
        for x in rel:
            vistos_r.add(x['id'])
            g = next((e for e in mapa.values() if e.get('fuente') == 'Gematsu' and mismo_evento(x, e)), None)
            if g:  # ya lo tenemos por Gematsu (con hora): solo se enlaza la ficha de Releases.com
                g['fichaRl'] = x['url']
                mapa.pop(x['id'], None)
                continue
            mapa[x['id']] = preparar(x, mapa.get(x['id']), trad)
        for i, e in list(mapa.items()):
            if e.get('fuente') == 'Releases.com' and i not in vistos_r and e['fecha'] >= hoy_s:
                log('  se quita (ya no aparece en Releases.com):', e['nombre'])
                del mapa[i]
    # el mismo evento en las dos fuentes: se queda el de Gematsu (trae la hora) y se aprovecha el enlace de Releases.com
    for ir, r in [(i, e) for i, e in mapa.items() if e.get('fuente') == 'Releases.com']:
        for g in [e for e in mapa.values() if e.get('fuente') == 'Gematsu']:
            if mismo_evento(r, g):
                if not g.get('desc') and r.get('desc'):
                    g['desc'] = r['desc']
                g['fichaRl'] = r['url']
                del mapa[ir]
                break
    corte = (hoy() - dt.timedelta(days=420)).isoformat()
    lista = [e for e in mapa.values() if e['fecha'] >= corte]
    lista.sort(key=lambda e: (e['fecha'], e.get('inicio') or '', e['nombre']))
    return lista


def main():
    previos = leer()
    gem = gematsu()
    rel = releases()
    if gem is None and rel is None:
        log('No he podido leer ninguna fuente: dejo los eventos como estaban.')
        return 0 if previos else 1
    lista = unir(previos, gem, rel)
    futuros = [e for e in lista if e['fecha'] >= hoy().isoformat()]
    log('Eventos: %d en total, %d próximos.' % (len(lista), len(futuros)))
    for e in futuros[:25]:
        log('  %s %s [%s] %s' % (e['fecha'], (e.get('inicio') or 'todo el día')[11:16], e['marca'], e['nombre']))
    if P.PRUEBA:
        log('Modo prueba: no se guarda nada.')
        return 0
    if lista != previos:
        escribir(lista)
        log('Guardado data/eventos.js')
    else:
        log('Sin cambios.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
