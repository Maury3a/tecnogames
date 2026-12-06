/* Tecnogames: Tecnobot flotante para las páginas de guía.
   Una burbuja abajo a la derecha que abre un chat grande. Usa el mismo Tecnobot (assets/tecnobot.js) y las mismas
   conversaciones guardadas que la ficha del juego. Necesita que la página tenga <body data-guide="id-del-juego">. */
(function () {
  'use strict';
  var body = document.body, id = body && body.getAttribute('data-guide');
  if (!id || window.__tbFlot) return;
  window.__tbFlot = true;

  var me = document.currentScript || (function () { var s = document.getElementsByTagName('script'); return s[s.length - 1]; })();
  var raiz = (me && me.src ? me.src : location.href).replace(/assets\/[^\/]*$/, '');
  var ICONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="8" width="15" height="11.5" rx="3.5"/><path d="M12 8V4.8"/><circle cx="12" cy="3.7" r="1.1"/><path d="M2.3 12.5v3.5M21.7 12.5v3.5"/><circle cx="9" cy="13.4" r=".6"/><circle cx="15" cy="13.4" r=".6"/><path d="M9.3 16.6h5.4"/></svg>';

  var juego = null, montado = false, abierto = false;
  var w = document.createElement('div');
  w.className = 'tbw';
  w.innerHTML =
    '<button type="button" class="tbl" id="tbl-b" aria-haspopup="dialog" aria-expanded="false">' + ICONO + '<span>Tecnobot</span></button>' +
    '<section class="tbv" id="tbl-p" role="dialog" aria-label="Tecnobot" hidden>' +
      '<div class="tbh">' + ICONO + '<h2>Tecnobot<span id="tbl-j"></span></h2><button type="button" id="tbl-x" aria-label="Cerrar el chat">×</button></div>' +
      '<div class="tbc" id="tbl-c"></div>' +
    '</section>';
  body.appendChild(w);
  var bub = w.querySelector('#tbl-b'), pan = w.querySelector('#tbl-p'), cuerpo = w.querySelector('#tbl-c');

  function titulo() {
    var t = (body.getAttribute('data-title') || '').split('·')[0].trim();
    return t || id;
  }

  function datos(fin) {
    if (window.TG_JUEGOS) return fin();
    var s = document.createElement('script');
    s.src = raiz + 'data/juegos.js?t=' + Math.floor(Date.now() / 60000);
    s.onload = s.onerror = function () { fin(); };
    document.head.appendChild(s);
  }

  function preparar(fin) {
    if (juego) return fin();
    datos(function () {
      var l = window.TG_JUEGOS || [];
      for (var i = 0; i < l.length; i++) if (l[i].id === id) { juego = l[i]; break; }
      if (!juego) juego = { id: id, titulo: titulo(), guias: [] };
      w.querySelector('#tbl-j').textContent = juego.titulo;
      fin();
    });
  }

  function abrir() {
    abierto = true;
    bub.hidden = true; bub.setAttribute('aria-expanded', 'true');
    pan.hidden = false;
    if (montado) { foco(); return; }
    cuerpo.innerHTML = '<p class="gmsg" style="padding:8px 4px"><span class="spin s"></span> Cargando…</p>';
    preparar(function () {
      if (!abierto) return;
      montado = true;
      if (window.TGBot) window.TGBot.montar(cuerpo, juego);
      else cuerpo.innerHTML = '<p class="gmsg">No he podido cargar el Tecnobot. Recarga la página.</p>';
      foco();
    });
  }

  function cerrar() {
    abierto = false;
    pan.hidden = true; bub.hidden = false; bub.setAttribute('aria-expanded', 'false');
    bub.focus();
  }

  function foco() {
    setTimeout(function () { var q = cuerpo.querySelector('#tb-q, #tb-ki'); if (q) q.focus(); }, 60);
  }

  bub.addEventListener('click', abrir);
  w.querySelector('#tbl-x').addEventListener('click', cerrar);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && abierto) { e.stopPropagation(); cerrar(); } }, true);
  // Si cambia el texto que hay escrito, que las teclas del chat no muevan la guía
  pan.addEventListener('keydown', function (e) { if (e.key !== 'Escape') e.stopPropagation(); });
})();
