"""Tecnogames: mantiene data/capturas.js, las capturas de pantalla de los juegos de FastReleases.

Qué hace:
  1) Lee los juegos de data/semanas_rl.js y data/semanas.js (los que salen desde hace unos días en adelante).
  2) Para los que aún no tienen capturas, busca el juego en la tienda de Steam y guarda hasta 8 capturas.
  3) Para los que están en Steam, guarda también la ruta del póster vertical (la portada), que es más fiable que la de Releases.com.
  4) Los juegos que no están en Steam (exclusivos de consola) se apuntan como «sin capturas» y se vuelven a probar
     pasados unos días; en la ficha se usa entonces la imagen del tráiler.

No necesita claves. Si Steam no responde o limita las peticiones, para sin tocar lo que ya había.
Con IN_PRUEBA=true solo cuenta lo que haría, sin guardar.
"""
import datetime as dt
import json
import os
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parents[2]
DATOS = RAIZ / 'data' / 'capturas.js'
CABECERA = ('/* Tecnogames: capturas de pantalla de los juegos de FastReleases (Steam). Lo actualiza .github/workflows/semana.yml (no editar a mano).\n'
            '   Formato: "clave-del-juego": [appid de Steam, [capturas], "día de la comprobación", "póster vertical" o "-"]. */\n'
            'window.TG_CAPTURAS = ')
ATRAS_DIAS = 10         # se buscan los juegos que salen desde hace tantos días en adelante
REINTENTO_DIAS = 10     # los que no se encontraron se vuelven a probar pasado este tiempo
MAX_BUSQUEDAS = 230     # juegos nuevos que se miran por pasada
MAX_CAPTURAS = 8
PRUEBA = os.environ.get('IN_PRUEBA', '').lower() in ('1', 'true', 'yes')
HOY = dt.date.today()
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tecnogames/1.0; +https://maury3a.github.io/tecnogames/)', 'Accept': 'application/json'}
MALAS = re.compile(r'soundtrack|\bdlc\b|demo|playtest|bundle|upgrade|artbook|expansion pass|season pass')


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = re.sub(r'[̀-ͯ]', '', s).lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def clave(titulo):
    return norm(titulo).replace(' ', '-')


def leer_js(ruta, abre='{', cierra='}'):
    try:
        t = ruta.read_text(encoding='utf-8')
        return json.loads(t[t.index(abre):t.rindex(cierra) + 1])
    except Exception:
        return None


def juegos():
    """Juegos recientes y próximos: {clave: título}."""
    desde = (HOY - dt.timedelta(days=ATRAS_DIAS)).isoformat()
    res = {}
    for nombre in ('semanas_rl.js', 'semanas.js'):
        d = leer_js(RAIZ / 'data' / nombre)
        for g in (d or {}).get('juegos', []):
            t = g.get('titulo')
            if t and (g.get('fecha') or '9999') >= desde:
                res.setdefault(clave(t), t)
    return res


class Limite(Exception):
    pass


def pedir(url):
    req = urllib.request.Request(url, headers=UA)
    for intento in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code in (429, 403):
                raise Limite('Steam limita las peticiones (%s)' % e.code)
            if e.code >= 500 and intento < 2:
                time.sleep(3 * (intento + 1))
                continue
            return None
        except Exception:
            if intento < 2:
                time.sleep(3 * (intento + 1))
                continue
            return None
    return None


def mejor(titulo, items):
    """Elige el resultado de Steam que más se parece al título (o None si ninguno se parece de verdad)."""
    nt = norm(titulo)
    tt = set(nt.split())
    mejor_it, mejor_sc = None, 0.0
    for it in items or []:
        n = norm(it.get('name'))
        if MALAS.search(n) and not MALAS.search(nt):
            continue
        ts = set(n.split())
        inter = len(tt & ts)
        j = inter / max(1, len(tt) + len(ts) - inter)
        sc = 2.0 if n == nt else j
        if sc > mejor_sc:
            mejor_it, mejor_sc = it, sc
    return mejor_it if mejor_sc >= 0.74 else None


