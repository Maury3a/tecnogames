/* Tecnogames, utilidades comunes de la vista semanal del calendario y de la página de deseados.
   Junta en una sola lista los juegos de data/semanas.js (importantes de cada semana), los del calendario
   (data/estrenos.js, los que añades tú) y los de la lista de deseados (assets/deseados.js). */
(function () {
  'use strict';
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DIAS3 = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDe(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function partes(f) { var a = String(f).split('-'); return { y: +a[0], m: +a[1], d: +a[2] }; }
  function deIso(f) { var p = partes(f); return new Date(p.y, p.m - 1, p.d); }
  function sumar(f, n) { var d = deIso(f); d.setDate(d.getDate() + n); return isoDe(d); }
  function lunesDe(f) { var d = deIso(f), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return isoDe(d); }
  var HOY = isoDe(new Date());
  function diasHasta(f) { var a = deIso(f), b = deIso(HOY); return Math.round((a - b) / 864e5); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fechaLarga(g) {
    if (!g.fecha || g.precision === 'tbd') return 'Por anunciar';
    if (g.precision === 'dia') { var p = partes(g.fecha), d = deIso(g.fecha); return cap(DIAS[d.getDay()]) + ', ' + p.d + ' de ' + MESES[p.m - 1] + ' de ' + p.y; }
    return cap(g.fechaTxt || fechaCorta(g));
  }
  function fechaCorta(g) {
    if (!g.fecha || g.precision === 'tbd') return 'Por anunciar';
    var p = partes(g.fecha);
    if (g.precision === 'dia') return p.d + ' ' + CORTOS[p.m - 1] + (p.y !== +HOY.slice(0, 4) ? ' ' + p.y : '');
    if (g.precision === 'mes') return CORTOS[p.m - 1] + ' ' + p.y;
    if (g.precision === 'trim') return 'T' + (Math.floor((p.m - 1) / 3) + 1) + ' ' + p.y;
    return String(p.y);
  }
  function cuenta(g) {
    if (!g.fecha || g.precision !== 'dia') return '';
    var d = diasHasta(g.fecha);
    if (d < 0) return 'Ya disponible';
    if (d === 0) return '¡Sale hoy!';
    if (d === 1) return 'Sale mañana';
    return 'Faltan ' + d + ' días';
  }

  /* plataformas agrupadas, como los filtros de Releases.com */
  var GRUPOS = [
    ['pc', 'PC'], ['ps', 'PlayStation'], ['xbox', 'Xbox'], ['sw', 'Switch'], ['mov', 'Móvil']
  ];
  function grupoPlat(n) {
    var s = norm(n);
    if (/playstation|ps ?[345]/.test(s)) return 'ps';
    if (/xbox/.test(s)) return 'xbox';
    if (/switch|nintendo/.test(s)) return 'sw';
    if (/ios|android|movil|iphone/.test(s)) return 'mov';
    if (/pc|windows|steam|mac|linux/.test(s)) return 'pc';
    return 'otro';
  }
  function grupos(g) { var o = {}; (g.plataformas || []).forEach(function (p) { o[grupoPlat(p)] = 1; }); return o; }

  function normTrailer(t) {
    if (!t) return null;
    if (typeof t === 'string') return { tipo: 'youtube', id: t };
    return t;
  }
  function miniTrailer(t) {
    t = normTrailer(t);
    if (t && (t.tipo === 'youtube' || !t.tipo) && t.id) return 'https://i.ytimg.com/vi/' + encodeURIComponent(t.id) + '/mqdefault.jpg';
    return (t && t.poster) || '';
  }
  function abrirTrailer(g) {
    var t = normTrailer(g.trailer), dlg = document.getElementById('tv');
    if (!t || !dlg) {
      window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(g.titulo + ' tráiler oficial videojuego'), '_blank', 'noopener');
      return;
    }
    var b = document.getElementById('tv-b'), f = document.getElementById('tv-f');
    if (window.TGV) TGV.cerrar();
    document.getElementById('tv-t').textContent = g.titulo + ' · Tráiler';
    if (t.tipo === 'mp4') {
      b.innerHTML = '<video controls autoplay playsinline' + (t.poster ? ' poster="' + esc(t.poster) + '"' : '') + ' src="' + esc(t.url) + '"></video>';
      f.innerHTML = 'Tráiler de la ficha de Steam.';
    } else if (t.tipo === 'dailymotion') {
      b.innerHTML = '<iframe src="https://www.dailymotion.com/embed/video/' + encodeURIComponent(t.id) + '?autoplay=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Tráiler de ' + esc(g.titulo) + '"></iframe>';
      f.innerHTML = '';
    } else if (window.TGV) {
      TGV.modal(b, t.id, g.titulo);
      f.innerHTML = 'Pulsa el vídeo para pausar. <a href="https://www.youtube.com/watch?v=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Abrir en YouTube</a>.';
    } else {
      b.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(t.id) + '?autoplay=1&rel=0&playsinline=1&controls=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" title="Tráiler de ' + esc(g.titulo) + '"></iframe>';
      f.innerHTML = '';
    }
    try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
  }

  /* ---------- lista única de juegos ---------- */
  var IMP = 200; /* seguidores a partir de los cuales un juego cuenta como «importante» */
  function esImp(g) { return g.imp != null ? !!g.imp : (g.pop || 0) >= IMP || g.propio || g.deseado; }
  function pool() {
    var mapa = {}, orden = [];
    function meter(g, origen) {
      var k = norm(g.titulo).replace(/ /g, '-');
      if (!k) return;
      var x = mapa[k];
      if (!x) { x = mapa[k] = { key: k, id: g.id || k, titulo: g.titulo, origenes: {} }; orden.push(k); }
      x.origenes[origen] = 1;
      if (!g.precision && /^\d{4}-\d\d-\d\d$/.test(g.fecha || '')) g = Object.assign({}, g, { precision: 'dia' });
      ['fecha', 'precision', 'fechaTxt', 'enlace', 'fuente', 'img'].forEach(function (c) { if (!x[c] && g[c]) x[c] = g[c]; });
      if (!x.sinopsis && g.sinopsis) { x.sinopsis = g.sinopsis; x.en = !!g.en; }
      if ((g.nivel || 0) > (x.nivel || 0)) x.nivel = g.nivel;
      if (g.mini && !x.mini) x.mini = g.mini;
      if (!x.trailer && g.trailer) x.trailer = normTrailer(g.trailer);
      if ((g.plataformas || []).length > (x.plataformas || []).length) x.plataformas = g.plataformas.slice();
      if ((g.generos || []).length > (x.generos || []).length) x.generos = g.generos.slice();
      if ((g.pop || 0) > (x.pop || 0)) x.pop = g.pop;
      if (g.imp != null) x.imp = g.imp;
    }
    var S = window.TG_SEMANAS && window.TG_SEMANAS.juegos || [];
    (window.TG_ESTRENOS || []).forEach(function (e) { if (e && e.tipo === 'juego' && e.titulo) meter(e, 'estreno'); });
    S.forEach(function (g) { if (g && g.titulo) meter(g, 'semana'); });
    ((window.TG_SEMANAS_RL && window.TG_SEMANAS_RL.juegos) || []).forEach(function (g) { if (g && g.titulo) meter(g, 'semana'); });
    var T = window.TGD;
    if (T) T.activos().forEach(function (g) { meter(g, 'deseado'); mapa[T.clave(g)] && (mapa[T.clave(g)].deseado = true, mapa[T.clave(g)].prio = g.prio || 0, mapa[T.clave(g)].nota = g.nota || ''); });
    return orden.map(function (k) {
      var x = mapa[k];
      x.propio = !!x.origenes.estreno; x.deseado = !!x.deseado;
      x.plataformas = x.plataformas || []; x.generos = x.generos || []; x.pop = x.pop || 0; x.nivel = x.nivel || 0;
      x.imp = esImp(x);
      return x;
    });
  }

  window.TGC = {
    MESES: MESES, CORTOS: CORTOS, DIAS: DIAS, DIAS3: DIAS3, GRUPOS: GRUPOS, HOY: HOY, IMP: IMP,
    esc: esc, norm: norm, p2: p2, isoDe: isoDe, partes: partes, deIso: deIso, sumar: sumar, lunesDe: lunesDe, diasHasta: diasHasta,
    fechaLarga: fechaLarga, fechaCorta: fechaCorta, cuenta: cuenta, grupoPlat: grupoPlat, grupos: grupos,
    normTrailer: normTrailer, miniTrailer: miniTrailer, abrirTrailer: abrirTrailer, pool: pool, esImp: esImp
  };
})();
