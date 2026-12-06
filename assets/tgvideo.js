/* Tecnogames: tráilers que se reproducen solos y sin los controles de YouTube.
   TGV.fondo(caja, tráiler, opciones) pone el vídeo como fondo de una caja (position: relative), sin sonido, en bucle.
   TGV.modal(cuerpo, tráiler, título) lo abre grande con sonido y con controles propios (pausa, sonido y reinicio).
   El reproductor de YouTube se carga con controls=0 y bucle por parámetro, y queda tapado por una capa que no deja
   tocarlo, así nunca salen sus botones, su título ni los vídeos sugeridos. Devuelve { destroy() } para quitarlo. */
(function () {
  'use strict';
  var cargando = null;
  function cargarYT() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (cargando) return cargando;
    cargando = new Promise(function (ok, mal) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (typeof prev === 'function') prev(); ok(); };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
        s.onerror = function () { cargando = null; mal(new Error('yt')); };
        document.head.appendChild(s);
      }
      setTimeout(function () { if (!(window.YT && window.YT.Player)) { cargando = null; mal(new Error('tiempo')); } else ok(); }, 9000);
    });
    return cargando;
  }
  function idDe(t) {
    if (!t) return '';
    if (typeof t === 'string') return t;
    return (!t.tipo || t.tipo === 'youtube') ? (t.id || '') : '';
  }
  function reducir() {
    var c = navigator.connection;
    return !!((window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || (c && c.saveData));
  }
  function ico(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; }
  var I = {
    play: ico('<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>'),
    pausa: ico('<path d="M8 5v14M16 5v14"/>'),
    sonido: ico('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
    mudo: ico('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
    otra: ico('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>')
  };

  /* ---------- vídeo de fondo ---------- */
  /* Igual que el tráiler de fondo de las fichas: se amplía para recortar bordes y el icono central de YouTube,
     se oculta mientras carga o cambia de estado y se enseña pasado un momento, y el bucle lo hace la propia página. */
  function fondo(host, trailer, o) {
    o = o || {};
    var ctl = { destroy: function () {}, mudo: true, silenciar: function () {} };
    var id = idDe(trailer);
    if (!host || !id || reducir()) return ctl;
    var vivo = true, caja = document.createElement('div'), pl = null, ini = null, espera = null, muestra = null, bucle = null, snd = null, empezado = false;
    caja.className = 'tgv' + (o.clase ? ' ' + o.clase : ''); caja.setAttribute('aria-hidden', 'true');
    var d = document.createElement('div'); caja.appendChild(d);
    function ocultar() { clearTimeout(muestra); caja.classList.remove('on'); }
    function revelar() { clearTimeout(muestra); muestra = setTimeout(function () { if (vivo && !document.hidden) caja.classList.add('on'); }, 1300); }
    function visibilidad() {
      if (!pl || !pl.pauseVideo || !empezado) return;
      ocultar();
      if (document.hidden) pl.pauseVideo(); else pl.playVideo();
    }
    function quitar() {
      if (!vivo) return; vivo = false;
      clearTimeout(ini); clearTimeout(espera); clearTimeout(muestra); clearInterval(bucle);
      window.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', visibilidad);
      var p = pl, b = caja, s = snd; pl = null; snd = null;
      b.classList.remove('on');
      if (s && s.parentNode) s.parentNode.removeChild(s);
      setTimeout(function () { try { if (p && p.destroy) p.destroy(); } catch (e) {} if (b.parentNode) b.parentNode.removeChild(b); }, 700);
    }
    ctl.destroy = quitar;
    function ajustar() {
      if (!pl || !pl.getIframe) return;
      var f = pl.getIframe(); if (!f) return;
      var cw = host.clientWidth, ch = host.clientHeight; if (!cw || !ch) return;
      /* el icono de YouTube sale en el centro del reproductor: se amplía y se desplaza para dejar ese centro fuera de la vista */
      var w = Math.max(cw * 2.3, ch * 16 / 9 * 1.4), h = w * 9 / 16;
      f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.left = (cw - w) + 'px'; f.style.top = ((ch - h) / 2) + 'px';
    }
    ctl.silenciar = function (m) {
      ctl.mudo = !!m;
      try { if (pl) { if (m) pl.mute(); else { pl.unMute(); pl.setVolume(70); } } } catch (e) {}
      if (snd) { snd.innerHTML = m ? I.mudo : I.sonido; snd.setAttribute('aria-pressed', m ? 'false' : 'true'); snd.setAttribute('aria-label', m ? 'Activar el sonido' : 'Quitar el sonido'); }
    };
    function arrancar() {
      if (!vivo) return;
      cargarYT().then(function () {
        if (!vivo) return;
        host.appendChild(caja);
        espera = setTimeout(quitar, 12000);
        pl = new YT.Player(d, {
          videoId: id, host: 'https://www.youtube-nocookie.com',
          playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1, cc_load_policy: 0, origin: location.origin },
          events: {
            onReady: function (e) { e.target.mute(); ajustar(); },
            onStateChange: function (e) {
              if (!vivo) return;
              if (e.data === 1) {
                if (!empezado) { empezado = true; clearTimeout(espera); ajustar(); if (o.alListo) o.alListo(ctl); }
                if (!caja.classList.contains('on')) revelar();
                if (!bucle) bucle = setInterval(function () {
                  try { var t = pl.getDuration(); if (t > 5 && pl.getCurrentTime() >= t - 0.7) pl.seekTo(0, true); } catch (er) {}
                }, 400);
              } else if (e.data === 0) { ocultar(); pl.seekTo(0, true); pl.playVideo(); }
              else if (e.data === 2 && empezado) { ocultar(); if (!document.hidden) pl.playVideo(); }
            },
            onError: function () { quitar(); }
          }
        });
        window.addEventListener('resize', ajustar);
        document.addEventListener('visibilitychange', visibilidad);
        if (o.sonido) {
          snd = document.createElement('button'); snd.type = 'button'; snd.className = 'tgv-snd';
          snd.innerHTML = I.mudo; snd.setAttribute('aria-pressed', 'false'); snd.setAttribute('aria-label', 'Activar el sonido');
          snd.addEventListener('click', function (ev) { ev.stopPropagation(); ctl.silenciar(!ctl.mudo); });
          host.appendChild(snd);
        }
      }).catch(function () { quitar(); });
    }
    ini = setTimeout(arrancar, o.retraso == null ? 700 : o.retraso);
    return ctl;
  }

  /* ---------- ventana grande, con controles propios ---------- */
  function modal(cuerpo, trailer, titulo) {
    var ctl = { destroy: function () {} };
    var id = idDe(trailer);
    if (!cuerpo || !id) return ctl;
    cuerpo.innerHTML = '';
    cuerpo.classList.add('tgv-m');
    var d = document.createElement('div'); d.className = 'tgv-p'; var dd = document.createElement('div'); d.appendChild(dd); cuerpo.appendChild(d);
    var vel = document.createElement('div'); vel.className = 'tgv-vel'; vel.innerHTML = '<span>' + I.play.replace('width="18" height="18"', 'width="46" height="46"') + '</span>'; cuerpo.appendChild(vel);
    var tapa = document.createElement('button'); tapa.type = 'button'; tapa.className = 'tgv-tapa'; tapa.setAttribute('aria-label', 'Pausar o reanudar el tráiler de ' + (titulo || 'este juego'));
    cuerpo.appendChild(tapa);
    var bar = document.createElement('div'); bar.className = 'tgv-bar';
    bar.innerHTML = '<button type="button" data-a="p" aria-label="Pausar">' + I.pausa + '</button><button type="button" data-a="s" aria-label="Quitar el sonido">' + I.sonido + '</button><button type="button" data-a="r" aria-label="Ver otra vez">' + I.otra + '</button>';
    cuerpo.appendChild(bar);
    var pl = null, vivo = true, estado = -1, mudo = false;
    function pintarBtn() {
      var bp = bar.querySelector('[data-a=p]'), bs = bar.querySelector('[data-a=s]');
      var rep = estado === 1;
      bp.innerHTML = rep ? I.pausa : I.play; bp.setAttribute('aria-label', rep ? 'Pausar' : 'Reproducir');
      bs.innerHTML = mudo ? I.mudo : I.sonido; bs.setAttribute('aria-label', mudo ? 'Activar el sonido' : 'Quitar el sonido');
    }
    function alternar() { if (!pl) return; try { if (estado === 1) pl.pauseVideo(); else pl.playVideo(); } catch (e) {} }
    tapa.addEventListener('click', alternar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !pl) return;
      var a = b.dataset.a;
      try {
        if (a === 'p') alternar();
        else if (a === 's') { mudo = !mudo; if (mudo) pl.mute(); else { pl.unMute(); pl.setVolume(80); } pintarBtn(); }
        else if (a === 'r') { pl.seekTo(0, true); pl.playVideo(); }
      } catch (er) {}
    });
    ctl.destroy = function () { vivo = false; try { if (pl && pl.destroy) pl.destroy(); } catch (e) {} cuerpo.classList.remove('tgv-m'); cuerpo.innerHTML = ''; };
    cargarYT().then(function () {
      if (!vivo) return;
      pl = new YT.Player(dd, {
        videoId: id, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1, cc_load_policy: 0, origin: location.origin },
        events: {
          onReady: function (e) { try { e.target.playVideo(); } catch (er) {} },
          onStateChange: function (e) {
            estado = e.data; pintarBtn();
            if (e.data === 1) { d.classList.add('on'); vel.classList.remove('on'); }
            else if (e.data === 2 || e.data === 0) { vel.classList.add('on'); }
          },
          onError: function () {
            if (!vivo) return;
            cuerpo.classList.remove('tgv-m');
            cuerpo.innerHTML = '<p class="tgv-err">No se ha podido cargar el tráiler aquí. <a href="https://www.youtube.com/watch?v=' + encodeURIComponent(id) + '" target="_blank" rel="noopener">Ábrelo en YouTube</a>.</p>';
          }
        }
      });
    }).catch(function () {
      if (vivo) cuerpo.innerHTML = '<p class="tgv-err">No se ha podido cargar el tráiler aquí. <a href="https://www.youtube.com/watch?v=' + encodeURIComponent(id) + '" target="_blank" rel="noopener">Ábrelo en YouTube</a>.</p>';
    });
    pintarBtn();
    return ctl;
  }

  var actual = null;
  function abrir(cuerpo, trailer, titulo) { cerrar(); actual = modal(cuerpo, trailer, titulo); return actual; }
  function cerrar() { if (actual) { try { actual.destroy(); } catch (e) {} actual = null; } }
  window.TGV = { fondo: fondo, modal: abrir, cerrar: cerrar, idDe: idDe };
})();
