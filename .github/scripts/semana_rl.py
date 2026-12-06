"""Tecnogames: mantiene data/semanas_rl.js, TODOS los lanzamientos de Releases.com semana por semana.

Qué hace:
  1) Recorre el calendario de videojuegos de Releases.com desde hace unos días hasta ~5 meses vista.
  2) Guarda de cada juego: día, plataformas, seguidores (pop) y nivel de interés (nivel), portada y enlace.
  3) A los juegos nuevos les busca la sinopsis, los géneros y el tráiler en su ficha de Releases.com.
  4) Traduce al español las sinopsis que aún están en inglés (unas pocas por pasada).

La vista «Próximos lanzamientos» del calendario ordena cada semana por seguidores: los más potentes arriba.
Si Releases.com no responde, no toca nada. Con IN_PRUEBA=true solo cuenta lo que haría, sin guardar.
"""
import datetime as dt
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
import peticiones as P  # noqa: E402
import estrenos as E  # noqa: E402
from bs4 import BeautifulSoup  # noqa: E402

DATOS = P.RAIZ / 'data' / 'semanas_rl.js'
CABECERA = ('/* Tecnogames: todos los lanzamientos de Releases.com por semana. Lo actualiza .github/workflows/semana.yml (no editar a mano). */\n'
            'window.TG_SEMANAS_RL = ')
ATRAS_DIAS = 21         # cuánto tiempo se conserva un juego ya lanzado
ADELANTE_DIAS = 150     # hasta dónde se mira hacia delante
MAX_FICHAS = 60         # fichas nuevas que se abren por pasada
MAX_TRADUCCIONES = 45   # sinopsis traducidas por pasada (el traductor gratuito tiene límite diario)
PRUEBA = os.environ.get('IN_PRUEBA', '').lower() in ('1', 'true', 'yes')
RL = 'https://www.releases.com'

MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
PLAT = {
    'playstation 5': 'PlayStation 5', 'playstation 4': 'PlayStation 4', 'xbox series x': 'Xbox Series X|S', 'xbox one': 'Xbox One',
    'switch': 'Nintendo Switch', 'switch 2': 'Nintendo Switch 2', 'pc': 'PC', 'pc (early access)': 'PC (acceso anticipado)',
    'ios': 'iOS', 'android': 'Android', 'meta quest 3': 'Meta Quest 3',
}
GENERO = {
    'action': 'Acción', 'adventure': 'Aventura', 'rpg': 'Rol', 'strategy': 'Estrategia', 'rts': 'Estrategia en tiempo real',
    'sci-fi': 'Ciencia ficción', 'platformer': 'Plataformas', 'fantasy': 'Fantasía', 'horror': 'Terror', 'survival': 'Supervivencia',
    'indie': 'Indie', 'simulation': 'Simulación', 'shooter': 'Disparos', 'puzzle': 'Puzles', 'sports': 'Deportes', 'racing': 'Carreras',
    'fighting': 'Lucha', 'open world': 'Mundo abierto', 'co-op': 'Cooperativo', 'turn-based': 'Por turnos', 'roguelike': 'Roguelike',
    'stealth': 'Sigilo', 'soulslike': 'Soulslike', 'anime': 'Anime', 'rhythm': 'Ritmo', 'music': 'Música', 'casual': 'Casual',
    'card game': 'Cartas', 'city builder': 'Construcción de ciudades', 'management': 'Gestión', 'visual novel': 'Novela visual',
    'metroidvania': 'Metroidvania', 'sandbox': 'Sandbox', 'western': 'Western', 'pixel art': 'Pixel art', 'mmo': 'MMO',
    'crafting': 'Crafteo', 'point and click': 'Point and click',
}
NIVEL = {'extremely popular': 5, 'popular': 3, 'extremely anticipated': 5, 'very anticipated': 4, 'anticipated': 3}


def log(*a):
    print(*a, flush=True)


def hoy():
    return dt.datetime.now(dt.timezone.utc).astimezone(dt.timezone(dt.timedelta(hours=1))).date()


def cargar():
    try:
        t = DATOS.read_text(encoding='utf-8')
        j = json.loads(t[t.index('{', t.index('TG_SEMANAS_RL')):t.rindex('}') + 1])
        return j.get('juegos') or []
    except Exception as ex:  # noqa: BLE001
        log('No hay datos previos legibles:', ex)
        return []


