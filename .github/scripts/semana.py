"""Tecnogames: mantiene data/semanas.js, los juegos importantes de cada semana (vista «Semana» del calendario).

Qué hace:
  1) Lee lo que ya hay en data/semanas.js (al principio salió de Releases.com) y se queda con lo reciente y lo futuro.
  2) Pregunta a IGDB qué juegos salen en los próximos meses y cuántos usuarios los siguen (hypes).
  3) Añade los que faltan, con portada, géneros, plataformas, tráiler y sinopsis en español.
  4) Marca como «importante» (imp) lo que sigue mucha gente. Lo que ya estaba no se pisa.

Necesita los secretos IGDB_CLIENT_ID e IGDB_CLIENT_SECRET (los mismos que usa la Action de peticiones).
Sin ellos no toca nada. Con IN_PRUEBA=true solo cuenta lo que haría, sin guardar.
"""
import datetime as dt
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import peticiones as P  # noqa: E402
import estrenos as E  # noqa: E402

DATOS = P.RAIZ / 'data' / 'semanas.js'
CABECERA = '''/* Tecnogames: juegos importantes de cada semana (los que salen en el calendario semanal).
   Lo actualiza solo la Action .github/workflows/semana.yml; no hace falta tocarlo a mano.
   Tiene que seguir siendo JavaScript válido. "pop" es la popularidad (seguidores): cuanto más alto, más importante. */
'''
ATRAS_DIAS = 21        # cuánto tiempo se conserva un juego ya lanzado
ADELANTE_DIAS = 150    # hasta dónde se mira hacia delante
HYPES_IMPORTANTE = 25  # seguidores en IGDB a partir de los cuales es «importante»
HYPES_MINIMO = 6       # por debajo de esto no merece ni salir en «Todos»
MAX_TRADUCCIONES = 30  # sinopsis nuevas por pasada (el traductor gratuito tiene límite diario)
PRUEBA = os.environ.get('IN_PRUEBA', '').lower() in ('1', 'true', 'yes')

PLAT = {
    'pc (microsoft windows)': 'PC', 'mac': 'PC', 'linux': 'PC', 'playstation 5': 'PlayStation 5', 'playstation 4': 'PlayStation 4',
    'xbox series x|s': 'Xbox Series X|S', 'xbox one': 'Xbox One', 'nintendo switch': 'Nintendo Switch',
    'nintendo switch 2': 'Nintendo Switch 2', 'ios': 'iOS', 'android': 'Android',
}
ORDEN = ['PC', 'PlayStation 5', 'PlayStation 4', 'Xbox Series X|S', 'Xbox One', 'Nintendo Switch 2', 'Nintendo Switch', 'iOS', 'Android']


def log(*a):
    print(*a, flush=True)


def leer():
    try:
        t = DATOS.read_text(encoding='utf-8')
        i = t.index('{', t.index('TG_SEMANAS'))
        j = t.rindex('}')
        d = json.loads(t[i:j + 1])
        return d.get('juegos') or []
    except Exception as e:  # noqa: BLE001
        log('No pude leer', DATOS, e)
        return []


