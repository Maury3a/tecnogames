/* Tecnogames, FastReleases: la home de lanzamientos al estilo de Releases.com.
   · Inicio: «En tendencia» de la semana (los más esperados en grande, el resto en filas).
   · Al pasar el ratón por un juego (o al tocarlo en el móvil) se abre su ficha con el tráiler ya en marcha,
     las capturas en miniaturas, las fechas por plataforma y los botones de deseados y tráiler.
   · «Vista detallada»: todos los días uno tras otro, con los más esperados en grande y el resto en pósters.
   Datos: data/semanas_rl.js, data/semanas.js, data/estrenos.js, data/capturas.js (capturas de Steam) y tu lista de deseados. */
(function () {
  'use strict';
  var C = window.TGC, T = window.TGD, V = window.TGV;
  if (!C || !document.getElementById('hot')) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = C.esc;
  var STEAM = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/';
  var CAP = window.TG_CAPTURAS || {};
  var CORTO = { 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'Xbox Series X|S': 'Xbox Series', 'Xbox One': 'Xbox One', 'Nintendo Switch': 'Switch', 'Nintendo Switch 2': 'Switch 2', 'PC (acceso anticipado)': 'PC (EA)' };
  var F = { sem: C.lunesDe(C.HOY), plat: '', des: false, q: '' };
  var vista = 'home', pooled = [], cerrados = {};
  var ppKey = null, ppFijo = false, ppIdx = -1, tMostrar = 0, tOcultar = 0, fondo = null;

  function ico(n) { return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function toast(t, ms) {
    var el = $('#toast'); if (!el) return;
    el.textContent = t; el.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, ms || 2600);
  }
  function usaHoja() { return window.matchMedia('(hover: none), (max-width: 760px)').matches; }
  function corto(p) { return CORTO[p] || p; }
  function plats(g, n) {
    var l = (g.plataformas || []).map(corto);
    return l.slice(0, n).join(' · ') + (l.length > n ? ' · +' + (l.length - n) : '');
  }
  function fmtPop(n) { n = n || 0; return n >= 1000 ? (Math.round(n / 100) / 10 + '').replace(/\.0$/, '') + 'K' : String(n); }
  function fechaMed(f) { var p = C.partes(f); return p.d + ' ' + C.CORTOS[p.m - 1] + ' ' + p.y; }
  function idTrailer(g) { return (V && V.idDe(g.trailer)) || ''; }

  /* ---------- imágenes ---------- */
  function caps(g) {
    var c = CAP[g.key]; if (!c || !c[1]) return [];
    return c[1].map(function (r) { return STEAM + c[0] + '/' + r; });
  }
  /* Portada vertical: la de Steam (fiable) y, si no hay, otras que se prueban una tras otra.
     La de Releases.com va después porque su CDN a veces bloquea las peticiones desde otras webs. */
  function portadas(g) {
    var l = [], c = CAP[g.key], id = idTrailer(g), propia = g.img && !/^https?:/i.test(g.img);
    if (propia) l.push(g.img);
    if (c && c[0]) {
      if (c[3] && c[3] !== '-') l.push(STEAM + c[0] + '/' + c[3]);
      l.push(STEAM + c[0] + '/library_600x900.jpg');
    }
    if (g.img && !propia) l.push(g.img);
    if (c && c[1] && c[1][0]) l.push(STEAM + c[0] + '/' + c[1][0]);
    if (id) l.push('https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg');
    return l;
  }
  function fondoImgs(g) {
    var l = [], id = idTrailer(g), c = caps(g);
    if (id) l.push('https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/maxresdefault.jpg');
    if (c.length) l.push(c[0]);
    if (id) l.push('https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg');
    if (g.img) l.push(g.img);
    return l;
  }
  function imgTag(lista, cls, extra) {
    if (!lista.length) return '';
    return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + esc(lista[0]) + '"' + (lista.length > 1 ? ' data-fb="' + esc(lista.slice(1).join('|')) + '"' : '') +
      ' alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"' + (extra || '') + '>';
  }
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    if (t.dataset.fb) { var l = t.dataset.fb.split('|'); t.src = l.shift(); t.dataset.fb = l.join('|'); if (!l.length) delete t.dataset.fb; return; }
    var p = t.closest('.pp-p'); if (p) p.classList.add('sin');
    if (!t.closest('.pp-v') && !t.closest('.th')) t.remove();
  }, true);

  /* ---------- datos ---------- */
  function conFecha() { return pooled.filter(function (g) { return g.fecha && g.precision === 'dia'; }); }
  function pasa(g, conQ) {
    if (F.plat && !C.grupos(g)[F.plat]) return false;
    if (F.des && !g.deseado) return false;
    if (conQ && F.q && C.norm(g.titulo).indexOf(C.norm(F.q)) < 0) return false;
    return true;
  }
  function lista(conQ) { return conFecha().filter(function (g) { return pasa(g, conQ); }); }
  function porPot(a, b) { return ((b.nivel || 0) - (a.nivel || 0)) || ((b.pop || 0) - (a.pop || 0)) || (a.titulo < b.titulo ? -1 : 1); }
  function buscarK(k) { return pooled.filter(function (g) { return g.key === k; })[0] || null; }
  function etiqueta(g) {
    var pas = g.fecha < C.HOY;
    if ((g.nivel || 0) >= 5 || (g.pop || 0) >= 500) return pas ? 'Muy popular' : 'Muy esperado';
    if ((g.nivel || 0) >= 3 || (g.pop || 0) >= 200) return pas ? 'Popular' : 'Esperado';
    return '';
  }

  /* ---------- tarjetas ---------- */
  function tagH(g) { var e = etiqueta(g); return e ? '<span class="tag">' + ico('flame') + esc(e) + '</span>' : ''; }
  function heartH(g) {
    return '<button type="button" class="hrt" data-h="' + esc(g.key) + '" aria-pressed="' + (g.deseado ? 'true' : 'false') + '" aria-label="' + (g.deseado ? 'Quitar de deseados: ' : 'Añadir a deseados: ') + esc(g.titulo) + '">' + ico('heart') + '</button>';
  }
  function chipsH(g, sm, conFecha) {
    var s = sm ? ' sm' : '';
    var h = '<button type="button" class="cp pl' + s + '" data-t="' + esc(g.key) + '" aria-label="Ver el tráiler de ' + esc(g.titulo) + '">' + ico('play') + '</button>';
    h += '<span class="cp bl' + s + '" title="Seguidores en Releases.com">' + ico('bell') + fmtPop(g.pop) + '</span>';
    if (conFecha) h += '<span class="cp fe' + s + '">' + ico('cal') + esc(C.fechaCorta(g)) + '</span>';
    return h;
  }
  function attrs(g, cls) {
    return '<article class="fc ' + cls + (g.deseado ? ' des' : '') + '" tabindex="0" role="button" aria-haspopup="dialog" data-k="' + esc(g.key) + '" aria-label="' + esc(g.titulo + ', ' + C.fechaCorta(g) + '. Pulsa para ver la ficha') + '">';
  }
  function grande(g, wide) {
    var h = attrs(g, 'big' + (wide ? ' wide' : ''));
    h += '<div class="bk">' + imgTag(fondoImgs(g)) + '</div>' + tagH(g) + heartH(g);
    h += '<div class="inf">' + imgTag(portadas(g), 'pos');
    h += '<div class="tx"><h3>' + esc(g.titulo) + '</h3><p class="pls">' + esc(plats(g, 4)) + '</p><div class="ac">' + chipsH(g, false, true) + '</div></div></div></article>';
    return h;
  }
  function fila(g) {
    var h = attrs(g, 'row');
    h += imgTag(portadas(g), 'pos') + heartH(g);
    h += '<div class="tx">' + tagH(g) + '<h3>' + esc(g.titulo) + '</h3><p class="pls">' + esc(plats(g, 3)) + '</p><div class="ac">' + chipsH(g, true, true) + '</div></div></article>';
    return h;
  }
  function poster(g, conFecha) {
    var h = attrs(g, 'tile');
    var pl = portadas(g);
    h += '<div class="pp-p' + (pl.length ? '' : ' sin') + '">' + imgTag(pl) + '<span class="ft" aria-hidden="true">' + esc(g.titulo) + '</span>' + tagH(g) + heartH(g) + '</div>';
    h += '<h3>' + esc(g.titulo) + '</h3><p class="pls">' + esc(plats(g, 3)) + '</p><div class="ac">' + chipsH(g, true, conFecha) + '</div></article>';
    return h;
  }

  /* ---------- inicio: en tendencia ---------- */
  function rangoTxt() {
    var a = C.partes(F.sem), b = C.partes(C.sumar(F.sem, 6));
    if (a.m === b.m) return a.d + ' – ' + b.d + ' de ' + C.MESES[a.m - 1] + (b.y !== +C.HOY.slice(0, 4) ? ' de ' + b.y : '');
    return a.d + ' ' + C.CORTOS[a.m - 1] + ' – ' + b.d + ' ' + C.CORTOS[b.m - 1] + (b.y !== +C.HOY.slice(0, 4) ? ' ' + b.y : '');
  }
  function cuandoTxt() {
    var n = Math.round((C.deIso(F.sem) - C.deIso(C.lunesDe(C.HOY))) / 6048e5);
    if (n === 0) return 'Esta semana';
    if (n === 1) return 'Semana que viene';
    if (n === -1) return 'Semana pasada';
    return n > 0 ? 'Dentro de ' + n + ' semanas' : 'Hace ' + (-n) + ' semanas';
  }
  function pintarHot() {
    var fin = C.sumar(F.sem, 6);
    var l = lista(false).filter(function (g) { return g.fecha >= F.sem && g.fecha <= fin; }).sort(porPot);
    $('#h-cuando').textContent = cuandoTxt();
    $('#h-rango').textContent = rangoTxt() + (l.length ? ' · ' + l.length + (l.length === 1 ? ' juego' : ' juegos') : '');
    if (!l.length) {
      var todo = lista(false);
      var sig = todo.filter(function (g) { return g.fecha > fin; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })[0];
      var ant = todo.filter(function (g) { return g.fecha < F.sem; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })[0];
      var h = '<div class="vacio"><b>' + (F.des ? 'Ningún juego de tus deseados sale esta semana' : 'No hay lanzamientos con estos filtros esta semana') + '</b><span>Prueba otra semana o quita algún filtro.</span><div class="acts" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">';
      if (sig) h += '<button type="button" class="bt pri" data-w="' + C.lunesDe(sig.fecha) + '">Ir a la siguiente con lanzamientos</button>';
      if (ant) h += '<button type="button" class="bt gh" data-w="' + C.lunesDe(ant.fecha) + '">Ir a la anterior</button>';
      $('#hot').innerHTML = h + '</div></div>';
      return;
    }
    $('#hot').innerHTML = l.slice(0, 3).map(function (g) { return grande(g); }).join('') + l.slice(3).map(fila).join('');
  }
  function irSemana(f) { F.sem = C.lunesDe(f); cerrar(); pintarHot(); }

  /* ---------- resultados de búsqueda ---------- */
  function pintarRes() {
    var l = lista(true).slice().sort(function (a, b) {
      var fa = a.fecha >= C.HOY, fb = b.fecha >= C.HOY;
      if (fa !== fb) return fa ? -1 : 1;
      return fa ? (a.fecha < b.fecha ? -1 : 1) : (a.fecha < b.fecha ? 1 : -1);
    });
    $('#r-n').textContent = ' · ' + l.length;
    $('#res').innerHTML = l.length ? l.slice(0, 90).map(function (g) { return poster(g, true); }).join('') :
      '<div class="vacio"><b>No encuentro «' + esc(F.q) + '»</b><span>Prueba con otra palabra del título o quita algún filtro.</span></div>';
  }

  /* ---------- vista detallada ---------- */
  function relTxt(f) {
    var n = C.diasHasta(f);
    if (n === 0) return 'hoy';
    if (n === 1) return 'mañana';
    if (n === -1) return 'ayer';
    return n > 0 ? 'en ' + n + ' días' : 'hace ' + (-n) + ' días';
  }
  function pintarDet() {
    var ini = C.sumar(C.HOY, -6);
    var l = lista(true).filter(function (g) { return g.fecha >= ini; });
    var por = {}; l.forEach(function (g) { (por[g.fecha] = por[g.fecha] || []).push(g); });
    var dias = Object.keys(por).sort(), h = '';
    dias.forEach(function (f) {
      var gs = por[f].sort(porPot), d = C.deIso(f), p = C.partes(f), n = C.diasHasta(f);
      var cls = n < 0 ? ' pas' : n === 0 ? ' hoy' : '';
      var feat = gs.filter(function (g) { return (g.nivel || 0) >= 3 || (g.pop || 0) >= 300; }).slice(0, 3);
      var resto = gs.filter(function (g) { return feat.indexOf(g) < 0; });
      var cerr = !!cerrados[f];
      h += '<section class="dia' + cls + (cerr ? ' cerr' : '') + '" id="d-' + f + '" data-f="' + f + '" aria-label="' + esc(C.DIAS[d.getDay()] + ' ' + p.d + ' de ' + C.MESES[p.m - 1]) + '">';
      h += '<div class="dia-h"><span class="dia-s">' + ico(n < 0 ? 'check' : n === 0 ? 'bolt' : 'clock') + '</span>';
      h += '<span class="dia-d">' + esc(C.DIAS[d.getDay()].replace(/^./, function (c) { return c.toUpperCase(); }) + ' ' + p.d + ' ' + C.CORTOS[p.m - 1] + (p.y !== +C.HOY.slice(0, 4) ? ' ' + p.y : '')) + '</span><span class="dia-r">' + esc(relTxt(f)) + '</span><span class="dia-l"></span>';
      h += '<button type="button" class="dia-c" data-c="' + f + '" aria-expanded="' + (!cerr) + '">Juegos · ' + gs.length + ico(cerr ? 'expand' : 'shrink') + '</button></div>';
      if (feat.length) {
        h += '<div class="dia-f">' + grande(feat[0], true);
        if (feat.length > 1) h += '<div class="dia-f2">' + feat.slice(1).map(function (g) { return grande(g); }).join('') + '</div>';
        h += '</div>';
      }
      if (resto.length) h += '<div class="tiles">' + resto.map(function (g) { return poster(g, false); }).join('') + '</div>';
      h += '</section>';
    });
    $('#dias').innerHTML = h || '<div class="vacio"><b>No hay lanzamientos con estos filtros</b><span>Quita algún filtro o cambia la búsqueda.</span></div>';
    $('#d-n').textContent = l.length ? l.length + (l.length === 1 ? ' lanzamiento' : ' lanzamientos') : '';
  }
  function irHoy() {
    var el = $('.dia.hoy') || $$('.dia').filter(function (e) { return e.dataset.f >= C.HOY; })[0];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- filtros ---------- */
  function pintarChips() {
    var hay = {}; conFecha().forEach(function (g) { var o = C.grupos(g); Object.keys(o).forEach(function (k) { hay[k] = 1; }); });
    var h = '<button type="button" class="ch' + (F.plat === '' ? ' on' : '') + '" data-p="" aria-pressed="' + (F.plat === '') + '">' + ico('pad') + 'Todas las plataformas</button>';
    C.GRUPOS.forEach(function (gr) { if (hay[gr[0]]) h += '<button type="button" class="ch' + (F.plat === gr[0] ? ' on' : '') + '" data-p="' + gr[0] + '" aria-pressed="' + (F.plat === gr[0]) + '">' + gr[1] + '</button>'; });
    h += '<button type="button" class="ch des' + (F.des ? ' on' : '') + '" id="f-des" aria-pressed="' + F.des + '">' + ico('heart') + 'Solo deseados</button>';
    $('#f-chips').innerHTML = h;
  }
  function aplicarVista() {
    var q = !!F.q;
    document.body.dataset.v = vista;
    $('#v-home').hidden = !(vista === 'home' && !q);
    $('#v-res').hidden = !(vista === 'home' && q);
    $('#v-det').hidden = vista !== 'det';
  }
  function pintar() {
    cerrar(); aplicarVista(); pintarChips();
    if (vista === 'det') pintarDet(); else if (F.q) pintarRes(); else pintarHot();
    pintarPie(); refrescarCorazones();
  }
  function pintarPie() {
    var gen = window.TG_SEMANAS_RL && window.TG_SEMANAS_RL.generado;
    $('#pie').textContent = (gen ? 'Datos de Releases.com · actualizados el ' + C.fechaCorta({ fecha: gen, precision: 'dia' }) + '. ' : '') + 'Capturas de Steam cuando el juego sale en PC. Los más seguidos van primero.';
  }
  function setVista(v) {
    vista = v; cerrar();
    try { history.replaceState(null, '', v === 'det' ? '#detallada' : location.pathname + location.search); } catch (e) {}
    pintar(); window.scrollTo({ top: 0 });
  }

  /* ---------- deseados ---------- */
  function alternarDeseado(g) {
    if (!T) { toast('La lista de deseados no está disponible ahora mismo.'); return; }
    var on = T.alternar(g);
    toast(on ? '«' + g.titulo + '» está en tus deseados' : '«' + g.titulo + '» quitado de deseados (sigue guardado en la papelera)', 3000);
  }
  function refrescarCorazones() {
    var n = T ? T.activos().length : 0, r = $('#r-nd'); if (r) r.textContent = n;
    pooled.forEach(function (g) {
      $$('[data-h="' + g.key + '"]').forEach(function (b) {
        b.setAttribute('aria-pressed', g.deseado ? 'true' : 'false');
        b.setAttribute('aria-label', (g.deseado ? 'Quitar de deseados: ' : 'Añadir a deseados: ') + g.titulo);
      });
    });
    if (!pp.hidden && ppKey) {
      var g = buscarK(ppKey), b = $('[data-hd]', pp);
      if (g && b) { b.className = 'bt ' + (g.deseado ? 'rs' : 'pri'); b.setAttribute('aria-pressed', g.deseado ? 'true' : 'false'); $('span', b).textContent = g.deseado ? 'En deseados' : 'Añadir a deseados'; }
    }
  }

  /* ---------- ficha al pasar el ratón ---------- */
  var pp = document.createElement('div');
  pp.id = 'pp'; pp.className = 'pp'; pp.setAttribute('role', 'dialog'); pp.setAttribute('aria-modal', 'false'); pp.hidden = true;
  var bgEl = document.createElement('div'); bgEl.className = 'pp-bg'; bgEl.hidden = true;
  document.body.appendChild(bgEl); document.body.appendChild(pp);

  function cuentaTxt(g) {
    var n = C.diasHasta(g.fecha);
    if (n < 0) return 'Ya disponible';
    if (n === 0) return '¡Hoy!';
    if (n === 1) return 'Mañana';
    return 'En ' + n + ' días';
  }
  function ppHTML(g) {
    var c = caps(g), hayT = !!idTrailer(g), pas = g.fecha < C.HOY;
    var h = '<button type="button" class="pp-x" data-x aria-label="Cerrar">' + ico('x') + '</button>';
    h += '<div class="pp-l"><div class="pp-h">' + imgTag(portadas(g), 'pos');
    h += '<div><h3>' + esc(g.titulo) + '</h3><div class="pp-m"><span class="t1">' + ico('pad') + 'Juego</span><span class="t2">' + ico('cal') + (pas ? 'Ya disponible' : 'Próximo') + ' (' + Math.max(1, g.plataformas.length) + ')</span><span class="cp bl" title="Seguidores en Releases.com">' + ico('bell') + fmtPop(g.pop) + '</span></div></div></div>';
    if (g.sinopsis) h += '<p class="pp-s">' + esc(g.sinopsis) + (g.en ? '<small>Sinopsis en inglés, tal como la publica Releases.com.</small>' : '') + '</p>';
    var base = hayT ? fondoImgs(g) : (c.length ? c : fondoImgs(g));
    h += '<div class="pp-v" id="pp-v">' + imgTag(base, 'base') + '</div>';
    if (hayT || c.length) {
      h += '<div class="pp-th" role="group" aria-label="Tráiler y capturas">';
      if (hayT) h += '<button type="button" class="th v on" data-i="-1" aria-label="Ver el tráiler" aria-pressed="true">' + imgTag(['https://i.ytimg.com/vi/' + encodeURIComponent(idTrailer(g)) + '/mqdefault.jpg'], '', ' loading="eager"') + '<span>' + ico('play') + '</span></button>';
      c.forEach(function (u, i) { h += '<button type="button" class="th' + (!hayT && i === 0 ? ' on' : '') + '" data-i="' + i + '" aria-label="Captura ' + (i + 1) + '" aria-pressed="' + (!hayT && i === 0) + '">' + imgTag([u]) + '</button>'; });
      h += '</div>';
    }
    if (g.generos.length) h += '<ul class="pp-g" aria-label="Géneros">' + g.generos.slice(0, 6).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    h += '</div>';
    h += '<aside class="pp-r"><h4>Fechas de lanzamiento</h4>';
    h += '<div class="pp-big"><small>' + ico('cal') + esc(C.fechaLarga(g)) + '</small><b>' + esc(cuentaTxt(g)) + '</b><span>' + esc(g.plataformas.map(corto).join(' / ')) + '</span></div>';
    if (g.plataformas.length) {
      h += '<h5>' + ico(pas ? 'check' : 'cal') + (pas ? 'Ya disponible' : 'Próximos') + '</h5><div class="pp-pl">' + g.plataformas.map(function (p) { return '<div><b>' + esc(corto(p)) + '</b><span>' + esc(fechaMed(g.fecha)) + '</span></div>'; }).join('') + '</div>';
    }
    h += '<div class="pp-a"><button type="button" class="bt ' + (g.deseado ? 'rs' : 'pri') + '" data-hd aria-pressed="' + (g.deseado ? 'true' : 'false') + '">' + ico('heart') + '<span>' + (g.deseado ? 'En deseados' : 'Añadir a deseados') + '</span></button>';
    h += '<button type="button" class="bt gh" data-pt>' + ico('play') + (hayT ? 'Tráiler en grande' : 'Buscar el tráiler') + '</button>';
    if (g.enlace) h += '<a class="bt gh" href="' + esc(g.enlace) + '" target="_blank" rel="noopener">' + ico('out') + 'Ficha en Releases.com</a>';
    h += '</div></aside>';
    return h;
  }
  function quitarFondo() { if (fondo) { fondo.destroy(); fondo = null; } }
  function ponerMedia(g, i) {
    var v = $('#pp-v', pp); if (!v) return;
    quitarFondo(); ppIdx = i;
    $$('.nov,.big-pl', v).forEach(function (e) { e.remove(); });
    var base = $('img.base', v), c = caps(g);
    if (i < 0) {
      if (idTrailer(g) && V) fondo = V.fondo(v, g.trailer, { retraso: 0, sonido: true });
      else if (g.trailer) v.insertAdjacentHTML('beforeend', '<button type="button" class="big-pl" data-pt aria-label="Ver el tráiler">' + ico('play') + '</button>');
      else v.insertAdjacentHTML('beforeend', '<p class="nov">Este juego aún no tiene tráiler ni capturas.</p>');
    } else if (base && c[i]) { base.removeAttribute('data-fb'); base.src = c[i]; }
    $$('.th', pp).forEach(function (b) { var on = +b.dataset.i === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function mostrar(card, fijar) {
    var g = buscarK(card.dataset.k); if (!g) return;
    clearTimeout(tOcultar);
    var hoja = usaHoja();
    quitarFondo();
    ppKey = g.key; ppFijo = !!fijar || hoja;
    pp.innerHTML = ppHTML(g);
    pp.classList.toggle('hoja', hoja);
    pp.setAttribute('aria-label', 'Ficha de ' + g.titulo);
    pp.hidden = false; bgEl.hidden = !hoja;
    if (hoja) { document.documentElement.classList.add('pp-bloq'); pp.scrollTop = 0; var x = $('.pp-x', pp); if (x) x.focus({ preventScroll: true }); }
    else colocar(card);
    $$('.fc.act').forEach(function (e) { e.classList.remove('act'); }); card.classList.add('act');
    var hayT = !!(idTrailer(g) || g.trailer);
    ponerMedia(g, hayT ? -1 : (caps(g).length ? 0 : -1));
  }
  function colocar(card) {
    var r = card.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var w = pp.offsetWidth, h = pp.offsetHeight;
    var x = r.right + 12; if (x + w > vw - 8) x = r.left - w - 12;
    if (x < 8) x = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var y = Math.max(8, Math.min(r.top - 16, vh - h - 8));
    pp.style.left = Math.round(x) + 'px'; pp.style.top = Math.round(y) + 'px';
  }
  function cerrar() {
    clearTimeout(tMostrar); clearTimeout(tOcultar);
    if (pp.hidden) return;
    quitarFondo();
    pp.hidden = true; bgEl.hidden = true; ppKey = null; ppFijo = false; pp.innerHTML = '';
    document.documentElement.classList.remove('pp-bloq');
    $$('.fc.act').forEach(function (e) { e.classList.remove('act'); });
  }
  function programarOcultar() { clearTimeout(tOcultar); if (ppFijo) return; tOcultar = setTimeout(cerrar, 240); }

  /* ---------- eventos ---------- */
  function iniciar() {
    var main = $('#main');
    main.addEventListener('click', function (e) {
      var t = e.target, b;
      if ((b = t.closest('[data-h]'))) { e.stopPropagation(); var g = buscarK(b.dataset.h); if (g) alternarDeseado(g); return; }
      if ((b = t.closest('[data-t]'))) { e.stopPropagation(); var g2 = buscarK(b.dataset.t); if (g2) C.abrirTrailer(g2); return; }
      if ((b = t.closest('.fc'))) {
        if (usaHoja()) mostrar(b, true);
        else if (ppFijo && ppKey === b.dataset.k) cerrar();
        else mostrar(b, true);
        return;
      }
      if ((b = t.closest('[data-c]'))) {
        var f = b.dataset.c; cerrados[f] = !cerrados[f];
        var sec = b.closest('.dia'); sec.classList.toggle('cerr', !!cerrados[f]);
        b.setAttribute('aria-expanded', !cerrados[f]);
        var u = $('use', b); if (u) u.setAttribute('href', '#i-' + (cerrados[f] ? 'expand' : 'shrink'));
        return;
      }
      if ((b = t.closest('[data-w]'))) { irSemana(b.dataset.w); return; }
      if ((b = t.closest('#f-chips .ch[data-p]'))) { F.plat = b.dataset.p; pintar(); return; }
      if (t.closest('#f-des')) { F.des = !F.des; pintar(); return; }
      if (t.closest('#h-prev')) { irSemana(C.sumar(F.sem, -7)); return; }
      if (t.closest('#h-next')) { irSemana(C.sumar(F.sem, 7)); return; }
      if (t.closest('#b-det')) { setVista('det'); return; }
      if (t.closest('#b-home')) { setVista('home'); return; }
      if (t.closest('#b-hoy')) { irHoy(); return; }
      if (t.closest('#f-qx')) { var q = $('#f-q'); q.value = ''; F.q = ''; $('#f-qx').hidden = true; pintar(); q.focus(); return; }
    });
    main.addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse' || usaHoja()) return;
      var c = e.target.closest && e.target.closest('.fc'); if (!c || c.contains(e.relatedTarget)) return;
      if (ppFijo) return;
      clearTimeout(tOcultar); clearTimeout(tMostrar);
      tMostrar = setTimeout(function () { mostrar(c, false); }, pp.hidden ? 260 : 60);
    });
    main.addEventListener('pointerout', function (e) {
      if (e.pointerType !== 'mouse' || usaHoja()) return;
      var c = e.target.closest && e.target.closest('.fc'); if (!c || c.contains(e.relatedTarget)) return;
      clearTimeout(tMostrar);
      if (e.relatedTarget && pp.contains(e.relatedTarget)) return;
      programarOcultar();
    });
    main.addEventListener('focusin', function (e) {
      var c = e.target.closest && e.target.closest('.fc');
      if (c && e.target === c && !usaHoja() && !ppFijo && e.target.matches(':focus-visible')) mostrar(c, false);
    });
    main.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.fc');
      if (c && e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mostrar(c, true); }
    });
    pp.addEventListener('pointerenter', function () { clearTimeout(tOcultar); });
    pp.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') programarOcultar(); });
    pp.addEventListener('click', function (e) {
      var g = ppKey && buscarK(ppKey), b;
      if (!g) return;
      if (e.target.closest('[data-x]')) { var card = $('.fc.act'); cerrar(); if (card && usaHoja()) card.focus({ preventScroll: true }); return; }
      if ((b = e.target.closest('.th'))) { ponerMedia(g, +b.dataset.i); return; }
      if (e.target.closest('[data-hd]')) { alternarDeseado(g); return; }
      if (e.target.closest('[data-pt]')) { C.abrirTrailer(g); return; }
      ppFijo = true; /* tocar la ficha la deja abierta */
    });
    bgEl.addEventListener('click', cerrar);
    document.addEventListener('click', function (e) {
      if (pp.hidden || !ppFijo || usaHoja()) return;
      if (e.target.closest('#pp') || e.target.closest('.fc') || e.target.closest('#tv')) return;
      cerrar();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pp.hidden) cerrar(); });
    window.addEventListener('scroll', function () {
      if (pp.hidden || usaHoja()) return;
      var card = $('.fc.act');
      if (ppFijo && card) colocar(card); else cerrar();
    }, { passive: true, capture: true });
    window.addEventListener('resize', cerrar);

    var tq = 0, qi = $('#f-q');
    qi.addEventListener('input', function () {
      var v = this.value; $('#f-qx').hidden = !v;
      clearTimeout(tq); tq = setTimeout(function () { F.q = v.trim(); pintar(); }, 150);
    });
    $('#r-bus').addEventListener('click', function () { if (vista === 'home') window.scrollTo({ top: 0, behavior: 'smooth' }); qi.focus(); });

    /* ventana del tráiler grande */
    var tv = $('#tv');
    $('#tv-x').addEventListener('click', function () { tv.close(); });
    tv.addEventListener('click', function (e) { if (e.target === tv) tv.close(); });
    tv.addEventListener('close', function () { if (V) V.cerrar(); $('#tv-b').innerHTML = ''; $('#tv-b').classList.remove('tgv-m'); });
    if (T) T.cambio(function () { pooled = C.pool(); refrescarCorazones(); });
  }

  function arrancar() {
    pooled = C.pool();
    if (/detallada/.test(location.hash)) vista = 'det';
    iniciar();
    /* si esta semana no tiene nada, salta a la primera que sí */
    var l = lista(false);
    if (!l.some(function (g) { return g.fecha >= F.sem && g.fecha <= C.sumar(F.sem, 6); })) {
      var sig = l.filter(function (g) { return g.fecha >= F.sem; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })[0];
      if (sig) F.sem = C.lunesDe(sig.fecha);
    }
    pintar();
    if (T && T.listo) T.listo.then(function () { pooled = C.pool(); pintar(); });
  }
  arrancar();
})();