def guardar(juegos):
    juegos = sorted(juegos, key=lambda g: (g['fecha'], -g.get('pop', 0), g['titulo']))
    obj = {'generado': hoy().isoformat(), 'fuente': 'Releases.com', 'juegos': juegos}
    cuerpo = '{"generado":%s,"fuente":"Releases.com","juegos":[\n%s\n]};\n' % (
        json.dumps(obj['generado']), ',\n'.join(json.dumps(g, ensure_ascii=False, separators=(',', ':')) for g in juegos))
    DATOS.write_text(CABECERA + cuerpo, encoding='utf-8')


def numero(txt):
    m = re.match(r'\s*([\d.,]+)\s*([KkMm]?)', txt or '')
    if not m:
        return 0
    v = float(m.group(1).replace(',', '.'))
    if m.group(2).lower() == 'k':
        v *= 1000
    elif m.group(2).lower() == 'm':
        v *= 1e6
    return int(round(v))


def solo_texto(el):
    return re.sub(r'\s+', ' ', ''.join(t for t in el.find_all(string=True, recursive=False))).strip()


def analizar(html):
    """Devuelve la lista de juegos con día exacto que hay en una página del calendario y los códigos de día que vio."""
    sp = BeautifulSoup(html, 'html.parser')
    res, dias = [], set()
    for g in sp.select('.RWP-Calendar-Group'):
        m = re.match(r'^(\d{4})-([a-z]{3})-(\d{1,2})$', g.get('data-calendarcode') or '')
        if not m or m.group(2) not in MESES:
            continue
        fecha = '%s-%02d-%02d' % (m.group(1), MESES.index(m.group(2)) + 1, int(m.group(3)))
        dias.add(fecha)
        for c in g.select('.RWPCC-CalendarItems-CardControl'):
            a = c.select_one('a.RWPCC-CalendarItems-CardControl-Name')
            if not a:
                continue
            slug = (a.get('href') or '').split('?')[0].replace('/p/', '').strip('/')
            plats = []
            for v in c.select('[class*="TypeAndVersionsControl-Version"]'):
                p = PLAT.get(solo_texto(v).lower().replace('  ', ' '))
                if p and p not in plats:
                    plats.append(p)
            if not slug or not plats:
                continue
            lab = c.select_one('[class*="LabelControl"]')
            cnt = c.select_one('[class*="TrackbuttonControl-count"]')
            img = c.select_one('img')
            src = (img.get('src') or img.get('data-src') or '') if img else ''
            src = re.sub(r'/\d+$', '/400', src.split('?')[0])
            res.append({
                'id': slug, 'titulo': P.limpio(a.get_text()), 'fecha': fecha, 'precision': 'dia',
                'pop': numero(cnt.get_text() if cnt else ''), 'nivel': NIVEL.get(P.limpio(lab.get_text()).lower() if lab else '', 0),
                'plataformas': plats, 'generos': [], 'sinopsis': '', 'en': 0, 'img': src, 'trailer': '',
                'enlace': RL + '/p/' + slug, 'fuente': 'Releases.com',
            })
    return res, dias


def recorrer(desde, hasta):
    """Pide al calendario ventanas de días hasta cubrir el rango. Cada página trae unos pocos días seguidos."""
    vistos, dias_vistos = {}, set()
    inicio, pedidas, fallos = desde, 0, 0
    while inicio <= hasta and pedidas < 90:
        ruta = '/calendar/games/%d-%s-%d' % (inicio.year, MESES[inicio.month - 1], inicio.day)
        pedidas += 1
        try:
            html = E.rl_abrir(ruta)
        except Exception as ex:  # noqa: BLE001
            fallos += 1
            log('  no se pudo abrir', ruta, '->', str(ex)[:100])
            if fallos >= 4 and not vistos:
                return None
            inicio += dt.timedelta(days=3)
            continue
        res, dias = analizar(html)
        for g in res:
            vistos[(g['id'], g['fecha'])] = g
        dias_vistos |= dias
        ult = max(dias) if dias else None
        if ult and ult >= inicio.isoformat():
            nuevo = dt.date.fromisoformat(ult) + dt.timedelta(days=1)
            inicio = nuevo if nuevo > inicio else inicio + dt.timedelta(days=1)
        else:
            inicio += dt.timedelta(days=3)
        time.sleep(0.6)
    log('  páginas pedidas: %d, días con juegos: %d, juegos: %d' % (pedidas, len(dias_vistos), len(vistos)))
    return list(vistos.values()), dias_vistos