def escribir(juegos, fuente):
    hoy = dt.date.today().isoformat()
    cuerpo = {'generado': hoy, 'fuente': fuente, 'juegos': juegos}
    DATOS.write_text(CABECERA + 'window.TG_SEMANAS = ' + json.dumps(cuerpo, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')


def clave(t):
    return re.sub(r'\s+', '-', P.norm(t)).strip('-')


def igdb(consulta, cid, tok):
    r = P.http('https://api.igdb.com/v4/release_dates', data=consulta.encode('utf-8'), headers={
        'Client-ID': cid, 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json', 'Content-Type': 'text/plain'}, tries=2)
    return json.loads(r.decode('utf-8'))


def pedir_ventana(cid, tok, desde, hasta):
    campos = ('date,human,platform.name,game.name,game.summary,game.hypes,game.rating_count,game.url,game.version_parent,'
              'game.cover.image_id,game.videos.video_id,game.videos.name,game.genres.name,game.platforms.name')
    salida, off = [], 0
    while off < 2000:
        q = ('fields %s,date_format; where date >= %d & date < %d & game.hypes >= %d & game.version_parent = null; '
             'sort date asc; limit 500; offset %d;' % (campos, desde, hasta, HYPES_MINIMO, off))
        try:
            lote = igdb(q, cid, tok)
        except Exception as e:  # noqa: BLE001
            log('  IGDB falla con date_format, pruebo sin él:', e)
            q = q.replace(',date_format', '')
            lote = igdb(q, cid, tok)
        salida += lote
        if len(lote) < 500:
            break
        off += 500
    return salida


def main():
    cid, sec = E.igdb_claves()
    previos = leer()
    hoy = dt.date.today()
    corte = (hoy - dt.timedelta(days=ATRAS_DIAS)).isoformat()
    juegos = [g for g in previos if g.get('fecha', '') >= corte]
    log('Ya había %d juegos; me quedo con %d recientes o futuros.' % (len(previos), len(juegos)))
    if not cid:
        log('Sin claves de IGDB: solo limpio lo antiguo.')
        if not PRUEBA and len(juegos) != len(previos):
            escribir(juegos, 'Releases.com')
        return
    tok = E.igdb_token(cid, sec)
    desde = int(dt.datetime.combine(hoy - dt.timedelta(days=7), dt.time()).replace(tzinfo=dt.timezone.utc).timestamp())
    hasta = int(dt.datetime.combine(hoy + dt.timedelta(days=ADELANTE_DIAS), dt.time()).replace(tzinfo=dt.timezone.utc).timestamp())
    filas = pedir_ventana(cid, tok, desde, hasta)
    log('IGDB devuelve %d fechas de lanzamiento.' % len(filas))
    por_clave = {clave(g['titulo']): g for g in juegos}
    traducidas = 0
    nuevos = {}
    for f in filas:
        g = f.get('game') or {}
        if not g.get('name') or g.get('version_parent'):
            continue
        if f.get('date_format') not in (None, 0):  # solo fechas con día exacto
            continue
        fecha = dt.datetime.fromtimestamp(f['date'], dt.timezone.utc).date().isoformat()
        k = clave(g['name'])
        hy = g.get('hypes') or 0
        if k in por_clave:
            x = por_clave[k]
            if hy and not x.get('imp') and hy >= HYPES_IMPORTANTE:
                x['imp'] = True
            if not x.get('sinopsis') and g.get('summary') and traducidas < MAX_TRADUCCIONES:
                try:
                    x['sinopsis'] = E.recortar(E.traducir(g['summary']), 420)
                    traducidas += 1
                except Exception as e:  # noqa: BLE001
                    log('  no pude traducir', x['titulo'], e)
            continue
        n = nuevos.get(k)
        plat = PLAT.get(((f.get('platform') or {}).get('name') or '').lower())
        if n:
            if plat and plat not in n['plataformas']:
                n['plataformas'].append(plat)
            if fecha < n['fecha']:
                n['fecha'] = fecha
            continue
        cover = (g.get('cover') or {}).get('image_id')
        if not cover:
            continue
        plats = []
        for p in g.get('platforms') or []:
            nn = PLAT.get((p.get('name') or '').lower())
            if nn and nn not in plats:
                plats.append(nn)
        if plat and plat not in plats:
            plats.append(plat)
        gens = []
        for x in g.get('genres') or []:
            nn = E.GENEROS.get((x.get('name') or '').lower(), x.get('name'))
            if nn and nn not in gens:
                gens.append(nn)
        vids = g.get('videos') or []
        vid = next((v for v in vids if re.search(r'trailer|tr[aá]iler|reveal|gameplay', v.get('name') or '', re.I)), vids[0] if vids else None)
        nuevos[k] = {
            'id': P.slug(g['name']) if hasattr(P, 'slug') else k, 'titulo': P.limpio(g['name']), 'fecha': fecha, 'precision': 'dia',
            'pop': hy, 'imp': hy >= HYPES_IMPORTANTE,
            'plataformas': sorted(plats, key=lambda z: ORDEN.index(z) if z in ORDEN else 99),
            'generos': gens[:4], 'sinopsis': g.get('summary') or '',
            'img': 'https://images.igdb.com/igdb/image/upload/t_cover_big_2x/%s.jpg' % cover,
            'trailer': vid['video_id'] if vid and vid.get('video_id') else '', 'enlace': g.get('url') or '', 'fuente': 'IGDB',
        }
    log('Juegos nuevos de IGDB: %d' % len(nuevos))
    # sinopsis en español: primero los importantes, hasta el límite por pasada
    for n in sorted(nuevos.values(), key=lambda z: -z['pop']):
        if not n['sinopsis']:
            continue
        if traducidas >= MAX_TRADUCCIONES:
            n['sinopsis'] = ''  # se traducirá en la siguiente pasada si sigue sin sinopsis
            n['_pendiente'] = True
            continue
        try:
            n['sinopsis'] = E.recortar(E.traducir(n['sinopsis']), 420)
            traducidas += 1
        except Exception as e:  # noqa: BLE001
            log('  no pude traducir', n['titulo'], e)
            n['sinopsis'] = ''
    for n in nuevos.values():
        n.pop('_pendiente', None)
    todos = juegos + list(nuevos.values())
    todos.sort(key=lambda g: (g['fecha'], -(g.get('pop') or 0)))
    log('Total: %d juegos (%d importantes).' % (len(todos), sum(1 for g in todos if g.get('imp') or (g.get('pop') or 0) >= 200)))
    if PRUEBA:
        for g in todos[:25]:
            log('  ', g['fecha'], g.get('pop'), g['titulo'])
        return
    escribir(todos, 'Releases.com e IGDB')


if __name__ == '__main__':
    main()
