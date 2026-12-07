/* Tecnogames, lista de deseados (módulo compartido por calendario.html y deseados.html).
   Se guarda para siempre en tres sitios a la vez:
     1) localStorage de este aparato (lectura rápida),
     2) IndexedDB (copia de seguridad en el mismo aparato),
     3) data/deseados.json del repositorio, cuando hay una clave de GitHub con permiso de contenidos
        (así la lista es la misma en el móvil, el ordenador y la Retroid).
   Quitar un juego nunca lo destruye: pasa a la papelera y se puede restaurar. */
(function () {
  'use strict';
  var REPO = 'Maury3a/tecnogames', TOK = 'tg:tok', LS = 'tg:des', RUTA = 'data/deseados.json';
  var S = { v: 1, items: {} };
  var oyentes = [], oyentesEstado = [];
  var estado = 'local', pendiente = false, activo = false, otra = false, timer = 0, listo = false;
  var db = null, dbMal = false;

  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function clave(g) { return norm(g.titulo || g.nombre || '').replace(/ /g, '-'); }
  function tok() { try { return localStorage.getItem(TOK) || ''; } catch (e) { return ''; } }
  function ahora() { return Date.now(); }
  function copia(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- lectura y unión ---------- */
  function leerLS() { try { var o = JSON.parse(localStorage.getItem(LS) || 'null'); return o && o.items ? o : null; } catch (e) { return null; } }
  function unir(a, b) {
    if (!b || !b.items) return false;
    var cambio = false;
    Object.keys(b.items).forEach(function (k) {
      var x = b.items[k], l = a.items[k];
      if (!x || !x.titulo) return;
      if (!l || (x.m || 0) > (l.m || 0)) { a.items[k] = x; cambio = true; }
    });
    return cambio;
  }
  function volcarLS() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }

  /* ---------- IndexedDB (copia en el aparato) ---------- */
  function abrirDB() {
    return new Promise(function (ok) {
      if (!window.indexedDB) { dbMal = true; ok(null); return; }
      var q;
      try { q = indexedDB.open('tecnogames-deseados', 1); } catch (e) { dbMal = true; ok(null); return; }
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onsuccess = function () { db = q.result; ok(db); };
      q.onerror = q.onblocked = function () { dbMal = true; ok(null); };
    });
  }
  function leerDB() {
    return abrirDB().then(function (d) {
      if (!d) return null;
      return new Promise(function (ok) {
        try { var r = d.transaction('kv').objectStore('kv').get('estado'); r.onsuccess = function () { ok(r.result || null); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); }
      });
    });
  }
  function escribirDB() {
    if (!db) return;
    try { db.transaction('kv', 'readwrite').objectStore('kv').put(copia(S), 'estado'); } catch (e) {}
  }
  function pedirPersistencia() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }

  /* ---------- avisos ---------- */
  function avisar() { oyentes.forEach(function (f) { try { f(); } catch (e) {} }); }
  function setEstado(e) { estado = e; oyentesEstado.forEach(function (f) { try { f(e); } catch (x) {} }); }

  /* ---------- guardado ---------- */
  function guardar(quiereSync) {
    volcarLS(); escribirDB(); pedirPersistencia(); avisar();
    if (quiereSync !== false) programar();
  }

  /* ---------- sincronización con GitHub (mejor esfuerzo) ---------- */
  function b64aUtf8(s) { return decodeURIComponent(escape(atob(String(s).replace(/\s/g, '')))); }
  function utf8aB64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function api(ruta, opt) {
    opt = opt || {};
    opt.headers = { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json' };
    return fetch('https://api.github.com/repos/' + REPO + ruta, opt);
  }
  function fallo(r) { return r.status === 401 || r.status === 403 || r.status === 404; }
  function sincronizable() { return !!tok(); }
  function programar(ms) {
    if (!sincronizable()) { setEstado('local'); return; }
    pendiente = true; setEstado('pend');
    clearTimeout(timer); timer = setTimeout(empujar, ms == null ? 4000 : ms);
  }
  function leerRemoto() {
    return api('/contents/' + RUTA).then(function (r) {
      if (r.status === 404) return { sha: null, datos: null };
      if (!r.ok) throw { r: r };
      return r.json().then(function (o) {
        var texto = o.content ? Promise.resolve(b64aUtf8(o.content)) : api('/git/blobs/' + o.sha).then(function (b) { return b.json(); }).then(function (b) { return b64aUtf8(b.content); });
        return texto.then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) {} return { sha: o.sha, datos: d }; });
      });
    });
  }
  function empujar() {
    if (!sincronizable() || !pendiente) return Promise.resolve();
    if (activo) { otra = true; return Promise.resolve(); }
    activo = true; setEstado('subiendo');
    var antes = JSON.stringify(S.items), sha = null, rem = null;
    return leerRemoto().then(function (r) {
      sha = r.sha; rem = r.datos;
      if (rem && unir(S, rem)) { volcarLS(); escribirDB(); avisar(); }
      var igualRemoto = rem && JSON.stringify(rem.items) === JSON.stringify(S.items);
      if (igualRemoto) return null;
      var cuerpo = { v: 1, act: ahora(), items: S.items };
      var b = { message: 'Lista de deseados', content: utf8aB64(JSON.stringify(cuerpo)) };
      if (sha) b.sha = sha;
      return api('/contents/' + RUTA, { method: 'PUT', body: JSON.stringify(b) }).then(function (r2) {
        if (r2.status === 409 || r2.status === 422) throw { reintentar: true };
        if (!r2.ok) throw { r: r2 };
      });
    }).then(function () {
      activo = false;
      if (JSON.stringify(S.items) === antes) pendiente = false;
      setEstado(pendiente ? 'pend' : 'sync');
      try { localStorage.setItem('tg:des:ult', String(ahora())); } catch (e) {}
      if (otra) { otra = false; programar(1500); }
    }, function (e) {
      activo = false;
      if (e && e.reintentar) { programar(2500); return; }
      if (e && e.r && fallo(e.r)) { setEstado('permiso'); return; }
      setEstado('pend'); programar(120000);
    });
  }
  function leerEstatico() {
    return fetch(RUTA + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  /* ---------- API pública ---------- */
  function activos() { return Object.keys(S.items).map(function (k) { return S.items[k]; }).filter(function (x) { return !x.q; }); }
  function quitados() { return Object.keys(S.items).map(function (k) { return S.items[k]; }).filter(function (x) { return x.q; }); }
  function tiene(g) { var it = S.items[clave(g)]; return !!(it && !it.q); }
  function snapshot(g) {
    var o = {
      id: g.id || clave(g), titulo: g.titulo, fecha: g.fecha || '', precision: g.precision || (g.fecha ? 'dia' : 'tbd'),
      fechaTxt: g.fechaTxt || '', plataformas: (g.plataformas || []).slice(0, 12), generos: (g.generos || []).slice(0, 8),
      sinopsis: g.sinopsis || g.desc || '', img: g.img || g.mini || '', trailer: g.trailer || '', enlace: g.enlace || '',
      pop: g.pop || 0, fuente: g.fuente || ''
    };
    return o;
  }
  function poner(g, extra) {
    if (!g || !g.titulo) return null;
    var k = clave(g), ya = S.items[k], t = ahora();
    var it = ya ? ya : snapshot(g);
    if (ya) {
      /* rellena lo que faltaba (portada, sinopsis…) sin pisar lo que el usuario cambió */
      var s = snapshot(g);
      ['img', 'sinopsis', 'trailer', 'enlace', 'fecha', 'precision', 'fechaTxt'].forEach(function (c) { if (!it[c] && s[c]) it[c] = s[c]; });
      if (!(it.plataformas || []).length) it.plataformas = s.plataformas;
      if (!(it.generos || []).length) it.generos = s.generos;
      if (!it.pop) it.pop = s.pop;
    }
    it.k = k; it.t = ya && !ya.q ? (ya.t || t) : t; it.q = 0; it.m = t;
    if (extra) Object.keys(extra).forEach(function (c) { it[c] = extra[c]; });
    S.items[k] = it; guardar();
    return it;
  }
  function quitar(g) {
    var k = typeof g === 'string' ? g : clave(g), it = S.items[k];
    if (!it || it.q) return false;
    it.q = ahora(); it.m = it.q; guardar(); return true;
  }
  function restaurar(k) {
    var it = S.items[k]; if (!it || !it.q) return false;
    it.q = 0; it.m = ahora(); guardar(); return true;
  }
  function editar(k, campos) {
    var it = S.items[k]; if (!it) return false;
    Object.keys(campos).forEach(function (c) { it[c] = campos[c]; });
    it.m = ahora(); guardar(); return true;
  }
  function alternar(g) { if (tiene(g)) { quitar(g); return false; } poner(g); return true; }
  function exportar() { return JSON.stringify({ v: 1, app: 'tecnogames-deseados', act: ahora(), items: S.items }, null, 1); }
  function importar(texto) {
    var o; try { o = JSON.parse(texto); } catch (e) { return -1; }
    if (!o || !o.items) return -1;
    var antes = Object.keys(S.items).length, cambio = unir(S, o);
    if (cambio) guardar();
    return Object.keys(S.items).length - antes;
  }

  /* ---------- conectar un aparato con un enlace ---------- */
  /* deseados.html#conectar=github_pat_… guarda la clave en este aparato y la quita de la barra de direcciones */
  (function () {
    try {
      var m = /[#&]conectar=((?:github_pat_|ghp_)[A-Za-z0-9_]{20,})/.exec(location.hash || '');
      if (!m) return;
      localStorage.setItem(TOK, m[1]);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      try { sessionStorage.setItem('tg:conectado', '1'); } catch (e) {}
    } catch (e) {}
  })();
  function enlaceConectar() {
    var t = tok(); if (!t) return '';
    return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'deseados.html#conectar=' + t;
  }

  /* ---------- pasar la lista a otro aparato con un enlace (sin clave) ---------- */
  /* deseados.html#lista=z.… lleva la lista dentro del propio enlace (comprimida). Al abrirlo se une a la que ya haya. */
  function aB64url(bytes) { var b = ''; for (var i = 0; i < bytes.length; i += 8192) b += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function deB64url(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var b = atob(t), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function flujo(bytes, Clase) {
    var w = new Clase('gzip'), esc = w.writable.getWriter(); esc.write(bytes); esc.close();
    return new Response(w.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function enlaceLista() {
    var min = { v: 1, items: {} };
    Object.keys(S.items).forEach(function (k) {
      var x = S.items[k], o = {};
      ['k', 'id', 'titulo', 'fecha', 'precision', 'fechaTxt', 'plataformas', 'generos', 'img', 'trailer', 'enlace', 'pop', 'fuente', 'prio', 'nota', 't', 'q', 'm'].forEach(function (c) { if (x[c] !== undefined && x[c] !== '' && !(Array.isArray(x[c]) && !x[c].length)) o[c] = x[c]; });
      if (x.sinopsis) o.sinopsis = String(x.sinopsis).slice(0, 220);
      min.items[k] = o;
    });
    var base = location.origin + location.pathname.replace(/[^\/]*$/, '') + 'deseados.html#lista=';
    var bytes = new TextEncoder().encode(JSON.stringify(min));
    if (typeof CompressionStream === 'function') return flujo(bytes, CompressionStream).then(function (z) { return base + 'z.' + aB64url(z); }, function () { return base + 'j.' + aB64url(bytes); });
    return Promise.resolve(base + 'j.' + aB64url(bytes));
  }
  function leerEnlaceLista() {
    var m = /[#&]lista=([zj])\.([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (!m) return Promise.resolve(0);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    var datos;
    try { datos = deB64url(m[2]); } catch (e) { return Promise.resolve(-1); }
    var texto = m[1] === 'j' ? Promise.resolve(new TextDecoder().decode(datos)) :
      (typeof DecompressionStream === 'function' ? flujo(datos, DecompressionStream).then(function (u) { return new TextDecoder().decode(u); }) : Promise.reject());
    return texto.then(function (t) {
      var antes = Object.keys(S.items).length, o = JSON.parse(t);
      if (!o || !o.items) return -1;
      if (unir(S, o)) guardar();
      var n = Object.keys(S.items).length - antes;
      try { sessionStorage.setItem('tg:lista-llegada', String(Math.max(n, 0))); } catch (e) {}
      return n;
    }).catch(function () { return -1; });
  }

  /* ---------- arranque ---------- */
  var cargada = new Promise(function (ok) {
    var l = leerLS(); if (l) unir(S, l);
    ok();
  }).then(function () { return leerDB(); }).then(function (d) {
    var cambio = d && unir(S, d);
    listo = true;
    volcarLS(); escribirDB();
    if (cambio) avisar();
    return leerEnlaceLista();
  }).then(function () {
    return leerEstatico();
  }).then(function (r) {
    if (r && unir(S, r)) { volcarLS(); escribirDB(); avisar(); }
    if (sincronizable()) {
      /* si hay cosas que el repositorio aún no tiene, súbelas */
      var sin = !r || JSON.stringify(r.items) !== JSON.stringify(S.items);
      if (sin && Object.keys(S.items).length) programar(1500); else setEstado('sync');
    } else setEstado('local');
    pedirPersistencia();
  });

  window.addEventListener('storage', function (e) {
    if (e.key !== LS) return;
    var l = leerLS(); if (l && unir(S, l)) avisar();
  });
  window.addEventListener('pagehide', function () { if (pendiente && sincronizable()) { try { empujar(); } catch (e) {} } });

  window.TGD = {
    clave: clave, norm: norm, listo: cargada,
    activos: activos, quitados: quitados, tiene: tiene, poner: poner, quitar: quitar, restaurar: restaurar, editar: editar, alternar: alternar,
    exportar: exportar, importar: importar, empujar: function () { pendiente = true; return empujar(); },
    cambio: function (f) { oyentes.push(f); }, enEstado: function (f) { oyentesEstado.push(f); f(estado); },
    estado: function () { return estado; }, hayClave: sincronizable, repo: REPO, enlaceConectar: enlaceConectar, enlaceLista: enlaceLista,
    guardadoEn: function () { return { ls: true, idb: !!db && !dbMal }; }
  };
})();