def ficha(slug):
    """Sinopsis (en inglés), géneros y tráiler de la ficha de un juego en Releases.com."""
    h = E.rl_abrir('/p/' + slug)
    sp = BeautifulSoup(h, 'html.parser')
    res = sp.select_one('.RWP-Product-MainInfoView-SummaryLong') or sp.select_one('.RWP-Product-MainInfoView-SummaryShort')
    sin = P.limpio(res.get_text()) if res else ''
    gen = []
    for t in sp.select('.RWP-Product-MainInfoView-Tag'):
        g = GENERO.get(P.limpio(t.get_text()).lower())
        if g and g not in gen:
            gen.append(g)
    vids = []
    for m in re.finditer(r'ytimg\.com/vi/([\w-]{11})/', h):
        if m.group(1) not in vids:
            vids.append(m.group(1))
    return sin[:600], gen[:5], (vids[0] if vids else '')


def main():
    t0 = hoy()
    previos = cargar()
    log('Datos previos:', len(previos), 'juegos')
    desde, hasta = t0 - dt.timedelta(days=3), t0 + dt.timedelta(days=ADELANTE_DIAS)
    r = recorrer(desde, hasta)
    if not r or not r[0]:
        log('Releases.com no ha dado juegos: no se toca nada.')
        return
    nuevos, dias = r
    por_clave = {(g['id'], g['fecha']): g for g in previos}
    ult_visto = max(dias)
    corte = (t0 - dt.timedelta(days=ATRAS_DIAS)).isoformat()
    final = {}
    # lo que ya había: se queda si está fuera de lo recorrido ahora o si Releases.com lo sigue dando
    claves_nuevas = {(g['id'], g['fecha']) for g in nuevos}
    for k, g in por_clave.items():
        if g['fecha'] < corte:
            continue
        en_rango = desde.isoformat() <= g['fecha'] <= ult_visto
        if en_rango and k not in claves_nuevas:
            continue  # Releases.com ya no lo da ese día (se ha movido o se ha retirado)
        final[k] = g
    anadidos = 0
    for g in nuevos:
        k = (g['id'], g['fecha'])
        viejo = final.get(k)
        if viejo:
            for c in ('pop', 'nivel', 'plataformas', 'img', 'titulo'):
                if g.get(c):
                    viejo[c] = g[c]
            continue
        # el mismo juego con otro día: se conserva lo ya sabido (sinopsis, tráiler…)
        for k2, g2 in list(final.items()):
            if g2['id'] == g['id']:
                for c in ('sinopsis', 'en', 'generos', 'trailer'):
                    g[c] = g2.get(c, g[c])
                del final[k2]
        final[k] = g
        anadidos += 1
    juegos = list(final.values())
    for g in juegos:
        g['imp'] = 1 if (g.get('nivel', 0) >= 3 or g.get('pop', 0) >= 200) else 0
    log('Añadidos o movidos: %d. Total: %d' % (anadidos, len(juegos)))

    # fichas que faltan (sinopsis, géneros, tráiler)
    falta = sorted([g for g in juegos if not g.get('sinopsis') and not g.get('fv')], key=lambda g: -g.get('pop', 0))
    n = 0
    for g in falta[:MAX_FICHAS]:
        try:
            sin, gen, vid = ficha(g['id'])
        except Exception as ex:  # noqa: BLE001
            log('  ficha', g['id'], 'falló:', str(ex)[:80])
            continue
        g['sinopsis'], g['en'], g['fv'] = sin, (1 if sin else 0), 1
        if gen:
            g['generos'] = gen
        if vid:
            g['trailer'] = vid
        n += 1
        time.sleep(0.5)
    log('Fichas abiertas:', n)

    # traducir sinopsis
    pend = sorted([g for g in juegos if g.get('en') and g.get('sinopsis')], key=lambda g: -g.get('pop', 0))
    t = 0
    for g in pend[:MAX_TRADUCCIONES]:
        es = E.traducir(g['sinopsis'])
        if es and es.strip() != g['sinopsis'].strip():
            g['sinopsis'], g['en'] = es[:700], 0
            t += 1
    log('Sinopsis traducidas: %d (quedan %d en inglés)' % (t, len(pend) - t))

    if PRUEBA:
        log('Prueba: no se guarda nada.')
        return
    guardar(juegos)
    log('Guardado:', DATOS)


if __name__ == '__main__':
    main()
