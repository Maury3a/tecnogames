/* Tecnogames: Tecnobot, el asistente de preguntas de cada juego (Gemini).
   La clave de API la pega la persona una sola vez y se guarda solo en ese aparato (localStorage). Nunca está en el repositorio. */
(function () {
  'use strict';
  var API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  var KEY = 'tg:gkey', SIN_BUSQUEDA = 'tg:gsin';
  var MODELOS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  var historial = {};
  var MAX_MSG = 40;
  function cargar(id) {
    if (historial[id]) return historial[id];
    var h = [];
    try { h = JSON.parse(get('tg:bot:' + id) || '[]'); if (!Array.isArray(h)) h = []; } catch (e) { h = []; }
    return (historial[id] = h);
  }
  function guardar(id) {
    var h = historial[id] || [];
    if (h.length > MAX_MSG) h.splice(0, h.length - MAX_MSG);
    set('tg:bot:' + id, h.length ? JSON.stringify(h) : null);
  }

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }

  /* texto del modelo a HTML seguro: negritas, listas y enlaces */
  function formato(t) {
    var lineas = esc(t).split(/\n/), out = [], lista = false;
    lineas.forEach(function (l) {
      var m = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { if (!lista) { out.push('<ul>'); lista = true; } out.push('<li>' + m[1] + '</li>'); return; }
      if (lista) { out.push('</ul>'); lista = false; }
      if (l.trim()) out.push('<p>' + l + '</p>');
    });
    if (lista) out.push('</ul>');
    return out.join('').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*?)\*/g, '<i>$1</i>').replace(/\*/g, '').replace(/(https?:\/\/[^\s<)"]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }

  /* guías que se le pasan al modelo: primero en español, luego las más largas */
  function urlsDe(j) {
    var l = ((j && j.guias) || []).filter(function (g) { return g.url; }).slice();
    l.sort(function (a, b) {
      if ((a.idioma === 'ES') !== (b.idioma === 'ES')) return a.idioma === 'ES' ? -1 : 1;
      return (b.palabras || 0) - (a.palabras || 0);
    });
    return l.slice(0, 4);
  }

  function prompt(j, q, hist, guias, conBusqueda) {
    var s = 'Eres Tecnobot, el asistente de la web Tecnogames. Respondes preguntas sobre el videojuego «' + j.titulo + '»' + (j.sub ? ' (' + j.sub + ')' : '') + '.\n' +
      'Reglas: responde siempre en español, claro y directo, con listas cortas cuando ayude. No te presentes ni saludes: ve directo a la respuesta. No inventes: si no encuentras el dato, dilo. ' +
      'No cuentes partes de la historia que la pregunta no pida (sin destripes). Si la respuesta depende de la versión o del parche, avísalo. ' +
      'No añadas lista de fuentes al final: la web ya las muestra.\n';
    if (conBusqueda) s += 'Busca en internet en varias fuentes (guías, wikis, foros, páginas oficiales) antes de responder.\n';
    else if (guias.length) s += 'Antes de responder, abre y lee estas guías con la herramienta de lectura de páginas y, si hace falta, sigue los enlaces de esas guías que mejor respondan a la pregunta:\n' +
      guias.map(function (g) { return '- ' + g.fuente + ': ' + g.url; }).join('\n') + '\n';
    if (hist.length) s += '\nConversación hasta ahora:\n' + hist.slice(-6).map(function (m) { return (m.r === 'u' ? 'Persona: ' : 'Tecnobot: ') + m.t; }).join('\n') + '\n';
    return s + '\nPregunta: ' + q;
  }

  function llamar(modelo, tools, input, clave, senal) {
    var cuerpo = { model: modelo, input: input };
    if (tools.length) cuerpo.tools = tools;
    return fetch(API, { method: 'POST', headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: senal })
      .then(function (r) {
        return r.text().then(function (t) {
          var d = null; try { d = JSON.parse(t); } catch (e) {}
          if (!r.ok) { var er = new Error((d && d.error && d.error.message) || ('HTTP ' + r.status)); er.status = r.status; throw er; }
          return d || {};
        });
      });
  }

  function leer(d) {
    var txt = '', fu = [], vistos = {};
    function add(u, t) { if (u && !vistos[u]) { vistos[u] = 1; fu.push({ url: u, titulo: t || host(u) }); } }
    (d.steps || []).forEach(function (s) {
      if (s.type === 'model_output') {
        var c = s.content;
        if (typeof c === 'string') { try { c = JSON.parse(c); } catch (e) { c = [{ text: c }]; } }
        if (!Array.isArray(c)) c = [c];
        c.forEach(function (p) {
          if (!p) return;
          if (p.text) txt += p.text;
          (p.annotations || []).forEach(function (a) { if (a && a.url) add(a.url, a.title); });
        });
      } else if (s.type === 'url_context_result') {
        var r = s.result;
        if (typeof r === 'string') { try { r = JSON.parse(r); } catch (e) { r = []; } }
        (r || []).forEach(function (x) { if (x && x.status === 'success') add(x.url); });
      }
    });
    return { texto: txt.trim(), fuentes: fu.slice(0, 8) };
  }

  /* Intenta, por orden: búsqueda de Google, lectura de las guías y, sin guías, solo el modelo */
  function preguntar(j, q, hist, clave, senal) {
    var guias = urlsDe(j);
    var pasos = [];
    var bloqueada = +get(SIN_BUSQUEDA) > Date.now();
    if (!bloqueada) pasos.push({ tools: [{ type: 'google_search' }], busca: true });
    if (guias.length) pasos.push({ tools: [{ type: 'url_context' }], busca: false });
    else pasos.push({ tools: [], busca: false, memoria: true });
    var i = 0, cuota = false;
    function siguiente() {
      if (i >= pasos.length) { var e = new Error(cuota ? 'cuota' : 'sin respuesta'); e.cuota = cuota; throw e; }
      var p = pasos[i++];
      var m = 0;
      function modelo() {
        return llamar(MODELOS[m], p.tools, prompt(j, q, hist, guias, p.busca), clave, senal).then(function (d) {
          var r = leer(d);
          if (!r.texto) throw Object.assign(new Error('vacía'), { status: 0 });
          r.memoria = !!p.memoria;
          return r;
        }).catch(function (e) {
          if (e && (e.status === 401 || e.status === 403 || e.name === 'AbortError')) throw e;
          if (e && e.status === 400 && /API key/i.test(e.message || '')) throw Object.assign(e, { status: 401 });
          if (e && e.status === 429) cuota = true;
          if (p.busca && e && e.status === 429) set(SIN_BUSQUEDA, String(Date.now() + 3 * 3600 * 1000));
          if (m + 1 < MODELOS.length && !p.busca && e && (e.status === 429 || e.status >= 500)) { m++; return modelo(); }
          return siguiente();
        });
      }
      return modelo();
    }
    return Promise.resolve().then(siguiente);
  }

  function montar(body, j, volver) {
    body.classList.add('tbmode');
    var h = cargar(j.id);
    var ocupado = false;
    var guias = urlsDe(j);

    function panelClave(msg) {
      body.innerHTML = '<div class="tbk"><h3>Conecta el Tecnobot con Gemini</h3>' +
        '<p>Necesita una clave gratuita de Google. Sácala en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, pégala aquí una sola vez y se guarda solo en este aparato.</p>' +
        (msg ? '<p class="tbe">' + esc(msg) + '</p>' : '') +
        '<form id="tb-kf"><input type="password" id="tb-ki" autocomplete="off" spellcheck="false" placeholder="Pega aquí tu clave" aria-label="Clave de Gemini"><button class="btn pri sm" type="submit">Guardar</button></form>' +
        (get(KEY) ? '<button type="button" class="btn gh sm" id="tb-kb">Borrar la clave guardada</button>' : '') +
        '<p class="gmsg gsm">No compartas la clave con nadie. Si se te escapa, bórrala en AI Studio y crea otra.</p></div>';
      body.querySelector('#tb-kf').addEventListener('submit', function (e) {
        e.preventDefault();
        var v = body.querySelector('#tb-ki').value.trim();
        if (v.length < 20) { panelClave('La clave parece demasiado corta.'); return; }
        set(KEY, v); chat();
      });
      var kb = body.querySelector('#tb-kb');
      if (kb) kb.addEventListener('click', function () { set(KEY, null); panelClave('Clave borrada.'); });
      var ki = body.querySelector('#tb-ki'); if (ki) ki.focus();
    }

    function burbuja(m) {
      var d = document.createElement('div');
      d.className = 'tbx ' + (m.r === 'u' ? 'u' : 'b');
      if (m.r === 'u') d.textContent = m.t;
      else {
        d.innerHTML = formato(m.t) +
          (m.mem ? '<p class="tbn">No hay guías de internet cargadas de este juego: respondo con lo que sé, puede fallar.</p>' : '') +
          (m.f && m.f.length ? '<div class="tbs"><span>Fuentes</span>' + m.f.map(function (f) { return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener" title="' + esc(f.titulo) + '">' + esc(host(f.url)) + '</a>'; }).join('') + '</div>' : '');
      }
      return d;
    }

    function chat() {
      if (!get(KEY)) { panelClave(); return; }
      body.innerHTML = '<div class="tb"><div class="tbm" id="tb-m" aria-live="polite"></div>' +
        '<form class="tbf" id="tb-f"><textarea id="tb-q" rows="1" maxlength="600" placeholder="Pregunta algo de ' + esc(j.titulo) + '" aria-label="Tu pregunta"></textarea><button class="btn pri sm" type="submit" id="tb-s">Preguntar</button></form>' +
        '<p class="tbp"><span>' + (guias.length ? 'Leo las guías de este juego para responder.' : 'Este juego no tiene guías cargadas.') + ' Tus preguntas se guardan en este aparato.</span><span class="tbq">' + (h.length ? '<button type="button" id="tb-b">Borrar conversación</button>' : '') + '<button type="button" id="tb-k">Cambiar clave</button></span></p></div>';
      var m = body.querySelector('#tb-m'), f = body.querySelector('#tb-f'), q = body.querySelector('#tb-q');
      function bajar() { m.scrollTop = m.scrollHeight; }
      if (!h.length) {
        var sug = ['Consejos para empezar', 'Qué no debería perderme', 'Cómo consigo recursos o dinero rápido'];
        m.innerHTML = '<div class="tbx b"><p>Hola, soy <b>Tecnobot</b>. Pregúntame lo que quieras de <b>' + esc(j.titulo) + '</b> y lo busco en las guías.</p><div class="tbsug">' +
          sug.map(function (s) { return '<button type="button" class="gchip">' + esc(s) + '</button>'; }).join('') + '</div></div>';
        Array.prototype.forEach.call(m.querySelectorAll('.tbsug .gchip'), function (b) { b.addEventListener('click', function () { q.value = b.textContent; f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); }); });
      } else h.forEach(function (x) { m.appendChild(burbuja(x)); });
      bajar();
      body.querySelector('#tb-k').addEventListener('click', function () { panelClave(); });
      var bb = body.querySelector('#tb-b');
      if (bb) bb.addEventListener('click', function () { if (ocupado) return; h.length = 0; guardar(j.id); chat(); });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); } e.stopPropagation(); });
      q.addEventListener('input', function () { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 110) + 'px'; });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var t = q.value.trim(); if (!t || ocupado) return;
        ocupado = true; q.value = ''; q.style.height = 'auto';
        var sug = m.querySelector('.tbsug'); if (sug) sug.remove();
        var u = { r: 'u', t: t }; m.appendChild(burbuja(u)); bajar();
        var p = document.createElement('div'); p.className = 'tbx b pend';
        p.innerHTML = '<span class="spin s"></span> <span id="tb-w">Tecnobot está leyendo las guías…</span>'; m.appendChild(p); bajar();
        var seg = 0, cr = setInterval(function () { seg++; var w = p.querySelector('#tb-w'); if (w) w.textContent = 'Tecnobot está leyendo las guías… ' + seg + ' s'; }, 1000);
        var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 150000);
        var previo = h.slice();
        preguntar(j, t, previo, get(KEY), ctl.signal).then(function (r) {
          h.push(u); var b = { r: 'b', t: r.texto, f: r.fuentes, mem: r.memoria }; h.push(b); guardar(j.id);
          p.replaceWith(burbuja(b));
        }).catch(function (er) {
          var txt = 'No he podido responder. Prueba otra vez en un momento.';
          if (er && (er.status === 401 || er.status === 403)) { set(KEY, null); clearInterval(cr); clearTimeout(to); ocupado = false; panelClave('Google no aceptó la clave. Pega una nueva.'); return; }
          if (er && er.cuota) txt = 'Se ha agotado la cuota gratuita de Gemini por ahora (se renueva solo con el tiempo). Prueba más tarde.';
          else if (er && er.name === 'AbortError') txt = 'Ha tardado demasiado en leer las guías. Prueba con una pregunta más concreta.';
          var b = { r: 'b', t: txt }; p.replaceWith(burbuja(b));
        }).then(function () { clearInterval(cr); clearTimeout(to); ocupado = false; bajar(); var qq = body.querySelector('#tb-q'); if (qq) qq.focus(); });
      });
      q.focus();
    }
    chat();
  }

  window.TGBot = { montar: montar };
})();