def capturas_de(titulo):
    """Devuelve (appid, [capturas]), (0, []) si el juego no está en Steam, o None si Steam no contestó (se reintenta luego)."""
    q = urllib.parse.urlencode({'term': titulo, 'cc': 'us', 'l': 'english'})
    s = pedir('https://store.steampowered.com/api/storesearch/?' + q)
    if s is None:
        return None
    it = mejor(titulo, s.get('items'))
    if not it:
        return 0, []
    time.sleep(0.4)
    d = pedir('https://store.steampowered.com/api/appdetails?appids=%s&l=english' % it['id'])
    if d is None:
        return None
    datos = (d.get(str(it['id'])) or {}).get('data') or {}
    sub = '/apps/%s/' % it['id']
    out = []
    for sh in (datos.get('screenshots') or [])[:MAX_CAPTURAS]:
        u = (sh.get('path_thumbnail') or '')
        if sub in u:
            out.append(u.split(sub, 1)[1].split('?')[0])
    return (it['id'], out) if out else (0, [])


def posters(previas, lista):
    """Rellena el 4.º dato de cada juego con su póster vertical de Steam (ruta relativa), o «-» si Steam no tiene uno."""
    faltan = [(k, v[0]) for k, v in sorted(previas.items()) if k in lista and v and v[0] and len(v) < 4]
    if not faltan:
        return 0
    hechos = 0
    for i in range(0, len(faltan), 40):
        trozo = faltan[i:i + 40]
        entrada = {'ids': [{'appid': a} for _, a in trozo], 'context': {'language': 'english', 'country_code': 'US'},
                   'data_request': {'include_assets': True}}
        url = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + urllib.parse.quote(json.dumps(entrada, separators=(',', ':')))
        d = pedir(url)
        items = ((d or {}).get('response') or {}).get('store_items') or []
        por_id = {it.get('appid') or it.get('id'): it for it in items}
        for k, a in trozo:
            it = por_id.get(a)
            if not it or it.get('success') != 1:
                continue                       # no contestó para este: se prueba en la próxima pasada
            lib = (it.get('assets') or {}).get('library_capsule') or ''
            previas[k] = list(previas[k][:3]) + [lib if '/' in lib else '-']
            hechos += 1
        time.sleep(0.6)
    print('Pósters de Steam: %d guardados.' % hechos)
    return hechos


def main():
    previas = leer_js(DATOS) or {}
    lista = juegos()
    if not lista:
        print('No hay juegos que mirar.')
        return 0
    limite_viejo = (HOY - dt.timedelta(days=REINTENTO_DIAS)).isoformat()
    pendientes = []
    for k, t in sorted(lista.items()):
        p = previas.get(k)
        if p and p[1]:
            continue                      # ya tiene capturas
        if p and (p[2] if len(p) > 2 else '') > limite_viejo:
            continue                      # no estaba en Steam y se miró hace poco
        pendientes.append((k, t))
    print('Juegos: %d · con capturas: %d · por mirar: %d' % (len(lista), sum(1 for k in lista if (previas.get(k) or [0, []])[1]), len(pendientes)))
    nuevas, vacias = 0, 0
    try:
        for k, t in pendientes[:MAX_BUSQUEDAS]:
            res = capturas_de(t)
            if res is None:
                print('  ! %s: Steam no contestó, se probará en la próxima pasada' % t)
                continue
            appid, caps = res
            previas[k] = [appid, caps, HOY.isoformat()]
            if caps:
                nuevas += 1
                print('  + %s (%d capturas)' % (t, len(caps)))
            else:
                vacias += 1
                print('  · %s: no está en Steam' % t)
            time.sleep(0.5)
        posters(previas, lista)
    except Limite as e:
        print('Aviso: %s. Se guarda lo que haya y se sigue otro día.' % e)
    # solo se conservan los juegos que siguen en las listas (el archivo no crece sin parar)
    final = {k: v for k, v in previas.items() if k in lista}
    if PRUEBA:
        print('Prueba: %d con capturas nuevas, %d sin Steam. No se guarda nada.' % (nuevas, vacias))
        return 0
    texto = CABECERA + json.dumps(final, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + ';\n'
    anterior = DATOS.read_text(encoding='utf-8') if DATOS.exists() else ''
    if texto != anterior:
        DATOS.write_text(texto, encoding='utf-8')
        print('Guardado data/capturas.js (%d juegos).' % len(final))
    else:
        print('Sin cambios.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
