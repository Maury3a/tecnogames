/* Tecnogames, vista semanal del calendario (al estilo del calendario personal de Steam y de Releases.com).
   Juegos importantes de cada semana, con tarjeta que se despliega al pasar el ratón (o al tocar en el móvil),
   navegación semana a semana y filtros por plataforma, género, importancia, búsqueda y deseados.
   Datos: data/semanas.js (los mantiene .github/workflows/semana.yml), data/estrenos.js y la lista de deseados. */
(function () {
  'use strict';
  var C = window.TGC, T = window.TGD;
  if (!C || !document.getElementById('sem')) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = C.esc;
  var PREF = 'tg:semF2', VISTA = 'tg:vista';
  var F = { sem: C.lunesDe(C.HOY), imp: false, ord: 'pot', plat: '', gen: '', q: '', des: false };
  var pooled = [], cerrados = {}, hcKey = null, hcFijo = false, tMostrar = 0, tOcultar = 0;
  var CORTO = { 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'Xbox Series X|S': 'Xbox Series', 'Xbox One': 'Xbox One', 'Nintendo Switch': 'Switch', 'Nintendo Switch 2': 'Switch 2', 'PC (acceso anticipado)': 'PC (EA)' };

  try { var pr = JSON.parse(localStorage.getItem(PREF) || 'null'); if (pr) { F.imp = pr.imp === true; F.ord = pr.ord === 'dia' ? 'dia' : 'pot'; F.plat = pr.plat || ''; } } catch (e) {}
  function guardarPref() { try { localStorage.setItem(PREF, JSON.stringify({ imp: F.imp, ord: F.ord, plat: F.plat })); } catch (e) {} }
  function ico(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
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

  /* ---------- datos filtrados ---------- */
  function conFecha() { return pooled.filter(function (g) { return g.fecha && g.precision === 'dia'; }); }
  function pasaFiltros(g) {
    if (F.imp && !g.imp) return false;
    if (F.plat && !C.grupos(g)[F.plat]) return false;
    if (F.gen && g.generos.indexOf(F.gen) < 0) return false;
    if (F.q && C.norm(g.titulo).indexOf(C.norm(F.q)) < 0) return false;
    if (F.des && !g.deseado) return false;
    return true;
  }
  function lista() { return conFecha().filter(pasaFiltros); }
  function porPot(a, b) { return ((b.nivel || 0) - (a.nivel || 0)) || ((b.pop || 0) - (a.pop || 0)) || (a.titulo < b.titulo ? -1 : 1); }
  function porPop(a, b) { return (b.deseado - a.deseado) || ((b.pop || 0) - (a.pop || 0)) || (a.titulo < b.titulo ? -1 : 1); }
  function buscarK(k) { return pooled.filter(function (g) { return g.key === k; })[0] || null; }

  /* ---------- pintado ---------- */
  function rangoTxt() {
    var a = C.partes(F.sem), b = C.partes(C.sumar(F.sem, 6));
    if (a.m === b.m) return a.d + ' – ' + b.d + ' de ' + C.MESES[a.m - 1] + (b.y !== +C.HOY.slice(0, 4) ? ' de ' + b.y : '');
    return a.d + ' ' + C.CORTOS[a.m - 1] + ' – ' + b.d + ' ' + C.CORTOS[b.m - 1] + (b.y !== +C.HOY.slice(0, 4) ? ' ' + b.y : '');
  }
  function subTxt() {
    var n = Math.round((C.deIso(F.sem) - C.deIso(C.lunesDe(C.HOY))) / 6048e5);
    if (n === 0) return 'Esta semana';
    if (n === 1) return 'Semana que viene';
    if (n === -1) return 'Semana pasada';
    return n > 0 ? 'Dentro de ' + n + ' semanas' : 'Hace ' + (-n) + ' semanas';
  }
  function pintarTira() {
    var base = C.lunesDe(C.HOY), l = lista(), h = '';
    for (var i = -2; i <= 8; i++) {
      var f = C.sumar(F.sem, i * 7), a = C.partes(f), b = C.partes(C.sumar(f, 6)), fin = C.sumar(f, 6);
      var n = l.filter(function (g) { return g.fecha >= f && g.fecha <= fin; }).length;
      var txt = a.d + (a.m !== b.m ? ' ' + C.CORTOS[a.m - 1] : '') + '–' + b.d + ' ' + C.CORTOS[b.m - 1];
      h += '<button type="button" class="wk' + (f === F.sem ? ' on' : '') + (f === base ? ' esta' : '') + (n ? ' has' : '') + '" data-w="' + f + '" aria-label="Semana del ' + esc(txt) + ', ' + n + ' lanzamientos"' + (f === F.sem ? ' aria-current="true"' : '') + '><span>' + esc(txt) + '</span><b>' + n + '</b></button>';
    }
    var cont = $('#s-tira'); cont.innerHTML = h;
    var on = $('.wk.on', cont); if (on) cont.scrollLeft = on.offsetLeft - cont.clientWidth / 2 + on.offsetWidth / 2;
  }
  function tarjeta(g, conDia, chica) {
    var img = g.img || g.mini;
    var h = '<article class="gc' + (g.deseado ? ' des' : '') + (chica ? ' gc-s' : '') + '" tabindex="0" role="button" aria-haspopup="dialog" data-k="' + esc(g.key) + '" aria-label="' + esc(g.titulo + ', ' + C.fechaCorta(g) + '. Pulsa para ver la ficha') + '">';
    h += '<div class="gc-p' + (img ? '' : ' sin') + '">';
    if (img) h += '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="200" height="300" onerror="this.parentNode.classList.add(\'sin\');this.remove()">';
    h += '<span class="gc-ft" aria-hidden="true">' + esc(g.titulo) + '</span>';
    if (conDia) h += '<span class="gc-d">' + esc(etDia(g.fecha)) + '</span>';
    if ((g.nivel || 0) >= 5 || (g.pop || 0) >= 500) h += '<span class="gc-b">' + ico('star') + 'Muy esperado</span>';
    else if (g.propio) h += '<span class="gc-b suyo">En tu calendario</span>';
    h += '<button type="button" class="gc-h" data-h="' + esc(g.key) + '" aria-pressed="' + (g.deseado ? 'true' : 'false') + '" aria-label="' + (g.deseado ? 'Quitar de deseados: ' : 'Añadir a deseados: ') + esc(g.titulo) + '">' + ico('heart') + '</button>';
    h += '</div><h3 class="gc-n">' + esc(g.titulo) + '</h3><p class="gc-m">' + esc(plats(g, 3)) + '</p></article>';
    return h;
  }
  function etDia(f) { var p = C.partes(f), d = C.deIso(f); return C.DIAS3[d.getDay()].replace(/^./, function (c) { return c.toUpperCase(); }) + ' ' + p.d; }
  function vaciosHTML(run) {
    if (!run.length) return '';
    var a = run[0], z = run[run.length - 1], hoy = run.indexOf(C.HOY) >= 0;
    var t = run.length === 1 ? etDia(a) : etDia(a) + ' – ' + etDia(z);
    return '<div class="sv' + (hoy ? ' hoy' : '') + '"><b>' + esc(t) + '</b>' + (hoy ? '<em>Hoy</em>' : '') + '<span>Sin lanzamientos</span></div>';
  }
  function pintarDias() {
    var l = lista(), h = '', total = 0, run = [];
    if (F.ord === 'pot') {
      var fin = C.sumar(F.sem, 6);
      var sm = l.filter(function (g) { return g.fecha >= F.sem && g.fecha <= fin; }).sort(porPot);
      total = sm.length;
      var altos = sm.filter(function (g) { return g.imp; }), bajos = sm.filter(function (g) { return !g.imp; });
      if (altos.length) h += '<section class="pt"><h3 class="pt-h">' + ico('star') + 'Los más esperados<small>' + altos.length + '</small></h3><div class="sd-g">' + altos.map(function (g) { return tarjeta(g, true); }).join('') + '</div></section>';
      if (bajos.length) h += '<section class="pt pt-r"><h3 class="pt-h">' + (altos.length ? 'Resto de lanzamientos' : 'Lanzamientos') + '<small>' + bajos.length + '</small></h3><div class="sd-g">' + bajos.map(function (g) { return tarjeta(g, true, true); }).join('') + '</div></section>';
    }
    else for (var i = 0; i < 7; i++) {
      var f = C.sumar(F.sem, i), p = C.partes(f), d = C.deIso(f);
      var gs = l.filter(function (g) { return g.fecha === f; }).sort(porPop);
      total += gs.length;
      if (!gs.length) { run.push(f); continue; }
      h += vaciosHTML(run); run = [];
      var cls = 'sd' + (f === C.HOY ? ' hoy' : '') + (f < C.HOY ? ' pas' : '');
      var cerr = cerrados[f];
      h += '<section class="' + cls + (cerr ? ' cerr' : '') + '" aria-label="' + esc(C.DIAS[d.getDay()] + ' ' + p.d + ' de ' + C.MESES[p.m - 1]) + '">';
      h += '<button type="button" data-d="' + f + '" aria-expanded="' + (!cerr) + '" class="sd-h"><span class="sd-n">' + p.d + '</span><span class="sd-w">' + C.DIAS3[d.getDay()] + '<small>' + C.CORTOS[p.m - 1] + '</small></span>' +
        (f === C.HOY ? '<em>Hoy</em>' : '') + '<span class="sd-c">' + gs.length + (gs.length === 1 ? ' juego' : ' juegos') + ico('down', 'chev') + '</span></button>';
      h += '<div class="sd-g"' + (cerr ? ' hidden' : '') + '>' + gs.map(tarjeta).join('') + '</div>';
      h += '</section>';
    }
    if (F.ord !== 'pot') h += vaciosHTML(run);
    $('#s-dias').innerHTML = h;
    $('#s-total').textContent = total ? total + (total === 1 ? ' lanzamiento' : ' lanzamientos') : '';
    if (!total) {
      var sig = l.filter(function (g) { return g.fecha > C.sumar(F.sem, 6); }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })[0];
      var ant = l.filter(function (g) { return g.fecha < F.sem; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })[0];
      var msg = '<div class="s-nada"><b>' + (F.des ? 'Ningún juego de tus deseados sale esta semana' : 'No hay lanzamientos con estos filtros esta semana') + '</b><span>' +
        (F.imp ? 'Ahora solo se enseñan los importantes. Prueba con «Todos» o cambia de semana.' : 'Prueba otra semana o quita algún filtro.') + '</span><div class="acts">';
      if (sig) msg += '<button type="button" class="b pri sm" data-w="' + C.lunesDe(sig.fecha) + '">Ir a la siguiente con lanzamientos</button>';
      if (ant) msg += '<button type="button" class="b gh sm" data-w="' + C.lunesDe(ant.fecha) + '">Ir a la anterior</button>';
      $('#s-dias').insertAdjacentHTML('afterbegin', msg + '</div></div>');
    }
  }
  function pintarFiltros() {
    $$('#s-imp button').forEach(function (b) { var on = (b.dataset.i === 'imp') === F.imp; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('#s-ord button').forEach(function (b) { var on = b.dataset.o === F.ord; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var hay = {}; conFecha().forEach(function (g) { var o = C.grupos(g); Object.keys(o).forEach(function (k) { hay[k] = (hay[k] || 0) + 1; }); });
    var ph = '<button type="button" class="pc' + (F.plat === '' ? ' on' : '') + '" data-p="" aria-pressed="' + (F.plat === '') + '">Todas</button>';
    C.GRUPOS.forEach(function (gr) { if (hay[gr[0]]) ph += '<button type="button" class="pc' + (F.plat === gr[0] ? ' on' : '') + '" data-p="' + gr[0] + '" aria-pressed="' + (F.plat === gr[0]) + '">' + gr[1] + '</button>'; });
    $('#s-plat').innerHTML = ph;
    var cuenta = {}; conFecha().forEach(function (g) { g.generos.forEach(function (x) { cuenta[x] = (cuenta[x] || 0) + 1; }); });
    var gens = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a] || (a < b ? -1 : 1); }).slice(0, 24).sort(function (a, b) { return a.localeCompare(b, 'es'); });
    var sel = $('#s-gen'), act = F.gen;
    sel.innerHTML = '<option value="">Todos los géneros</option>' + gens.map(function (x) { return '<option value="' + esc(x) + '"' + (x === act ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
    var d = $('#s-des'); d.classList.toggle('on', F.des); d.setAttribute('aria-pressed', F.des);
  }
  function pintarCabecera() {
    $('#s-rango').textContent = rangoTxt(); $('#s-sub').textContent = subTxt();
    $('#s-hoy').hidden = F.sem === C.lunesDe(C.HOY);
    $('#s-fecha').value = C.sumar(F.sem, 0);
    var g = window.TG_SEMANAS && window.TG_SEMANAS.generado, n = T ? T.activos().length : 0;
    $('#v-nd').textContent = n;
    var pie = $('#s-pie');
    if (pie) pie.textContent = g ? 'Datos de ' + (window.TG_SEMANAS.fuente || 'Releases.com') + ' y de tu calendario · actualizados el ' + C.fechaCorta({ fecha: g, precision: 'dia' }) + '. Los más seguidos van primero.' : '';
  }
  function pintar() { pintarCabecera(); pintarFiltros(); pintarTira(); pintarDias(); }
  function irSemana(f) { F.sem = C.lunesDe(f); cerrarHc(); pintar(); }

  /* ---------- tarjeta desplegable ---------- */
  var hc = document.createElement('div');
  hc.id = 'hc'; hc.className = 'hc'; hc.setAttribute('role', 'dialog'); hc.setAttribute('aria-modal', 'false'); hc.hidden = true;
  var bg = document.createElement('div'); bg.id = 'hc-bg'; bg.className = 'hc-bg'; bg.hidden = true;
  document.body.appendChild(bg); document.body.appendChild(hc);

  function hcHTML(g) {
    var m = C.miniTrailer(g.trailer) || g.img || g.mini, hayT = !!g.trailer;
    var h = '<button type="button" class="hc-x" data-hx aria-label="Cerrar">' + ico('x') + '</button>';
    h += '<div class="hc-m' + (m ? '' : ' sin') + '">' + (m ? '<img src="' + esc(m) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
      '<button type="button" class="hc-pl" data-ht aria-label="' + (hayT ? 'Ver el tráiler de ' : 'Buscar el tráiler de ') + esc(g.titulo) + '">' + ico('play') + '</button></div>';
    h += '<div class="hc-b"><h3>' + esc(g.titulo) + '</h3>';
    h += '<p class="hc-f">' + ico('cal') + '<span>Lanzamiento: <b>' + esc(C.fechaLarga(g)) + '</b></span></p>';
    var c = C.cuenta(g); if (c) h += '<p class="hc-c">' + esc(c) + '</p>';
    if (g.sinopsis) h += '<p class="hc-s">' + esc(g.sinopsis) + '</p>';
    if (g.generos.length) h += '<ul class="hc-t">' + g.generos.slice(0, 6).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (g.plataformas.length) h += '<ul class="hc-pl2" aria-label="Plataformas">' + g.plataformas.map(function (x) { return '<li>' + esc(corto(x)) + '</li>'; }).join('') + '</ul>';
    h += '<div class="hc-a"><button type="button" class="b hd' + (g.deseado ? ' on' : '') + '" data-hd aria-pressed="' + (g.deseado ? 'true' : 'false') + '">' + ico('heart') + '<span>' + (g.deseado ? 'En deseados' : 'Añadir a deseados') + '</span></button>';
    h += '<button type="button" class="b gh" data-ht>' + ico('play') + (hayT ? 'Tráiler' : 'Buscar tráiler') + '</button>';
    if (g.enlace) h += '<a class="b gh" href="' + esc(g.enlace) + '" target="_blank" rel="noopener">' + ico('out') + 'Ficha</a>';
    h += '</div></div>';
    return h;
  }
  function mostrar(card, fijar) {
    var g = buscarK(card.dataset.k); if (!g) return;
    clearTimeout(tOcultar);
    var hoja = usaHoja();
    hcKey = g.key; hcFijo = !!fijar || hoja;
    if (fondoHc) { fondoHc.destroy(); fondoHc = null; }
    hc.innerHTML = hcHTML(g);
    hc.classList.toggle('hoja', hoja);
    hc.setAttribute('aria-label', 'Ficha de ' + g.titulo);
    hc.hidden = false; bg.hidden = !hoja;
    if (hoja) { document.documentElement.classList.add('hc-bloq'); hc.scrollTop = 0; var x = $('.hc-x', hc); if (x) x.focus({ preventScroll: true }); }
    else colocar(card);
    $$('.gc.act').forEach(function (e) { e.classList.remove('act'); }); card.classList.add('act');
    if (window.TGV && g.trailer) { var hm = $('.hc-m', hc); if (hm) fondoHc = TGV.fondo(hm, g.trailer, { retraso: 600 }); }
  }
  var fondoHc = null;
  function colocar(card) {
    var r = card.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var w = hc.offsetWidth, h = hc.offsetHeight;
    var x = r.right + 10; if (x + w > vw - 8) x = r.left - w - 10;
    if (x < 8) x = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var y = Math.max(8, Math.min(r.top, vh - h - 8));
    hc.style.left = Math.round(x) + 'px'; hc.style.top = Math.round(y) + 'px';
    hc.classList.toggle('izq', x < r.left);
  }
  function cerrarHc() {
    clearTimeout(tMostrar); clearTimeout(tOcultar);
    if (hc.hidden) return;
    if (fondoHc) { fondoHc.destroy(); fondoHc = null; }
    hc.hidden = true; bg.hidden = true; hcKey = null; hcFijo = false;
    document.documentElement.classList.remove('hc-bloq');
    $$('.gc.act').forEach(function (e) { e.classList.remove('act'); });
  }
  function programarOcultar() { clearTimeout(tOcultar); if (hcFijo) return; tOcultar = setTimeout(cerrarHc, 220); }
  function alternarDeseado(g) {
    if (!T) { toast('La lista de deseados no está disponible ahora mismo.'); return; }
    var on = T.alternar(g);
    toast(on ? '«' + g.titulo + '» está en tus deseados' : '«' + g.titulo + '» quitado de deseados (sigue guardado en la papelera)', 3000);
  }
  function refrescarHc() {
    if (hc.hidden || !hcKey) return;
    var g = buscarK(hcKey); if (!g) return;
    var b = $('[data-hd]', hc);
    if (b) { b.classList.toggle('on', g.deseado); b.setAttribute('aria-pressed', g.deseado); $('span', b).textContent = g.deseado ? 'En deseados' : 'Añadir a deseados'; }
  }

  /* ---------- eventos ---------- */
  function iniciar() {
    var sem = $('#sem');
    sem.addEventListener('click', function (e) {
      var t = e.target, b;
      if ((b = t.closest('[data-h]'))) { e.stopPropagation(); var g = buscarK(b.dataset.h); if (g) alternarDeseado(g); return; }
      if ((b = t.closest('.gc'))) {
        if (usaHoja()) mostrar(b, true);
        else if (hcFijo && hcKey === b.dataset.k) cerrarHc();
        else mostrar(b, true);
        return;
      }
      if ((b = t.closest('[data-d]'))) { var f = b.dataset.d; cerrados[f] = !cerrados[f]; pintarDias(); return; }
      if ((b = t.closest('[data-w]'))) { irSemana(b.dataset.w); return; }
      if ((b = t.closest('#s-ord button'))) { F.ord = b.dataset.o; guardarPref(); pintar(); return; }
      if ((b = t.closest('#s-imp button'))) { F.imp = b.dataset.i === 'imp'; guardarPref(); pintar(); return; }
      if ((b = t.closest('#s-plat .pc'))) { F.plat = b.dataset.p; guardarPref(); pintar(); return; }
      if (t.closest('#s-des')) { F.des = !F.des; pintar(); return; }
      if (t.closest('#s-prev')) { irSemana(C.sumar(F.sem, -7)); return; }
      if (t.closest('#s-next')) { irSemana(C.sumar(F.sem, 7)); return; }
      if (t.closest('#s-hoy')) { irSemana(C.HOY); return; }
      if (t.closest('#s-lim')) { F.q = ''; F.gen = ''; F.plat = ''; F.des = false; $('#s-q').value = ''; guardarPref(); pintar(); return; }
    });
    sem.addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse' || usaHoja()) return;
      var c = e.target.closest && e.target.closest('.gc'); if (!c || c.contains(e.relatedTarget)) return;
      if (hcFijo) return;
      clearTimeout(tOcultar); clearTimeout(tMostrar);
      tMostrar = setTimeout(function () { mostrar(c, false); }, hc.hidden ? 160 : 40);
    });
    sem.addEventListener('pointerout', function (e) {
      if (e.pointerType !== 'mouse' || usaHoja()) return;
      var c = e.target.closest && e.target.closest('.gc'); if (!c || c.contains(e.relatedTarget)) return;
      clearTimeout(tMostrar);
      if (e.relatedTarget && hc.contains(e.relatedTarget)) return;
      programarOcultar();
    });
    sem.addEventListener('focusin', function (e) {
      var c = e.target.closest && e.target.closest('.gc');
      if (c && e.target === c && !usaHoja() && !hcFijo && e.target.matches(':focus-visible')) mostrar(c, false);
    });
    sem.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.gc');
      if (c && e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mostrar(c, true); }
    });
    hc.addEventListener('pointerenter', function () { clearTimeout(tOcultar); });
    hc.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') programarOcultar(); });
    hc.addEventListener('click', function (e) {
      var g = hcKey && buscarK(hcKey), b;
      if (!g) return;
      if (e.target.closest('[data-hx]')) { var card = $('.gc.act'); cerrarHc(); if (card && usaHoja()) card.focus({ preventScroll: true }); return; }
      if ((b = e.target.closest('[data-hd]'))) { alternarDeseado(g); return; }
      if ((b = e.target.closest('[data-ht]'))) { C.abrirTrailer(g); return; }
    });
    bg.addEventListener('click', cerrarHc);
    document.addEventListener('click', function (e) {
      if (hc.hidden || !hcFijo || usaHoja()) return;
      if (e.target.closest('#hc') || e.target.closest('.gc')) return;
      cerrarHc();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !hc.hidden) { cerrarHc(); } });
    window.addEventListener('scroll', function () {
      if (hc.hidden || usaHoja()) return;
      var card = $('.gc.act');
      if (hcFijo && card) colocar(card); else cerrarHc();
    }, { passive: true, capture: true });
    window.addEventListener('resize', function () { cerrarHc(); });

    $('#s-gen').addEventListener('change', function () { F.gen = this.value; pintar(); });
    var tq = 0;
    $('#s-q').addEventListener('input', function () { var v = this.value; clearTimeout(tq); tq = setTimeout(function () { F.q = v.trim(); pintarDias(); pintarTira(); }, 160); });
    $('#s-fecha').addEventListener('change', function () { if (this.value) irSemana(this.value); });

    /* deslizar con el dedo para cambiar de semana */
    var x0 = null, y0 = 0, t0 = 0, dias = $('#s-dias');
    dias.addEventListener('touchstart', function (e) { if (e.touches.length !== 1) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
    dias.addEventListener('touchend', function (e) {
      if (x0 == null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2.2 && Date.now() - t0 < 600) irSemana(C.sumar(F.sem, dx < 0 ? 7 : -7));
    }, { passive: true });

    /* cambio de vista */
    $$('.vb[data-v]').forEach(function (b) { b.addEventListener('click', function () { setVista(b.dataset.v); }); });
    if (T) T.cambio(function () { pooled = C.pool(); refrescarHc(); pintar(); });
  }
  function setVista(v) {
    var sh = $('#shell');
    sh.classList.toggle('v-sem', v === 'sem'); sh.classList.toggle('v-mes', v === 'mes');
    $$('.vb[data-v]').forEach(function (b) { var on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    cerrarHc();
  }

  function arrancar() {
    pooled = C.pool();
    iniciar(); pintar();
    setVista('mes'); /* el calendario de siempre es lo primero; los lanzamientos son un apartado */
    /* si esta semana no tiene nada importante, salta a la primera que sí */
    var l = lista();
    if (!l.some(function (g) { return g.fecha >= F.sem && g.fecha <= C.sumar(F.sem, 6); })) {
      var sig = l.filter(function (g) { return g.fecha >= F.sem; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })[0];
      if (sig) { F.sem = C.lunesDe(sig.fecha); pintar(); }
    }
    if (T && T.listo) T.listo.then(function () { pooled = C.pool(); pintar(); });
  }
  arrancar();
})();
