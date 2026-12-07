/* Tecnogames, página de deseados (deseados.html): mi biblioteca de juegos que quiero jugar, con interfaz de tienda.
   La lista vive en assets/deseados.js (se guarda para siempre y se puede sincronizar con GitHub). */
(function () {
  'use strict';
  var C = window.TGC, T = window.TGD;
  if (!C || !T) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = C.esc;
  var Z = { cat: 'todos', plat: '', gen: '', q: '', ord: 'prox' };
  var lista = [], detKey = null, tNota = 0, fondoZ = null;
  var CORTO = { 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'Xbox Series X|S': 'Xbox Series', 'Xbox One': 'Xbox One', 'Nintendo Switch': 'Switch', 'Nintendo Switch 2': 'Switch 2', 'PC (acceso anticipado)': 'PC (EA)' };
  var GR = { pc: 'PC', ps: 'PlayStation', xbox: 'Xbox', sw: 'Switch', mov: 'Móvil' };
  function ico(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function corto(p) { return CORTO[p] || p; }
  function abrir(d) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
  function cerrar(d) { try { d.close(); } catch (e) { d.removeAttribute('open'); } }

  var tt = 0;
  function toast(t, accion, ms) {
    var el = $('#toast'); el.innerHTML = '<span>' + esc(t) + '</span>';
    if (accion) { var b = document.createElement('button'); b.type = 'button'; b.textContent = accion.t; b.addEventListener('click', function () { accion.f(); el.classList.remove('on'); }); el.appendChild(b); }
    el.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove('on'); }, ms || (accion ? 6000 : 3000));
  }

  /* ---------- datos ---------- */
  function cargar() { lista = C.pool().filter(function (g) { return g.deseado; }); }
  function dia(g) { return g.fecha && g.precision === 'dia'; }
  function esFut(g) { return g.fecha && g.precision !== 'tbd' && g.fecha > C.HOY; }
  function esYa(g) { return g.fecha && g.precision === 'dia' && g.fecha <= C.HOY; }
  function sinF(g) { return !g.fecha || g.precision === 'tbd'; }
  function enCat(g) {
    if (Z.cat === 'prox') return esFut(g);
    if (Z.cat === 'ya') return esYa(g);
    if (Z.cat === 'sin') return sinF(g);
    return true;
  }
  function filtrada() {
    var q = C.norm(Z.q);
    var l = lista.filter(function (g) {
      if (!enCat(g)) return false;
      if (Z.plat && !C.grupos(g)[Z.plat]) return false;
      if (Z.gen && g.generos.indexOf(Z.gen) < 0) return false;
      if (q && C.norm(g.titulo).indexOf(q) < 0) return false;
      return true;
    });
    var f = function (g) { return g.fecha && g.precision !== 'tbd' ? g.fecha : '9999'; };
    l.sort(function (a, b) {
      if (Z.ord === 'az') return a.titulo.localeCompare(b.titulo, 'es');
      if (Z.ord === 'pop') return (b.pop || 0) - (a.pop || 0) || a.titulo.localeCompare(b.titulo, 'es');
      if (Z.ord === 'prio') return (b.prio || 0) - (a.prio || 0) || (f(a) < f(b) ? -1 : 1);
      if (Z.ord === 'rec') return (anadido(b) - anadido(a));
      var fa = f(a), fb = f(b), pa = fa < C.HOY ? 1 : 0, pb = fb < C.HOY ? 1 : 0; /* lo que ya salió, al final */
      if (pa !== pb) return pa - pb;
      return fa < fb ? -1 : fa > fb ? 1 : a.titulo.localeCompare(b.titulo, 'es');
    });
    return l;
  }
  var tiempos = {};
  function anadido(g) { var it = T.activos().filter(function (x) { return x.k === g.key || T.clave(x) === g.key; })[0]; return it ? (it.t || 0) : 0; }

  /* ---------- pintado ---------- */
  function etFecha(g) {
    if (sinF(g)) return 'Sin fecha';
    var t = C.fechaCorta(g);
    if (esYa(g)) t = 'Ya disponible';
    return t;
  }
  function estrellas(n) { var h = ''; for (var i = 1; i <= 3; i++) h += '<span class="' + (i <= n ? 'on' : '') + '">' + ico('star') + '</span>'; return h; }
  function tarjeta(g) {
    var img = g.img || g.mini, f = etFecha(g);
    var h = '<article class="zk2" tabindex="0" role="button" data-k="' + esc(g.key) + '" aria-label="' + esc(g.titulo + '. ' + f + '. Pulsa para ver la ficha') + '">';
    h += '<div class="zkp' + (img ? '' : ' sin') + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="200" height="300" onerror="this.parentNode.classList.add(\'sin\');this.remove()">' : '') +
      '<span class="zkf" aria-hidden="true">' + esc(g.titulo) + '</span>';
    if (g.prio) h += '<span class="zkpr" aria-label="Prioridad ' + g.prio + ' de 3">' + estrellas(g.prio) + '</span>';
    if (dia(g) && g.fecha >= C.HOY) { var d = C.diasHasta(g.fecha); h += '<span class="zkc' + (d <= 7 ? ' cerca' : '') + '">' + (d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d + ' d') + '</span>'; }
    h += '</div><h3>' + esc(g.titulo) + '</h3><p class="zkm' + (esYa(g) ? ' ya' : '') + '">' + esc(f) + '</p></article>';
    return h;
  }
  function pintarHero() {
    var h = $('#z-hero');
    if (!lista.length) {
      h.className = 'zhero vacio';
      h.innerHTML = '<div class="zhv"><span class="zhi">' + ico('heart') + '</span><h1>Tu lista de deseados</h1><p>Aquí guardas los juegos que quieres jugar: con su fecha de salida, tráiler y tus notas. Se queda guardada para siempre.</p>' +
        '<div class="zha"><button type="button" class="zbtn pri" data-add>' + ico('plus') + 'Añadir mi primer juego</button><a class="zbtn" href="calendario.html">' + ico('cal') + 'Ver el calendario semanal</a></div></div>';
      return;
    }
    var prox = lista.filter(function (g) { return dia(g) && g.fecha >= C.HOY; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; })[0];
    if (!prox) {
      h.className = 'zhero resumen';
      h.innerHTML = '<div class="zhv"><h1>' + lista.length + (lista.length === 1 ? ' juego' : ' juegos') + ' en tu lista</h1><p>Ninguno tiene todavía una fecha cercana. Cuando alguno la tenga, aparecerá aquí como lo próximo en jugar.</p></div>';
      return;
    }
    var img = prox.img || prox.mini, d = C.diasHasta(prox.fecha);
    h.className = 'zhero';
    h.innerHTML = (img ? '<div class="zhbg" style="background-image:url(\'' + esc(img) + '\')"></div>' : '') +
      '<div class="zhc">' + (img ? '<img class="zhimg" src="' + esc(img) + '" alt="Portada de ' + esc(prox.titulo) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
      '<div class="zhx"><p class="zhk">Lo próximo de mi lista</p><h1>' + esc(prox.titulo) + '</h1>' +
      '<p class="zhf">' + ico('cal') + esc(C.fechaLarga(prox)) + '</p>' +
      '<p class="zhn"><b>' + (d === 0 ? '¡Hoy!' : d) + '</b>' + (d === 0 ? '' : '<span>' + (d === 1 ? 'día' : 'días') + '</span>') + '</p>' +
      (prox.sinopsis ? '<p class="zhs">' + esc(prox.sinopsis) + '</p>' : '') +
      '<div class="zha"><button type="button" class="zbtn pri" data-ver="' + esc(prox.key) + '">Ver ficha</button><button type="button" class="zbtn" data-trl="' + esc(prox.key) + '">' + ico('play') + 'Tráiler</button></div></div></div>';
  }
  function pintarFiltros() {
    var c = { todos: lista.length, prox: 0, ya: 0, sin: 0 };
    lista.forEach(function (g) { if (esFut(g)) c.prox++; if (esYa(g)) c.ya++; if (sinF(g)) c.sin++; });
    var cats = [['todos', 'Todos'], ['prox', 'Próximos lanzamientos'], ['ya', 'Ya disponibles'], ['sin', 'Sin fecha']];
    $('#z-cat').innerHTML = cats.map(function (x) { return '<button type="button" class="zch' + (Z.cat === x[0] ? ' on' : '') + '" data-c="' + x[0] + '" aria-pressed="' + (Z.cat === x[0]) + '"><span>' + x[1] + '</span><b>' + c[x[0]] + '</b></button>'; }).join('');
    var pl = {}; lista.forEach(function (g) { Object.keys(C.grupos(g)).forEach(function (k) { pl[k] = (pl[k] || 0) + 1; }); });
    var ph = '<button type="button" class="zch' + (Z.plat === '' ? ' on' : '') + '" data-p="" aria-pressed="' + (Z.plat === '') + '"><span>Todas</span></button>';
    C.GRUPOS.forEach(function (g) { if (pl[g[0]]) ph += '<button type="button" class="zch' + (Z.plat === g[0] ? ' on' : '') + '" data-p="' + g[0] + '" aria-pressed="' + (Z.plat === g[0]) + '"><span>' + g[1] + '</span><b>' + pl[g[0]] + '</b></button>'; });
    $('#z-plat').innerHTML = ph;
    var gc = {}; lista.forEach(function (g) { g.generos.forEach(function (x) { gc[x] = (gc[x] || 0) + 1; }); });
    var gens = Object.keys(gc).sort(function (a, b) { return gc[b] - gc[a] || a.localeCompare(b, 'es'); }).slice(0, 12);
    $('#z-gen').innerHTML = gens.length ? ['<button type="button" class="zch' + (Z.gen === '' ? ' on' : '') + '" data-g="" aria-pressed="' + (Z.gen === '') + '"><span>Todos</span></button>'].concat(gens.map(function (x) { return '<button type="button" class="zch' + (Z.gen === x ? ' on' : '') + '" data-g="' + esc(x) + '" aria-pressed="' + (Z.gen === x) + '"><span>' + esc(x) + '</span><b>' + gc[x] + '</b></button>'; })).join('') : '<p class="znada">Aún no hay géneros.</p>';
    $('#z-ord').value = Z.ord;
    $('#z-pn').textContent = T.quitados().length;
  }
  function pintarGrid() {
    var l = filtrada(), t = { todos: 'Todos mis deseados', prox: 'Próximos lanzamientos', ya: 'Ya disponibles', sin: 'Sin fecha' }[Z.cat];
    $('#z-gt').textContent = t;
    $('#z-cnt').textContent = l.length + (l.length === 1 ? ' juego' : ' juegos');
    if (!l.length) {
      $('#z-grid').innerHTML = '<div class="zvacio"><b>' + (lista.length ? 'Ningún juego con estos filtros' : 'Todavía no has añadido ninguno') + '</b><span>' + (lista.length ? 'Quita algún filtro o cambia de categoría.' : 'Pulsa «Añadir juego» o el corazón de cualquier juego del calendario semanal.') + '</span></div>';
      return;
    }
    $('#z-grid').innerHTML = l.map(tarjeta).join('');
  }
  function copiarTexto(txt, ok) {
    var viejo = function () { var a = document.createElement('textarea'); a.value = txt; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(a); ok(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, viejo); else viejo();
  }
  function pintarSync(e) {
    var h = '', b = '';
    var hay = T.hayClave();
    if (e === 'sync') h = ico('cloud') + '<div><b>Guardado también en GitHub</b><small>Es la misma lista en todos tus aparatos</small></div>';
    else if (e === 'subiendo') h = ico('cloud') + '<div><b>Subiendo a GitHub…</b><small>Ya está guardado en este aparato</small></div>';
    else if (e === 'pend') h = ico('cloud') + '<div><b>Guardado aquí</b><small>Pendiente de subir a GitHub</small></div>';
    else if (e === 'permiso') { h = ico('cloud') + '<div><b>Guardado aquí</b><small>La clave de GitHub no puede guardar archivos</small></div>'; b = '<button type="button" class="zbtn sm" data-con>Arreglarlo</button>'; }
    else { h = ico('cloud') + '<div><b>Guardado para siempre en este aparato</b><small>Para guardarlo en la web y verlo en todos los aparatos, conecta GitHub (solo el dueño)</small></div>'; b = '<button type="button" class="zbtn sm" data-con>Conectar GitHub</button>'; }
    if (hay && e !== 'permiso') b += '<button type="button" class="zbtn sm" data-enlace>Copiar enlace para otro aparato</button>';
    $('#z-sync').className = 'zsync ' + (e === 'sync' ? 'ok' : e === 'permiso' ? 'aviso' : '');
    $('#z-sync').innerHTML = h + b;
  }
  function pintar() { cargar(); pintarHero(); pintarFiltros(); pintarGrid(); if (detKey) { if (!buscar(detKey)) cerrar($('#z-det')); } }
  function buscar(k) { return lista.filter(function (g) { return g.key === k; })[0] || null; }

  /* ---------- ficha ---------- */
  function ficha(g) {
    detKey = g.key;
    var m = C.miniTrailer(g.trailer) || g.img || g.mini, hayT = !!g.trailer, c = C.cuenta(g);
    var h = '<button type="button" class="zx" data-close aria-label="Cerrar"><svg class="i"><use href="#i-x"/></svg></button>';
    h += '<div class="zdm' + (m ? '' : ' sin') + '">' + (m ? '<img src="' + esc(m) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '<button type="button" class="zpl2" data-trl="' + esc(g.key) + '" aria-label="' + (hayT ? 'Ver el tráiler' : 'Buscar el tráiler') + '">' + ico('play') + '</button></div>';
    h += '<div class="zdb2"><h2 id="z-dt">' + esc(g.titulo) + '</h2>';
    h += '<p class="zdf">' + ico('cal') + '<span>' + esc(C.fechaLarga(g)) + '</span>' + (c ? '<em>' + esc(c) + '</em>' : '') + '</p>';
    h += '<div class="zpr" role="group" aria-label="Prioridad"><span>Prioridad</span>';
    for (var i = 1; i <= 3; i++) h += '<button type="button" class="' + (i <= (g.prio || 0) ? 'on' : '') + '" data-pr="' + i + '" aria-pressed="' + (i <= (g.prio || 0)) + '" aria-label="' + ['Baja', 'Media', 'Alta'][i - 1] + '">' + ico('star') + '</button>';
    h += '</div>';
    if (g.sinopsis) h += '<p class="zds">' + esc(g.sinopsis) + '</p>';
    if (g.generos.length) h += '<ul class="zt">' + g.generos.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (g.plataformas.length) h += '<ul class="zt pl">' + g.plataformas.map(function (x) { return '<li>' + esc(corto(x)) + '</li>'; }).join('') + '</ul>';
    h += '<label class="znt"><span>Mis apuntes</span><textarea id="z-nota" rows="3" maxlength="1500" placeholder="Por qué lo quiero, dónde comprarlo, con quién jugarlo…">' + esc(g.nota || '') + '</textarea></label>';
    h += '<div class="zdbt"><button type="button" class="zbtn" data-trl="' + esc(g.key) + '">' + ico('play') + (hayT ? 'Tráiler' : 'Buscar tráiler') + '</button>';
    if (g.enlace) h += '<a class="zbtn" href="' + esc(g.enlace) + '" target="_blank" rel="noopener">' + ico('out') + 'Ficha</a>';
    h += '<button type="button" class="zbtn dng" data-quitar="' + esc(g.key) + '">' + ico('trash') + 'Quitar</button></div></div>';
    var d = $('#z-det'); if (fondoZ) { fondoZ.destroy(); fondoZ = null; } d.innerHTML = h; abrir(d);
    if (window.TGV && hayT) { var zm = d.querySelector('.zdm'); if (zm) fondoZ = TGV.fondo(zm, g.trailer, { retraso: 900 }); }
  }
  function guardarNota() {
    var ta = $('#z-nota'); if (!ta || !detKey) return;
    clearTimeout(tNota);
    var k = detKey, v = ta.value;
    T.editar(k, { nota: v });
  }

  /* ---------- añadir ---------- */
  function catalogo() {
    var mapa = {}, out = [];
    C.pool().forEach(function (g) { if (!g.deseado && !mapa[g.key]) { mapa[g.key] = 1; out.push(g); } });
    (window.TG_JUEGOS || []).forEach(function (j) {
      if (!j || !j.titulo) return; var k = C.norm(j.titulo).replace(/ /g, '-');
      if (mapa[k] || T.tiene(j)) return; mapa[k] = 1;
      out.push({ key: k, id: j.id, titulo: j.titulo, img: j.img, sinopsis: j.desc || '', generos: typeof j.generos === 'string' ? j.generos.split(/,\s*/) : (j.generos || []), plataformas: [], fecha: '', precision: 'tbd', enlace: '' });
    });
    return out;
  }
  var sug = [];
  function pintarSug() {
    var q = C.norm($('#z-an').value), box = $('#z-sug');
    if (q.length < 2) { sug = []; box.innerHTML = ''; return; }
    sug = catalogo().filter(function (g) { return C.norm(g.titulo).indexOf(q) >= 0; }).sort(function (a, b) {
      var sa = C.norm(a.titulo).indexOf(q) === 0 ? 0 : 1, sb = C.norm(b.titulo).indexOf(q) === 0 ? 0 : 1;
      return sa - sb || (b.pop || 0) - (a.pop || 0);
    }).slice(0, 7);
    box.innerHTML = sug.map(function (g, i) {
      var im = g.img || g.mini;
      return '<button type="button" class="zsi" role="option" data-s="' + i + '">' + (im ? '<img src="' + esc(im) + '" alt="" width="36" height="54" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '<span class="zsph">' + ico('heart') + '</span>') +
        '<span class="zst"><b>' + esc(g.titulo) + '</b><small>' + esc(g.fecha && g.precision !== 'tbd' ? C.fechaCorta(g) : 'Sin fecha') + (g.plataformas.length ? ' · ' + esc(g.plataformas.slice(0, 3).map(corto).join(' · ')) : '') + '</small></span><span class="zsp">' + ico('plus') + '</span></button>';
    }).join('');
  }
  function añadirYa(g) {
    T.poner(g); cerrar($('#z-add')); toast('«' + g.titulo + '» está en tus deseados', { t: 'Deshacer', f: function () { T.quitar(g); } });
  }
  function abrirAñadir() {
    var d = $('#z-add'); $('#z-an').value = ''; $('#z-af-f').value = ''; $('#z-af-i').value = ''; $('#z-man').open = false; $('#z-ah').textContent = ''; pintarSug();
    abrir(d); setTimeout(function () { $('#z-an').focus(); }, 60);
  }

  /* ---------- conexión con GitHub ---------- */
  function conectar() {
    var d = $('#z-con'); $('#z-tk').value = ''; $('#z-te').textContent = ''; abrir(d);
  }
  function probarClave() {
    var t = $('#z-tk').value.trim(), e = $('#z-te'); e.textContent = '';
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) { e.textContent = 'Eso no parece una clave de GitHub (empieza por github_pat_).'; return; }
    $('#z-tok').disabled = true;
    fetch('https://api.github.com/repos/' + T.repo, { headers: { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + t } }).then(function (r) {
      $('#z-tok').disabled = false;
      if (r.status === 401) { e.textContent = 'GitHub no acepta esa clave. Copia la clave completa.'; return; }
      if (!r.ok) { e.textContent = 'La clave no tiene acceso al repositorio tecnogames. Elige «Only select repositories» → tecnogames.'; return; }
      return r.json().then(function (rp) {
        if (rp.permissions && rp.permissions.push === false) { e.textContent = 'Esa clave solo puede leer. Marca «Contents: Read and write».'; return; }
        try { localStorage.setItem('tg:tok', t); } catch (x) {}
        cerrar($('#z-con')); toast('Conectado. Tu lista se sube a GitHub.', null, 3500);
        T.empujar();
      });
    }).catch(function () { $('#z-tok').disabled = false; e.textContent = 'No he podido comprobar la clave (¿sin conexión?).'; });
  }

  /* ---------- papelera y copias ---------- */
  function pintarPapelera() {
    var q = T.quitados().sort(function (a, b) { return (b.q || 0) - (a.q || 0); });
    $('#z-pl').innerHTML = q.length ? q.map(function (g) {
      return '<div class="zpi"><span class="zpt"><b>' + esc(g.titulo) + '</b><small>' + esc(g.fecha ? C.fechaCorta(g) : 'Sin fecha') + '</small></span><button type="button" class="zbtn sm" data-rest="' + esc(g.k || T.clave(g)) + '">Recuperar</button></div>';
    }).join('') : '<p class="zp">La papelera está vacía.</p>';
  }
  function exportar() {
    var blob = new Blob([T.exportar()], { type: 'application/json' }), u = URL.createObjectURL(blob), a = document.createElement('a');
    var f = new Date(); a.href = u; a.download = 'tecnogames-deseados-' + C.isoDe(f) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    toast('Copia guardada en tus descargas', null, 3000);
  }

  /* ---------- eventos ---------- */
  function iniciar() {
    document.addEventListener('click', function (e) {
      var t = e.target, b;
      if ((b = t.closest('[data-close]'))) { var d = b.closest('dialog'); if (d) cerrar(d); return; }
      if ((b = t.closest('[data-trl]'))) { var g = buscar(b.dataset.trl) || buscar(detKey); if (g) C.abrirTrailer(g); return; }
      if ((b = t.closest('[data-ver]'))) { var g2 = buscar(b.dataset.ver); if (g2) ficha(g2); return; }
      if ((b = t.closest('.zk2'))) { var g3 = buscar(b.dataset.k); if (g3) ficha(g3); return; }
      if ((b = t.closest('[data-quitar]'))) {
        var g4 = buscar(b.dataset.quitar); if (!g4) return;
        T.quitar(g4.key); cerrar($('#z-det')); detKey = null;
        toast('«' + g4.titulo + '» quitado. Sigue guardado en la papelera.', { t: 'Deshacer', f: function () { T.restaurar(g4.key); } });
        return;
      }
      if ((b = t.closest('[data-pr]'))) { var n = +b.dataset.pr, g5 = buscar(detKey); if (!g5) return; T.editar(g5.key, { prio: (g5.prio || 0) === n ? 0 : n }); var gg = buscar(detKey); if (gg) { $$('.zpr button', $('#z-det')).forEach(function (x, i) { var on = i < (gg.prio || 0); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); } return; }
      if ((b = t.closest('[data-c]'))) { Z.cat = b.dataset.c; pintarFiltros(); pintarGrid(); return; }
      if ((b = t.closest('#z-plat [data-p]'))) { Z.plat = b.dataset.p; pintarFiltros(); pintarGrid(); return; }
      if ((b = t.closest('#z-gen [data-g]'))) { Z.gen = b.dataset.g; pintarFiltros(); pintarGrid(); return; }
      if ((b = t.closest('[data-add]'))) { abrirAñadir(); return; }
      if ((b = t.closest('[data-con]'))) { conectar(); return; }
      if ((b = t.closest('[data-enlace]'))) {
        var url = T.enlaceConectar();
        if (url) copiarTexto(url, function () { toast('Enlace copiado. Ábrelo en el otro aparato. Quien lo tenga puede editar tu web: no se lo des a nadie.', null, 7000); });
        return;
      }
      if ((b = t.closest('[data-s]'))) { var s = sug[+b.dataset.s]; if (s) añadirYa(s); return; }
      if ((b = t.closest('[data-rest]'))) { T.restaurar(b.dataset.rest); pintarPapelera(); toast('Recuperado', null, 2000); return; }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('zk2')) { e.preventDefault(); e.target.click(); }
    });
    $$('dialog').forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) cerrar(d); }); });
    $('#z-det').addEventListener('close', function () { guardarNota(); detKey = null; if (fondoZ) { fondoZ.destroy(); fondoZ = null; } });
    $('#z-det').addEventListener('input', function (e) { if (e.target.id === 'z-nota') { clearTimeout(tNota); tNota = setTimeout(guardarNota, 700); } });
    $('#tv').addEventListener('close', function () { if (window.TGV) TGV.cerrar(); $('#tv-b').innerHTML = ''; $('#tv-b').classList.remove('tgv-m'); });
    $('#tv-x').addEventListener('click', function () { cerrar($('#tv')); });
    $('#z-add-b').addEventListener('click', abrirAñadir);
    $('#z-q').addEventListener('input', function () { Z.q = this.value.trim(); pintarGrid(); });
    $('#z-ord').addEventListener('change', function () { Z.ord = this.value; pintarGrid(); });
    $('#z-fb').addEventListener('click', function () { var s = $('#z-side'), on = !s.classList.contains('open'); s.classList.toggle('open', on); this.setAttribute('aria-expanded', on); });
    $('#z-an').addEventListener('input', pintarSug);
    $('#z-af').addEventListener('submit', function (e) {
      e.preventDefault();
      var nombre = $('#z-an').value.replace(/\s+/g, ' ').trim();
      if (!nombre) { $('#z-af').classList.remove('mal'); void $('#z-af').offsetWidth; $('#z-af').classList.add('mal'); $('#z-an').focus(); return; }
      var k = C.norm(nombre).replace(/ /g, '-');
      var ya = lista.filter(function (g) { return g.key === k; })[0];
      if (ya) { cerrar($('#z-add')); toast('«' + ya.titulo + '» ya está en tus deseados', null, 3000); return; }
      var ex = catalogo().filter(function (g) { return g.key === k; })[0] || (sug.length === 1 ? sug[0] : null);
      if (ex && !$('#z-man').open) { añadirYa(ex); return; }
      var f = $('#z-af-f').value, im = $('#z-af-i').value.trim();
      if (im && !/^https?:\/\//i.test(im)) im = '';
      añadirYa({ titulo: nombre, fecha: f, precision: f ? 'dia' : 'tbd', img: im, generos: [], plataformas: [] });
    });
    $('#z-tok').addEventListener('click', probarClave);
    $('#z-tk').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); probarClave(); } });
    $('#z-pap').addEventListener('click', function () { pintarPapelera(); abrir($('#z-pdl')); });
    $('#z-exp').addEventListener('click', exportar);
    $('#z-enl').addEventListener('click', function () {
      if (!T.activos().length && !T.quitados().length) { toast('Todavía no tienes deseados que pasar. Añade alguno primero.', null, 4000); return; }
      T.enlaceLista().then(function (url) {
        copiarTexto(url, function () { toast('Enlace copiado. Ábrelo en el otro aparato (mándatelo por WhatsApp o Telegram) y tu lista aparecerá allí.', null, 8000); });
      });
    });
    $('#z-imp').addEventListener('change', function () {
      var f = this.files && this.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { var n = T.importar(String(r.result)); toast(n < 0 ? 'Ese archivo no es una copia de deseados.' : n === 0 ? 'La copia no traía nada nuevo.' : 'Cargados ' + n + ' juegos de la copia.', null, 3500); };
      r.readAsText(f); this.value = '';
    });
    $('#z-imp-l').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#z-imp').click(); } });
    T.cambio(function () { pintar(); if ($('#z-pdl').open) pintarPapelera(); });
    T.enEstado(pintarSync);
    try { if (sessionStorage.getItem('tg:conectado')) { sessionStorage.removeItem('tg:conectado'); toast('Aparato conectado. Tu lista se guarda en GitHub y sale en todos los aparatos.', null, 5000); } } catch (e) {}
  }
  iniciar(); pintar();
  T.listo.then(function () {
    pintar();
    try {
      var n = sessionStorage.getItem('tg:lista-llegada');
      if (n !== null) { sessionStorage.removeItem('tg:lista-llegada'); toast(+n > 0 ? 'Lista recibida: ' + n + (+n === 1 ? ' juego nuevo' : ' juegos nuevos') + ' en este aparato.' : 'Ya tenías todos esos juegos.', null, 5000); }
    } catch (e) {}
  });
})();
