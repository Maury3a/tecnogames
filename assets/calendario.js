/* Tecnogames, calendario de estrenos de videojuegos y películas.
   Los datos salen de data/estrenos.js (window.TG_ESTRENOS). Para añadir o quitar se abre un issue de GitHub
   con la petición escrita y la Action .github/workflows/peticiones.yml la procesa (IGDB/Steam/PlayStation para
   los juegos, Filmaffinity para las películas). Mientras tanto la petición queda «buscando…» en este aparato.
   Los eventos especiales salen de data/eventos.js (window.TG_EVENTOS), que mantiene al día .github/workflows/eventos.yml. */
(function () {
  'use strict';
  var REPO = 'Maury3a/tecnogames';
  var KEY = 'tg:pendE';
  var TOK = 'tg:tok';
  var MAX_PEND = 60 * 60 * 1000;
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DIAS_CORTOS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
  var FUENTES = { 'Releases.com': 'Releases.com', 'IGDB': 'IGDB', 'Steam': 'Steam', 'PlayStation Store': 'PlayStation Store', 'Filmaffinity': 'Filmaffinity' };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function ico(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDe(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function partes(f) { var a = f.split('-'); return { y: +a[0], m: +a[1], d: +a[2] }; }
  function utc(f) { var p = partes(f); return Date.UTC(p.y, p.m - 1, p.d); }

  var HOY = isoDe(new Date());
  function diasHasta(f) { return Math.round((utc(f) - utc(HOY)) / 864e5); }

  var items = (window.TG_ESTRENOS || []).filter(function (e) { return e && e.id && e.titulo; });
  var filtro = 'todo';
  var orden = 'proximos';
  var sel = null;
  var diaSel = null;
  var vista = { y: +HOY.slice(0, 4), m: +HOY.slice(5, 7) - 1 };
  var confirmar = null;
  var eventos = (window.TG_EVENTOS || []).filter(function (e) { return e && e.id && e.nombre && e.fecha; });
  var evTiempo = 'prox';
  var evTipo = 'princ';
  var evMax = 9;
  var MARCAS = {
    playstation: { n: 'PlayStation', c: '#2f6bff' }, nintendo: { n: 'Nintendo', c: '#ff4655' }, xbox: { n: 'Xbox', c: '#2fbf5b' },
    sgf: { n: 'Summer Game Fest', c: '#ff8a3d' }, gamescom: { n: 'Gamescom', c: '#8a63ff' }, tga: { n: 'The Game Awards', c: '#e0b01f' },
    tgs: { n: 'Tokyo Game Show', c: '#e0489a' }, e3: { n: 'E3', c: '#8b93a8' }, otros: { n: 'Evento', c: '#8c93b8' }
  };
  var FMT_H = null, FMT_D = null;
  try {
    FMT_H = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false });
    FMT_D = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch (er) {}

  /* ---------- peticiones pendientes (solo en este aparato) ---------- */
  function leerPend() {
    var l = [];
    try { l = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) {}
    var ahora = Date.now();
    return l.filter(function (p) { return p && p.tipo && (p.nombre || p.id) && ahora - (p.t || 0) < MAX_PEND; });
  }
  function guardarPend(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} }
  function resuelta(p) {
    if (p.tipo === 'estreno-eliminar') return !items.some(function (e) { return e.id === p.id; });
    var t = p.tipo === 'estreno-juego' ? 'juego' : 'pelicula';
    return nombresDe(p).some(function (n) { return items.some(function (e) { return e.tipo === t && (norm(e.pedido) === norm(n) || norm(e.titulo) === norm(n)); }); });
  }
  function nombreCorto(n) { var m = /^(?:https?:\/\/)?(?:www\.)?([^\/?#]+)/i.exec(n); return /^(https?:\/\/|www\.)/i.test(n) && m ? 'enlace de ' + m[1] : n; }
  function nombresDe(p) { return String(p.nombre || '').split(/\s*;\s*/).filter(Boolean); }
  function limpiarPend() {
    var l = leerPend(), quedan = l.filter(function (p) { return !resuelta(p); });
    if (quedan.length !== l.length) guardarPend(quedan);
    return quedan;
  }
  function descartarPend(tt) { guardarPend(leerPend().filter(function (x) { return x.t !== tt; })); }
  function ocultos() {
    var o = {};
    leerPend().forEach(function (p) { if (p.tipo === 'estreno-eliminar') o[p.id] = 1; });
    return o;
  }
  var vigilando = false;
  function vigilar() {
    if (vigilando || !leerPend().length) return;
    vigilando = true;
    var inicio = Date.now();
    var paso = function () {
      if (!leerPend().length || Date.now() - inicio > 20 * 60 * 1000) { vigilando = false; return; }
      fetch('data/estrenos.js', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
        var i = t.indexOf('[', t.indexOf('TG_ESTRENOS')), j = t.lastIndexOf(']');
        var lista = JSON.parse(t.slice(i, j + 1));
        var ant = items; items = lista;
        var hay = leerPend().some(resuelta);
        items = ant;
        if (hay) location.reload(); else setTimeout(paso, 30000);
      }).catch(function () { setTimeout(paso, 30000); });
    };
    setTimeout(paso, 20000);
  }

  /* ---------- datos derivados ---------- */
  function visibles() {
    var oc = ocultos();
    return items.filter(function (e) { return !oc[e.id] && (filtro === 'todo' || e.tipo === filtro); });
  }
  function conDia(e) { return e.fecha && e.precision === 'dia'; }
  function ordenar(lista) {
    var a = lista.slice();
    var sinFecha = function (e) { return !e.fecha; };
    a.sort(function (x, y) {
      if (sinFecha(x) !== sinFecha(y)) return sinFecha(x) ? 1 : -1;
      if (sinFecha(x)) return 0;
      if (orden === 'proximos') {
        var fx = x.fecha >= HOY, fy = y.fecha >= HOY;
        if (fx !== fy) return fx ? -1 : 1;
        return fx ? (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : 0) : (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0);
      }
      return x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0;
    });
    return a;
  }
  function porDia() {
    var m = {};
    visibles().forEach(function (e) { if (conDia(e)) (m[e.fecha] = m[e.fecha] || []).push(e); });
    return m;
  }
  function buscar(id) { return items.filter(function (e) { return e.id === id; })[0] || null; }
  function proximo() {
    var f = visibles().filter(function (e) { return conDia(e) && e.fecha >= HOY; });
    f.sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; });
    return f[0] || null;
  }
  function fechaCorta(e) {
    if (!e.fecha || e.precision === 'tbd') return 'Por anunciar';
    var p = partes(e.fecha);
    if (e.precision === 'dia') return p.d + ' ' + CORTOS[p.m - 1] + (p.y !== +HOY.slice(0, 4) ? ' ' + p.y : '');
    if (e.precision === 'mes') return CORTOS[p.m - 1] + ' ' + p.y;
    if (e.precision === 'trim') return 'T' + (Math.floor((p.m - 1) / 3) + 1) + ' ' + p.y;
    return String(p.y);
  }
  function fechaLarga(e) {
    if (!e.fecha || e.precision === 'tbd') return 'Por anunciar';
    if (e.precision === 'dia') {
      var p = partes(e.fecha), d = new Date(p.y, p.m - 1, p.d);
      var s = DIAS_SEM[d.getDay()] + ', ' + p.d + ' de ' + MESES[p.m - 1] + ' de ' + p.y;
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    return (e.fechaTxt || fechaCorta(e)).replace(/^./, function (c) { return c.toUpperCase(); });
  }
  function estado(e) {
    if (!e.fecha || e.precision === 'tbd') return 'tbd';
    return e.fecha <= HOY ? 'ya' : 'fut';
  }
  function fila(e, k) { var r = (e.ficha || []).filter(function (x) { return x[0] === k; })[0]; return r ? r[1] : ''; }
  function meta(e) {
    if (e.tipo === 'juego') return (e.plataformas || []).slice(0, 4).join(' / ') || 'Videojuego';
    var m = ['Cine'], d = fila(e, 'Duración'), g = (e.generos || [])[0];
    if (d) m.push(d.replace(/\.$/, ''));
    if (g) m.push(g);
    return m.join(' / ');
  }

  /* ---------- pintado ---------- */
  function pintarMeses() {
    $('#y-n').textContent = vista.y;
    var tengo = {};
    visibles().forEach(function (e) { if (e.fecha && e.precision !== 'tbd') { var p = partes(e.fecha); if (p.y === vista.y) tengo[p.m - 1] = 1; } });
    $('#mtabs').innerHTML = MESES.map(function (n, i) {
      return '<button type="button" class="mt' + (i === vista.m ? ' on' : '') + (tengo[i] ? ' has' : '') + '" role="tab" aria-selected="' + (i === vista.m) + '" data-m="' + i + '">' + n + '</button>';
    }).join('');
    var tabs = $('#mtabs'), on = $('.mt.on', tabs);
    if (on) tabs.scrollLeft = on.offsetLeft - tabs.clientWidth / 2 + on.offsetWidth / 2;
  }
  function pintarDias() {
    var cont = $('#dias'), mapa = porDia(), evDia = eventosPorDia();
    var n = new Date(vista.y, vista.m + 1, 0).getDate(), h = '';
    for (var d = 1; d <= n; d++) {
      var f = vista.y + '-' + p2(vista.m + 1) + '-' + p2(d);
      var ev = mapa[f] || [], ee = evDia[f] || [], wd = new Date(vista.y, vista.m, d).getDay();
      var c = ev[0] && (ev[0].mini || ev[0].img);
      var cls = 'dy' + (ev.length ? ' ev' : '') + (c ? ' cv' : '') + (f === HOY ? ' hoy' : '') + (f === diaSel ? ' on' : '');
      var lbl = d + ' de ' + MESES[vista.m] + (ev.length ? ': ' + ev.map(function (e) { return e.titulo; }).join(', ') : '') + (ee.length ? '. Evento: ' + ee.map(function (x) { return x.nombre; }).join(', ') : '');
      h += '<button type="button" class="' + cls + '" data-f="' + f + '" aria-label="' + esc(lbl) + '"' + (f === diaSel ? ' aria-pressed="true"' : '') + '>' +
        '<span class="n"' + (c ? ' style="background-image:url(\'' + esc(c) + '\')"' : '') + '>' + (c ? '<b>' + d + '</b>' : d) +
        (ev.length > 1 ? '<span class="mas">+' + (ev.length - 1) + '</span>' : '') +
        (ee.length ? '<span class="estrella" title="Evento especial">' + ico('star') + '</span>' : '') + '</span>' +
        '<span class="w">' + DIAS_CORTOS[wd] + '</span></button>';
    }
    cont.innerHTML = h;
    var on = $('.dy.on', cont);
    if (on) cont.scrollLeft = on.offsetLeft - cont.clientWidth / 2 + on.offsetWidth / 2;
    else if (vista.y === +HOY.slice(0, 4) && vista.m === +HOY.slice(5, 7) - 1) {
      var hoy = $('.dy.hoy', cont);
      if (hoy) cont.scrollLeft = hoy.offsetLeft - cont.clientWidth / 2 + hoy.offsetWidth / 2;
    } else cont.scrollLeft = 0;
  }

  function cuentaAtras(e) {
    if (!e.fecha || e.precision === 'tbd') return '';
    if (e.precision !== 'dia') return e.fecha <= HOY ? '<span class="cd ya">Ya disponible</span>' : '';
    var d = diasHasta(e.fecha);
    if (d < 0) return '<span class="cd ya">' + (e.tipo === 'juego' ? 'Ya disponible' : 'Ya estrenada') + '</span>';
    if (d === 0) return '<span class="cd">¡Hoy!</span>';
    if (d === 1) return '<span class="cd">Mañana</span>';
    return '<span class="cd">Faltan ' + d + ' días</span>';
  }

  /* ---------- reseñas de Steam (sin spoilers) y nota de Metacritic: data/resenas.js, lo mantiene resenas.yml ---------- */
  var RES = window.TG_RESENAS || {};
  function notaClase(n) { return n >= 75 ? 'alta' : n >= 50 ? 'media' : 'baja'; }
  function resumenClase(r) {
    if (r.p == null) return /negativ/i.test(r.d) ? 'mal' : /positiv/i.test(r.d) ? 'ok' : 'mix';
    return r.p >= 70 ? 'ok' : r.p >= 40 ? 'mix' : 'mal';
  }
  function num(n) { try { return Number(n).toLocaleString('es-ES'); } catch (x) { return String(n); } }
  function rcard(r, i) {
    var pri = i === 0;
    var meta = [r.h ? r.h + ' jugadas' : '', r.f || '', r.en ? 'traducida' : ''].filter(Boolean).join(' · ');
    var h = '<article class="rc' + (pri ? ' pri' : '') + (r.ok ? '' : ' neg') + '">';
    if (pri) h += '<span class="rp">' + ico('up', r.ok ? '' : 'flip') + (r.ok ? 'Recomendado' : 'No recomendado') + '</span>';
    h += '<p class="rq">' + esc(r.t) + '</p><footer class="rf"><img class="av" src="' + esc(r.a) + '" alt="" width="36" height="36" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'">' +
      '<div class="rn"><b>' + esc(r.u) + '</b><small>' + (pri ? '' : '<span class="th ' + (r.ok ? 'si' : 'no') + '" title="' + (r.ok ? 'Recomendado' : 'No recomendado') + '">' + ico('up', r.ok ? '' : 'flip') + '</span>') + esc(meta) + '</small></div></footer></article>';
    return h;
  }
  function resenasHTML(e) {
    if (e.tipo !== 'juego') return '';
    var d = RES[e.id] || null, h = '<aside class="rv" aria-label="Reseñas de Steam y nota de Metacritic">';
    var s = d && d.s, m = d && d.m;
    h += '<div class="rvh"><div class="rvt">' + (s ? '<span class="rvs ' + resumenClase(s) + '" title="' + esc(s.t ? num(s.t) + ' reseñas en Steam' : 'Reseñas en Steam') + '"><i></i><span><b>' + esc(s.d) + '</b><small>Steam' + (s.p != null ? ' · ' + s.p + ' %' : '') + '</small></span></span>' : '<span class="rvs"><span><b>Reseñas de Steam</b><small>Las más recientes, sin spoilers</small></span></span>') + '</div>';
    if (m) h += '<a class="mc ' + notaClase(m.n) + '"' + (m.u ? ' href="' + esc(m.u) + '" target="_blank" rel="noopener"' : '') + ' title="Nota en Metacritic"><b>' + m.n + '</b><small>Metacritic</small></a>';
    h += '</div>';
    if (d && d.r && d.r.length) {
      h += '<div class="rvl" tabindex="0" aria-label="Reseñas recientes">' + d.r.map(rcard).join('') + '</div>';
      h += '<p class="rvf">' + (s ? 'Reseñas más recientes de Steam, sin spoilers. ' : '') + (d.appid ? '<a href="https://steamcommunity.com/app/' + esc(d.appid) + '/reviews/?browsefilter=mostrecent" target="_blank" rel="noopener">Ver más en Steam</a>' : '') + '</p>';
    } else {
      var t, x;
      if (d && d.sinSteam) { t = 'Este juego no está en Steam'; x = 'Las reseñas de Steam solo existen para juegos de PC que se venden allí.'; }
      else if (d && d.pendiente) { t = 'Todavía no ha salido'; x = 'Cuando se lance, aquí aparecerán las reseñas más recientes de Steam y su nota de Metacritic.'; }
      else if (d && d.appid) { t = 'Aún no hay reseñas que mostrar'; x = 'Solo se enseñan reseñas con contenido y sin spoilers. Se vuelve a mirar solo cada pocas horas.'; }
      else { t = 'Buscando reseñas…'; x = 'Se actualizan solas cada pocas horas. Si acabas de añadir el juego, tardan un poco en aparecer.'; }
      h += '<div class="rvn"><b>' + t + '</b><span>' + x + '</span></div>';
    }
    return h + '</aside>';
  }

  var fondoDet = null;
  function pintarDetalle() {
    if (fondoDet) { fondoDet.destroy(); fondoDet = null; }
    var cont = $('#det'), e = sel && buscar(sel);
    if (e && !visibles().some(function (x) { return x.id === e.id; })) e = null;
    if (!e) {
      var sig = proximo();
      cont.innerHTML = '<div class="vacio"><div><b>' + (diaSel ? 'Sin estrenos este día' : items.length ? 'Elige un estreno' : 'Todavía no hay estrenos') + '</b>' +
        (diaSel ? 'Pulsa un día con portada o elige uno de la lista.' : items.length ? 'Pulsa un día con portada o un estreno de la lista.' : 'Añade un videojuego o una película y aparecerá aquí con su portada, sinopsis y tráiler.') + '</div>' +
        (diaSel && (eventosPorDia()[diaSel] || []).length ? '<div class="evdia"><span>Ese día hay eventos especiales:</span>' + eventosPorDia()[diaSel].map(function (x) { return '<button type="button" data-ev-go="' + esc(x.id) + '">' + esc(x.nombre) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="acts">' + (sig && diaSel ? '<button type="button" class="b pri" data-go="' + esc(sig.id) + '">Ir al próximo estreno</button>' : '') +
        '<button type="button" class="b gh" data-add="1">' + ico('plus') + 'Añadir estreno</button></div></div>';
      return;
    }
    var ac = e.tipo === 'juego' ? '#ffcc00' : '#ff8a3d';
    var pic = e.img || e.mini;
    var h = '<article class="det" style="--ac:' + ac + '">';
    var rv = resenasHTML(e);
    h += '<div class="stage' + (rv ? ' con' : '') + '">' + (pic ? '<div class="bl" style="background-image:url(\'' + esc(pic) + '\')"></div><img class="cv" src="' + esc(pic) + '" alt="Portada de ' + esc(e.titulo) + '">' :
      '<div class="ph">' + ico(e.tipo === 'juego' ? 'pad' : 'film') + '</div>') +
      '<span class="tg">' + ico(e.tipo === 'juego' ? 'pad' : 'film') + (e.tipo === 'juego' ? 'Videojuego' : 'Película') + '</span>' + cuentaAtras(e) + rv + '</div>';
    h += '<div class="dbody">';
    var mismos = e.fecha && e.precision === 'dia' ? (porDia()[e.fecha] || []) : [];
    if (mismos.length > 1) {
      h += '<p class="mismo">Ese día también:' + mismos.map(function (x) { return '<button type="button" class="' + (x.id === e.id ? 'on' : '') + '" data-go="' + esc(x.id) + '">' + esc(x.titulo) + '</button>'; }).join('') + '</p>';
    }
    h += '<h3>' + esc(e.titulo) + '</h3>';
    h += '<p class="fch">' + ico('cal') + esc(fechaLarga(e)) + '</p>';
    var chips = (e.generos || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('');
    if (e.nota) chips += '<li class="nota">' + ico('star') + esc(e.nota) + ' en Filmaffinity</li>';
    if (chips) h += '<ul class="chips">' + chips + '</ul>';
    var filas = (e.ficha || []).filter(function (r) { return ['Datos de', 'Lanzamiento', 'Estreno en cines (España)', 'Género'].indexOf(r[0]) < 0; });
    if (filas.length) h += '<dl class="fich">' + filas.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
    if (e.sinopsis) h += '<p class="sin">' + esc(e.sinopsis) + '</p>';
    h += '<div class="acts"><button type="button" class="b pri" data-tv="' + esc(e.id) + '">' + ico('play') + (e.trailer ? 'Ver tráiler' : 'Buscar tráiler') + '</button>';
    if (e.enlace) h += '<a class="b gh" href="' + esc(e.enlace) + '" target="_blank" rel="noopener">' + ico('out') + 'Ficha en ' + esc(FUENTES[e.fuente] || e.fuente || 'la web') + '</a>';
    h += '<button type="button" class="b dng' + (confirmar === e.id ? ' ask' : '') + '" data-del="' + esc(e.id) + '">' + ico('trash') + (confirmar === e.id ? '¿Seguro? Pulsa otra vez' : 'Quitar') + '</button></div>';
    h += '</div></article>';
    cont.innerHTML = h;
    if (window.TGV && e.trailer) { var stg = cont.querySelector('.stage'); if (stg) fondoDet = TGV.fondo(stg, e.trailer, { sonido: true, retraso: 900 }); }
  }

  function itemHTML(e) {
    var st = estado(e), d = e.fecha && e.precision === 'dia' ? diasHasta(e.fecha) : null;
    var pic = e.mini || e.img;
    var h = '<article class="it' + (e.id === sel ? ' on' : '') + '" data-id="' + esc(e.id) + '" tabindex="0" aria-label="' + esc(e.titulo + ', ' + fechaCorta(e)) + '">';
    h += pic ? '<img class="pt" src="' + esc(pic) + '" alt="" loading="lazy" width="76" height="114">' : '<div class="ph">' + ico(e.tipo === 'juego' ? 'pad' : 'film') + '</div>';
    h += '<div class="tx"><h3>' + esc(e.titulo) + '</h3>';
    h += '<div class="mt2">' + ico(e.tipo === 'juego' ? 'pad' : 'film') + '<span>' + esc(meta(e)) + '</span></div>';
    h += '<div class="fl"><button type="button" class="pl" data-tv="' + esc(e.id) + '" aria-label="' + (e.trailer ? 'Ver el tráiler de ' : 'Buscar el tráiler de ') + esc(e.titulo) + '">' + ico('play') + '</button>';
    if (d !== null && d >= 0) h += '<span class="bl2" title="Días que faltan">' + ico('clock') + d + '</span>';
    h += '<span class="st ' + st + '">' + ico(st === 'ya' ? 'check' : 'clock') + esc(fechaCorta(e)) + '</span></div></div></article>';
    return h;
  }
  function pendHTML(p) {
    var nombre = p.tipo === 'estreno-eliminar' ? '' : nombresDe(p).map(nombreCorto).join(' · ');
    if (!nombre) return '';
    return '<article class="it pend" data-t="' + p.t + '"><div class="ph">' + ico(p.tipo === 'estreno-juego' ? 'pad' : 'film') + '</div>' +
      '<div class="tx"><h3>' + esc(nombre) + '</h3><div class="mt2"><span>Buscando datos, portada y tráiler…</span></div></div>' +
      '<button type="button" class="xx" data-x="' + p.t + '" aria-label="Descartar esta petición">' + ico('x') + '</button></article>';
  }
  function pintarLista() {
    var l = ordenar(visibles()), pend = limpiarPend().filter(function (p) { return p.tipo !== 'estreno-eliminar' && (filtro === 'todo' || (filtro === 'juego') === (p.tipo === 'estreno-juego')); });
    var h = pend.map(pendHTML).join('') + l.map(itemHTML).join('');
    $('#lista').innerHTML = h || '<p class="nada">Aquí aparecerán los estrenos que añadas, de más reciente a menos reciente.</p>';
    $('#ord-t').textContent = orden === 'recientes' ? 'Recientes' : 'Próximos';
  }
  function pintarNoti() {
    var p = proximo(), t = $('#noti-t'), b = $('#noti-b');
    if (p) {
      var d = diasHasta(p.fecha);
      t.innerHTML = '¡Próximo estreno! <b>' + esc(p.titulo) + '</b> ' + (d === 0 ? 'sale hoy' : d === 1 ? 'sale mañana' : 'sale en ' + d + ' días') + '.';
      b.textContent = 'Ver detalles'; b.dataset.go = p.id; b.dataset.add = '';
    } else {
      t.innerHTML = 'No hay estrenos próximos en el calendario.';
      b.textContent = 'Añadir uno'; b.dataset.go = ''; b.dataset.add = '1';
    }
    $('#bell-dot').hidden = !p;
  }
  function pintarFiltros() {
    $$('.seg button').forEach(function (b) { var on = b.dataset.f === filtro; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('[data-nav]').forEach(function (b) { var on = b.dataset.nav === filtro; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  /* ---------- eventos especiales ---------- */
  function evFecha(e) {
    if (e.inicio && !e.todoDia && FMT_D) { var d = new Date(e.inicio); if (!isNaN(d)) return FMT_D.format(d); }
    return e.fecha;
  }
  function evHora(e) {
    if (!e.inicio || e.todoDia || !FMT_H) return '';
    var d = new Date(e.inicio);
    return isNaN(d) ? '' : FMT_H.format(d);
  }
  function evEstado(e) {
    var ahora = Date.now();
    if (e.inicio && !e.todoDia) {
      var a = Date.parse(e.inicio), b = e.fin ? Date.parse(e.fin) : a + 2 * 36e5;
      if (!isNaN(a)) {
        if (ahora >= a && ahora <= b) return 'vivo';
        if (ahora > b) return 'pas';
        return evFecha(e) === HOY ? 'hoy' : 'fut';
      }
    }
    var f = evFecha(e);
    return f < HOY ? 'pas' : f === HOY ? 'hoy' : 'fut';
  }
  function evClave(e) { return evFecha(e) + ' ' + (e.inicio || ''); }
  function eventosVisibles() { return eventos.filter(function (e) { return evTipo === 'todos' || e.principal; }); }
  function eventosPorDia() {
    var m = {};
    eventosVisibles().forEach(function (e) { (m[evFecha(e)] = m[evFecha(e)] || []).push(e); });
    return m;
  }
  function evListado() {
    var l = eventosVisibles().filter(function (e) { return (evEstado(e) === 'pas') === (evTiempo === 'pas'); });
    l.sort(function (a, b) { var x = evClave(a), y = evClave(b); return evTiempo === 'pas' ? (x < y ? 1 : x > y ? -1 : 0) : (x < y ? -1 : x > y ? 1 : 0); });
    return l;
  }
  function evCard(e) {
    var m = MARCAS[e.marca] || MARCAS.otros, f = evFecha(e), p = partes(f), h = evHora(e), st = evEstado(e), d = diasHasta(f);
    var wd = DIAS_SEM[new Date(p.y, p.m - 1, p.d).getDay()];
    var cuando = wd.slice(0, 3) + ' ' + p.d + ' ' + CORTOS[p.m - 1] + (p.y !== +HOY.slice(0, 4) ? ' ' + p.y : '') + (h ? ' · ' + h + ' h' : ' · todo el día');
    var txt = st === 'vivo' ? 'En directo' : st === 'hoy' ? 'Hoy' + (h ? ' a las ' + h : '') : st === 'fut' ? (d === 1 ? 'Mañana' : 'En ' + d + ' días') : 'Finalizado';
    var directo = /youtube|youtu\.be|twitch/.test(e.enlace || '');
    var h2 = '<article class="evc" id="ev-' + esc(e.id) + '" style="--mc:' + m.c + '">';
    h2 += '<div class="evd"><b>' + p.d + '</b><span>' + CORTOS[p.m - 1] + '</span></div>';
    h2 += '<div class="evt"><span class="evb">' + esc(m.n) + '</span><h3>' + esc(e.nombre) + '</h3>';
    h2 += '<p class="evh">' + ico('clock') + esc(cuando) + '</p>';
    if (e.desc) h2 += '<p class="evs2">' + esc(e.desc) + '</p>';
    h2 += '<div class="eva"><span class="est ' + st + '">' + esc(txt) + '</span>';
    if (e.enlace) h2 += '<a class="evl" href="' + esc(e.enlace) + '" target="_blank" rel="noopener">' + ico('out') + (directo ? (st === 'pas' ? 'Ver el vídeo' : 'Ver en directo') : 'Más info') + '</a>';
    var otra = e.fichaRl || (e.url && e.url !== e.enlace ? e.url : '');
    if (otra) h2 += '<a class="evl sec" href="' + esc(otra) + '" target="_blank" rel="noopener">Ficha</a>';
    return h2 + '</div></div></article>';
  }
  function pintarEventos() {
    var cont = $('#evgrid'); if (!cont) return;
    $$('#ev-tiempo button').forEach(function (b) { var on = b.dataset.t === evTiempo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('#ev-tipo button').forEach(function (b) { var on = b.dataset.k === evTipo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var l = evListado();
    cont.innerHTML = l.slice(0, evMax).map(evCard).join('') ||
      '<p class="evnada">' + (eventos.length ? (evTiempo === 'prox' ? 'No hay eventos próximos anunciados' + (evTipo === 'princ' ? ' entre los principales. Prueba con «Todos».' : '.') : 'No hay eventos pasados que mostrar.') : 'Todavía no hay eventos cargados. Se rellenará solo en cuanto se actualice.') + '</p>';
    var mas = $('#ev-mas'); mas.hidden = l.length <= evMax;
  }
  function irAEvento(id) {
    var e = eventos.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    evTiempo = evEstado(e) === 'pas' ? 'pas' : 'prox'; evMax = 999;
    if (!e.principal) evTipo = 'todos';
    pintarEventos(); pintarDias();
    var c = document.getElementById('ev-' + id);
    if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }
  }

  function pintar() { pintarFiltros(); pintarMeses(); pintarDias(); pintarDetalle(); pintarLista(); pintarNoti(); pintarEventos(); }

  /* ---------- acciones ---------- */
  function toast(t, ms) {
    var el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, ms || 3200);
  }
  function seleccionar(id, desdeLista) {
    var e = buscar(id); if (!e) return;
    sel = id; confirmar = null;
    if (e.fecha && e.precision !== 'tbd') { var p = partes(e.fecha); vista = { y: p.y, m: p.m - 1 }; }
    diaSel = conDia(e) ? e.fecha : null;
    try { history.replaceState(null, '', '#' + encodeURIComponent(id)); } catch (er) {}
    pintar();
    if (desdeLista && window.innerWidth <= 600) { var d = $('#det'); if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }
  function elegirDia(f) {
    var ev = porDia()[f] || [];
    diaSel = f; confirmar = null;
    sel = ev.length ? (ev.some(function (e) { return e.id === sel; }) ? sel : ev[0].id) : null;
    if (sel) { try { history.replaceState(null, '', '#' + encodeURIComponent(sel)); } catch (er) {} }
    pintar();
  }
  function irAHoy() {
    vista = { y: +HOY.slice(0, 4), m: +HOY.slice(5, 7) - 1 };
    var ev = porDia()[HOY] || [];
    diaSel = HOY; sel = ev.length ? ev[0].id : null;
    pintar();
  }
  function cambiarFiltro(f) {
    filtro = f; confirmar = null;
    if (sel && !visibles().some(function (e) { return e.id === sel; })) { sel = null; }
    if (diaSel) { var ev = porDia()[diaSel] || []; sel = sel || (ev[0] && ev[0].id) || null; }
    pintar();
  }

  /* tráiler */
  function abrirTrailer(e) {
    var t = e.trailer;
    if (!t) {
      var q = e.titulo + (e.tipo === 'juego' ? ' tráiler oficial videojuego' : ' tráiler oficial película');
      window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener');
      return;
    }
    var dlg = $('#tv'), b = $('#tv-b'), f = $('#tv-f');
    if (window.TGV) TGV.cerrar();
    $('#tv-t').textContent = e.titulo + (t.titulo && !/^tr[aá]iler$/i.test(t.titulo) ? ' · ' + t.titulo : ' · Tráiler');
    if (t.tipo === 'mp4') {
      b.innerHTML = '<video controls autoplay playsinline' + (t.poster ? ' poster="' + esc(t.poster) + '"' : '') + ' src="' + esc(t.url) + '"></video>';
      f.innerHTML = 'Tráiler de la ficha de Steam.';
    } else if (t.tipo === 'dailymotion') {
      b.innerHTML = '<iframe src="https://www.dailymotion.com/embed/video/' + encodeURIComponent(t.id) + '?autoplay=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Tráiler de ' + esc(e.titulo) + '"></iframe>';
      f.innerHTML = 'Vídeo de Filmaffinity. ¿Se ve en negro o no carga? <a class="tvb" href="https://www.dailymotion.com/video/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">▶ Abrir en Dailymotion</a>';
    } else if (window.TGV) {
      TGV.modal(b, t.id, e.titulo);
      f.innerHTML = 'Pulsa el vídeo para pausar. <a href="https://www.youtube.com/watch?v=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Abrir en YouTube</a>.';
    } else {
      b.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(t.id) + '?autoplay=1&rel=0&playsinline=1&controls=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" title="Tráiler de ' + esc(e.titulo) + '"></iframe>';
      f.innerHTML = '';
    }
    dlg.showModal();
  }

  /* añadir y quitar: con la clave guardada se crea la petición sin salir de la web; sin ella se abre GitHub */
  function issueTexto(p) {
    var cuerpo = '<!-- tecnogames -->\ntipo: ' + p.tipo + '\n' + (p.id ? 'juego: ' + p.id + '\n' : '') + 'nombre: ' + p.nombre + '\n\n---\n';
    var titulo;
    if (p.tipo === 'estreno-eliminar') {
      titulo = 'Quitar estreno: ' + p.nombre;
      cuerpo += 'Petición enviada desde el calendario de Tecnogames. Al crearla, ' + p.nombre + ' se quita del calendario y se borra su portada.';
    } else {
      titulo = 'Añadir estreno: ' + nombresDe(p).map(nombreCorto).join(', ').slice(0, 90);
      cuerpo += 'Petición enviada desde el calendario de Tecnogames. Al crearla, se busca ' + (p.tipo === 'estreno-juego' ? 'el juego en Releases.com (o en IGDB, Steam o PlayStation Store)' : 'la película en Filmaffinity') +
        ' y se añade solo al calendario, en español, en un par de minutos.';
    }
    return { titulo: titulo, cuerpo: cuerpo };
  }
  function issueUrl(p) {
    var x = issueTexto(p);
    return 'https://github.com/' + REPO + '/issues/new?title=' + encodeURIComponent(x.titulo) + '&body=' + encodeURIComponent(x.cuerpo);
  }
  function token() { try { return localStorage.getItem(TOK) || ''; } catch (e) { return ''; } }
  function guardarToken(t) { try { if (t) localStorage.setItem(TOK, t); else localStorage.removeItem(TOK); } catch (e) {} }
  function api(ruta, opt, tk) {
    opt = opt || {};
    opt.headers = { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + (tk || token()), 'Content-Type': 'application/json' };
    return fetch('https://api.github.com/repos/' + REPO + ruta, opt);
  }
  function marcarPend(tt, cambios) {
    guardarPend(leerPend().map(function (x) { if (x.t === tt) for (var k in cambios) x[k] = cambios[k]; return x; }));
  }
  function seguirIssue(p) {
    var n = 0;
    (function paso() {
      if (++n > 70 || !token()) return;
      api('/issues/' + p.issue + '/comments').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (cs) {
        var c = cs.filter(function (x) { return x.user && /github-actions/i.test(x.user.login); })[0];
        if (!c) { setTimeout(paso, 5000); return; }
        marcarPend(p.t, { visto: true });
        var t = String(c.body || '').replace(/\*\*/g, '').replace(/Se verá en el calendario[^.]*\./, '').replace(/\s+/g, ' ').trim();
        var mal = /No he encontrado|No he podido|No se pudo|no he podido/.test(t);
        if (mal && !/Añadido/.test(t)) { descartarPend(p.t); pintarLista(); }
        toast(t.length > 260 ? t.slice(0, 257) + '…' : t, mal ? 10000 : 7000);
      }).catch(function () { setTimeout(paso, 9000); });
    })();
  }
  function enviarAPI(p) {
    var x = issueTexto(p);
    return api('/issues', { method: 'POST', body: JSON.stringify({ title: x.titulo, body: x.cuerpo }) }).then(function (r) {
      if (r.status === 401 || r.status === 403 || r.status === 404) throw 'auth';
      if (!r.ok) throw 'red';
      return r.json();
    }).then(function (j) { marcarPend(p.t, { issue: j.number }); p.issue = j.number; seguirIssue(p); vigilar(); });
  }
  function abrirGitHub(p) {
    var w = window.open(issueUrl(p), '_blank');
    if (!w) location.href = issueUrl(p);
    vigilar();
  }
  function enviar(p) {
    var l = leerPend().filter(function (x) { return !(x.tipo === p.tipo && x.id === p.id && norm(x.nombre) === norm(p.nombre)); });
    p.t = Date.now(); l.push(p); guardarPend(l);
    if (!token()) { abrirGitHub(p); return; }
    enviarAPI(p).catch(function (er) {
      if (er === 'auth') {
        guardarToken('');
        descartarPend(p.t); pintarLista();
        toast('La clave de GitHub ya no vale. Vuelve a conectarla al añadir.', 6000);
      } else {
        toast('No he podido enviarla desde aquí; abro GitHub.', 4500);
        abrirGitHub(p);
      }
    });
  }
  var dlg, dform, dn;
  function abrirAnadir() {
    dlg = dlg || $('#dlg'); dform = dform || $('#dform'); dn = dn || $('#dn');
    dform.classList.remove('mal'); dn.value = ''; ocultarConexion();
    $$('input[name=t]', dform)[filtro === 'pelicula' ? 1 : 0].checked = true;
    ajustarDlg();
    dlg.showModal();
    setTimeout(function () { dn.focus(); }, 40);
  }
  function ajustarDlg() {
    var peli = $$('input[name=t]', dform)[1].checked;
    dn.placeholder = peli ? 'Título o enlace de la película' : 'Nombre o enlace del videojuego';
    $('#dlg-h').textContent = peli
      ? 'Escribe el título o pega un enlace (Filmaffinity, IMDb…). La busco en Filmaffinity y añado fecha de estreno en cines, póster, sinopsis, reparto y tráiler. Varias a la vez: sepáralas con punto y coma.'
      : 'Escribe el nombre o pega un enlace (Releases.com, Steam, PlayStation Store…). Lo busco y añado fecha, portada, sinopsis en español y tráiler. Varios a la vez: sepáralos con punto y coma.';
  }
  function tipoDeEnlace(t) {
    if (!/^\s*(https?:\/\/|www\.)/i.test(t)) return '';
    if (/filmaffinity|imdb\.|themoviedb|letterboxd|rottentomatoes|sensacine|boxofficemojo/i.test(t)) return 'estreno-pelicula';
    return 'estreno-juego';
  }
  var porEnviar = null;
  function mostrarConexion(p) {
    porEnviar = p;
    $('#conn').hidden = false; $('#dform').classList.add('con');
    $('#d-ok').textContent = 'Guardar y añadir';
    setTimeout(function () { $('#tk').focus(); }, 40);
  }
  function ocultarConexion() { porEnviar = null; $('#conn').hidden = true; $('#dform').classList.remove('con'); $('#d-ok').textContent = 'Añadir'; $('#tk').value = ''; $('#tk-e').textContent = ''; }
  function conectar() {
    var t = $('#tk').value.trim();
    if (!t) { $('#tk-e').textContent = 'Pega aquí la clave que te da GitHub.'; $('#tk').focus(); return; }
    $('#d-ok').disabled = true;
    api('', { method: 'GET' }, t).then(function (r) {
      $('#d-ok').disabled = false;
      if (!r.ok) { $('#tk-e').textContent = 'GitHub no acepta esa clave. Comprueba que la has copiado entera y que elegiste el repositorio Maury3a/tecnogames.'; return; }
      guardarToken(t);
      var p = porEnviar; ocultarConexion(); $('#dlg').close();
      if (p) { enviar(p); pintarLista(); toast('Conectado. Ya puedes añadir sin salir de aquí. Lo busco ahora.', 5000); }
    }).catch(function () { $('#d-ok').disabled = false; $('#tk-e').textContent = 'No he podido comprobar la clave (¿sin conexión?).'; });
  }

  /* ---------- eventos ---------- */
  function iniciar() {
    document.addEventListener('click', function (ev) {
      var t = ev.target, b;
      if ((b = t.closest('[data-tv]'))) { ev.stopPropagation(); var e = buscar(b.dataset.tv); if (e) abrirTrailer(e); return; }
      if ((b = t.closest('[data-x]'))) { ev.stopPropagation(); descartarPend(+b.dataset.x); pintarLista(); toast('Petición descartada', 2200); return; }
      if ((b = t.closest('[data-del]'))) {
        var id = b.dataset.del;
        if (confirmar !== id) { confirmar = id; pintarDetalle(); setTimeout(function () { if (confirmar === id) { confirmar = null; pintarDetalle(); } }, 4000); return; }
        confirmar = null;
        var e2 = buscar(id); if (e2) { enviar({ tipo: 'estreno-eliminar', nombre: e2.titulo, id: e2.id }); sel = null; pintar(); toast(token() ? 'Enviado. Lo oculto aquí mientras se quita.' : 'Se abrirá GitHub: pulsa el botón verde para confirmar. Mientras tanto lo oculto aquí.', 5200); }
        return;
      }
      if ((b = t.closest('[data-ev-go]'))) { irAEvento(b.dataset.evGo); return; }
      if ((b = t.closest('#ev-tiempo button'))) { evTiempo = b.dataset.t; evMax = 9; pintarEventos(); return; }
      if ((b = t.closest('#ev-tipo button'))) { evTipo = b.dataset.k; evMax = 9; pintarEventos(); pintarDias(); return; }
      if (t.closest('#ev-mas')) { evMax += 9; pintarEventos(); return; }
      if ((b = t.closest('[data-go],[data-add]'))) { if (b.dataset.go) seleccionar(b.dataset.go, true); else if (b.dataset.add) abrirAnadir(); return; }
      if ((b = t.closest('.it:not(.pend)'))) { seleccionar(b.dataset.id, true); return; }
      if ((b = t.closest('.dy'))) { elegirDia(b.dataset.f); return; }
      if ((b = t.closest('.mt'))) { vista.m = +b.dataset.m; diaSel = null; pintarMeses(); pintarDias(); return; }
      if ((b = t.closest('.seg button'))) { cambiarFiltro(b.dataset.f); return; }
      if ((b = t.closest('[data-nav]'))) { cambiarFiltro(b.dataset.nav); return; }
    });
    document.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('it') && !ev.target.classList.contains('pend')) {
        ev.preventDefault(); seleccionar(ev.target.dataset.id, true);
      }
    });
    $('#b-hoy').addEventListener('click', irAHoy);
    $('#b-ev').addEventListener('click', function () { var s = $('#eventos'); if (s && s.scrollIntoView) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('#b-add').addEventListener('click', abrirAnadir);
    $('#b-ord').addEventListener('click', function () { orden = orden === 'recientes' ? 'proximos' : 'recientes'; pintarLista(); });
    $('#y-prev').addEventListener('click', function () { vista.y--; diaSel = null; pintarMeses(); pintarDias(); });
    $('#y-next').addEventListener('click', function () { vista.y++; diaSel = null; pintarMeses(); pintarDias(); });
    $('#b-bell').addEventListener('click', function () {
      var n = $('#noti'), on = !n.classList.contains('open');
      n.classList.toggle('open', on); this.setAttribute('aria-expanded', on);
    });
    $('#noti-b').addEventListener('click', function () { $('#noti').classList.remove('open'); $('#b-bell').setAttribute('aria-expanded', 'false'); });
    $('#d-no').addEventListener('click', function () { $('#dlg').close(); });
    $('#dlg').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $$('input[name=t]').forEach(function (r) { r.addEventListener('change', function () { dform = $('#dform'); dn = $('#dn'); ajustarDlg(); dn.focus(); }); });
    $('#dn').addEventListener('input', function () {
      var t = tipoDeEnlace(this.value);
      if (t) { $$('input[name=t]')[t === 'estreno-pelicula' ? 1 : 0].checked = true; dform = $('#dform'); dn = $('#dn'); ajustarDlg(); }
    });
    $('#d-gh').addEventListener('click', function () {
      var p = porEnviar; if (!p) return;
      ocultarConexion(); $('#dlg').close();
      enviar(p); pintarLista();
    });
    $('#dform').addEventListener('submit', function (e) {
      e.preventDefault();
      if (porEnviar) { conectar(); return; }
      var nombre = $('#dn').value.replace(/\s+/g, ' ').trim();
      if (!nombre) { $('#dform').classList.remove('mal'); void $('#dform').offsetWidth; $('#dform').classList.add('mal'); $('#dn').focus(); return; }
      var tipo = $$('input[name=t]').filter(function (r) { return r.checked; })[0].value;
      var tt = tipo === 'estreno-juego' ? 'juego' : 'pelicula';
      var ya = nombresDe({ nombre: nombre }).map(function (n) { return items.filter(function (e) { return e.tipo === tt && (norm(e.titulo) === norm(n) || norm(e.pedido) === norm(n)); })[0]; });
      if (ya.length && ya.every(Boolean)) {
        $('#dlg').close();
        filtro = 'todo'; seleccionar(ya[0].id, true);
        toast(ya.length === 1 ? '«' + ya[0].titulo + '» ya está en el calendario.' : 'Todos esos ya están en el calendario.', 3500);
        return;
      }
      var p = { tipo: tipo, nombre: nombre };
      if (!token()) { mostrarConexion(p); return; }
      $('#dlg').close();
      enviar(p);
      pintarLista();
      toast('Enviado. Lo busco y lo añado en un par de minutos.', 4500);
    });
    $('#tv-x').addEventListener('click', function () { $('#tv').close(); });
    $('#tv').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $('#tv').addEventListener('close', function () { if (window.TGV) TGV.cerrar(); $('#tv-b').innerHTML = ''; $('#tv-b').classList.remove('tgv-m'); });
    if (window.innerWidth >= 1100) { $('#noti').classList.add('open'); $('#b-bell').setAttribute('aria-expanded', 'true'); }
  }

  /* ---------- arranque ---------- */
  function arrancar() {
    iniciar();
    limpiarPend();
    var id = decodeURIComponent((location.hash || '').slice(1)), e = id && buscar(id), p = proximo();
    if (e && (filtro === 'todo' || e.tipo === filtro)) { sel = e.id; }
    else if (p) { sel = p.id; }
    else {
      var l = ordenar(visibles()); sel = l[0] ? l[0].id : null;
    }
    var s = sel && buscar(sel);
    if (s && s.fecha && s.precision !== 'tbd') { var q = partes(s.fecha); vista = { y: q.y, m: q.m - 1 }; }
    diaSel = s && conDia(s) ? s.fecha : null;
    pintar();
    leerPend().forEach(function (q) { if (q.issue && !q.visto && token()) seguirIssue(q); });
    vigilar();
  }
  arrancar();
})();
