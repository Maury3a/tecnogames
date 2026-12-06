/* Tecnogames: ventanas «Añadir mod», «Añadir juego» y «Eliminar juego».
   Al confirmar se abre GitHub con la petición ya escrita (un issue); al pulsar el botón verde, la Action
   .github/workflows/peticiones.yml la procesa (busca el mod en Nexus Mods, la ficha del juego en Steam, o quita el juego).
   Mientras tanto la petición queda pendiente en este aparato y se muestra como «buscando…» o el juego se oculta. */
(function () {
  var REPO = 'Maury3a/tecnogames';
  var KEY = 'tg:pend';
  var MAX_EDAD = 2 * 24 * 3600 * 1000;
  var MAX_EDAD_ELIMINAR = 3 * 3600 * 1000;
  var MAX_EDAD_JUEGO = 60 * 60 * 1000;

  function norm(s) { return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function leer() {
    var l = [];
    try { l = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) {}
    var ahora = Date.now();
    return l.filter(function (p) { return p && p.nombre && ahora - (p.t || 0) < (p.tipo === 'eliminar' ? MAX_EDAD_ELIMINAR : p.tipo === 'juego' ? MAX_EDAD_JUEGO : MAX_EDAD); });
  }
  function guardar(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} }

  function resuelta(p, J) {
    if (p.tipo === 'eliminar') return !J.some(function (g) { return g.id === p.juego; });
    if (p.tipo === 'juego') {
      return J.some(function (g) { return norm(g.pedido) === norm(p.nombre) || norm(g.titulo) === norm(p.nombre); });
    }
    var g = J.filter(function (x) { return x.id === p.juego; })[0];
    return !!g && (g.mods || []).some(function (m) { return norm(m.pedido || m.nombre) === norm(p.nombre); });
  }

  /* quita las peticiones que ya están en los datos; devuelve las que se acaban de resolver */
  function limpiar(J) {
    var l = leer(), quedan = [], hechas = [];
    l.forEach(function (p) { (resuelta(p, J) ? hechas : quedan).push(p); });
    if (hechas.length || quedan.length !== l.length) guardar(quedan);
    return hechas;
  }
  function pendientes(tipo, juego) {
    return leer().filter(function (p) { return p.tipo === tipo && (!juego || p.juego === juego); });
  }
  /* ids de juegos cuya eliminación está pedida y aún no se ha reflejado en los datos */
  function eliminados() { return leer().filter(function (p) { return p.tipo === 'eliminar'; }).map(function (p) { return p.juego; }); }
  /* descarta una petición pendiente (por si se quedó sin respuesta) */
  function descartar(p) { guardar(leer().filter(function (x) { return !(x.t === p.t && x.tipo === p.tipo && x.nombre === p.nombre); })); }
  function deshacer(id) { guardar(leer().filter(function (p) { return !(p.tipo === 'eliminar' && p.juego === id); })); }

  /* mientras haya algo pendiente, mira cada 30 s si los datos de la web ya lo traen y recarga */
  var vigilando = false;
  function vigilar() {
    if (vigilando || !leer().length) return;
    vigilando = true;
    var inicio = Date.now();
    var paso = function () {
      if (!leer().length || Date.now() - inicio > 20 * 60 * 1000) { vigilando = false; return; }
      fetch('data/juegos.js', { cache: 'reload' }).then(function (r) { return r.text(); }).then(function (t) {
        var i = t.indexOf('[', t.indexOf('TG_JUEGOS')), j = t.lastIndexOf(']');
        var J = JSON.parse(t.slice(i, j + 1));
        if (leer().some(function (p) { return resuelta(p, J); })) location.reload();
        else setTimeout(paso, 30000);
      }).catch(function () { setTimeout(paso, 30000); });
    };
    setTimeout(paso, 20000);
  }

  function issueUrl(p, juegoTitulo) {
    var titulo, cuerpo = '<!-- tecnogames -->\ntipo: ' + p.tipo + '\n' + (p.tipo === 'mod' || p.tipo === 'eliminar' ? 'juego: ' + p.juego + '\n' : '') + 'nombre: ' + p.nombre + '\n\n---\n';
    if (p.tipo === 'mod') {
      titulo = 'Añadir mod: ' + p.nombre + ' (' + juegoTitulo + ')';
      cuerpo += 'Petición enviada desde Tecnogames. Al crearla, el mod se busca en Nexus Mods y se añade solo a la lista de ' + juegoTitulo + ' en un par de minutos.';
    } else if (p.tipo === 'eliminar') {
      titulo = 'Eliminar juego: ' + p.nombre;
      cuerpo += 'Petición enviada desde Tecnogames. Al crearla, ' + p.nombre + ' se quita de la portada y se borran sus imágenes.';
    } else {
      titulo = 'Añadir juego: ' + p.nombre;
      cuerpo += 'Petición enviada desde Tecnogames. Al crearla, se busca la ficha del juego en Steam (y, si no está, en PlayStation Store) y se añade sola al carrusel en un par de minutos.';
    }
    return 'https://github.com/' + REPO + '/issues/new?title=' + encodeURIComponent(titulo) + '&body=' + encodeURIComponent(cuerpo);
  }

  /* ---------- ventana ---------- */
  var dlg, form, inp, cfg, how, howBtn;
  function crear() {
    dlg = document.createElement('dialog');
    dlg.className = 'dlg';
    dlg.setAttribute('aria-labelledby', 'dlg-t');
    dlg.innerHTML =
      '<form method="dialog" class="dlg-in">' +
      '<p class="dk" id="dlg-k"></p>' +
      '<h2 id="dlg-t"></h2>' +
      '<div class="fldrow" id="dlg-row">' +
      '<label class="fld"><span class="sr" id="dlg-l"></span><input id="dlg-i" name="n" type="text" autocomplete="off" spellcheck="false" maxlength="120" enterkeyhint="send"></label>' +
      '<div class="howw"><button type="button" class="how" id="dlg-how" aria-expanded="false" aria-controls="dlg-ht"><span class="hl">¿Cómo hacerlo?</span><span class="ht" id="dlg-ht"></span></button></div>' +
      '</div>' +
      '<p class="hint" id="dlg-h"></p>' +
      '<div class="dbtn"><button type="button" class="btn gh" id="dlg-no">Cancelar</button><button type="submit" class="btn pri" id="dlg-ok">Añadir</button></div>' +
      '</form>';
    document.body.appendChild(dlg);
    form = dlg.querySelector('form');
    inp = dlg.querySelector('#dlg-i');
    how = dlg.querySelector('#dlg-ht');
    howBtn = dlg.querySelector('#dlg-how');
    howBtn.addEventListener('click', function () { howBtn.setAttribute('aria-expanded', howBtn.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); });
    dlg.querySelector('#dlg-no').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var elim = cfg.tipo === 'eliminar';
      var nombre = elim ? cfg.juego.titulo : inp.value.replace(/\s+/g, ' ').trim();
      if (!nombre) { inp.focus(); form.classList.remove('mal'); void form.offsetWidth; form.classList.add('mal'); return; }
      var p = { tipo: cfg.tipo, nombre: nombre, juego: cfg.juego ? cfg.juego.id : undefined, t: Date.now() };
      var url = issueUrl(p, cfg.juego ? cfg.juego.titulo : '');
      var l = leer().filter(function (x) { return !(x.tipo === p.tipo && x.juego === p.juego && norm(x.nombre) === norm(p.nombre)); });
      l.push(p); guardar(l);
      dlg.close();
      var w = window.open(url, '_blank');
      if (!w) location.href = url;
      if (cfg.alEnviar) cfg.alEnviar(p);
      vigilar();
    });
  }

  function abrir(opciones) {
    if (!dlg) crear();
    cfg = opciones || {};
    var elim = cfg.tipo === 'eliminar', mod = cfg.tipo === 'mod';
    var que = mod ? 'del mod' : 'del juego';
    dlg.classList.toggle('elim', elim);
    dlg.querySelector('#dlg-row').hidden = elim;
    dlg.querySelector('#dlg-k').textContent = elim || mod ? (cfg.juego ? cfg.juego.titulo : '') : 'Tecnogames';
    dlg.querySelector('#dlg-t').textContent = elim ? 'Eliminar juego' : mod ? 'Añadir mod' : 'Añadir juego';
    dlg.querySelector('#dlg-l').textContent = mod ? 'Nombre del mod' : 'Nombre del juego';
    dlg.querySelector('#dlg-ok').textContent = elim ? 'Eliminar' : 'Añadir';
    inp.placeholder = mod ? 'Copia aquí el nombre del mod' : 'Escribe aquí el nombre del juego';
    how.textContent = 'Una vez escrito el nombre ' + que + ', inicia sesión en GitHub con el usuario maury3a o con el correo mauri3a@gmail.com.';
    howBtn.setAttribute('aria-expanded', 'false');
    dlg.querySelector('#dlg-h').textContent = elim
      ? 'Se quitará de la portada y se borrarán sus imágenes. Se abrirá GitHub con la petición escrita: inicia sesión con el usuario maury3a y pulsa el botón verde para confirmarla. Hasta entonces lo ocultaré en este aparato durante unas horas.'
      : mod
        ? 'Busco el enlace en Nexus Mods y lo apunto al final de la lista. Se abrirá GitHub con la petición escrita: pulsa el botón verde para enviarla.'
        : 'Busco su ficha, fecha, estudio e ilustración en Steam (si no está, en PlayStation Store) y lo añado al carrusel. Se abrirá GitHub con la petición escrita: pulsa el botón verde para enviarla.';
    inp.value = cfg.inicial || '';
    form.classList.remove('mal');
    dlg.showModal();
    if (!elim) setTimeout(function () { inp.focus(); inp.select(); }, 30);
  }

  function abierta() { return !!(dlg && dlg.open); }
  function cerrar() { if (dlg && dlg.open) dlg.close(); }

  window.TGPet = { abrir: abrir, abierta: abierta, cerrar: cerrar, limpiar: limpiar, pendientes: pendientes, eliminados: eliminados, deshacer: deshacer, descartar: descartar, vigilar: vigilar, issues: 'https://github.com/' + REPO + '/issues' };
})();
