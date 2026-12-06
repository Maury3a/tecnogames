/* Tecnogames, portada: carrusel de juegos con juego destacado. */
(function () {
  var P = window.TGPet;
  var J = (window.TG_JUEGOS || []).filter(function (g) { return !(P && P.eliminados().indexOf(g.id) >= 0); });
  var root = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('tg:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('tg:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var favs = LS.get('favs', {});
  var orden = LS.get('orden', []);
  (function aplicarOrden() {
    if (!orden.length) return;
    var pos = {}; orden.forEach(function (id, i) { pos[id] = i; });
    var nuevos = J.filter(function (g) { return !(g.id in pos); });
    var viejos = J.filter(function (g) { return g.id in pos; }).sort(function (a, b) { return pos[a.id] - pos[b.id]; });
    var todos = nuevos.concat(viejos); J.length = 0; todos.forEach(function (g) { J.push(g); });
  })();
  var ordenando = false, arrastrado = null;
  var params = new URLSearchParams(location.search);
  var filtro = params.get('f') || 'todos';
  var q = '';
  var cur = null, vis = [];
  var qi = document.getElementById('q');

  function norm(s) { return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function hasGuide(j) { return j.guia && j.guia !== 'pronto'; }
  function nMods(j) { return (j.mods || []).length; }
  function ficha(j) { return 'juego.html?j=' + encodeURIComponent(j.id); }

  function tint(hex) {
    var n = parseInt((hex || '#12142a').slice(1), 16);
    root.style.setProperty('--r', n >> 16 & 255);
    root.style.setProperty('--g', n >> 8 & 255);
    root.style.setProperty('--b', n & 255);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = hex;
  }

  /* ilustración grande: una capa por juego, se funden entre sí */
  var art = $('art'), amb = $('amb'), layers = {};
  function showArt(j) {
    var el = layers[j.id];
    if (!el) {
      if (j.img) { el = new Image(); el.alt = ''; el.decoding = 'async'; el.src = j.img; }
      else { el = document.createElement('div'); el.className = 'scn'; el.innerHTML = window.TGScene ? window.TGScene(j.escena || 'hub') : ''; }
      el.style.objectPosition = j.foco || '50% 50%';
      layers[j.id] = el; art.appendChild(el);
    }
    var on = art.querySelectorAll('.on');
    for (var i = 0; i < on.length; i++) if (on[i] !== el) on[i].classList.remove('on');
    var reveal = function () { if (cur === j) el.classList.add('on'); };
    if (el.tagName === 'IMG' && !el.complete) el.onload = reveal; else requestAnimationFrame(reveal);
    amb.style.backgroundImage = j.img ? 'url("' + j.img + '")' : 'none';
  }

  function select(j, quiet) {
    if (!j) return;
    var same = cur === j; cur = j;
    tint(j.color);
    showArt(j);
    $('h-fecha').textContent = j.fecha || '';
    $('h-gen').textContent = j.generos || '';
    var t = $('h-tit'); t.textContent = j.titulo;
    var L = j.titulo.length; t.style.setProperty('--k', L <= 14 ? 1 : L <= 20 ? .84 : L <= 26 ? .72 : .64);
    $('h-sub').textContent = j.sub || '';
    $('h-desc').textContent = j.desc || '';
    var pri = $('b-pri');
    if (hasGuide(j)) { pri.href = j.guia; $('b-pri-t').textContent = 'Ver guía'; }
    else { pri.href = ficha(j); $('b-pri-t').textContent = 'Abrir ficha'; }
    var bm = $('b-mods'), n = nMods(j);
    bm.href = ficha(j) + '#mods';
    bm.innerHTML = 'Listado de mods' + (n ? ' <span class="n">' + n + '</span>' : '');
    var st = $('b-steam');
    if (j.steam) { st.hidden = false; st.href = 'https://store.steampowered.com/app/' + j.steam + '/'; st.title = 'Ver en Steam'; }
    else if (j.playstation) { st.hidden = false; st.href = 'https://store.playstation.com/es-es/product/' + encodeURIComponent(j.playstation); st.title = 'Ver en PlayStation Store'; }
    else st.hidden = true;
    var fv = $('b-fav'); fv.setAttribute('aria-pressed', favs[j.id] ? 'true' : 'false');
    fv.title = favs[j.id] ? 'Quitar de favoritos' : 'Marcar como favorito';
    document.title = j.titulo + ' · Tecnogames';
    if (!same && !quiet) { var hx = $('hx'); hx.classList.remove('in'); void hx.offsetWidth; hx.classList.add('in'); }
    LS.set('sel', j.id);
    if (ordenando) $('ord-t').textContent = j.titulo;
    marcar();
    if (fondoCtl) { fondoCtl.destroy(); fondoCtl = null; }
    if (window.TGExtras && !same) fondoCtl = TGExtras.fondo(j, art);
  }
  var fondoCtl = null;

  function marcar() {
    var ths = $('row').querySelectorAll('.th.g'), idx = -1;
    for (var i = 0; i < ths.length; i++) {
      var on = vis[i] === cur; ths[i].classList.toggle('on', on); ths[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) { idx = i; ths[i].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
    }
    $('prog').style.width = vis.length ? ((idx + 1) / vis.length * 100) + '%' : '0';
  }

  var VACIO = {
    guia: 'Todavía no hay más juegos con guía.',
    mods: 'Todavía no hay ningún juego con mods apuntados.',
    fav: 'Marca un juego con el corazón para tenerlo aquí.',
    q: 'Ningún juego coincide con la búsqueda.'
  };

  function lista() {
    var nq = norm(q);
    return J.filter(function (j) {
      if (filtro === 'guia' && !hasGuide(j)) return false;
      if (filtro === 'mods' && !nMods(j)) return false;
      if (filtro === 'fav' && !favs[j.id]) return false;
      if (nq && norm(j.titulo + ' ' + j.sub).indexOf(nq) < 0) return false;
      return true;
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.k); toast.k = setTimeout(function () { t.classList.remove('on'); }, ms || 2200); }
  function anadir(inicial) {
    if (!P) return;
    P.abrir({ tipo: 'juego', inicial: inicial || '', alEnviar: function (p) { pintar(); toast('Confirma la petición en GitHub con el botón verde', 4500); } });
  }

  function pintar() {
    vis = lista();
    var row = $('row'); row.innerHTML = '';
    if (P && filtro === 'todos' && !q) P.pendientes('juego').forEach(function (p) {
      var b = document.createElement('button');
      var viejo = Date.now() - p.t > 15 * 60 * 1000;
      b.className = 'th pend'; b.type = 'button';
      b.title = viejo ? 'No ha llegado todavía: revisa la petición en GitHub' : 'Preparando la ficha de ' + p.nombre;
      b.innerHTML = viejo ? '<span>' + esc(p.nombre) + '<small>Sin respuesta, revisa GitHub</small></span>'
        : '<span class="spin" aria-hidden="true"></span><span>' + esc(p.nombre) + '<small>Preparando…</small></span>';
      var x = document.createElement('span');
      x.className = 'pq'; x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Descartar esta petición'); x.title = 'Descartar esta petición'; x.textContent = '×';
      x.addEventListener('click', function (e) { e.stopPropagation(); P.descartar(p); pintar(); toast('Petición descartada', 2500); });
      b.insertBefore(x, b.firstChild);
      b.addEventListener('click', function () {
        if (viejo) window.open(P.issues, '_blank');
        else toast('Preparando la ficha de ' + p.nombre + '. Aparecerá aquí sola en unos minutos.', 3500);
      });
      row.appendChild(b);
    });
    vis.forEach(function (j) {
      var b = document.createElement('button');
      b.className = 'th g'; b.type = 'button'; b.title = j.titulo;
      b.setAttribute('aria-label', j.titulo);
      if (j.mini) { var im = new Image(); im.src = j.mini; im.alt = ''; im.loading = 'lazy'; b.appendChild(im); }
      else { var d = document.createElement('div'); d.className = 'scn'; d.innerHTML = window.TGScene ? window.TGScene(j.escena || 'hub') : ''; b.appendChild(d); }
      if (hasGuide(j)) b.insertAdjacentHTML('beforeend', '<span class="gi" title="Tiene guía"><svg class="i" aria-hidden="true"><use href="#i-book"/></svg></span>');
      if (nMods(j)) b.insertAdjacentHTML('beforeend', '<span class="bd m" title="' + nMods(j) + ' mods"><svg class="i" aria-hidden="true"><use href="#i-mods"/></svg>' + nMods(j) + '</span>');
      b.addEventListener('click', function () { if (ordenando || cur !== j) select(j); else location.href = ficha(j); });
      if (ordenando) {
        b.draggable = true;
        b.addEventListener('dragstart', function (e) { arrastrado = j; b.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', j.id); e.dataTransfer.effectAllowed = 'move'; } catch (er) {} });
        b.addEventListener('dragend', function () { arrastrado = null; b.classList.remove('dragging'); });
        b.addEventListener('dragover', function (e) { if (arrastrado && arrastrado !== j) { e.preventDefault(); b.classList.add('over'); } });
        b.addEventListener('dragleave', function () { b.classList.remove('over'); });
        b.addEventListener('drop', function (e) {
          e.preventDefault(); b.classList.remove('over');
          if (!arrastrado || arrastrado === j) return;
          var de = J.indexOf(arrastrado), a = J.indexOf(j);
          J.splice(de, 1); J.splice(a, 0, arrastrado);
          cur = arrastrado; guardarOrden(); pintar(); select(arrastrado, true);
        });
      }
      row.appendChild(b);
    });
    if (P && filtro === 'todos') {
      var a = document.createElement('button');
      a.className = 'th add'; a.type = 'button';
      var txt = q && !vis.length ? 'Añadir «' + qi.value.trim() + '»' : 'Añadir juego';
      a.title = txt; a.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-plus"/></svg><span>' + esc(txt) + '</span>';
      a.addEventListener('click', function () { anadir(q && !vis.length ? qi.value.trim() : ''); });
      row.appendChild(a);
    }
    var none = document.querySelector('.none');
    if (!vis.length) {
      if (!none) { none = document.createElement('p'); none.className = 'none'; row.parentNode.insertBefore(none, row); }
      none.textContent = q ? VACIO.q : (VACIO[filtro] || '');
    } else if (none) none.remove();
    if (vis.length && vis.indexOf(cur) < 0) select(vis[0]); else marcar();
    var rbs = document.querySelectorAll('.rb[data-f]');
    for (var i = 0; i < rbs.length; i++) { var on = rbs[i].dataset.f === filtro; rbs[i].classList.toggle('on', on); rbs[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }

  function guardarOrden() { orden = J.map(function (g) { return g.id; }); LS.set('orden', orden); }
  function ordMover(d) {
    if (!cur) return;
    var i = vis.indexOf(cur), k = i + d;
    if (i < 0 || k < 0 || k >= vis.length) return;
    var a = J.indexOf(cur), b = J.indexOf(vis[k]);
    J[a] = vis[k]; J[b] = cur;
    guardarOrden(); pintar();
  }
  function modoOrden(on) {
    ordenando = !!on;
    document.body.classList.toggle('ord', ordenando);
    $('b-orden').setAttribute('aria-pressed', ordenando ? 'true' : 'false');
    $('ordbar').hidden = !ordenando;
    $('ord-t').textContent = cur ? cur.titulo : 'Elige un juego';
    pintar();
    if (ordenando) toast('Toca un juego y muévelo con Antes y Después, o arrástralo', 3200);
  }
  $('b-orden').addEventListener('click', function () { modoOrden(true); });
  $('ord-ok').addEventListener('click', function () { modoOrden(false); });
  $('ord-l').addEventListener('click', function () { ordMover(-1); });
  $('ord-r').addEventListener('click', function () { ordMover(1); });

  function mover(d) {
    if (!vis.length) return;
    var i = vis.indexOf(cur); i = i < 0 ? 0 : (i + d + vis.length) % vis.length;
    select(vis[i]);
  }

  /* barra lateral */
  Array.prototype.forEach.call(document.querySelectorAll('.rb[data-f]'), function (b) {
    b.addEventListener('click', function () {
      filtro = b.dataset.f;
      var u = new URL(location.href); if (filtro === 'todos') u.searchParams.delete('f'); else u.searchParams.set('f', filtro);
      history.replaceState(null, '', u);
      pintar();
    });
  });

  /* añadir juego (barra lateral) */
  $('r-add').addEventListener('click', function () { anadir(''); });

  /* buscador */
  qi.addEventListener('input', function () { q = qi.value.trim(); pintar(); });
  var gui = window.TGExtras ? TGExtras.guias(function () { return cur; }, $('b-guias'), toast) : null;
  if (!gui) $('b-guias').hidden = true;

  qi.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); qi.blur(); var th = document.querySelector('.th.on'); if (th) th.focus(); }
    if (e.key === 'Escape') { qi.value = ''; q = ''; pintar(); qi.blur(); }
  });

  /* favorito */
  $('b-fav').addEventListener('click', function () {
    if (!cur) return;
    if (favs[cur.id]) delete favs[cur.id]; else favs[cur.id] = 1;
    LS.set('favs', favs);
    if (filtro === 'fav') pintar(); else select(cur, true);
  });

  /* teclado y mando: izquierda/derecha cambian de juego, Enter o A abre, X o Y abre los mods */
  function escribiendo() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
  document.addEventListener('keydown', function (e) {
    if ((P && P.abierta()) || (gui && gui.abierta()) || escribiendo() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (ordenando) {
      if (e.key === 'ArrowRight') { e.preventDefault(); ordMover(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ordMover(-1); }
      else if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); modoOrden(false); }
      return;
    }
    if (e.key === 'o' || e.key === 'O') { modoOrden(true); return; }
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); mover(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); mover(-1); }
    else if (e.key === 'Enter') { var a = document.activeElement; if (!a || a === document.body || a.classList.contains('th')) { e.preventDefault(); $('b-pri').click(); } }
    else if (e.key === 'm' || e.key === 'M') $('b-mods').click();
    else if (e.key === 'g' || e.key === 'G') $('b-guias').click();
    else if (e.key === '/') { e.preventDefault(); qi.focus(); }
  });

  var prev = [], hold = 0;
  function pad() {
    var gps = navigator.getGamepads ? navigator.getGamepads() : [];
    var gp = null; for (var i = 0; i < gps.length; i++) if (gps[i]) { gp = gps[i]; break; }
    if (gp) {
      var b = gp.buttons.map(function (x) { return x.pressed; });
      var ax = gp.axes[0] || 0, now = performance.now();
      var press = function (k) { return b[k] && !prev[k]; };
      if (P && P.abierta()) { if (press(1)) P.cerrar(); prev = b; requestAnimationFrame(pad); return; }
      if (gui && gui.abierta()) { if (press(1)) gui.cerrar(); prev = b; requestAnimationFrame(pad); return; }
      if (ordenando) {
        if (press(15) || press(5)) ordMover(1);
        if (press(14) || press(4)) ordMover(-1);
        if (Math.abs(ax) > .6) { if (now > hold) { ordMover(ax > 0 ? 1 : -1); hold = now + 280; } } else hold = 0;
        if (press(0) || press(1)) modoOrden(false);
        prev = b; requestAnimationFrame(pad); return;
      }
      if (press(7)) modoOrden(true);
      if (press(8)) anadir('');
      if (press(15) || press(5)) mover(1);
      if (press(14) || press(4)) mover(-1);
      if (Math.abs(ax) > .6) { if (now > hold) { mover(ax > 0 ? 1 : -1); hold = now + 280; } } else hold = 0;
      if (press(0)) $('b-pri').click();
      if (press(3)) $('b-mods').click();
      if (press(2)) $('b-guias').click();
      if (press(9)) qi.focus();
      prev = b;
    }
    requestAnimationFrame(pad);
  }
  window.addEventListener('gamepadconnected', function () { requestAnimationFrame(pad); }, { once: true });

  /* arranque: el último juego que se vio */
  if (['todos', 'guia', 'mods', 'fav'].indexOf(filtro) < 0) filtro = 'todos';
  var last = LS.get('sel', null);
  if (P) {
    var hechas = P.limpiar(window.TG_JUEGOS || []).filter(function (p) { return p.tipo === 'juego'; });
    if (hechas.length) {
      var nuevo = J.filter(function (g) { return norm(g.pedido) === norm(hechas[0].nombre) || norm(g.titulo) === norm(hechas[0].nombre); })[0];
      if (nuevo) { last = nuevo.id; setTimeout(function () { toast(nuevo.titulo + ' ya está en Tecnogames', 3500); }, 400); }
    }
    P.vigilar();
  }
  cur = null;
  vis = lista();
  var first = vis.filter(function (j) { return j.id === last; })[0] || vis[0] || J[0];
  if (first) select(first, true);
  pintar();
})();
