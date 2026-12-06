/* Tecnogames, ficha de juego: duración (HowLongToBeat), tráiler de fondo y guías de internet.
   Los datos salen de data/juegos.js: j.hltb, j.trailer y j.guias. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Number(n).toLocaleString('es-ES'); }
  function horas(h) { return String(h).replace('.', ',') + ' h'; }
  function ls(k, d) { try { var v = localStorage.getItem('tg:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem('tg:' + k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- duración ---------- */
  function duracion(j, el) {
    var url = 'https://howlongtobeat.com/?q=' + encodeURIComponent(j.titulo);
    var h = j.hltb;
    if (!h || !h.horas) {
      el.innerHTML = '<h3>Duración</h3><p class="src">Todavía no tengo la duración de este juego. <a href="' + esc(url) + '" target="_blank" rel="noopener">Búscala en HowLongToBeat</a> o pídemela en el chat.</p>';
      return;
    }
    var e = ['Historia principal', 'Historia y extras', 'Completista'], max = h.horas[2] || 1;
    var html = '<h3>Duración</h3><div class="dgrid">' + h.horas.map(function (x, i) {
      return '<div class="dc"><b>' + horas(x) + '</b><span>' + e[i] + '</span><i style="--w:' + Math.max(6, Math.round(x / max * 100)) + '%"></i></div>';
    }).join('') + '</div>';
    if (h.dlc && h.dlc.length) {
      html += '<ul class="dlc">' + h.dlc.map(function (d) {
        return '<li><span>' + esc(d.n) + '</span><em>' + d.h.map(function (x) { return String(x).replace('.', ','); }).join(' · ') + ' h</em></li>';
      }).join('') + '</ul>';
    }
    html += '<p class="src">Medias de los jugadores según <a href="' + esc(url) + '" target="_blank" rel="noopener">HowLongToBeat</a> (consultado el 6 dic 2026).</p>';
    el.innerHTML = html;
  }

  /* ---------- tráiler de fondo ---------- */
  var ytCargando = null;
  function cargarYT() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytCargando) return ytCargando;
    ytCargando = new Promise(function (ok, mal) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); ok(); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = function () { mal(new Error('yt')); };
      document.head.appendChild(s);
      setTimeout(function () { mal(new Error('tiempo')); }, 9000);
    });
    return ytCargando;
  }

  /* Tráiler de fondo: empieza a los 2 s, siempre sin sonido y sin controles de YouTube.
     Se amplía para recortar los bordes (título, logo) y el bucle lo hace la propia página,
     así YouTube no enseña flechas de anterior/siguiente ni la pantalla final.
     Devuelve { destroy() } para quitarlo al cambiar de juego. */
  function fondo(j, art) {
    var ctl = { destroy: function () {} };
    var t = j && j.trailer;
    if (!t || !t.id || !art) return ctl;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return ctl;
    var c = navigator.connection; if (c && c.saveData) return ctl;
    var box = null, player = null, vivo = true, ini = null, espera = null, bucle = null, empezado = false, muestra = null;

    function ajustar() {
      if (!box || !player || !player.getIframe) return;
      var f = player.getIframe(); if (!f) return;
      /* El icono de YouTube sale justo en el centro del reproductor: se amplía y se desplaza para que ese centro quede fuera de la vista */
      var cw = art.clientWidth, ch = art.clientHeight, w = Math.max(cw * 2.3, ch * 16 / 9 * 1.4), h = w * 9 / 16;
      f.style.width = w + 'px'; f.style.height = h + 'px';
      f.style.transform = 'none'; f.style.left = (cw - w) + 'px'; f.style.top = ((ch - h) / 2) + 'px';
    }
    /* El icono de YouTube sale cuando se llama a play/pause por API: se oculta el vídeo antes y se muestra pasado un rato */
    function ocultar() { clearTimeout(muestra); if (box) box.classList.remove('on'); }
    function revelar() { clearTimeout(muestra); muestra = setTimeout(function () { if (vivo && box && !document.hidden) box.classList.add('on'); }, 1300); }
    function visibilidad() {
      if (!player || !player.pauseVideo || !empezado) return;
      ocultar();
      if (document.hidden) player.pauseVideo(); else player.playVideo();
    }
    function quitar() {
      if (!vivo) return;
      vivo = false; clearTimeout(ini); clearTimeout(espera); clearTimeout(muestra); clearInterval(bucle);
      window.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', visibilidad);
      var b = box, p = player; box = null; player = null;
      if (b) { b.classList.remove('on'); }
      setTimeout(function () { try { if (p && p.destroy) p.destroy(); } catch (e) {} if (b && b.parentNode) b.parentNode.removeChild(b); }, 700);
    }
    ctl.destroy = quitar;

    function arrancar() {
      if (!vivo) return;
      cargarYT().then(function () {
        if (!vivo) return;
        box = document.createElement('div'); box.className = 'vid'; box.setAttribute('aria-hidden', 'true');
        var d = document.createElement('div'); box.appendChild(d); art.appendChild(box);
        espera = setTimeout(quitar, 12000);
        player = new YT.Player(d, {
          videoId: t.id, host: 'https://www.youtube-nocookie.com',
          playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1, cc_load_policy: 0, origin: location.origin },
          events: {
            onReady: function (e) { e.target.mute(); ajustar(); },
            onStateChange: function (e) {
              if (!vivo || !box) return;
              if (e.data === 1) {
                if (!empezado) { empezado = true; clearTimeout(espera); ajustar(); }
                if (!box.classList.contains('on')) revelar();
                if (!bucle) bucle = setInterval(function () {
                  try { var d2 = player.getDuration(); if (d2 > 5 && player.getCurrentTime() >= d2 - 0.7) player.seekTo(0, true); } catch (er) {}
                }, 400);
              } else if (e.data === 0) { ocultar(); player.seekTo(0, true); player.playVideo(); }
              else if (e.data === 2 && empezado) { ocultar(); if (!document.hidden) player.playVideo(); }
            },
            onError: function () { quitar(); }
          }
        });
        window.addEventListener('resize', ajustar);
        document.addEventListener('visibilitychange', visibilidad);
      }).catch(function () { quitar(); });
    }
    ini = setTimeout(arrancar, 2000);
    return ctl;
  }

  /* ---------- guías oficiales de internet ---------- */
  var dlg = null, estado = { filtro: 'todas', sel: null, bot: false };
  function frase(j, g) {
    return 'Convierte la guía de ' + g.fuente + ' de ' + j.titulo + ' (' + g.url + ') en guía oficial de Tecnogames, con el mismo formato que la de Star Ocean y con todo su contenido reescrito con mis palabras' + (g.idioma === 'EN' ? ' y traducido entero al español.' : '.');
  }
  function copiar(txt, ok) {
    var fin = function () { if (ok) ok(); };
    var viejo = function () { var a = document.createElement('textarea'); a.value = txt; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); fin(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(fin, viejo); else viejo();
  }

  function guias(origen, abrirBtn, toast) {
    var pedidas = ls('conv', {});
    var lista, max, mejor, j;
    function datos() {
      j = typeof origen === 'function' ? origen() : origen;
      lista = ((j && j.guias) || []).slice();
      var medidas = lista.filter(function (g) { return g.palabras != null; });
      max = medidas.reduce(function (m, g) { return Math.max(m, g.palabras); }, 1);
      mejor = medidas.slice().sort(function (a, b) { return b.palabras - a.palabras; })[0];
    }

    function crear() {
      dlg = document.createElement('dialog'); dlg.className = 'gdlg'; dlg.setAttribute('aria-labelledby', 'g-t');
      dlg.innerHTML = '<div class="gin"><header class="ghd"><div><p class="dk" id="g-k"></p><h2 id="g-t">Guías oficiales de internet</h2></div><div class="gha"><button type="button" class="btn gh sm" id="g-bot"><svg class="i" aria-hidden="true"><use href="#i-bot"/></svg><span>Tecnobot</span></button><button type="button" class="gx" id="g-x" aria-label="Cerrar"><svg class="i"><use href="#i-x"/></svg></button></div></header><div class="gbody" id="g-b"></div></div>';
      document.body.appendChild(dlg);
      dlg.querySelector('#g-x').addEventListener('click', function () { dlg.close(); });
      dlg.querySelector('#g-bot').addEventListener('click', function () { estado.bot = !estado.bot; estado.sel = null; pintar(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', function () { estado.sel = null; });
    }

    function pintar() {
      datos();
      var b = dlg.querySelector('#g-b'), h = '';
      dlg.querySelector('#g-k').textContent = j.titulo;
      var bt = dlg.querySelector('#g-bot');
      bt.querySelector('span').textContent = estado.bot ? 'Guías' : 'Tecnobot';
      bt.querySelector('use').setAttribute('href', estado.bot ? '#i-book' : '#i-bot');
      dlg.querySelector('#g-t').textContent = estado.bot ? 'Tecnobot' : 'Guías oficiales de internet';
      b.classList.toggle('tbmode', !!estado.bot);
      if (estado.bot && window.TGBot) { TGBot.montar(b, j); return; }
      if (j.guia && j.guia !== 'pronto') h += '<div class="gbn"><b>Este juego ya tiene guía oficial de Tecnogames.</b> <a href="' + esc(j.guia) + '">Abrirla</a></div>';
      if (!lista.length) {
        var f = 'Busca las guías de internet de ' + j.titulo + ', mide cuántas palabras tiene cada una y añádelas a Tecnogames.';
        b.innerHTML = h + '<p class="gmsg">Todavía no he buscado guías de este juego. Hay que leerlas una a una para medirlas, así que me lo tienes que pedir en el chat.</p><div class="gact"><button type="button" class="btn pri sm" id="g-cp">Copiar la petición</button></div><p class="gmsg gsm" id="g-ok"></p>';
        b.querySelector('#g-cp').addEventListener('click', function () { copiar(f, function () { b.querySelector('#g-ok').textContent = 'Copiada. Pégala en el chat con Claude.'; }); });
        return;
      }
      h += '<p class="gmsg">He contado las palabras de cada guía recorriendo todas sus páginas (' + esc(j.guiasFecha || 'dic 2026') + '). Cuantas más palabras, más completa. <b>≈</b> indica una estimación porque la web no me dejó leerla entera.</p>';
      h += '<div class="gfil" role="group" aria-label="Filtrar guías">' + [['todas', 'Todas'], ['ES', 'En español'], ['EN', 'En inglés']].map(function (x) {
        return '<button type="button" class="gchip" data-f="' + x[0] + '" aria-pressed="' + (estado.filtro === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>';
      var vis = lista.filter(function (g) { return estado.filtro === 'todas' || g.idioma === estado.filtro; });
      vis.sort(function (a, b) { return (b.palabras == null ? -1 : b.palabras) - (a.palabras == null ? -1 : a.palabras); });
      h += '<ol class="glist">' + vis.map(function (g, i) {
        var sel = estado.sel === g.url, w = g.palabras;
        var pedida = (pedidas[j.id] || []).indexOf(g.url) >= 0;
        var s = '<li class="gr' + (sel ? ' sel' : '') + '"><button type="button" class="grb" data-u="' + esc(g.url) + '" aria-expanded="' + sel + '">' +
          '<span class="gn">' + (w == null ? '·' : i + 1) + '</span>' +
          '<span class="gm"><span class="gf">' + esc(g.fuente) + '<em>' + esc(g.idioma) + '</em>' + (mejor && g === mejor ? '<strong class="gbd">La más completa</strong>' : '') + (pedida ? '<strong class="gbd p">Conversión pedida</strong>' : '') + '</span>' +
          '<span class="gt">' + esc(g.titulo) + '</span></span>' +
          '<span class="gw"><b>' + (w == null ? 'Sin medir' : (g.est ? '≈ ' : '') + num(w) + ' palabras') + '</b><small>' + (g.paginas ? g.paginas + (g.paginas === 1 ? ' página' : ' páginas') : '') + '</small>' +
          (w == null ? '' : '<i style="--w:' + Math.max(1.5, Math.round(w / max * 1000) / 10) + '%"></i>') + '</span></button>';
        if (sel) {
          s += '<div class="gdet">' + (g.nota ? '<p>' + esc(g.nota) + '</p>' : '') +
            '<div class="gact"><a class="btn gh sm" href="' + esc(g.url) + '" target="_blank" rel="noopener">Abrir la guía <svg class="i" style="width:16px;height:16px"><use href="#i-out"/></svg></a>' +
            '<button type="button" class="btn pri sm" data-c="' + esc(g.url) + '">Convertir guía en oficial de Tecnogames</button></div>' +
            '<div class="gconv" id="g-cv" hidden></div></div>';
        }
        return s + '</li>';
      }).join('') + '</ol>';
      h += '<p class="gmsg gsm">«Convertir» rehace la guía con mis palabras, sin copiar su texto ni sus capturas, con el formato de la guía de Star Ocean. Si está en inglés, se traduce entera al español.</p>';
      b.innerHTML = h;
      Array.prototype.forEach.call(b.querySelectorAll('.gchip'), function (c) { c.addEventListener('click', function () { estado.filtro = c.getAttribute('data-f'); estado.sel = null; pintar(); }); });
      Array.prototype.forEach.call(b.querySelectorAll('.grb'), function (c) {
        c.addEventListener('click', function () { var u = c.getAttribute('data-u'); estado.sel = estado.sel === u ? null : u; pintar(); var n = dlg.querySelector('.gr.sel'); if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      });
      Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (c) {
        c.addEventListener('click', function () {
          var u = c.getAttribute('data-c'), g = lista.filter(function (x) { return x.url === u; })[0], t = frase(j, g);
          var cv = b.querySelector('#g-cv'); cv.hidden = false;
          cv.innerHTML = '<p>Para convertirla tengo que leerla entera y reescribirla, y eso lo hago contigo en el chat. He copiado esta frase: pégala allí.</p><blockquote>' + esc(t) + '</blockquote><button type="button" class="btn gh sm" id="g-c2">Copiar otra vez</button>';
          cv.querySelector('#g-c2').addEventListener('click', function () { copiar(t, function () { toast('Frase copiada'); }); });
          copiar(t, function () { toast('Frase copiada: pégala en el chat con Claude', 3200); });
          var p = pedidas[j.id] || []; if (p.indexOf(u) < 0) { p.push(u); pedidas[j.id] = p; lsSet('conv', pedidas); }
        });
      });
    }

    abrirBtn.addEventListener('click', function () { if (!dlg) crear(); estado.sel = null; estado.filtro = 'todas'; estado.bot = false; pintar(); dlg.showModal(); });
    return { abierta: function () { return !!(dlg && dlg.open); }, cerrar: function () { if (dlg && dlg.open) dlg.close(); }, abrir: function () { abrirBtn.click(); } };
  }

  window.TGExtras = { duracion: duracion, fondo: fondo, guias: guias };
})();
