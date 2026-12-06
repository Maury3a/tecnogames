/* Tecnogames, notas de cada juego.
   Una página de notas por juego, con bloques estilo Notion (títulos, listas, tareas, desplegables, llamadas, código, fotos…).
   Nada se borra nunca: las notas solo se archivan, cada cambio deja una versión y las fotos se guardan siempre.
   Dónde se guardan:
     1) En este aparato (IndexedDB), al instante.
     2) En el repositorio (data/notas/<juego>.json y data/notas/img/…) cuando hay una clave de GitHub con permiso de contenidos,
        así las notas se ven en todos los aparatos y sobreviven a borrar el navegador. */
(function () {
  'use strict';
  var REPO = 'Maury3a/tecnogames', TOK = 'tg:tok';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function tok() { try { return localStorage.getItem(TOK) || ''; } catch (e) { return ''; } }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function bid() { return Math.random().toString(36).slice(2, 8); }

  /* ---------- fechas ---------- */
  var fmtDia = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
  var fmtHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
  function fechaLarga(t) { var d = new Date(t); return fmtDia.format(d).replace('.', '') + ', ' + fmtHora.format(d); }
  function hace(t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 45) return 'hace un momento';
    if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
    if (s < 172800) return 'ayer';
    if (s < 86400 * 14) return 'hace ' + Math.floor(s / 86400) + ' días';
    return fmtDia.format(new Date(t)).replace('.', '');
  }

  /* ---------- texto de los bloques: solo etiquetas en línea permitidas ---------- */
  var PERMITIDAS = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, CODE: 1, MARK: 1, A: 1, BR: 1 };
  function desenvolver(n) { var p = n.parentNode; if (!p) return; while (n.firstChild) p.insertBefore(n.firstChild, n); p.removeChild(n); }
  function limpiar(html) {
    var t = document.createElement('template'); t.innerHTML = html || '';
    (function rec(nodo) {
      Array.prototype.slice.call(nodo.childNodes).forEach(function (c) {
        if (c.nodeType === 3) return;
        if (c.nodeType !== 1) { nodo.removeChild(c); return; }
        rec(c);
        var tag = c.tagName;
        if (tag === 'SPAN' || tag === 'FONT') {
          var bg = (c.style && c.style.backgroundColor) || '';
          if (bg && bg !== 'transparent' && !/rgba\(0, ?0, ?0, ?0\)/.test(bg)) { var m = document.createElement('mark'); while (c.firstChild) m.appendChild(c.firstChild); c.parentNode.replaceChild(m, c); }
          else desenvolver(c);
          return;
        }
        if (!PERMITIDAS[tag]) { if (tag === 'DIV' || tag === 'P') c.parentNode.insertBefore(document.createElement('br'), c.nextSibling); desenvolver(c); return; }
        if (tag === 'A') {
          var h = c.getAttribute('href') || '';
          if (!/^(https?:|mailto:)/i.test(h)) { desenvolver(c); return; }
          Array.prototype.slice.call(c.attributes).forEach(function (a) { c.removeAttribute(a.name); });
          c.setAttribute('href', h); c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener');
        } else Array.prototype.slice.call(c.attributes).forEach(function (a) { c.removeAttribute(a.name); });
      });
    })(t.content);
    return t.innerHTML.replace(/(<br>)+$/, '');
  }
  function plano(html) { var d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').replace(/ /g, ' '); }
  function palabras(t) { var m = t.trim().match(/\S+/g); return m ? m.length : 0; }

  /* ---------- tipos de bloque ---------- */
  var TIPOS = [
    { t: 'p', n: 'Texto', d: 'Escribe sin más', k: 'texto parrafo normal', i: 'Aa' },
    { t: 'h1', n: 'Título 1', d: 'Encabezado grande', k: 'titulo h1 encabezado grande', i: 'H1' },
    { t: 'h2', n: 'Título 2', d: 'Encabezado mediano', k: 'titulo h2 encabezado mediano', i: 'H2' },
    { t: 'h3', n: 'Título 3', d: 'Encabezado pequeño', k: 'titulo h3 encabezado pequeño', i: 'H3' },
    { t: 'ul', n: 'Lista con viñetas', d: 'Una lista sencilla', k: 'lista vinetas puntos ul', i: '•' },
    { t: 'ol', n: 'Lista numerada', d: 'Pasos en orden', k: 'lista numerada numeros ol', i: '1.' },
    { t: 'todo', n: 'Tareas', d: 'Casillas para ir marcando', k: 'tareas todo casillas checklist pendientes', i: '☑' },
    { t: 'toggle', n: 'Desplegable', d: 'Esconde lo de dentro', k: 'desplegable toggle plegar', i: '▸' },
    { t: 'quote', n: 'Cita', d: 'Destaca una frase', k: 'cita quote frase', i: '❝' },
    { t: 'callout', n: 'Llamada', d: 'Un aviso que se vea', k: 'llamada callout aviso nota destacado', i: '💡' },
    { t: 'code', n: 'Código', d: 'Texto con letra fija', k: 'codigo code comandos', i: '{}' },
    { t: 'hr', n: 'Separador', d: 'Una línea divisoria', k: 'separador linea hr divisor', i: '—' },
    { t: 'img', n: 'Foto', d: 'Sube una imagen', k: 'foto imagen captura image', i: '🖼' }
  ];
  var DE_TEXTO = { p: 1, h1: 1, h2: 1, h3: 1, ul: 1, ol: 1, todo: 1, toggle: 1, quote: 1, callout: 1, code: 1 };
  var CON_PROFUNDIDAD = { ul: 1, ol: 1, todo: 1, toggle: 1, p: 1 };
  var EMOJIS_LLAMADA = ['💡', '⚠️', '❗', '📌', '🎯', '🔥'];
  var EMOJIS = ['📝', '📜', '🗺️', '🛡️', '⚔️', '🏹', '🐉', '👾', '🎮', '🕹️', '🏆', '💎', '🔑', '📌', '💡', '⭐', '🔥', '❤️', '🧪', '🧭', '📓', '📚', '🎯', '🛠️', '💬', '🎒', '🧙', '🐺', '🌍', '🏰', '🚀', '👑', '💀', '🎵', '📸', '✅', '❓', '❗', '🧩', '🍀'];
  var CARPETAS_BASE = [{ id: 'misiones', n: 'Misiones', e: '📜' }, { id: 'builds', n: 'Builds', e: '🛡️' }, { id: 'jefes', n: 'Jefes', e: '🐉' }, { id: 'ideas', n: 'Ideas', e: '✨' }];

  var PLANTILLAS = {
    mision: { n: 'Misión', e: '📜', c: 'misiones', d: 'Objetivos, pistas y recompensa de una misión.', t: 'Nueva misión', b: [
      ['callout', 'De qué va la misión, quién la da y dónde empieza.', { e: '📌' }], ['h2', 'Objetivos'], ['todo', ''], ['todo', ''], ['todo', ''], ['h2', 'Pistas'], ['ul', ''], ['h2', 'Recompensa'], ['p', '']] },
    build: { n: 'Build', e: '🛡️', c: 'builds', d: 'Equipo, habilidades y cómo se juega un personaje.', t: 'Nueva build', b: [
      ['h2', 'Equipo'], ['ul', 'Arma: '], ['ul', 'Armadura: '], ['ul', 'Accesorios: '], ['h2', 'Habilidades'], ['ul', ''], ['h2', 'Cómo se juega'], ['p', '']] },
    jefe: { n: 'Jefe', e: '🐉', c: 'jefes', d: 'Fases, estrategia y consejos contra un jefe.', t: 'Nuevo jefe', b: [
      ['callout', 'Nivel recomendado: ', { e: '⚠️' }], ['h2', 'Fases'], ['ol', ''], ['h2', 'Estrategia'], ['ul', ''], ['h2', 'Consejos'], ['p', '']] },
    diario: { n: 'Diario', e: '📓', c: 'ideas', d: 'Qué hiciste hoy y qué toca después.', t: 'Diario de partida', b: [
      ['h2', 'Hoy'], ['ul', ''], ['h2', 'Siguiente objetivo'], ['todo', ''], ['h2', 'Notas sueltas'], ['p', '']] }
  };

  /* ---------- almacenamiento en el aparato (IndexedDB; en memoria si el navegador no deja) ---------- */
  var DB = (function () {
    var db = null, abierta = null, mem = { notas: {}, fotos: {}, vers: [], meta: {} }, enMemoria = false;
    function abrir() {
      if (abierta) return abierta;
      abierta = new Promise(function (ok) {
        if (!window.indexedDB) { enMemoria = true; ok(); return; }
        var q;
        try { q = indexedDB.open('tecnogames-notas', 1); } catch (e) { enMemoria = true; ok(); return; }
        q.onupgradeneeded = function () {
          var d = q.result;
          d.createObjectStore('notas', { keyPath: 'id' }).createIndex('j', 'j');
          d.createObjectStore('fotos', { keyPath: 'h' });
          d.createObjectStore('vers', { autoIncrement: true }).createIndex('n', 'n');
          d.createObjectStore('meta', { keyPath: 'k' });
        };
        q.onsuccess = function () { db = q.result; ok(); };
        q.onerror = q.onblocked = function () { enMemoria = true; ok(); };
      });
      return abierta;
    }
    function rq(r) { return new Promise(function (ok, mal) { r.onsuccess = function () { ok(r.result); }; r.onerror = function () { mal(r.error); }; }); }
    function st(n, modo) { return db.transaction(n, modo || 'readonly').objectStore(n); }
    function hecho(t) { return new Promise(function (ok, mal) { t.oncomplete = ok; t.onerror = t.onabort = function () { mal(t.error); }; }); }
    var o = {
      enMemoria: function () { return enMemoria; },
      abrir: abrir,
      notasDe: function (j) {
        return abrir().then(function () {
          if (enMemoria) return Object.keys(mem.notas).map(function (k) { return mem.notas[k]; }).filter(function (n) { return n.j === j; });
          return rq(st('notas').index('j').getAll(j));
        });
      },
      todas: function () {
        return abrir().then(function () { return enMemoria ? Object.keys(mem.notas).map(function (k) { return mem.notas[k]; }) : rq(st('notas').getAll()); });
      },
      guardar: function (n) {
        return abrir().then(function () {
          var c = JSON.parse(JSON.stringify(n));
          if (enMemoria) { mem.notas[c.id] = c; return; }
          var t = db.transaction('notas', 'readwrite'); t.objectStore('notas').put(c); return hecho(t);
        });
      },
      foto: function (h) {
        return abrir().then(function () { return enMemoria ? mem.fotos[h] : rq(st('fotos').get(h)); });
      },
      fotos: function () {
        return abrir().then(function () { return enMemoria ? Object.keys(mem.fotos).map(function (k) { return mem.fotos[k]; }) : rq(st('fotos').getAll()); });
      },
      guardarFoto: function (f) {
        return abrir().then(function () {
          if (enMemoria) { mem.fotos[f.h] = f; return; }
          var t = db.transaction('fotos', 'readwrite'); t.objectStore('fotos').put(f); return hecho(t);
        });
      },
      version: function (v) {
        return abrir().then(function () {
          var c = JSON.parse(JSON.stringify(v));
          if (enMemoria) { mem.vers.push(c); return; }
          var t = db.transaction('vers', 'readwrite'); t.objectStore('vers').add(c); return hecho(t);
        });
      },
      versiones: function (n) {
        return abrir().then(function () {
          var l = enMemoria ? mem.vers.filter(function (v) { return v.n === n; }) : null;
          return l ? l : rq(st('vers').index('n').getAll(n));
        }).then(function (l) { return l.sort(function (a, b) { return b.t - a.t; }); });
      },
      todasVersiones: function () {
        return abrir().then(function () { return enMemoria ? mem.vers.slice() : rq(st('vers').getAll()); });
      },
      meta: function (k) {
        return abrir().then(function () { return enMemoria ? mem.meta[k] : rq(st('meta').get(k)).then(function (r) { return r && r.v; }); });
      },
      ponMeta: function (k, v) {
        return abrir().then(function () {
          if (enMemoria) { mem.meta[k] = v; return; }
          var t = db.transaction('meta', 'readwrite'); t.objectStore('meta').put({ k: k, v: JSON.parse(JSON.stringify(v)) }); return hecho(t);
        });
      }
    };
    return o;
  })();

  /* ---------- imágenes: se reducen y se guardan como JPEG ---------- */
  function cargarImagen(file) {
    return new Promise(function (ok, mal) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(u); mal(new Error('imagen')); };
      im.src = u;
    });
  }
  function aBlob(c, tipo, q) { return new Promise(function (ok) { c.toBlob(ok, tipo, q); }); }
  function leerBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (ok, mal) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = mal; r.readAsArrayBuffer(blob); });
  }
  function hash(buf) {
    if (window.crypto && crypto.subtle) {
      return crypto.subtle.digest('SHA-1', buf).then(function (d) { return Array.prototype.map.call(new Uint8Array(d), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 20); });
    }
    var a = new Uint8Array(buf), h = 5381; for (var i = 0; i < a.length; i += 7) h = ((h << 5) + h + a[i]) | 0;
    return Promise.resolve('x' + (h >>> 0).toString(16) + a.length.toString(16));
  }
  function procesarImagen(file) {
    return cargarImagen(file).then(function (im) {
      var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, 1600 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      return aBlob(c, 'image/jpeg', 0.84).then(function (blob) {
        return leerBuffer(blob).then(hash).then(function (hh) { return { h: hh, b: blob, w: c.width, a: c.height, t: Date.now() }; });
      });
    });
  }
  function aBase64(blob) {
    return new Promise(function (ok, mal) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = mal; r.readAsDataURL(blob); });
  }
  function deBase64(b64, tipo) {
    var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return new Blob([a], { type: tipo || 'image/jpeg' });
  }
  function utf8aB64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function b64aUtf8(s) { return decodeURIComponent(escape(atob(s.replace(/\s/g, '')))); }

  /* ---------- Markdown, para copiar y exportar ---------- */
  function aMd(html) {
    var d = document.createElement('div'); d.innerHTML = limpiar(html);
    (function rec(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType !== 1) return;
        rec(c);
        var t = c.tagName, x = c.textContent, r;
        if (t === 'B' || t === 'STRONG') r = '**' + x + '**';
        else if (t === 'I' || t === 'EM') r = '*' + x + '*';
        else if (t === 'S' || t === 'STRIKE') r = '~~' + x + '~~';
        else if (t === 'CODE') r = '`' + x + '`';
        else if (t === 'MARK') r = '==' + x + '==';
        else if (t === 'A') r = '[' + x + '](' + c.getAttribute('href') + ')';
        else if (t === 'BR') r = '\n';
        else r = x;
        c.parentNode.replaceChild(document.createTextNode(r), c);
      });
    })(d);
    return d.textContent.replace(/ /g, ' ');
  }
  function notaAMd(n) {
    var o = [(n.e || '') + ' ' + (n.t || 'Sin título')], num = {};
    o[0] = '# ' + o[0].trim();
    (n.b || []).forEach(function (b) {
      var x = DE_TEXTO[b.t] ? (b.t === 'code' ? plano(b.x) : aMd(b.x)) : '', sp = new Array((b.d || 0) + 1).join('  ');
      if (b.t !== 'ol') num[b.d || 0] = 0;
      if (b.t === 'h1') o.push('\n## ' + x); else if (b.t === 'h2') o.push('\n### ' + x); else if (b.t === 'h3') o.push('\n#### ' + x);
      else if (b.t === 'ul') o.push(sp + '- ' + x);
      else if (b.t === 'ol') { num[b.d || 0] = (num[b.d || 0] || 0) + 1; o.push(sp + num[b.d || 0] + '. ' + x); }
      else if (b.t === 'todo') o.push(sp + '- [' + (b.c ? 'x' : ' ') + '] ' + x);
      else if (b.t === 'toggle') o.push(sp + '- ▸ ' + x);
      else if (b.t === 'quote') o.push('> ' + x);
      else if (b.t === 'callout') o.push('> ' + (b.e || '💡') + ' ' + x);
      else if (b.t === 'code') o.push('```\n' + x + '\n```');
      else if (b.t === 'hr') o.push('---');
      else if (b.t === 'img') o.push('[foto' + (aMd(b.x) ? ': ' + aMd(b.x) : '') + ']');
      else o.push(x);
    });
    return o.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
  }

  function lineaMd(ln) {
    var m, r = { tipo: 'p', x: ln, d: 0, c: 0 };
    if ((m = /^(\s*)[-*+]\s+\[( |x)\]\s+(.*)$/i.exec(ln))) { r.tipo = 'todo'; r.x = m[3]; r.c = m[2].toLowerCase() === 'x' ? 1 : 0; r.d = Math.min(3, Math.floor(m[1].length / 2)); }
    else if ((m = /^(\s*)[-*+]\s+(.*)$/.exec(ln))) { r.tipo = 'ul'; r.x = m[2]; r.d = Math.min(3, Math.floor(m[1].length / 2)); }
    else if ((m = /^(\s*)\d+[.)]\s+(.*)$/.exec(ln))) { r.tipo = 'ol'; r.x = m[2]; r.d = Math.min(3, Math.floor(m[1].length / 2)); }
    else if ((m = /^#\s+(.*)$/.exec(ln))) { r.tipo = 'h1'; r.x = m[1]; }
    else if ((m = /^##\s+(.*)$/.exec(ln))) { r.tipo = 'h2'; r.x = m[1]; }
    else if ((m = /^#{3,}\s+(.*)$/.exec(ln))) { r.tipo = 'h3'; r.x = m[1]; }
    else if ((m = /^>\s?(.*)$/.exec(ln))) { r.tipo = 'quote'; r.x = m[1]; }
    return r;
  }

  /* ---------- iconos ---------- */
  var ICONOS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' +
    '<symbol id="nti-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>' +
    '<symbol id="nti-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>' +
    '<symbol id="nti-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></symbol>' +
    '<symbol id="nti-star" viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/></symbol>' +
    '<symbol id="nti-archive" viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v9.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/></symbol>' +
    '<symbol id="nti-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></symbol>' +
    '<symbol id="nti-img" viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 18 5-5 3.5 3.5 2.5-2.5 4 4"/></symbol>' +
    '<symbol id="nti-chev" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></symbol>' +
    '<symbol id="nti-right" viewBox="0 0 24 24"><path d="m10 7 5 5-5 5"/></symbol>' +
    '<symbol id="nti-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>' +
    '<symbol id="nti-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"/></symbol>' +
    '<symbol id="nti-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></symbol>' +
    '<symbol id="nti-down" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></symbol>' +
    '<symbol id="nti-up" viewBox="0 0 24 24"><path d="M12 16V5M7 9l5-5 5 5M5 20h14"/></symbol>' +
    '<symbol id="nti-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>' +
    '<symbol id="nti-panel" viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.500"/><path d="M14.500 4.500v15"/></symbol>' +
    '<symbol id="nti-note" viewBox="0 0 24 24"><path d="M6 3.500h9l4 4V19a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19V5A1.500 1.500 0 0 1 6.500 3.500z"/><path d="M14.500 3.500V8H19M8.500 12.500h7M8.500 16h5"/></symbol>' +
    '<symbol id="nti-spark" viewBox="0 0 24 24"><path d="M12 3.500v4M12 16.500v4M3.500 12h4M16.500 12h4M6 6l2.500 2.500M15.500 15.500 18 18M18 6l-2.500 2.500M8.500 15.500 6 18"/></symbol>' +
    '<symbol id="nti-grip" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.100"/><circle cx="15" cy="6" r="1.100"/><circle cx="9" cy="12" r="1.100"/><circle cx="15" cy="12" r="1.100"/><circle cx="9" cy="18" r="1.100"/><circle cx="15" cy="18" r="1.100"/></symbol>' +
    '<symbol id="nti-folder" viewBox="0 0 24 24"><path d="M3.500 7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h8a1.500 1.500 0 0 1 1.500 1.500v8.500a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 18.500z"/></symbol>' +
    '<symbol id="nti-all" viewBox="0 0 24 24"><path d="M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z"/></symbol>' +
    '<symbol id="nti-inf" viewBox="0 0 24 24"><path d="M12 12c-1.600-2.300-3.100-3.500-4.800-3.500a3.500 3.500 0 0 0 0 7c1.700 0 3.200-1.200 4.800-3.500zm0 0c1.600 2.300 3.100 3.500 4.800 3.500a3.500 3.500 0 0 0 0-7c-1.700 0-3.200 1.200-4.800 3.500z"/></symbol>' +
    '</svg>';
  function ic(n, c) { return '<svg class="nt-i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#nti-' + n + '"/></svg>'; }

  /* ---------- caret ---------- */
  function txDe(n) { while (n && n !== document) { if (n.nodeType === 1 && n.classList && n.classList.contains('nt-tx')) return n; n = n.parentNode; } return null; }
  function offsetEn(tx) {
    var s = getSelection(); if (!s.rangeCount) return 0;
    var r = s.getRangeAt(0), pre = document.createRange(); pre.selectNodeContents(tx); pre.setEnd(r.startContainer, r.startOffset);
    return pre.toString().length;
  }
  function colocar(tx, off) {
    if (!tx) return;
    tx.focus();
    var r = document.createRange(); r.selectNodeContents(tx);
    if (off == null || off === 'fin') r.collapse(false);
    else {
      var resto = off, w = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT), nd, puesto = false;
      while ((nd = w.nextNode())) { if (resto <= nd.nodeValue.length) { r.setStart(nd, resto); r.collapse(true); puesto = true; break; } resto -= nd.nodeValue.length; }
      if (!puesto) r.collapse(false);
    }
    var s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function enInicio(tx) { var s = getSelection(); return s.rangeCount && s.isCollapsed && offsetEn(tx) === 0; }
  function enFin(tx) { var s = getSelection(); return s.rangeCount && s.isCollapsed && offsetEn(tx) >= tx.textContent.length; }
  function altoCaret() {
    var s = getSelection(); if (!s.rangeCount) return null;
    var r = s.getRangeAt(0).cloneRange(); r.collapse(true);
    var rs = r.getClientRects(); if (rs.length) return rs[0];
    var n = r.startContainer; return n.nodeType === 1 ? n.getBoundingClientRect() : (n.parentNode && n.parentNode.getBoundingClientRect());
  }

  /* ======================================================================== */
  function iniciar(j, btn, toast) {
    var dlg = null, abierta = false, S = null, dbRev = 0;
    var urls = {}; /* hash -> blob: url */

    function nuevaNotaVacia(tpl) {
      var P = tpl && PLANTILLAS[tpl];
      var n = { id: uid('n_'), j: j.id, t: '', e: P ? P.e : '📝', c: P ? P.c : '', tpl: tpl || '', p: 0, a: 0, cr: Date.now(), m: Date.now(), b: [] };
      if (P) {
        n.t = P.t;
        n.b = P.b.map(function (r) { var b = { id: bid(), t: r[0], x: esc(r[1] || '') }; if (r[2]) for (var k in r[2]) b[k] = r[2][k]; if (b.t === 'toggle') b.o = 1; return b; });
      } else n.b = [{ id: bid(), t: 'p', x: '' }];
      return n;
    }
    function vacia(n) {
      if (n.t && n.t.trim()) return false;
      return n.b.every(function (b) { if (b.t === 'img' || b.t === 'hr') return false; return !plano(b.x).trim(); });
    }
    function nota() { return S && S.notas.filter(function (n) { return n.id === S.sel; })[0] || null; }
    function esTareaConteo() { var h = 0, t = 0; S.notas.forEach(function (n) { n.b.forEach(function (b) { if (b.t === 'todo') { t++; if (b.c) h++; } }); }); return [h, t]; }

    /* ---------- arranque y datos ---------- */
    var nCuenta = 0;
    function pintarCuenta() { var e = $('n-notas'); if (e) e.textContent = nCuenta; }
    DB.notasDe(j.id).then(function (l) {
      var ids = {}; l.forEach(function (n) { ids[n.id] = 1; }); nCuenta = l.length; pintarCuenta();
      return fetch('data/notas/' + encodeURIComponent(j.id) + '.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
        if (r && r.notas) { r.notas.forEach(function (n) { ids[n.id] = 1; }); nCuenta = Object.keys(ids).length; pintarCuenta(); }
      });
    }).catch(function () {});

    function cargar() {
      return Promise.all([DB.notasDe(j.id), DB.meta('carp:' + j.id), DB.meta('ult:' + j.id)]).then(function (r) {
        var carp = r[1] && r[1].length ? r[1] : CARPETAS_BASE.slice();
        S = { notas: r[0].sort(function (a, b) { return b.m - a.m; }), carpetas: carp, sel: null, filtro: 'todas', q: '', actual: null, sucio: false, ultimaVer: {}, hashVer: {}, estado: 'local', verAbierto: false };
        S.notas.forEach(function (n) { n.g = 1; S.hashVer[n.id] = firma(n); });
        S.sel = (r[2] && S.notas.some(function (n) { return n.id === r[2]; })) ? r[2] : (S.notas[0] ? S.notas[0].id : null);
        if (!S.sel) { var nn = nuevaNotaVacia(''); S.notas.unshift(nn); S.sel = nn.id; }
      });
    }
    function firma(n) { return JSON.stringify([n.t, n.e, n.b.map(function (b) { return [b.t, b.x, b.c, b.d, b.i]; })]); }

    /* ---------- guardado ---------- */
    var tGuardar = 0, guardando = Promise.resolve();
    function volcar() {
      var n = nota(); if (!n || !dlg) return;
      var ed = $('nt-ed'); if (!ed) return;
      var tit = $('nt-tit'); n.t = (tit.textContent || '').replace(/\s+/g, ' ').trim();
      n.b.forEach(function (b) {
        var el = ed.querySelector('.nt-bl[data-id="' + b.id + '"] .nt-tx'); if (!el) return;
        b.x = b.t === 'code' ? esc(el.innerText.replace(/\n$/, '')) : limpiar(el.innerHTML);
      });
    }
    function marcar() {
      S.sucio = true; setEstado('guardando');
      clearTimeout(tGuardar); tGuardar = setTimeout(function () { guardarAhora(); }, 700);
      var n = nota(); if (n) { n.m = Date.now(); }
    }
    function guardarAhora() {
      clearTimeout(tGuardar);
      if (!S || !S.sucio) return guardando;
      var n = nota(); if (!n) return guardando;
      volcar();
      S.sucio = false;
      if (vacia(n) && !n.g) { setEstado('local'); return guardando; }
      n.g = 1; n.m = Date.now();
      var copia = JSON.parse(JSON.stringify(n)); delete copia.g;
      var f = firma(n);
      guardando = guardando.then(function () { return DB.guardar(copia); }).then(function () {
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
        var cambio = f !== S.hashVer[n.id], t = Date.now();
        if (cambio && (!S.ultimaVer[n.id] || t - S.ultimaVer[n.id] > 120000)) { S.ultimaVer[n.id] = t; S.hashVer[n.id] = f; return DB.version({ n: n.id, j: j.id, t: t, s: { t: n.t, e: n.e, b: copia.b } }); }
      }).then(function () {
        nCuenta = S.notas.filter(function (x) { return x.g; }).length; pintarCuenta();
        setEstado(DB.enMemoria() ? 'memoria' : 'local'); pintarLista(); pintarStats(); pintarPanel();
        Sync.programar();
      }).catch(function () { setEstado('error'); });
      return guardando;
    }
    function versionAhora(n) {
      var f = firma(n); if (f === S.hashVer[n.id]) return Promise.resolve();
      S.hashVer[n.id] = f; S.ultimaVer[n.id] = Date.now();
      return DB.version({ n: n.id, j: j.id, t: Date.now(), s: { t: n.t, e: n.e, b: JSON.parse(JSON.stringify(n.b)) } });
    }

    /* ---------- estado visible ---------- */
    var TXT_ESTADO = {
      local: ['Guardado en este aparato', 'ok'], guardando: ['Guardando…', 'wait'], memoria: ['No se puede guardar aquí: descarga una copia', 'mal'],
      error: ['No he podido guardar', 'mal'], sync: ['Guardado y sincronizado con GitHub', 'ok'], subiendo: ['Subiendo a GitHub…', 'wait'],
      pend: ['Guardado aquí · pendiente de subir a GitHub', 'ok'], permiso: ['Guardado aquí · GitHub no deja guardar archivos con esta clave', 'aviso']
    };
    function setEstado(e) {
      if (S) S.estado = e;
      var el = $('nt-estado'); if (!el) return;
      var t = TXT_ESTADO[e] || TXT_ESTADO.local;
      el.className = 'nt-estado ' + t[1]; el.querySelector('span').textContent = t[0];
      var cor = el.querySelector('em'); if (cor) cor.textContent = t[0];
      pintarSyncFila();
    }

    /* ---------- sincronización con el repositorio ---------- */
    var Sync = (function () {
      var t = 0, activo = false, otra = false;
      function on() { return ls('tg:notas:sync', true) && !!tok(); }
      function api(ruta, opt) {
        opt = opt || {};
        opt.headers = { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json' };
        return fetch('https://api.github.com/repos/' + REPO + ruta, opt);
      }
      function programar(ms) {
        if (!on()) { return; }
        S.rev = (S.rev || 0) + 1; S.pend = true;
        setEstadoSync('pend');
        clearTimeout(t); t = setTimeout(empujar, ms == null ? 25000 : ms);
      }
      function setEstadoSync(e) { if (S && (S.estado === 'guardando' && e === 'pend')) return; setEstado(e); }
      function unir(r) {
        if (!r) return Promise.resolve(false);
        var cambios = [], carp = S.carpetas.slice();
        (r.carpetas || []).forEach(function (c) { var l = carp.filter(function (x) { return x.id === c.id; })[0]; if (!l) carp.push(c); });
        var mejoro = carp.length !== S.carpetas.length; S.carpetas = carp;
        (r.notas || []).forEach(function (n) {
          var l = S.notas.filter(function (x) { return x.id === n.id; })[0];
          if (!l) { n.g = 1; S.notas.push(n); cambios.push(n); }
          else if (n.m > l.m && l.id !== S.sel) { Object.keys(l).forEach(function (k) { delete l[k]; }); Object.keys(n).forEach(function (k) { l[k] = n[k]; }); l.g = 1; cambios.push(l); }
        });
        S.notas.sort(function (a, b) { return b.m - a.m; });
        if (cambios.length) { nCuenta = Math.max(nCuenta, S.notas.filter(function (x) { return x.g; }).length); pintarCuenta(); }
        return Promise.all(cambios.map(function (n) { var c = JSON.parse(JSON.stringify(n)); delete c.g; return DB.guardar(c); })
          .concat(mejoro ? [DB.ponMeta('carp:' + j.id, S.carpetas)] : [])).then(function () { return cambios.length > 0 || mejoro; });
      }
      function leerEstatico() {
        return fetch('data/notas/' + encodeURIComponent(j.id) + '.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' })
          .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      }
      function pon(ruta, body) { return api('/contents/' + ruta, { method: 'PUT', body: JSON.stringify(body) }); }
      function fallo(r) { return r.status === 401 || r.status === 403 || r.status === 404; }
      function empujar() {
        if (!on() || !S || !S.pend) return Promise.resolve();
        if (activo) { otra = true; return Promise.resolve(); }
        activo = true; setEstado('subiendo'); var rev0 = S.rev;
        var ruta = 'data/notas/' + encodeURIComponent(j.id) + '.json', sha = null, rem = null, subidas = {};
        return api('/contents/' + ruta).then(function (r) {
          if (r.status === 404) return null;
          if (!r.ok) throw { r: r };
          return r.json().then(function (o) {
            sha = o.sha;
            if (o.content) return b64aUtf8(o.content);
            return api('/git/blobs/' + o.sha).then(function (b) { return b.json(); }).then(function (b) { return b64aUtf8(b.content); });
          });
        }).then(function (txt) {
          if (txt) { try { rem = JSON.parse(txt); } catch (e) { rem = null; } }
          return unir(rem);
        }).then(function (cambio) {
          if (cambio) { pintarLista(); if (nota() && !vacia(nota())) pintarNavs(); }
          ((rem && rem.fotos) || []).forEach(function (h) { subidas[h] = 1; });
          var hs = {}; S.notas.forEach(function (n) { n.b.forEach(function (b) { if (b.t === 'img' && b.i && !subidas[b.i]) hs[b.i] = 1; }); });
          var lista = Object.keys(hs), seguir = Promise.resolve();
          lista.forEach(function (h) {
            seguir = seguir.then(function () {
              return DB.foto(h).then(function (f) {
                if (!f || !f.b) return;
                return aBase64(f.b).then(function (c) { return pon('data/notas/img/' + h + '.jpg', { message: 'Foto de notas', content: c }); }).then(function (r) {
                  if (r.ok || r.status === 422) subidas[h] = 1; else if (fallo(r)) throw { r: r };
                });
              });
            });
          });
          return seguir;
        }).then(function () {
          volcar();
          var cuerpo = { v: 1, j: j.id, act: Date.now(), carpetas: S.carpetas, notas: S.notas.filter(function (n) { return n.g; }).map(function (n) { var c = JSON.parse(JSON.stringify(n)); delete c.g; return c; }), fotos: Object.keys(subidas) };
          var igual = rem && JSON.stringify([rem.carpetas, rem.notas]) === JSON.stringify([cuerpo.carpetas, cuerpo.notas]);
          if (igual) return null;
          var b = { message: 'Notas de ' + j.titulo, content: utf8aB64(JSON.stringify(cuerpo)) }; if (sha) b.sha = sha;
          return pon(ruta, b).then(function (r) {
            if (r.status === 409 || r.status === 422) throw { reintentar: true };
            if (!r.ok) throw { r: r };
          });
        }).then(function () { activo = false; if (S.rev === rev0) S.pend = false; setEstado('sync'); lsSet('tg:notas:ult:' + j.id, Date.now()); if (otra) { otra = false; programar(4000); } },
          function (e) {
            activo = false;
            if (e && e.reintentar) { programar(3000); setEstado('pend'); return; }
            if (e && e.r && fallo(e.r)) { setEstado('permiso'); return; }
            setEstado('pend'); programar(120000);
          });
      }
      function abrirYUnir() {
        return leerEstatico().then(unir).then(function (c) { if (c) { pintarLista(); pintarNavs(); } });
      }
      return { on: on, programar: programar, empujar: empujar, abrirYUnir: abrirYUnir, api: api };
    })();

    /* ---------- construcción del diálogo ---------- */
    function construir() {
      dlg = document.createElement('dialog'); dlg.className = 'nt'; dlg.id = 'nt'; dlg.setAttribute('aria-label', 'Notas de ' + j.titulo);
      dlg.innerHTML = ICONOS +
        '<div class="nt-shell">' +
        '<aside class="nt-side" id="nt-side" aria-label="Lista de notas">' +
          '<div class="nt-brand"><span class="nt-logo" id="nt-logo" aria-hidden="true"></span><b class="nt-bt">' + esc(j.titulo) + '</b>' +
            '<button class="nt-ib sm" type="button" id="nt-sb" aria-label="Buscar en las notas">' + ic('search') + '</button></div>' +
          '<button class="nt-new" type="button" id="nt-new">' + '<span class="nt-ni">' + ic('plus') + '</span><span>Nueva nota</span></button>' +
          '<nav class="nt-nav" id="nt-nav" aria-label="Filtros"></nav>' +
          '<div class="nt-sec"><span>Carpetas</span><button type="button" class="nt-ib xs" id="nt-nc" aria-label="Crear carpeta">' + ic('plus') + '</button></div>' +
          '<div class="nt-nav" id="nt-fol"></div>' +
          '<div class="nt-sec"><span id="nt-lt">Notas</span></div>' +
          '<div class="nt-list" id="nt-list" role="list"></div>' +
          '<div class="nt-goal" id="nt-goal"></div>' +
          '<div class="nt-me"><span class="nt-meic">' + ic('inf') + '</span><div><b>Guardadas para siempre</b><small>Nada se borra nunca</small></div></div>' +
        '</aside>' +
        '<header class="nt-top">' +
          '<button class="nt-ib" type="button" id="nt-menu" aria-label="Ver mis notas">' + ic('menu') + '</button>' +
          '<label class="nt-search"><span class="nt-sr">Buscar</span>' + ic('search') + '<input id="nt-q" type="search" placeholder="Buscar en las notas de este juego" autocomplete="off" spellcheck="false"><kbd>/</kbd></label>' +
          '<span class="nt-estado ok" id="nt-estado" role="status" aria-live="polite">' + ic('check') + '<span>Guardado en este aparato</span></span>' +
          '<button class="nt-ib" type="button" id="nt-pb" aria-label="Plantillas, fotos y copias">' + ic('panel') + '</button>' +
          '<button class="nt-ib dark" type="button" id="nt-x" aria-label="Cerrar las notas">' + ic('x') + '</button>' +
        '</header>' +
        '<main class="nt-main" id="nt-main">' +
          '<div class="nt-scroll" id="nt-scroll">' +
            '<div class="nt-crumb"><button type="button" id="nt-cf" class="nt-cf"></button><span class="nt-sep">' + ic('right') + '</span><span id="nt-cd"></span><span class="nt-sp"></span>' +
              '<button class="nt-ib sm" type="button" id="nt-pin" aria-label="Fijar nota" aria-pressed="false">' + ic('star') + '</button>' +
              '<button class="nt-ib sm" type="button" id="nt-arc" aria-label="Archivar nota">' + ic('archive') + '</button></div>' +
            '<div class="nt-head"><button class="nt-emo" type="button" id="nt-emo" aria-label="Cambiar el icono de la nota">📝</button>' +
              '<div class="nt-ht"><h1 class="nt-title" id="nt-tit" contenteditable="true" spellcheck="true" data-ph="Sin título" role="textbox" aria-label="Título de la nota"></h1>' +
              '<div class="nt-chips" id="nt-chips"></div></div></div>' +
            '<div class="nt-tools" id="nt-tools" role="toolbar" aria-label="Formato"></div>' +
            '<div class="nt-ed" id="nt-ed" aria-label="Contenido de la nota"></div>' +
            '<div class="nt-hist"><button type="button" class="nt-hb" id="nt-hb" aria-expanded="false"><span id="nt-hl">Historial de versiones</span>' + ic('chev') + '</button><div class="nt-hl" id="nt-hlist" hidden></div></div>' +
          '</div>' +
        '</main>' +
        '<aside class="nt-panel" id="nt-panel" aria-label="Plantillas, fotos y copias">' +
          '<section class="nt-card"><h2>' + ic('spark', 'y') + 'Empezar con</h2><div class="nt-tiles" id="nt-tiles"></div>' +
            '<div class="nt-prev" id="nt-prev"></div>' +
            '<div class="nt-btns"><button type="button" class="nt-bk dark" id="nt-copy">' + ic('copy') + 'Copiar</button><button type="button" class="nt-bk" id="nt-exp">' + ic('down') + 'Exportar</button></div></section>' +
          '<section class="nt-card"><h2>Fotos recientes<span class="nt-cn" id="nt-fn"></span></h2><div class="nt-fotos" id="nt-fotos"></div></section>' +
          '<section class="nt-card"><h2>Guardado para siempre</h2><div class="nt-rows" id="nt-rows"></div></section>' +
        '</aside>' +
        '<div class="nt-scrim" id="nt-scrim"></div>' +
        '</div>' +
        '<div class="nt-pop" id="nt-pop" hidden></div>' +
        '<div class="nt-lb" id="nt-lb" hidden><button class="nt-ib dark" type="button" id="nt-lbx" aria-label="Cerrar la foto">' + ic('x') + '</button><button class="nt-lbn p" type="button" id="nt-lbp" aria-label="Foto anterior">' + ic('right') + '</button><img alt="" id="nt-lbi"><button class="nt-lbn" type="button" id="nt-lbs" aria-label="Foto siguiente">' + ic('right') + '</button></div>' +
        '<input type="file" id="nt-file" accept="image/*" multiple hidden><input type="file" id="nt-imp" accept="application/json,.json" hidden>';
      ['nt-side', 'nt-panel'].forEach(function (id) {
        var cont = dlg.querySelector('#' + id); if (!cont) return;
        var cb = document.createElement('button'); cb.type = 'button'; cb.className = 'nt-dx'; cb.textContent = 'Cerrar'; cont.appendChild(cb);
      });
      document.body.appendChild(dlg);
      var logo = $('nt-logo'); var src = j.mini || j.img; if (src) { logo.style.backgroundImage = 'url("' + src + '")'; } else logo.textContent = j.titulo.charAt(0);
      enlazar();
    }

    /* ---------- pintar: barra lateral ---------- */
    function visiblesBase() {
      var q = S.q.trim().toLowerCase(), l = S.notas.filter(function (n) { return n.g || n.id === S.sel; });
      if (q) {
        var ps = q.split(/\s+/);
        return l.filter(function (n) { var t = ((n.t || '') + ' ' + n.b.map(function (b) { return plano(b.x); }).join(' ')).toLowerCase(); return ps.every(function (p) { return t.indexOf(p) >= 0; }); });
      }
      var f = S.filtro;
      if (f === 'archivadas') return l.filter(function (n) { return n.a; });
      l = l.filter(function (n) { return !n.a; });
      if (f === 'fijadas') return l.filter(function (n) { return n.p; });
      if (f.indexOf('c:') === 0) return l.filter(function (n) { return n.c === f.slice(2); });
      if (f === 'recientes') return l.slice().sort(function (a, b) { return b.m - a.m; }).slice(0, 10);
      return l.slice().sort(function (a, b) { return (b.p - a.p) || (b.m - a.m); });
    }
    function cuenta(fn) { return S.notas.filter(function (n) { return (n.g || n.id === S.sel) && fn(n); }).length; }
    function pintarNavs() {
      var f = S.filtro, it = function (k, i, n, c) { return '<button type="button" class="nt-it' + (f === k && !S.q ? ' on' : '') + '" data-f="' + k + '">' + (i.length > 3 && i.indexOf('<') !== 0 ? i : '<span class="nt-ii">' + i + '</span>') + '<span class="nt-in2">' + n + '</span><em>' + c + '</em></button>'; };
      $('nt-nav').innerHTML =
        it('todas', ic('note'), 'Todas', cuenta(function (n) { return !n.a; })) +
        it('recientes', ic('clock'), 'Recientes', Math.min(10, cuenta(function (n) { return !n.a; }))) +
        it('fijadas', ic('star'), 'Fijadas', cuenta(function (n) { return !n.a && n.p; })) +
        it('archivadas', ic('archive'), 'Archivadas', cuenta(function (n) { return n.a; }));
      $('nt-fol').innerHTML = S.carpetas.map(function (c) {
        return '<button type="button" class="nt-it fol' + (f === 'c:' + c.id && !S.q ? ' on' : '') + '" data-f="c:' + esc(c.id) + '"><span class="nt-ii emo">' + esc(c.e) + '</span><span class="nt-in2">' + esc(c.n) + '</span><em>' + cuenta(function (n) { return !n.a && n.c === c.id; }) + '</em></button>';
      }).join('');
      pintarLista();
    }
    function carpetaDe(n) { return S.carpetas.filter(function (c) { return c.id === n.c; })[0]; }
    function resumen(n) {
      for (var i = 0; i < n.b.length; i++) { var t = plano(n.b[i].x).trim(); if (t) return t.slice(0, 90); if (n.b[i].t === 'img') return '📷 Foto'; }
      return 'Nota vacía';
    }
    function pintarLista() {
      var l = visiblesBase(), q = S.q.trim();
      $('nt-lt').textContent = q ? 'Resultados' : (S.filtro === 'archivadas' ? 'Archivadas' : S.filtro === 'recientes' ? 'Recientes' : S.filtro === 'fijadas' ? 'Fijadas' : 'Notas');
      $('nt-list').innerHTML = l.length ? l.map(function (n) {
        var c = carpetaDe(n);
        return '<button type="button" role="listitem" class="nt-n' + (n.id === S.sel ? ' on' : '') + '" data-n="' + n.id + '"><span class="nt-ne">' + esc(n.e || '📝') + '</span><span class="nt-nt"><b>' + esc(n.t || 'Sin título') + '</b><small>' + esc(resumen(n)) + '</small></span><span class="nt-nm">' + (n.p ? ic('star', 'p') : '') + '<i>' + esc(hace(n.m).replace('hace ', '')) + '</i></span></button>';
      }).join('') : '<p class="nt-nada">' + (q ? 'No hay notas con eso.' : S.filtro === 'archivadas' ? 'No hay notas archivadas.' : S.filtro === 'fijadas' ? 'Fija una nota con la estrella y saldrá aquí.' : 'Todavía no hay notas aquí.') + '</p>';
      var a = $('nt-list').querySelector('.on');
      if (a) { var l2 = $('nt-list'), r = a.getBoundingClientRect(), r2 = l2.getBoundingClientRect(); if (r.top < r2.top || r.bottom > r2.bottom) l2.scrollTop += r.top - r2.top - 40; }
    }
    function pintarStats() {
      var c = esTareaConteo(), h = c[0], t = c[1], p = t ? h / t : 0, R = 17, L = 2 * Math.PI * R;
      $('nt-goal').innerHTML = '<svg viewBox="0 0 44 44" class="nt-ring" aria-hidden="true"><circle cx="22" cy="22" r="' + R + '" fill="none" stroke="#e7e7ea" stroke-width="5"/><circle cx="22" cy="22" r="' + R + '" fill="none" stroke="#ffb400" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (L * p).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(-90 22 22)"/></svg>' +
        '<div><small>Tareas de este juego</small><b>' + (t ? h + ' / ' + t + ' hechas' : 'Aún sin tareas') + '</b></div>';
    }

    /* ---------- pintar: nota y editor ---------- */
    function pintarCabecera() {
      var n = nota(); if (!n) return;
      var c = carpetaDe(n);
      $('nt-cf').innerHTML = c ? '<span>' + esc(c.e) + '</span> ' + esc(c.n) : '<span>📂</span> Sin carpeta';
      $('nt-cd').textContent = 'Creada ' + fechaLarga(n.cr);
      $('nt-emo').textContent = n.e || '📝';
      var tit = $('nt-tit'); if (tit.textContent !== (n.t || '')) tit.textContent = n.t || '';
      $('nt-pin').setAttribute('aria-pressed', n.p ? 'true' : 'false'); $('nt-pin').classList.toggle('on', !!n.p);
      $('nt-arc').setAttribute('aria-label', n.a ? 'Sacar de archivadas' : 'Archivar nota'); $('nt-arc').classList.toggle('on', !!n.a);
      $('nt-main').classList.toggle('arch', !!n.a);
      pintarChips(); pintarPrev();
    }
    function textoNota(n) { return n.b.map(function (b) { return plano(b.x); }).join(' '); }
    function pintarChips() {
      var n = nota(); if (!n) return;
      var ed = $('nt-ed'), pal = 0, fotos = 0;
      n.b.forEach(function (b) { if (b.t === 'img') fotos++; });
      var q = ed ? Array.prototype.map.call(ed.querySelectorAll('.nt-tx'), function (e) { return e.textContent; }).join(' ') : textoNota(n);
      pal = palabras(q);
      $('nt-chips').innerHTML = '<span>' + pal + (pal === 1 ? ' palabra' : ' palabras') + '</span>' + (fotos ? '<span class="y">' + fotos + (fotos === 1 ? ' foto' : ' fotos') + '</span>' : '') +
        '<span>Editada ' + hace(n.m) + '</span>' + (n.a ? '<span class="y">Archivada</span>' : '');
    }
    function pintarPrev() {
      var n = nota(), t = n && n.tpl && PLANTILLAS[n.tpl];
      $('nt-prev').innerHTML = t ? '<span>Plantilla «' + esc(t.n) + '»</span>' + esc(t.d) : '<span>Nota en blanco</span>Elige una plantilla para empezar con la estructura ya montada, o escribe «/» en la nota para ver todos los bloques.';
      $('nt-tiles').innerHTML = Object.keys(PLANTILLAS).map(function (k) {
        var p = PLANTILLAS[k]; return '<button type="button" class="nt-tile' + (n && n.tpl === k ? ' on' : '') + '" data-tpl="' + k + '"><span class="nt-te">' + p.e + '</span><b>' + p.n + '</b></button>';
      }).join('');
    }
    function resolverImgs(raiz) {
      Array.prototype.forEach.call((raiz || document).querySelectorAll('img[data-h]'), function (im) {
        var h = im.dataset.h;
        if (urls[h]) { im.src = urls[h]; return; }
        DB.foto(h).then(function (f) {
          if (f && f.b) { urls[h] = URL.createObjectURL(f.b); im.src = urls[h]; }
          else im.src = 'data/notas/img/' + h + '.jpg';
        }).catch(function () { im.src = 'data/notas/img/' + h + '.jpg'; });
      });
    }
    function urlFoto(h) { return urls[h] || ('data/notas/img/' + h + '.jpg'); }

    function elBloque(b) {
      var el = document.createElement('div'); el.className = 'nt-bl'; el.dataset.id = b.id;
      el.innerHTML = '<div class="nt-gut"><button type="button" class="nt-g add" tabindex="-1" aria-label="Añadir un bloque debajo">' + ic('plus') + '</button><button type="button" class="nt-g grip" tabindex="-1" aria-label="Opciones del bloque">' + ic('grip') + '</button></div><div class="nt-in"></div>';
      rellenar(el, b);
      return el;
    }
    function rellenar(el, b) {
      el.dataset.t = b.t; el.dataset.d = b.d || 0; el.style.setProperty('--d', b.d || 0);
      el.classList.toggle('done', b.t === 'todo' && !!b.c);
      var inn = el.querySelector('.nt-in');
      var antes = el.querySelector('.nt-tx'), html = antes ? antes.innerHTML : null;
      if (b.t === 'hr') { inn.innerHTML = '<hr>'; return; }
      if (b.t === 'img') {
        inn.innerHTML = '<figure class="nt-fig"><img alt="" data-h="' + esc(b.i) + '"><figcaption class="nt-tx" contenteditable="true" data-ph="Añade un pie de foto" spellcheck="true"></figcaption></figure>';
        inn.querySelector('.nt-tx').innerHTML = html == null ? (b.x || '') : html; resolverImgs(inn); return;
      }
      var mk = '';
      if (b.t === 'ul') mk = '<span class="nt-mk">' + (['•', '◦', '▪'][(b.d || 0) % 3]) + '</span>';
      else if (b.t === 'ol') mk = '<span class="nt-mk" data-ol></span>';
      else if (b.t === 'todo') mk = '<button type="button" class="nt-mk chk" role="checkbox" aria-checked="' + (b.c ? 'true' : 'false') + '" tabindex="-1" aria-label="Hecha">' + ic('check') + '</button>';
      else if (b.t === 'toggle') mk = '<button type="button" class="nt-mk tg' + (b.o === 0 ? '' : ' open') + '" aria-expanded="' + (b.o === 0 ? 'false' : 'true') + '" tabindex="-1" aria-label="Desplegar">' + ic('right') + '</button>';
      else if (b.t === 'callout') mk = '<button type="button" class="nt-mk em" tabindex="-1" aria-label="Cambiar el icono">' + esc(b.e || '💡') + '</button>';
      var ph = { p: 'Escribe «/» para ver los bloques', h1: 'Título 1', h2: 'Título 2', h3: 'Título 3', ul: 'Elemento de la lista', ol: 'Elemento de la lista', todo: 'Tarea', toggle: 'Desplegable', quote: 'Cita', callout: 'Escribe algo importante', code: 'Código' }[b.t] || '';
      var ce = 'true'; if (b.t === 'code') ce = 'plaintext-only';
      inn.innerHTML = mk + '<div class="nt-tx" data-ph="' + ph + '" spellcheck="' + (b.t === 'code' ? 'false' : 'true') + '"></div>';
      var tx = inn.querySelector('.nt-tx'); tx.setAttribute('contenteditable', ce);
      if (b.t === 'code' && tx.contentEditable !== 'plaintext-only') tx.contentEditable = 'true';
      if (html != null) tx.innerHTML = html; else if (b.t === 'code') tx.textContent = plano(b.x || ''); else tx.innerHTML = b.x || '';
    }
    function pintarEditor() {
      var n = nota(), ed = $('nt-ed'); ed.innerHTML = '';
      if (!n) return;
      n.b.forEach(function (b) { ed.appendChild(elBloque(b)); });
      renumerar(); plegar();
    }
    function renumerar() {
      var n = nota(); if (!n) return; var cont = {};
      n.b.forEach(function (b) {
        var el = $('nt-ed').querySelector('.nt-bl[data-id="' + b.id + '"]'); if (!el) return;
        var d = b.d || 0;
        if (b.t === 'ol') { cont[d] = (cont[d] || 0) + 1; var m = el.querySelector('[data-ol]'); if (m) m.textContent = cont[d] + '.'; }
        else { for (var k in cont) if (+k >= d) delete cont[k]; }
      });
    }
    function plegar() {
      var n = nota(); if (!n) return; var ocultoDesde = null;
      n.b.forEach(function (b) {
        var el = $('nt-ed').querySelector('.nt-bl[data-id="' + b.id + '"]'); if (!el) return;
        var d = b.d || 0;
        if (ocultoDesde != null && d > ocultoDesde) { el.classList.add('hid'); return; }
        ocultoDesde = null; el.classList.remove('hid');
        if (b.t === 'toggle' && b.o === 0) ocultoDesde = d;
      });
    }

    /* ---------- operaciones con bloques ---------- */
    function idx(id) { var n = nota(); for (var i = 0; i < n.b.length; i++) if (n.b[i].id === id) return i; return -1; }
    function bloqueDe(id) { var n = nota(); return n && n.b[idx(id)]; }
    function elDe(id) { return $('nt-ed').querySelector('.nt-bl[data-id="' + id + '"]'); }
    function txBloque(id) { var e = elDe(id); return e && e.querySelector('.nt-tx'); }
    function idDeEl(tx) { var e = tx && tx.closest('.nt-bl'); return e && e.dataset.id; }
    function insertarDespues(id, b, foco) {
      var n = nota(), i = idx(id); volcar();
      n.b.splice(i + 1, 0, b);
      var ref = elDe(id), el = elBloque(b);
      ref.parentNode.insertBefore(el, ref.nextSibling);
      renumerar(); plegar(); marcar();
      if (foco !== false) { var t = el.querySelector('.nt-tx'); if (t) colocar(t, 0); }
      return el;
    }
    function cambiarTipo(id, t, extra) {
      var b = bloqueDe(id); if (!b) return;
      volcar();
      var tx = txBloque(id), eraCode = b.t === 'code';
      if (t === 'hr') { b.t = 'hr'; b.x = ''; rellenar(elDe(id), b); var nuevo = { id: bid(), t: 'p', x: '' }; insertarDespues(id, nuevo); return; }
      if (t === 'img') { abrirSelector(id); return; }
      var plan = plano(b.x);
      b.t = t; if (extra) for (var k in extra) b[k] = extra[k];
      if (t === 'callout' && !b.e) b.e = '💡';
      if (t === 'toggle' && b.o == null) b.o = 1;
      if (!CON_PROFUNDIDAD[t]) b.d = 0;
      if (t === 'code') b.x = esc(plan); else if (eraCode) b.x = esc(plan);
      var el = elDe(id), off = tx ? offsetEn(tx) : 0;
      var viejo = el.querySelector('.nt-tx'); if (viejo) { if (t === 'code') viejo.textContent = plan; else if (eraCode) viejo.innerHTML = esc(plan); }
      rellenar(el, b); renumerar(); plegar(); marcar();
      var nt = txBloque(id); if (nt) colocar(nt, Math.min(off, nt.textContent.length));
      S.actual = id; refrescarTools();
    }
    function fusionarConAnterior(id) {
      var n = nota(), i = idx(id); if (i <= 0) return;
      var prev = n.b[i - 1], cur = n.b[i]; volcar();
      if (prev.t === 'hr') { n.b.splice(i - 1, 1); var e0 = elDe(prev.id); e0.parentNode.removeChild(e0); renumerar(); marcar(); colocar(txBloque(id), 0); return; }
      if (!DE_TEXTO[prev.t]) { colocar(txBloque(prev.id), 'fin'); return; }
      var ptx = txBloque(prev.id), ctx = txBloque(id), off = ptx.textContent.length;
      if (prev.t === 'code') ptx.textContent = ptx.textContent + ctx.textContent; else ptx.innerHTML = ptx.innerHTML + ctx.innerHTML;
      n.b.splice(i, 1); var e = elDe(id); e.parentNode.removeChild(e);
      renumerar(); plegar(); marcar(); colocar(ptx, off);
    }
    function moverBloque(id, dir) {
      var n = nota(), i = idx(id), k = i + dir; if (k < 0 || k >= n.b.length) return;
      volcar();
      var b = n.b.splice(i, 1)[0]; n.b.splice(k, 0, b);
      var el = elDe(id), ed = $('nt-ed');
      if (dir < 0) ed.insertBefore(el, el.previousElementSibling); else ed.insertBefore(el.nextElementSibling, el);
      renumerar(); plegar(); marcar();
    }
    function duplicar(id) {
      var b = bloqueDe(id); volcar();
      var c = JSON.parse(JSON.stringify(b)); c.id = bid();
      var i = idx(id), n = nota(); n.b.splice(i + 1, 0, c);
      var ref = elDe(id), el = elBloque(c); ref.parentNode.insertBefore(el, ref.nextSibling);
      renumerar(); plegar(); marcar();
    }
    function quitar(id) {
      var n = nota(), i = idx(id); volcar();
      n.b.splice(i, 1); var e = elDe(id); e.parentNode.removeChild(e);
      if (!n.b.length) { var nb = { id: bid(), t: 'p', x: '' }; n.b.push(nb); $('nt-ed').appendChild(elBloque(nb)); }
      renumerar(); plegar(); marcar();
      var f = n.b[Math.min(i, n.b.length - 1)]; var t = txBloque(f.id); if (t) colocar(t, 'fin');
    }
    function sangrar(id, dir) {
      var b = bloqueDe(id); if (!b || !CON_PROFUNDIDAD[b.t]) return;
      var d = Math.max(0, Math.min(3, (b.d || 0) + dir)); if (d === (b.d || 0)) return;
      var tx = txBloque(id), off = tx ? offsetEn(tx) : 0;
      b.d = d; var el = elDe(id); el.dataset.d = d; el.style.setProperty('--d', d);
      if (b.t === 'ul') el.querySelector('.nt-mk').textContent = ['•', '◦', '▪'][d % 3];
      renumerar(); plegar(); marcar(); if (tx) colocar(tx, off);
    }
    function dividirEn(tx) {
      var s = getSelection(), r = s.getRangeAt(0);
      if (!r.collapsed) r.deleteContents();
      var despues = document.createRange(); despues.selectNodeContents(tx); despues.setStart(r.endContainer, r.endOffset);
      var frag = despues.extractContents(), d = document.createElement('div'); d.appendChild(frag);
      return limpiar(d.innerHTML);
    }
    function alEnter(tx, ev) {
      var id = idDeEl(tx), b = bloqueDe(id); if (!b) return;
      if (b.t === 'code') { if (ev.shiftKey) return crearTrasCodigo(id); ev.preventDefault(); document.execCommand('insertText', false, '\n'); return; }
      ev.preventDefault();
      var txt = tx.textContent.replace(/ /g, ' ');
      if (b.t === 'p' && txt.trim() === '---') { tx.textContent = ''; return cambiarTipo(id, 'hr'); }
      if (b.t === 'p' && /^```\s*$/.test(txt)) { tx.textContent = ''; return cambiarTipo(id, 'code'); }
      var lista = b.t === 'ul' || b.t === 'ol' || b.t === 'todo' || b.t === 'toggle' || b.t === 'quote' || b.t === 'callout';
      if (lista && !txt.trim()) { if ((b.d || 0) > 0) return sangrar(id, -1); return cambiarTipo(id, 'p'); }
      var resto = dividirEn(tx);
      var seguimos = (b.t === 'ul' || b.t === 'ol' || b.t === 'todo') ? b.t : (b.t === 'toggle' ? 'p' : (b.t === 'h1' || b.t === 'h2' || b.t === 'h3' || b.t === 'quote' || b.t === 'callout' ? 'p' : 'p'));
      var nb = { id: bid(), t: seguimos, x: resto, d: b.d || 0 };
      if (b.t === 'toggle') { nb.d = (b.o === 0 ? (b.d || 0) : (b.d || 0) + 1); if (b.o === 0) { /* desplegable cerrado: el nuevo va fuera */ } }
      if (b.t === 'callout' || b.t === 'quote') nb.d = 0;
      if (!CON_PROFUNDIDAD[nb.t]) nb.d = 0;
      insertarDespues(id, nb);
    }
    function crearTrasCodigo(id) { var nb = { id: bid(), t: 'p', x: '' }; insertarDespues(id, nb); }

    var ATAJOS = [
      [/^#\s$/, 'h1'], [/^##\s$/, 'h2'], [/^###\s$/, 'h3'], [/^[-*+]\s$/, 'ul'], [/^1[.)]\s$/, 'ol'], [/^\[\s?\]\s$/, 'todo'], [/^>\s$/, 'quote'], [/^```\s$/, 'code'], [/^>>\s$/, 'toggle']
    ];
    function alEscribir(tx) {
      var id = idDeEl(tx), b = bloqueDe(id); if (!b) return;
      if (tx.innerHTML === '<br>') tx.innerHTML = '';
      if (b.t === 'p') {
        var t = tx.textContent.replace(/ /g, ' ');
        for (var i = 0; i < ATAJOS.length; i++) if (ATAJOS[i][0].test(t)) { tx.textContent = ''; cambiarTipo(id, ATAJOS[i][1]); return; }
      }
      comprobarSlash(tx);
      marcar(); pintarChipsLento();
    }
    var tChips = 0;
    function pintarChipsLento() { clearTimeout(tChips); tChips = setTimeout(pintarChips, 500); }

    /* ---------- menú «/» ---------- */
    var slash = null;
    function comprobarSlash(tx) {
      var b = bloqueDe(idDeEl(tx)); if (!b || b.t === 'code') { cerrarPop(); return; }
      var s = getSelection(); if (!s.rangeCount || !s.isCollapsed) { if (slash) cerrarPop(); return; }
      var off = offsetEn(tx), t = tx.textContent.replace(/ /g, ' ').slice(0, off);
      var m = /(^|\s)\/([^\s/]{0,18})$/.exec(t);
      if (!m) { if (slash) cerrarPop(); return; }
      slash = { id: idDeEl(tx), q: m[2], ini: off - m[2].length - 1, sel: 0 };
      pintarSlash();
    }
    function filtrarTipos(q) {
      q = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      return TIPOS.filter(function (t) { return !q || (t.n + ' ' + t.k).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').indexOf(q) >= 0; });
    }
    function pintarSlash() {
      var l = filtrarTipos(slash.q);
      if (!l.length) { cerrarPop(); return; }
      slash.sel = Math.min(slash.sel, l.length - 1); slash.lista = l;
      var tx = txBloque(slash.id), r = altoCaret() || tx.getBoundingClientRect();
      var p = $('nt-pop'); p.className = 'nt-pop slash';
      p.innerHTML = '<div class="nt-ph">Bloques básicos</div>' + l.map(function (t, i) {
        return '<button type="button" class="nt-po' + (i === slash.sel ? ' on' : '') + '" data-tipo="' + t.t + '"><span class="nt-ic">' + t.i + '</span><span><b>' + t.n + '</b><small>' + t.d + '</small></span></button>';
      }).join('');
      p.hidden = false; situar(p, r);
      var a = p.querySelector('.on'); if (a) { var pr = p.getBoundingClientRect(), ar = a.getBoundingClientRect(); if (ar.bottom > pr.bottom) p.scrollTop += ar.bottom - pr.bottom; if (ar.top < pr.top) p.scrollTop -= pr.top - ar.top; }
    }
    function elegirSlash(t) {
      var id = slash.id, tx = txBloque(id), ini = slash.ini, fin = offsetEn(tx);
      /* borrar «/consulta» */
      var rango = document.createRange(), recorrido = 0, w = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT), nd, a = null, z = null;
      while ((nd = w.nextNode())) {
        var L = nd.nodeValue.length;
        if (!a && ini <= recorrido + L) { a = [nd, ini - recorrido]; }
        if (a && fin <= recorrido + L) { z = [nd, fin - recorrido]; break; }
        recorrido += L;
      }
      if (a && z) { rango.setStart(a[0], a[1]); rango.setEnd(z[0], z[1]); rango.deleteContents(); }
      cerrarPop();
      cambiarTipo(id, t);
    }

    /* ---------- ventanitas flotantes ---------- */
    function situar(p, r) {
      var W = window.innerWidth, H = window.innerHeight; p.style.left = '0px'; p.style.top = '0px';
      var pw = p.offsetWidth, ph = p.offsetHeight;
      var x = Math.min(Math.max(8, r.left), W - pw - 8), y = r.bottom + 6;
      if (y + ph > H - 8) y = Math.max(8, r.top - ph - 6);
      p.style.left = x + 'px'; p.style.top = y + 'px';
    }
    function cerrarPop() { var p = $('nt-pop'); if (p) { p.hidden = true; p.innerHTML = ''; p.className = 'nt-pop'; } slash = null; popCtx = null; }
    var popCtx = null;
    function hayPop() { var p = $('nt-pop'); return p && !p.hidden; }

    /* ---------- barra de herramientas ---------- */
    var HERR = [
      ['b', 'Negrita', '<b>B</b>'], ['i', 'Cursiva', '<i>I</i>'], ['u', 'Subrayado', '<u>U</u>'], ['s', 'Tachado', '<s>S</s>'], ['mark', 'Resaltar', '<span class="hm">A</span>'], ['code', 'Código en línea', '&lt;/&gt;'], ['a', 'Enlace', ic('link')],
      ['|'],
      ['h1', 'Título 1', 'H1'], ['h2', 'Título 2', 'H2'], ['ul', 'Lista con viñetas', '•'], ['todo', 'Tareas', '☑'], ['callout', 'Llamada', '💡'], ['toggle', 'Desplegable', '▸'],
      ['|'],
      ['img', 'Añadir foto', ic('img') + '<span>Foto</span>']
    ];
    function pintarTools() {
      $('nt-tools').innerHTML = HERR.map(function (h) {
        if (h[0] === '|') return '<span class="nt-ts"></span>';
        return '<button type="button" class="nt-tb" data-cmd="' + h[0] + '" title="' + h[1] + '" aria-label="' + h[1] + '">' + h[2] + '</button>';
      }).join('');
    }
    function refrescarTools() {
      var b = S.actual && bloqueDe(S.actual);
      Array.prototype.forEach.call($('nt-tools').querySelectorAll('[data-cmd]'), function (e) {
        var c = e.dataset.cmd, on = false;
        if (b && (c === 'h1' || c === 'h2' || c === 'ul' || c === 'todo' || c === 'callout' || c === 'toggle')) on = b.t === c;
        else if (c === 'b' || c === 'i' || c === 'u' || c === 's') { try { on = document.queryCommandState({ b: 'bold', i: 'italic', u: 'underline', s: 'strikeThrough' }[c]); } catch (er) {} }
        else if (c === 'mark' || c === 'code') on = !!enEtiqueta(c);
        else if (c === 'a') on = !!enEtiqueta('a');
        e.classList.toggle('on', !!on);
      });
    }
    function enEtiqueta(tag) {
      var s = getSelection(); if (!s.rangeCount) return null;
      var n = s.getRangeAt(0).commonAncestorContainer, tx = txDe(n); if (!tx) return null;
      while (n && n !== tx) { if (n.nodeType === 1 && n.tagName.toLowerCase() === tag) return n; n = n.parentNode; }
      return null;
    }
    function alternarEtiqueta(tag) {
      var s = getSelection(); if (!s.rangeCount) return;
      var r = s.getRangeAt(0), tx = txDe(r.commonAncestorContainer); if (!tx || tx.getAttribute('contenteditable') === 'plaintext-only') return;
      var an = enEtiqueta(tag);
      if (an) {
        var p = an.parentNode, f = an.firstChild, l = an.lastChild;
        while (an.firstChild) p.insertBefore(an.firstChild, an);
        p.removeChild(an);
        if (f && l) { var nr = document.createRange(); nr.setStartBefore(f); nr.setEndAfter(l); s.removeAllRanges(); s.addRange(nr); }
        return;
      }
      if (r.collapsed) return;
      var el = document.createElement(tag); el.appendChild(r.extractContents()); r.insertNode(el);
      var nr2 = document.createRange(); nr2.selectNodeContents(el); s.removeAllRanges(); s.addRange(nr2);
    }
    var rangoGuardado = null;
    function enlace() {
      var s = getSelection(); if (!s.rangeCount || !txDe(s.getRangeAt(0).commonAncestorContainer)) return;
      var ex = enEtiqueta('a');
      if (ex) { alternarEtiqueta('a'); marcar(); return; }
      rangoGuardado = s.getRangeAt(0).cloneRange();
      var bt = $('nt-tools').querySelector('[data-cmd="a"]'), p = $('nt-pop');
      p.className = 'nt-pop link'; popCtx = 'enlace';
      p.innerHTML = '<form class="nt-lf"><input type="text" inputmode="url" placeholder="Pega el enlace (https://…)" aria-label="Enlace" autocomplete="off" spellcheck="false"><button type="submit" class="nt-bk dark sm">Poner</button></form>';
      p.hidden = false; situar(p, bt.getBoundingClientRect());
      var inp = p.querySelector('input'); setTimeout(function () { inp.focus(); }, 20);
      p.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault(); var u = inp.value.trim(); if (!u) { cerrarPop(); return; }
        if (!/^(https?:|mailto:)/i.test(u)) u = 'https://' + u;
        var tx = txDe(rangoGuardado.commonAncestorContainer); if (tx) tx.focus();
        var s2 = getSelection(); s2.removeAllRanges(); s2.addRange(rangoGuardado);
        if (rangoGuardado.collapsed) document.execCommand('insertHTML', false, '<a href="' + esc(u) + '">' + esc(u) + '</a>'); else document.execCommand('createLink', false, u);
        cerrarPop(); marcar();
      });
    }
    function accionTool(c) {
      var sel = getSelection(), dentro = sel.rangeCount && txDe(sel.getRangeAt(0).commonAncestorContainer);
      if (c === 'img') { abrirSelector(S.actual || (nota().b[nota().b.length - 1].id)); return; }
      if (c === 'a') { enlace(); return; }
      if (c === 'b' || c === 'i' || c === 'u' || c === 's') {
        if (!dentro) { var tx = S.actual && txBloque(S.actual); if (tx) colocar(tx, 'fin'); }
        document.execCommand({ b: 'bold', i: 'italic', u: 'underline', s: 'strikeThrough' }[c]); marcar(); refrescarTools(); return;
      }
      if (c === 'mark' || c === 'code') { alternarEtiqueta(c); marcar(); refrescarTools(); return; }
      var id = S.actual || nota().b[0].id, b = bloqueDe(id); if (!b) return;
      cambiarTipo(id, b.t === c ? 'p' : c);
    }

    /* ---------- fotos ---------- */
    var destinoFoto = null;
    function abrirSelector(id) { destinoFoto = id; $('nt-file').value = ''; $('nt-file').click(); }
    function anadirFotos(files, trasId) {
      var l = Array.prototype.filter.call(files || [], function (f) { return /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|bmp|avif|heic)$/i.test(f.name || ''); });
      if (!l.length) return Promise.resolve();
      var n = nota(); if (!n) return Promise.resolve();
      var id = trasId || S.actual || n.b[n.b.length - 1].id;
      toast(l.length > 1 ? 'Guardando ' + l.length + ' fotos…' : 'Guardando la foto…', 1500);
      var seq = Promise.resolve();
      l.forEach(function (f) {
        seq = seq.then(function () { return procesarImagen(f); }).then(function (r) {
          urls[r.h] = urls[r.h] || URL.createObjectURL(r.b);
          return DB.guardarFoto({ h: r.h, b: r.b, w: r.w, a: r.a, t: r.t }).then(function () {
            var b = bloqueDe(id), vacio = b && b.t === 'p' && !plano(txBloque(id) ? txBloque(id).innerHTML : b.x).trim();
            var nb = { id: bid(), t: 'img', i: r.h, x: '' };
            var el = insertarDespues(id, nb, false); id = nb.id;
            if (vacio && l.length >= 1 && idx(b.id) >= 0 && nota().b.length > 1) { var tt = txBloque(b.id); if (tt && !tt.textContent.trim()) { quitarSinFoco(b.id); } }
            return null;
          });
        }).catch(function () { toast('No he podido guardar esa imagen', 2500); });
      });
      return seq.then(function () {
        var af = $('nt-ed').querySelector('.nt-bl[data-id="' + id + '"]'); var sig = af && af.nextElementSibling;
        if (!sig) { var nb = { id: bid(), t: 'p', x: '' }; insertarDespues(id, nb, false); sig = elDe(nb.id); }
        pintarChips(); pintarPanel(); guardarAhora();
      });
    }
    function quitarSinFoco(id) { var n = nota(), i = idx(id); n.b.splice(i, 1); var e = elDe(id); if (e) e.parentNode.removeChild(e); renumerar(); }
    function fotosDelJuego() {
      var vistos = {}, l = [];
      S.notas.slice().sort(function (a, b) { return b.m - a.m; }).forEach(function (n) { n.b.forEach(function (b) { if (b.t === 'img' && b.i && !vistos[b.i]) { vistos[b.i] = 1; l.push({ h: b.i, n: n.id }); } }); });
      return l;
    }
    function pintarPanel() {
      var l = fotosDelJuego();
      $('nt-fn').textContent = l.length ? l.length : '';
      $('nt-fotos').innerHTML = l.slice(0, 8).map(function (f) { return '<button type="button" class="nt-ft" data-h="' + f.h + '" title="Insertar en esta nota"><img alt="" data-h="' + f.h + '"></button>'; }).join('') +
        '<button type="button" class="nt-ft add" id="nt-fadd" aria-label="Añadir foto">' + ic('plus') + '<span>Añadir</span></button>';
      resolverImgs($('nt-fotos'));
    }

    /* ---------- visor de fotos ---------- */
    var visor = { l: [], i: 0 };
    function abrirVisor(h) {
      visor.l = fotosDelJuego().map(function (x) { return x.h; }); visor.i = Math.max(0, visor.l.indexOf(h));
      mostrarVisor(); $('nt-lb').hidden = false;
    }
    function mostrarVisor() {
      var h = visor.l[visor.i], im = $('nt-lbi');
      im.src = urlFoto(h); DB.foto(h).then(function (f) { if (f && f.b && !urls[h]) { urls[h] = URL.createObjectURL(f.b); } if (visor.l[visor.i] === h) im.src = urlFoto(h); });
      $('nt-lbp').hidden = $('nt-lbs').hidden = visor.l.length < 2;
    }

    /* ---------- notas y carpetas ---------- */
    function abrirNota(id, enfoca) {
      if (id === S.sel) return Promise.resolve();
      return Promise.resolve(guardarAhora()).then(function () {
        var n = nota(); var seq = n && n.g ? versionAhora(n) : Promise.resolve();
        if (n && !n.g && vacia(n)) S.notas = S.notas.filter(function (x) { return x.id !== n.id; });
        return seq;
      }).then(function () {
        S.sel = id; S.actual = null; DB.ponMeta('ult:' + j.id, id);
        pintarCabecera(); pintarEditor(); pintarNavs(); cerrarPop(); cerrarCajones();
        $('nt-scroll').scrollTop = 0; pintarChips();
        if (enfoca) { var n2 = nota(); var t = n2 && n2.b.length && txBloque(n2.b[0].id); if (t) colocar(t, 'fin'); }
      });
    }
    function crearNota(tpl) {
      return Promise.resolve(guardarAhora()).then(function () {
        var actual = nota();
        if (actual && !actual.g && vacia(actual)) S.notas = S.notas.filter(function (x) { return x.id !== actual.id; });
        var n = nuevaNotaVacia(tpl);
        if (!tpl && S.filtro.indexOf('c:') === 0) n.c = S.filtro.slice(2);
        S.notas.unshift(n); S.sel = n.id; S.actual = null; S.q = ''; $('nt-q').value = '';
        if (S.filtro === 'archivadas' || S.filtro === 'fijadas') S.filtro = 'todas';
        pintarCabecera(); pintarEditor(); pintarNavs(); cerrarCajones(); $('nt-scroll').scrollTop = 0;
        if (tpl) { S.sucio = true; marcar(); guardarAhora(); }
        var tt = $('nt-tit'); if (tpl) { var f = nota().b.filter(function (b) { return DE_TEXTO[b.t]; })[1]; }
        if (!tpl) { tt.focus(); } else { tt.focus(); }
      });
    }
    function menuCarpetas(anchor) {
      var n = nota(); if (!n) return;
      var p = $('nt-pop'); p.className = 'nt-pop folders'; popCtx = 'carpetas';
      p.innerHTML = '<div class="nt-ph">Mover a una carpeta</div>' + S.carpetas.map(function (c) {
        return '<button type="button" class="nt-po' + (n.c === c.id ? ' on' : '') + '" data-carp="' + esc(c.id) + '"><span class="nt-ic emo">' + esc(c.e) + '</span><span><b>' + esc(c.n) + '</b></span></button>';
      }).join('') + '<button type="button" class="nt-po" data-carp=""><span class="nt-ic">∅</span><span><b>Sin carpeta</b></span></button>';
      p.hidden = false; situar(p, anchor.getBoundingClientRect());
    }
    function nuevaCarpeta(anchor) {
      var p = $('nt-pop'); p.className = 'nt-pop link'; popCtx = 'nuevacarpeta';
      p.innerHTML = '<form class="nt-lf"><button type="button" class="nt-emb" id="nt-ce">📁</button><input type="text" maxlength="24" placeholder="Nombre de la carpeta" aria-label="Nombre de la carpeta" autocomplete="off"><button type="submit" class="nt-bk dark sm">Crear</button></form>';
      p.hidden = false; situar(p, anchor.getBoundingClientRect());
      var inp = p.querySelector('input'), em = p.querySelector('#nt-ce'), ems = ['📁', '🗡️', '🧰', '🗺️', '⭐', '🎒', '🔥', '🧠', '📷', '🏆'], k = 0;
      em.addEventListener('click', function () { k = (k + 1) % ems.length; em.textContent = ems[k]; });
      setTimeout(function () { inp.focus(); }, 20);
      p.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault(); var nm = inp.value.trim(); if (!nm) return;
        S.carpetas.push({ id: 'c' + Date.now().toString(36), n: nm, e: em.textContent });
        DB.ponMeta('carp:' + j.id, S.carpetas); cerrarPop(); pintarNavs(); Sync.programar();
      });
    }
    function menuEmoji(anchor) {
      var p = $('nt-pop'); p.className = 'nt-pop emojis'; popCtx = 'emoji';
      p.innerHTML = '<div class="nt-eg">' + EMOJIS.map(function (e) { return '<button type="button" data-emo="' + e + '">' + e + '</button>'; }).join('') + '</div>';
      p.hidden = false; situar(p, anchor.getBoundingClientRect());
    }
    function menuBloque(id, anchor) {
      var b = bloqueDe(id), n = nota(), i = idx(id); if (!b) return;
      var p = $('nt-pop'); p.className = 'nt-pop blq'; popCtx = { t: 'bloque', id: id };
      var it = function (a, ico, txt, off) { return '<button type="button" class="nt-po" data-ba="' + a + '"' + (off ? ' disabled' : '') + '><span class="nt-ic">' + ico + '</span><span><b>' + txt + '</b></span></button>'; };
      p.innerHTML = '<div class="nt-ph">Bloque</div>' + it('subir', '↑', 'Subir', i === 0) + it('bajar', '↓', 'Bajar', i === n.b.length - 1) + it('dup', ic('copy'), 'Duplicar') +
        (CON_PROFUNDIDAD[b.t] ? it('der', '⇥', 'Sangrar', (b.d || 0) >= 3) + it('izq', '⇤', 'Quitar sangría', !(b.d || 0)) : '') +
        '<div class="nt-ph">Convertir en</div>' + TIPOS.filter(function (t) { return t.t !== 'img' && t.t !== 'hr' && t.t !== b.t; }).map(function (t) { return '<button type="button" class="nt-po" data-conv="' + t.t + '"><span class="nt-ic">' + t.i + '</span><span><b>' + t.n + '</b></span></button>'; }).join('') +
        '<div class="nt-ph">Quitar</div>' + it('del', ic('x'), 'Quitar este bloque (queda en el historial)');
      p.hidden = false; situar(p, anchor.getBoundingClientRect());
    }

    /* ---------- historial ---------- */
    function pintarHist() {
      var n = nota(); if (!n) return;
      DB.versiones(n.id).then(function (l) {
        $('nt-hl').textContent = 'Historial de versiones · ' + l.length + (l.length === 1 ? ' versión' : ' versiones');
        var cont = $('nt-hlist');
        if (!S.verAbierto) { cont.hidden = true; return; }
        cont.hidden = false;
        cont.innerHTML = l.length ? l.slice(0, 60).map(function (v) {
          var pal = palabras(v.s.b.map(function (b) { return plano(b.x); }).join(' '));
          return '<div class="nt-v"><span class="nt-vt"><b>' + esc(fechaLarga(v.t)) + '</b><small>' + esc(v.s.t || 'Sin título') + ' · ' + pal + ' palabras</small></span><button type="button" class="nt-bk sm" data-vt="' + v.t + '">Restaurar</button></div>';
        }).join('') : '<p class="nt-nada">Cada vez que edites se guardará aquí una versión. Nada se pierde.</p>';
        cont._l = l;
      });
    }
    function restaurar(t) {
      var n = nota(); if (!n) return;
      DB.versiones(n.id).then(function (l) {
        var v = l.filter(function (x) { return x.t === t; })[0]; if (!v) return;
        volcar();
        return versionAhora(n).then(function () {
          n.t = v.s.t; n.e = v.s.e; n.b = JSON.parse(JSON.stringify(v.s.b)); n.m = Date.now(); S.sucio = true;
          pintarCabecera(); pintarEditor(); marcar(); return guardarAhora();
        }).then(function () { toast('Versión restaurada. La anterior sigue en el historial.', 3200); pintarHist(); });
      });
    }

    /* ---------- copias ---------- */
    function pintarSyncFila() {
      var f = $('nt-rows'); if (!f || !S) return;
      var tieneTok = !!tok(), on = Sync.on(), e = S.estado, sub, cls = '';
      if (!tieneTok) sub = 'Conecta tu clave de GitHub para verlas en todos tus aparatos';
      else if (!ls('tg:notas:sync', true)) sub = 'Apagado: solo se guardan en este aparato';
      else if (e === 'permiso') { sub = 'La clave no puede guardar archivos. Toca para arreglarlo'; cls = 'aviso'; }
      else if (e === 'sync') sub = 'Sincronizado ' + hace(ls('tg:notas:ult:' + j.id, Date.now()));
      else if (e === 'subiendo') sub = 'Subiendo…';
      else sub = 'Se suben solas unos segundos después de escribir';
      f.innerHTML =
        fila('E', 'Este aparato', DB.enMemoria() ? 'Este navegador no deja guardar: usa la copia de seguridad' : 'Guardado en el navegador, al instante', true, true) +
        '<div class="nt-r' + (cls ? ' ' + cls : '') + '" id="nt-rg"><span class="nt-ra">G</span><span class="nt-rt"><b>GitHub</b><small>' + esc(sub) + '</small></span>' +
        (tieneTok ? '<button type="button" class="nt-sw' + (ls('tg:notas:sync', true) ? ' on' : '') + '" id="nt-sw" role="switch" aria-checked="' + (ls('tg:notas:sync', true) ? 'true' : 'false') + '" aria-label="Sincronizar con GitHub"><i></i></button>' : '<button type="button" class="nt-bk sm" id="nt-con">Conectar</button>') + '</div>' +
        '<div class="nt-r"><span class="nt-ra">↓</span><span class="nt-rt"><b>Copia de seguridad</b><small>Todas tus notas y fotos en un archivo</small></span><button type="button" class="nt-bk sm" id="nt-bk">Descargar</button></div>' +
        '<div class="nt-r"><span class="nt-ra">↑</span><span class="nt-rt"><b>Restaurar copia</b><small>Se suma a lo que ya hay, no borra nada</small></span><button type="button" class="nt-bk sm" id="nt-ri">Elegir</button></div>';
    }
    function fila(l, t, s, on, bloq) {
      return '<div class="nt-r"><span class="nt-ra">' + l + '</span><span class="nt-rt"><b>' + t + '</b><small>' + esc(s) + '</small></span><button type="button" class="nt-sw on" role="switch" aria-checked="true" disabled aria-label="' + t + '"><i></i></button></div>';
    }
    function conectarGitHub(anchor) {
      var p = $('nt-pop'); p.className = 'nt-pop token'; popCtx = 'token';
      p.innerHTML = '<div class="nt-tkt"><b>Guardar las notas en GitHub</b><p>Para que se vean en todos tus aparatos hace falta una clave que pueda <b>escribir contenidos</b> en el repositorio. Se guarda solo en este aparato.</p><ol>' +
        '<li><a href="https://github.com/settings/personal-access-tokens/new?name=Tecnogames%20notas&amp;description=Notas%20y%20peticiones%20de%20Tecnogames&amp;target_name=Maury3a&amp;expires_in=365&amp;contents=write&amp;issues=write" target="_blank" rel="noopener">Abre GitHub</a> (usuario Maury3a): ya sale casi todo rellenado.</li>' +
        '<li>En «Repository access» elige <b>Only select repositories</b> → <b>tecnogames</b>. Comprueba que «Contents» e «Issues» están en <b>Read and write</b> y pulsa <b>Generate token</b>.</li>' +
        '<li>Pega aquí la clave (empieza por <code>github_pat_</code>):</li></ol>' +
        '<form class="nt-lf"><input type="password" placeholder="github_pat_…" aria-label="Clave de GitHub" autocomplete="off" spellcheck="false"><button type="submit" class="nt-bk dark sm">Conectar</button></form><p class="nt-err" id="nt-tke"></p></div>';
      p.hidden = false; situar(p, anchor.getBoundingClientRect());
      var inp = p.querySelector('input'); setTimeout(function () { inp.focus(); }, 30);
      p.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault(); var t = inp.value.trim(); if (!t) return;
        $('nt-tke').textContent = 'Comprobando…';
        fetch('https://api.github.com/repos/' + REPO, { headers: { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + t } }).then(function (r) {
          if (!r.ok) { $('nt-tke').textContent = 'GitHub no acepta esa clave. Revisa que sea la de Tecnogames y que no haya caducado.'; return; }
          return r.json().then(function (rp) {
            if (rp.permissions && rp.permissions.push === false) { $('nt-tke').textContent = 'Esa clave solo puede leer. Marca «Contents: Read and write».'; return; }
            try { localStorage.setItem(TOK, t); } catch (er) {}
            cerrarPop(); lsSet('tg:notas:sync', true); pintarSyncFila(); toast('Conectado. Las notas se guardarán también en GitHub.', 3800); Sync.programar(1500);
          });
        }).catch(function () { $('nt-tke').textContent = 'No he podido comprobarla (¿sin conexión?).'; });
      });
    }
    function descargar(nombre, texto, tipo) {
      var b = new Blob([texto], { type: tipo }), u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    }
    function copiaSeguridad() {
      volcar();
      Promise.all([DB.todas(), DB.fotos(), DB.todasVersiones()]).then(function (r) {
        var fotos = r[1];
        return Promise.all(fotos.map(function (f) { return f.b ? aBase64(f.b).then(function (c) { return { h: f.h, w: f.w, a: f.a, t: f.t, d: c }; }) : null; })).then(function (fs) {
          var d = { app: 'tecnogames-notas', v: 1, creada: Date.now(), notas: r[0], fotos: fs.filter(Boolean), versiones: r[2], carpetas: {} };
          return Promise.all([DB.meta('carp:' + j.id)]).then(function (m) { d.carpetas[j.id] = m[0] || S.carpetas; descargar('tecnogames-notas-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(d), 'application/json'); toast('Copia descargada', 2200); });
        });
      });
    }
    function importar(file) {
      var rd = new FileReader();
      rd.onload = function () {
        var d; try { d = JSON.parse(rd.result); } catch (e) { toast('Ese archivo no es una copia válida', 3000); return; }
        if (!d || d.app !== 'tecnogames-notas') { toast('Ese archivo no es una copia de notas', 3000); return; }
        DB.todas().then(function (loc) {
          var m = {}; loc.forEach(function (n) { m[n.id] = n; });
          var nuevas = (d.notas || []).filter(function (n) { return !m[n.id] || n.m > m[n.id].m; });
          var seq = Promise.resolve();
          (d.fotos || []).forEach(function (f) { seq = seq.then(function () { return DB.foto(f.h).then(function (ex) { if (!ex) return DB.guardarFoto({ h: f.h, b: deBase64(f.d), w: f.w, a: f.a, t: f.t }); }); }); });
          nuevas.forEach(function (n) { seq = seq.then(function () { return DB.guardar(n); }); });
          (d.versiones || []).forEach(function (v) { seq = seq.then(function () { return DB.version(v); }); });
          Object.keys(d.carpetas || {}).forEach(function (k) { seq = seq.then(function () { return DB.meta('carp:' + k).then(function (c) { var l = (c || []).slice(); d.carpetas[k].forEach(function (x) { if (!l.some(function (y) { return y.id === x.id; })) l.push(x); }); return DB.ponMeta('carp:' + k, l); }); }); });
          return seq.then(function () { return guardarAhora(); }).then(function () { return cargar(); }).then(function () { pintarTodo(); toast('Copia restaurada: ' + nuevas.length + (nuevas.length === 1 ? ' nota añadida o actualizada' : ' notas añadidas o actualizadas'), 3800); Sync.programar(2000); });
        });
      };
      rd.readAsText(file);
    }
    function copiarTexto(t) {
      var ok = function () { toast('Nota copiada', 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
      function fb() { var a = document.createElement('textarea'); a.value = t; dlg.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) {} a.remove(); }
    }

    /* ---------- cajones en pantallas pequeñas ---------- */
    function cerrarCajones() { dlg.classList.remove('side-open', 'panel-open'); }
    function pintarTodo() { pintarCabecera(); pintarEditor(); pintarNavs(); pintarStats(); pintarPanel(); pintarSyncFila(); pintarHist(); }

    /* ---------- eventos ---------- */
    function enlazar() {
      pintarTools();
      dlg.addEventListener('click', function (e) {
        var t = e.target, b;
        if (hayPop() && !t.closest('#nt-pop') && !(popCtx === 'enlace' && t.closest('#nt-tools'))) { var eraSlash = !!slash; cerrarPop(); if (eraSlash) return; }
        if ((b = t.closest('#nt-pop [data-tipo]'))) { if (slash) elegirSlash(b.dataset.tipo); return; }
        if ((b = t.closest('#nt-pop [data-carp]'))) { var n = nota(); n.c = b.dataset.carp; cerrarPop(); marcar(); pintarCabecera(); pintarNavs(); return; }
        if ((b = t.closest('#nt-pop [data-emo]'))) { var n2 = nota(); n2.e = b.dataset.emo; cerrarPop(); marcar(); pintarCabecera(); pintarLista(); return; }
        if ((b = t.closest('#nt-pop [data-ba]'))) { var id = popCtx.id, a = b.dataset.ba; cerrarPop(); if (a === 'subir') moverBloque(id, -1); else if (a === 'bajar') moverBloque(id, 1); else if (a === 'dup') duplicar(id); else if (a === 'der') sangrar(id, 1); else if (a === 'izq') sangrar(id, -1); else if (a === 'del') quitar(id); return; }
        if ((b = t.closest('#nt-pop [data-conv]'))) { var id2 = popCtx.id; cerrarPop(); cambiarTipo(id2, b.dataset.conv); return; }
        if (t.closest('#nt-x')) { cerrar(); return; }
        if (t.closest('#nt-scrim') || t.closest('.nt-dx')) { cerrarCajones(); return; }
        if (t.closest('#nt-menu')) { dlg.classList.toggle('side-open'); dlg.classList.remove('panel-open'); return; }
        if (t.closest('#nt-pb')) { dlg.classList.toggle('panel-open'); dlg.classList.remove('side-open'); return; }
        if (t.closest('#nt-sb')) { $('nt-q').focus(); return; }
        if (t.closest('#nt-new')) { crearNota(''); return; }
        if ((b = t.closest('[data-f]'))) { S.filtro = b.dataset.f; S.q = ''; $('nt-q').value = ''; pintarNavs(); return; }
        if ((b = t.closest('[data-n]'))) { abrirNota(b.dataset.n, false); return; }
        if (t.closest('#nt-nc')) { nuevaCarpeta(t.closest('#nt-nc')); e.stopPropagation(); return; }
        if (t.closest('#nt-cf')) { menuCarpetas($('nt-cf')); e.stopPropagation(); return; }
        if (t.closest('#nt-emo')) { menuEmoji($('nt-emo')); e.stopPropagation(); return; }
        if (t.closest('#nt-pin')) { var np = nota(); np.p = np.p ? 0 : 1; marcar(); pintarCabecera(); pintarNavs(); return; }
        if (t.closest('#nt-arc')) { var na = nota(); na.a = na.a ? 0 : 1; marcar(); pintarCabecera(); pintarNavs(); toast(na.a ? 'Nota archivada. No se borra: la encuentras en «Archivadas».' : 'Nota recuperada', 2600); return; }
        if ((b = t.closest('[data-cmd]'))) { accionTool(b.dataset.cmd); return; }
        if ((b = t.closest('[data-tpl]'))) { crearNota(b.dataset.tpl); return; }
        if ((b = t.closest('.nt-ft[data-h]'))) { var ii = S.actual || nota().b[nota().b.length - 1].id; var nb = { id: bid(), t: 'img', i: b.dataset.h, x: '' }; insertarDespues(ii, nb, false); toast('Foto añadida a la nota', 1600); pintarChips(); return; }
        if (t.closest('#nt-fadd')) { abrirSelector(S.actual || nota().b[nota().b.length - 1].id); return; }
        if (t.closest('#nt-copy')) { volcar(); copiarTexto(notaAMd(nota())); return; }
        if (t.closest('#nt-exp')) { volcar(); var nn = nota(); descargar((nn.t || 'nota').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '-') + '.md', notaAMd(nn), 'text/markdown'); toast('Nota exportada en Markdown (sin fotos)', 2600); return; }
        if (t.closest('#nt-bk')) { copiaSeguridad(); return; }
        if (t.closest('#nt-ri')) { $('nt-imp').click(); return; }
        if (t.closest('#nt-sw')) { var on = !ls('tg:notas:sync', true); lsSet('tg:notas:sync', on); pintarSyncFila(); if (on) Sync.programar(1500); return; }
        if (t.closest('#nt-con') || (t.closest('#nt-rg') && S.estado === 'permiso')) { conectarGitHub($('nt-rg')); e.stopPropagation(); return; }
        if (t.closest('#nt-hb')) { S.verAbierto = !S.verAbierto; $('nt-hb').setAttribute('aria-expanded', S.verAbierto); pintarHist(); if (S.verAbierto) setTimeout(function () { $('nt-hlist').scrollIntoView({ block: 'nearest' }); }, 30); return; }
        if ((b = t.closest('[data-vt]'))) { restaurar(+b.dataset.vt); return; }
        if (t.closest('#nt-lbx') || t.id === 'nt-lb') { $('nt-lb').hidden = true; return; }
        if (t.closest('#nt-lbs')) { visor.i = (visor.i + 1) % visor.l.length; mostrarVisor(); return; }
        if (t.closest('#nt-lbp')) { visor.i = (visor.i - 1 + visor.l.length) % visor.l.length; mostrarVisor(); return; }
        /* dentro del editor */
        if ((b = t.closest('.nt-g.add'))) { var bl = b.closest('.nt-bl'); var nb2 = { id: bid(), t: 'p', x: '' }; var el = insertarDespues(bl.dataset.id, nb2); S.actual = nb2.id; var tx2 = el.querySelector('.nt-tx'); if (tx2) { document.execCommand('insertText', false, '/'); } return; }
        if ((b = t.closest('.nt-g.grip'))) { menuBloque(b.closest('.nt-bl').dataset.id, b); e.stopPropagation(); return; }
        if ((b = t.closest('.nt-mk.chk'))) { var bl2 = b.closest('.nt-bl'), bb = bloqueDe(bl2.dataset.id); bb.c = bb.c ? 0 : 1; b.setAttribute('aria-checked', bb.c ? 'true' : 'false'); bl2.classList.toggle('done', !!bb.c); marcar(); pintarStats(); return; }
        if ((b = t.closest('.nt-mk.tg'))) { var bl3 = b.closest('.nt-bl'), b3 = bloqueDe(bl3.dataset.id); b3.o = b3.o === 0 ? 1 : 0; b.classList.toggle('open', b3.o !== 0); b.setAttribute('aria-expanded', b3.o !== 0 ? 'true' : 'false'); plegar(); marcar(); return; }
        if ((b = t.closest('.nt-mk.em'))) { var b4 = bloqueDe(b.closest('.nt-bl').dataset.id), k = EMOJIS_LLAMADA.indexOf(b4.e); b4.e = EMOJIS_LLAMADA[(k + 1) % EMOJIS_LLAMADA.length]; b.textContent = b4.e; marcar(); return; }
        if ((b = t.closest('.nt-fig img'))) { abrirVisor(b.dataset.h); return; }
        if (t.closest('.nt-in') && t.closest('.nt-bl[data-t="hr"]')) { return; }
        if (t.id === 'nt-ed' || t.closest('#nt-ed') === null && t.closest('.nt-hist') === null && false) { }
        if (t.id === 'nt-ed') { var u = nota().b[nota().b.length - 1]; if (u && (u.t !== 'p' || plano(u.x).trim() || txBloque(u.id).textContent.trim())) { var nb3 = { id: bid(), t: 'p', x: '' }; insertarDespues(u.id, nb3); } else colocar(txBloque(u.id), 'fin'); return; }
      });
      dlg.addEventListener('mousedown', function (e) { if (e.target.closest('#nt-tools [data-cmd]') || e.target.closest('.nt-g') || e.target.closest('.nt-mk') || e.target.closest('#nt-pop [data-tipo]')) e.preventDefault(); });
      dlg.addEventListener('input', function (e) {
        var t = e.target;
        if (t.id === 'nt-tit') { marcar(); var n = nota(); n.t = t.textContent.trim(); pintarLista(); return; }
        if (t.id === 'nt-q') { S.q = t.value; pintarNavs(); return; }
        if (t.classList && t.classList.contains('nt-tx')) alEscribir(t);
      });
      dlg.addEventListener('focusin', function (e) {
        var tx = e.target.classList && e.target.classList.contains('nt-tx') ? e.target : null;
        if (tx) { S.actual = idDeEl(tx); Array.prototype.forEach.call($('nt-ed').querySelectorAll('.nt-bl.cur'), function (x) { x.classList.remove('cur'); }); tx.closest('.nt-bl').classList.add('cur'); refrescarTools(); }
      });
      document.addEventListener('selectionchange', function () { if (abierta && S && S.actual) refrescarTools(); });
      dlg.addEventListener('keydown', function (e) {
        var t = e.target;
        e.stopPropagation();
        if (e.key === 'Escape') { if (hayPop()) { e.preventDefault(); cerrarPop(); return; } if (!$('nt-lb').hidden) { e.preventDefault(); $('nt-lb').hidden = true; return; } if (dlg.classList.contains('side-open') || dlg.classList.contains('panel-open')) { e.preventDefault(); cerrarCajones(); return; } }
        if (!$('nt-lb').hidden) { if (e.key === 'ArrowRight') { visor.i = (visor.i + 1) % visor.l.length; mostrarVisor(); } else if (e.key === 'ArrowLeft') { visor.i = (visor.i - 1 + visor.l.length) % visor.l.length; mostrarVisor(); } return; }
        if (t.id === 'nt-q') { if (e.key === 'Escape') { t.value = ''; S.q = ''; pintarNavs(); } else if (e.key === 'Enter') { var l = visiblesBase(); if (l[0]) abrirNota(l[0].id, true); } return; }
        if (t.id === 'nt-tit') {
          if (e.key === 'Enter') { e.preventDefault(); var n = nota(); var f = n.b[0] && txBloque(n.b[0].id); if (f) colocar(f, 0); }
          if (e.key === 'ArrowDown') { var n2 = nota(), f2 = n2.b[0] && txBloque(n2.b[0].id); if (f2) { e.preventDefault(); colocar(f2, 0); } }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); enlace(); return; }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); alternarEtiqueta('s'); document.execCommand('strikeThrough'); marcar(); return; }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') { e.preventDefault(); alternarEtiqueta('mark'); marcar(); return; }
        if (!t.classList || !t.classList.contains('nt-tx')) {
          if (e.key === '/' && !(t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { e.preventDefault(); $('nt-q').focus(); }
          return;
        }
        var id = idDeEl(t), b = bloqueDe(id); if (!b) return;
        if (slash) {
          var l2 = slash.lista || [];
          if (e.key === 'ArrowDown') { e.preventDefault(); slash.sel = (slash.sel + 1) % l2.length; pintarSlash(); return; }
          if (e.key === 'ArrowUp') { e.preventDefault(); slash.sel = (slash.sel - 1 + l2.length) % l2.length; pintarSlash(); return; }
          if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (l2[slash.sel]) elegirSlash(l2[slash.sel].t); return; }
          if (e.key === 'Escape') { e.preventDefault(); cerrarPop(); return; }
        }
        if (e.key === 'Enter' && !e.isComposing) { if (b.t === 'img') { e.preventDefault(); var nb = { id: bid(), t: 'p', x: '' }; insertarDespues(id, nb); return; } alEnter(t, e); return; }
        if (e.key === 'Backspace' && enInicio(t)) {
          if (b.t === 'img') { return; }
          e.preventDefault();
          if ((b.d || 0) > 0 && CON_PROFUNDIDAD[b.t]) { sangrar(id, -1); return; }
          if (b.t !== 'p') { cambiarTipo(id, 'p'); return; }
          fusionarConAnterior(id); return;
        }
        if (e.key === 'Delete' && enFin(t) && DE_TEXTO[b.t]) {
          var n3 = nota(), i3 = idx(id), sig = n3.b[i3 + 1];
          if (sig && DE_TEXTO[sig.t]) { e.preventDefault(); fusionarConAnterior(sig.id); return; }
        }
        if (e.key === 'Tab' && CON_PROFUNDIDAD[b.t]) { e.preventDefault(); sangrar(id, e.shiftKey ? -1 : 1); return; }
        if (e.key === 'Tab' && b.t === 'code') { e.preventDefault(); document.execCommand('insertText', false, '  '); return; }
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moverBloque(id, e.key === 'ArrowUp' ? -1 : 1); colocar(txBloque(id), 'fin'); return; }
        var n4 = nota(), i4 = idx(id);
        function vecino(dir) { var k = i4 + dir; while (k >= 0 && k < n4.b.length) { var x = n4.b[k], el = elDe(x.id); if (x.t !== 'hr' && !(el && el.classList.contains('hid'))) return x; k += dir; } return null; }
        if (e.key === 'ArrowUp' && !e.shiftKey) {
          var rc = altoCaret(), tr = t.getBoundingClientRect();
          if (rc && rc.top - tr.top < 8) { var p = vecino(-1); if (p) { e.preventDefault(); colocar(txBloque(p.id), 'fin'); } else { e.preventDefault(); $('nt-tit').focus(); } }
        } else if (e.key === 'ArrowDown' && !e.shiftKey) {
          var rc2 = altoCaret(), tr2 = t.getBoundingClientRect();
          if (rc2 && tr2.bottom - rc2.bottom < 8) { var nx = vecino(1); if (nx) { e.preventDefault(); colocar(txBloque(nx.id), 0); } }
        } else if (e.key === 'ArrowLeft' && enInicio(t)) { var p2 = vecino(-1); if (p2) { e.preventDefault(); colocar(txBloque(p2.id), 'fin'); } }
        else if (e.key === 'ArrowRight' && enFin(t)) { var n5 = vecino(1); if (n5) { e.preventDefault(); colocar(txBloque(n5.id), 0); } }
      });
      dlg.addEventListener('paste', function (e) {
        var t = e.target, cd = e.clipboardData; if (!cd) return;
        if (t.id === 'nt-tit') { e.preventDefault(); document.execCommand('insertText', false, (cd.getData('text/plain') || '').replace(/\s+/g, ' ')); return; }
        if (!t.classList || !t.classList.contains('nt-tx')) return;
        var files = Array.prototype.filter.call(cd.files || [], function (f) { return /^image\//.test(f.type); });
        if (files.length) { e.preventDefault(); anadirFotos(files, idDeEl(t)); return; }
        var txt = cd.getData('text/plain'); if (txt == null) return;
        e.preventDefault();
        var id = idDeEl(t), b = bloqueDe(id);
        var lineas = txt.replace(/\r/g, '').split('\n');
        if (lineas.length === 1 || b.t === 'code') { document.execCommand('insertText', false, b.t === 'code' ? txt : lineas[0]); return; }
        var vacioP = b.t === 'p' && !t.textContent.trim();
        var resto = dividirEn(t), primera = lineas.shift(), ultima = lineas.pop(), ultimoId = id;
        var L1 = vacioP ? lineaMd(primera) : null;
        if (L1 && L1.tipo !== 'p') { cambiarTipo(id, L1.tipo, L1.c ? { c: 1 } : null); if (L1.d) { var bb0 = bloqueDe(id); bb0.d = L1.d; rellenar(elDe(id), bb0); } document.execCommand('insertText', false, L1.x); }
        else document.execCommand('insertText', false, primera);
        lineas.concat([ultima]).forEach(function (ln, k, arr) {
          var L = lineaMd(ln);
          var nb = { id: bid(), t: L.tipo, x: esc(L.x) + (k === arr.length - 1 ? resto : ''), d: L.d }; if (L.c) nb.c = 1;
          if (!CON_PROFUNDIDAD[nb.t]) nb.d = 0;
          insertarDespues(ultimoId, nb, false); ultimoId = nb.id;
        });
        marcar();
      });
      dlg.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); dlg.classList.add('drop'); } });
      dlg.addEventListener('dragleave', function (e) { if (!e.relatedTarget || !dlg.contains(e.relatedTarget)) dlg.classList.remove('drop'); });
      dlg.addEventListener('drop', function (e) {
        dlg.classList.remove('drop');
        if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
        e.preventDefault();
        var bl = e.target.closest && e.target.closest('.nt-bl');
        anadirFotos(e.dataTransfer.files, bl ? bl.dataset.id : null);
      });
      $('nt-file').addEventListener('change', function () { var id = destinoFoto; anadirFotos(this.files, id); });
      $('nt-imp').addEventListener('change', function () { if (this.files[0]) importar(this.files[0]); this.value = ''; });
      dlg.addEventListener('cancel', function (e) {
        if (hayPop()) { e.preventDefault(); cerrarPop(); }
        else if (!$('nt-lb').hidden) { e.preventDefault(); $('nt-lb').hidden = true; }
        else if (dlg.classList.contains('side-open') || dlg.classList.contains('panel-open')) { e.preventDefault(); cerrarCajones(); }
      });
      /* iPhone: cuando sale el teclado, la ventana se ajusta a la parte visible para que el editor no quede tapado */
      var vv = window.visualViewport;
      function ajustarVV() {
        if (!vv || !dlg.open) return;
        var corto = window.innerWidth <= 900 || (window.innerHeight <= 560 && window.innerWidth >= 560);
        if (!corto) { dlg.style.removeProperty('--nt-h'); dlg.style.removeProperty('--nt-t'); return; }
        dlg.style.setProperty('--nt-h', Math.round(vv.height) + 'px');
        dlg.style.setProperty('--nt-t', Math.round(vv.offsetTop) + 'px');
        var a = document.activeElement;
        if (a && a.closest && a.closest('.nt-tx,.nt-title') && vv.height < window.innerHeight - 120) {
          try { a.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
      }
      if (vv) { vv.addEventListener('resize', ajustarVV); vv.addEventListener('scroll', ajustarVV); }
      dlg.addEventListener('close', function () { dlg.style.removeProperty('--nt-h'); dlg.style.removeProperty('--nt-t'); });
      dlg.addEventListener('close', function () { abierta = false; document.documentElement.classList.remove('nt-lock'); guardarAhora(); var n = nota(); if (n && n.g) versionAhora(n); Sync.empujar(); });
      document.addEventListener('visibilitychange', function () { if (abierta && document.visibilityState === 'hidden') { guardarAhora(); } });
      window.addEventListener('pagehide', function () { if (abierta) { guardarAhora(); } });
      /* mantener visible el cursor sobre el teclado en pantallas táctiles */
      window.addEventListener('resize', function () { if (abierta && hayPop()) cerrarPop(); });
    }

    /* ---------- abrir y cerrar ---------- */
    function abrir() {
      if (!dlg) construir();
      if (abierta) return;
      abierta = true;
      document.documentElement.classList.add('nt-lock');
      cargar().then(function () {
        pintarTodo(); setEstado(DB.enMemoria() ? 'memoria' : 'local');
        if (!dlg.open) dlg.showModal();
        pintarCabecera();
        $('nt-scroll').scrollTop = 0;
        if (Sync.on()) { Sync.abrirYUnir().then(function () { Sync.programar(8000); }); }
        else Sync.abrirYUnir();
      }).catch(function () { abierta = false; toast('No he podido abrir las notas', 3000); });
      if (!dlg.open) dlg.showModal();
    }
    function cerrar() { if (dlg && dlg.open) dlg.close(); }
    if (btn) btn.addEventListener('click', abrir);
    if (/[#&]notas\b/.test(location.hash + location.search)) setTimeout(abrir, 300);
    return { abierta: function () { return !!(dlg && dlg.open); }, cerrar: cerrar, abrir: abrir };
  }

  window.TGNotas = { iniciar: iniciar, _t: { limpiar: limpiar, notaAMd: notaAMd, aMd: aMd } };
})();
