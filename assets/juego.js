/* Tecnogames, ficha de un juego con su listado de mods. */
(function () {
  var J = window.TG_JUEGOS || [];
  var P = window.TGPet;
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var id = new URLSearchParams(location.search).get('j');
  var j = J.filter(function (x) { return x.id === id; })[0];
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('tg:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('tg:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tint(hex) {
    var n = parseInt((hex || '#12142a').slice(1), 16);
    root.style.setProperty('--r', n >> 16 & 255); root.style.setProperty('--g', n >> 8 & 255); root.style.setProperty('--b', n & 255);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = hex;
  }

  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.k); toast.k = setTimeout(function () { t.classList.remove('on'); }, ms || 1800); }
  var raddBtn = $('r-add');
  if (raddBtn) raddBtn.addEventListener('click', function () {
    if (P) P.abrir({ tipo: 'juego', alEnviar: function () { toast('Confirma la petición en GitHub con el botón verde. El juego aparecerá en la portada.', 4500); } });
  });

  if (!j) {
    $('contenido').innerHTML = '<section class="hero miss"><h1 class="title" style="--k:.6">No encuentro ese juego</h1><p class="sub">Vuelve a la portada y elígelo en el carrusel.</p><div class="cta"><a class="btn pri" href="./">Ir a la portada</a></div></section>';
    return;
  }

  LS.set('sel', j.id);
  document.title = j.titulo + ' · Tecnogames';
  tint(j.color);
  var art = $('art');
  if (j.img) { var im = new Image(); im.alt = ''; im.src = j.img; im.style.objectPosition = j.foco || '50% 50%'; im.onload = function () { im.classList.add('on'); }; art.appendChild(im); $('amb').style.backgroundImage = 'url("' + j.img + '")'; }
  else { var sc = document.createElement('div'); sc.className = 'scn on'; sc.innerHTML = window.TGScene ? window.TGScene(j.escena || 'hub') : ''; art.appendChild(sc); }

  $('h-fecha').textContent = j.fecha || '';
  $('h-gen').textContent = j.generos || '';
  var t = $('h-tit'); t.textContent = j.titulo;
  var L = j.titulo.length; t.style.setProperty('--k', L <= 14 ? .9 : L <= 20 ? .76 : L <= 26 ? .64 : .58);
  $('h-sub').textContent = j.sub || '';

  /* botones */
  var favs = LS.get('favs', {});
  var cta = '';
  if (j.guia && j.guia !== 'pronto') cta += '<a class="btn pri" href="' + esc(j.guia) + '"><span class="tri" aria-hidden="true"></span>Ver guía</a>';
  if (j.steam) cta += '<a class="btn gh" href="https://store.steampowered.com/app/' + j.steam + '/" target="_blank" rel="noopener">Ver en Steam <svg class="i" style="width:16px;height:16px"><use href="#i-out"/></svg></a>';
  cta += '<button class="cb" id="b-fav" type="button" aria-pressed="' + (favs[j.id] ? 'true' : 'false') + '" title="Favorito"><svg class="i"><use href="#i-heart"/></svg><span class="sr">Marcar como favorito</span></button>';
  $('cta').innerHTML = cta;
  $('b-fav').addEventListener('click', function () {
    if (favs[j.id]) delete favs[j.id]; else favs[j.id] = 1;
    LS.set('favs', favs); this.setAttribute('aria-pressed', favs[j.id] ? 'true' : 'false');
  });
  var ctaEl = $('cta');
  var bDel = document.createElement('button');
  bDel.type = 'button'; bDel.className = 'cb soft del'; bDel.title = 'Eliminar juego';
  bDel.innerHTML = '<svg class="i"><use href="#i-trash"/></svg><span class="sr">Eliminar juego</span>';
  bDel.addEventListener('click', eliminarJuego);
  ctaEl.appendChild(bDel);
  function eliminarJuego() {
    if (!P) return;
    P.abrir({ tipo: 'eliminar', juego: j, alEnviar: function () { toast('Confirma la petición en GitHub con el botón verde. ' + j.titulo + ' se quitará de la portada.', 4500); setTimeout(function () { location.href = './'; }, 2200); } });
  }
  if (window.TGExtras) TGExtras.fondo(j, art);

  /* ficha */
  $('f-desc').textContent = j.desc || '';
  if (window.TGExtras) TGExtras.duracion(j, $('f-dur'));
  $('f-dl').innerHTML = (j.ficha || []).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') +
    (j.guia && j.guia !== 'pronto' ? '<dt>Guía en Tecnogames</dt><dd><a href="' + esc(j.guia) + '">Abrir la guía completa</a></dd>' : '') +
    (j.steam ? '<dt>Tienda</dt><dd><a href="https://store.steampowered.com/app/' + j.steam + '/" target="_blank" rel="noopener">Página en Steam</a></dd>' : '');

  /* reseñas de Steam (sin spoilers) y nota de Metacritic: data/resenas.js, lo mantiene la Action resenas.yml */
  (function () {
    var box = $('rv'); if (!box) return;
    var d = (window.TG_RESENAS || {})['juego:' + j.id] || null;
    var ico = function (n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
    var num = function (n) { try { return Number(n).toLocaleString('es-ES'); } catch (e) { return String(n); } };
    function clase(r) { if (r.p == null) return /negativ/i.test(r.d) ? 'mal' : /positiv/i.test(r.d) ? 'ok' : 'mix'; return r.p >= 70 ? 'ok' : r.p >= 40 ? 'mix' : 'mal'; }
    function carta(r, i) {
      var pri = i === 0, meta = [r.h ? r.h + ' jugadas' : '', r.f || '', r.en ? 'traducida' : ''].filter(Boolean).join(' · ');
      return '<article class="rc' + (pri ? ' pri' : '') + (r.ok ? '' : ' neg') + '">' +
        (pri ? '<span class="rp">' + ico('up', r.ok ? '' : 'flip') + (r.ok ? 'Recomendado' : 'No recomendado') + '</span>' : '') +
        '<p class="rq">' + esc(r.t) + '</p><footer class="rf"><img class="av" src="' + esc(r.a) + '" alt="" width="36" height="36" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'">' +
        '<div class="rn"><b>' + esc(r.u) + '</b><small>' + (pri ? '' : '<span class="rth ' + (r.ok ? 'si' : 'no') + '" title="' + (r.ok ? 'Recomendado' : 'No recomendado') + '">' + ico('up', r.ok ? '' : 'flip') + '</span>') + esc(meta) + '</small></div></footer></article>';
    }
    var s = d && d.s, m = d && d.m, h = '';
    h += '<div class="rvh"><div class="rvt">' + (s ? '<span class="rvs ' + clase(s) + '" title="' + esc(s.t ? num(s.t) + ' reseñas en Steam' : 'Reseñas en Steam') + '"><i></i><span><b>' + esc(s.d) + '</b><small>Steam' + (s.p != null ? ' · ' + s.p + ' %' : '') + '</small></span></span>' :
      '<span class="rvs"><span><b>Reseñas de Steam</b><small>Las más recientes, sin spoilers</small></span></span>') + '</div>';
    if (m) h += '<a class="mc ' + (m.n >= 75 ? 'alta' : m.n >= 50 ? 'media' : 'baja') + '"' + (m.u ? ' href="' + esc(m.u) + '" target="_blank" rel="noopener"' : '') + ' title="Nota en Metacritic"><b>' + m.n + '</b><small>Metacritic</small></a>';
    h += '</div>';
    if (d && d.r && d.r.length) {
      h += '<div class="rvl" tabindex="0" aria-label="Reseñas recientes">' + d.r.map(carta).join('') + '</div>';
      h += '<p class="rvf">' + (s ? 'Reseñas más recientes de Steam, sin spoilers. ' : '') + (d.appid || j.steam ? '<a href="https://steamcommunity.com/app/' + esc(d.appid || j.steam) + '/reviews/?browsefilter=mostrecent" target="_blank" rel="noopener">Ver más en Steam</a>' : '') + '</p>';
    } else {
      var t = d ? 'Aún no hay reseñas que mostrar' : 'Buscando reseñas…';
      var x = d ? 'Solo se enseñan reseñas con contenido y sin spoilers. Se vuelve a mirar solo cada pocas horas.' : 'Se actualizan solas cada pocas horas. Si acabas de añadir el juego, tardan un poco en aparecer.';
      h += '<div class="rvn"><b>' + t + '</b><span>' + x + '</span></div>';
    }
    box.innerHTML = h; box.hidden = false;
    $('fgrid').classList.add('con');
  })();

  /* mods */
  var FUENTES = { 'nexusmods.com': 'Nexus Mods', 'steamcommunity.com': 'Steam Workshop', 'github.com': 'GitHub', 'moddb.com': 'ModDB', 'thunderstore.io': 'Thunderstore', 'gamebanana.com': 'GameBanana', 'curseforge.com': 'CurseForge' };
  function fuente(u) {
    try { var h = new URL(u).hostname.replace(/^www\./, ''); for (var k in FUENTES) if (h === k || h.slice(-k.length - 1) === '.' + k) return FUENTES[k]; return h; } catch (e) { return ''; }
  }
  var mods = j.mods || [];
  if (P) { P.limpiar(J); P.vigilar(); }
  function pintarMods() {
    var pend = P ? P.pendientes('mod', j.id) : [];
    $('n-mods').textContent = mods.length;
    $('m-empty').hidden = !!(mods.length || pend.length);
    $('copy').hidden = !mods.length;
    $('m-list').innerHTML = mods.map(function (m) {
      var tags = m.sinEnlace ? [] : [fuente(m.url)];
      if (m.version) tags.push('Versión ' + m.version);
      if (m.autor) tags.push('De ' + m.autor);
      var h = '<li class="mod"><div class="mc"><a class="mn" href="' + esc(m.url) + '" target="_blank" rel="noopener">' + esc(m.nombre) + ' <svg class="i"><use href="#i-out"/></svg></a>';
      h += '<div class="tags">' + tags.filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') +
        (m.sinEnlace ? '<span class="w">Enlace sin confirmar: abre una búsqueda</span>' : '') +
        (m.aprox ? '<span class="w">Coincidencia aproximada</span>' : '') + '</div>';
      if (m.nota) h += '<p>' + esc(m.nota) + '</p>';
      if (m.resumen) h += '<p>' + esc(m.resumen) + '</p>';
      if (m.requiere && m.requiere.length) h += '<p>Necesita: ' + esc(m.requiere.join(', ')) + '</p>';
      h += '</div>';
      if (m.img && /^https:\/\//.test(m.img)) h += '<img class="mt" src="' + esc(m.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">';
      return h + '</li>';
    }).join('') + pend.map(function (p) {
      return '<li class="mod pend"><div class="mc"><span class="mn">' + esc(p.nombre) + '</span><div class="tags"><span><i class="spin s" aria-hidden="true"></i> ' +
        (Date.now() - p.t > 15 * 60 * 1000 ? 'Sin respuesta todavía: revisa la petición en GitHub' : 'Buscando el enlace en Nexus Mods…') + '</span></div></div></li>';
    }).join('');
  }
  $('m-empty').textContent = 'Todavía no hay mods en esta lista. Pulsa «Añadir mod» para apuntar el primero.';
  pintarMods();
  function anadirMod() {
    if (!P) return;
    abrir('mods', true);
    P.abrir({ tipo: 'mod', juego: j, alEnviar: function () { pintarMods(); toast('Confirma la petición en GitHub con el botón verde', 4500); } });
  }
  $('add-mod').addEventListener('click', anadirMod);
  $('copy').addEventListener('click', function () {
    var txt = j.titulo + ': mods\n' + mods.map(function (m, i) { return (i + 1) + '. ' + m.nombre + (m.version ? ' (' + m.version + ')' : '') + ' — ' + m.url; }).join('\n');
    var ok = function () { toast('Lista copiada'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, fallback); else fallback();
    function fallback() { var a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) {} a.remove(); }
  });

  /* pestañas: #mods abre el listado */
  function abrir(cual, push) {
    var m = cual === 'mods';
    $('t-ficha').setAttribute('aria-selected', m ? 'false' : 'true');
    $('t-mods').setAttribute('aria-selected', m ? 'true' : 'false');
    $('ficha').hidden = m; $('mods').hidden = !m;
    if (push) history.replaceState(null, '', m ? '#mods' : '#ficha');
  }
  $('t-ficha').addEventListener('click', function () { abrir('ficha', true); });
  $('t-mods').addEventListener('click', function () { abrir('mods', true); });
  window.addEventListener('hashchange', function () { abrir(location.hash === '#mods' ? 'mods' : 'ficha'); });
  abrir(location.hash === '#mods' ? 'mods' : 'ficha');
  if (location.hash === '#mods') setTimeout(function () { var y = $('t-mods').getBoundingClientRect().top + window.pageYOffset - 12; if (y > window.innerHeight * .45) window.scrollTo(0, y); }, 60);

  var gui = window.TGExtras ? TGExtras.guias(j, $('t-guias'), toast) : null;
  var notas = window.TGNotas ? TGNotas.iniciar(j, $('t-notas'), toast) : null;

  /* teclado y mando: B o Escape vuelve a la portada, izquierda/derecha cambian de pestaña */
  document.addEventListener('keydown', function (e) {
    if ((P && P.abierta()) || (gui && gui.abierta()) || (notas && notas.abierta())) return;
    var a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') { e.preventDefault(); location.href = './'; }
    else if (e.key === 'ArrowRight') abrir('mods', true);
    else if (e.key === 'ArrowLeft') abrir('ficha', true);
  });
  var prev = [];
  function pad() {
    var gps = navigator.getGamepads ? navigator.getGamepads() : [], gp = null;
    for (var i = 0; i < gps.length; i++) if (gps[i]) { gp = gps[i]; break; }
    if (gp) {
      var b = gp.buttons.map(function (x) { return x.pressed; });
      var press = function (k) { return b[k] && !prev[k]; };
      if (P && P.abierta()) { if (press(1)) P.cerrar(); prev = b; requestAnimationFrame(pad); return; }
      if (gui && gui.abierta()) { if (press(1)) gui.cerrar(); prev = b; requestAnimationFrame(pad); return; }
      if (notas && notas.abierta()) { prev = b; requestAnimationFrame(pad); return; }
      if (press(1)) location.href = './';
      if (press(3)) anadirMod();
      if (press(2)) gui && gui.abrir();
      if (press(15) || press(5)) abrir('mods', true);
      if (press(14) || press(4)) abrir('ficha', true);
      if (press(13)) window.scrollBy({ top: 160, behavior: 'smooth' });
      if (press(12)) window.scrollBy({ top: -160, behavior: 'smooth' });
      prev = b;
    }
    requestAnimationFrame(pad);
  }
  window.addEventListener('gamepadconnected', function () { requestAnimationFrame(pad); }, { once: true });
})();
