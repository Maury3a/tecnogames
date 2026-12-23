/* Tecnogames guide shell: sidebar, one chapter per view, progress, search, text size, keyboard and gamepad. */
{
  const doc = document.documentElement;
  doc.classList.add('js');
  const body = document.body;
  const KEY = 'tg:' + (body.dataset.guide || 'guide');
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { store = {}; }
  store.done = store.done || {}; store.loot = store.loot || {}; store.visited = store.visited || {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* private mode */ } };

  const chapters = [...document.querySelectorAll('section.ch')];
  const side = document.getElementById('side');
  const toc = document.getElementById('toc');
  const crumb = document.querySelector('.crumb');
  const progText = document.getElementById('progtext');
  const progBar = document.getElementById('progbar');
  const counted = chapters.filter(c => c.dataset.count !== 'no');

  /* inline treasure toggles */
  chapters.forEach(ch => {
    [...ch.querySelectorAll('.it')].forEach((el, i) => {
      const k = ch.id + ':' + i;
      el.dataset.k = k; el.setAttribute('role', 'checkbox'); el.tabIndex = 0;
      el.title = 'Marcar como conseguido';
      const set = v => { el.classList.toggle('got', v); el.setAttribute('aria-checked', v ? 'true' : 'false'); };
      set(!!store.loot[k]);
      const flip = () => { const v = !store.loot[k]; if (v) store.loot[k] = 1; else delete store.loot[k]; set(v); save(); refresh(); };
      el.addEventListener('click', flip);
      el.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
    });
  });

  /* byline and on-page list holder */
  const total = body.dataset.total || '';
  chapters.forEach(ch => {
    const h = ch.querySelector('.chead h2');
    if (h) {
      const by = document.createElement('p'); by.className = 'byline';
      const n = ch.dataset.n && /^\d+$/.test(ch.dataset.n) ? 'Capítulo <b>' + ch.dataset.n + '</b> de ' + total : (ch.dataset.n === '★' ? 'Portada de la guía' : 'Apéndice ' + (ch.dataset.n || ''));
      by.innerHTML = '<span>' + n + '</span><span>Actualizado el ' + (body.dataset.updated || '') + '</span><span>Por <b>Tecnogames</b></span>';
      h.after(by);
    }
    if (ch.querySelector('.walk h3[id]')) {
      const d = document.createElement('details'); d.className = 'facts onpage'; d.innerHTML = '<summary>En esta página</summary><ul class="jump"></ul>';
      const hero = ch.querySelector('figure.hero'); if (hero) hero.after(d);
    }
  });

  /* done box + pager for every counted chapter */
  chapters.forEach((ch, i) => {
    const w = ch.querySelector('.wrap.end') || ch.querySelector('.wrap:last-of-type');
    if (!w) return;
    if (ch.dataset.count !== 'no') {
      const lab = document.createElement('label');
      lab.className = 'donebox';
      lab.innerHTML = '<input type="checkbox" id="done-' + ch.id + '"><span>Capítulo completado</span><span class="lootc"></span>';
      const cb = lab.querySelector('input');
      cb.checked = !!store.done[ch.id];
      cb.addEventListener('change', () => { if (cb.checked) store.done[ch.id] = 1; else delete store.done[ch.id]; save(); refresh(); });
      w.appendChild(lab);
    }
    const pg = document.createElement('nav');
    pg.className = 'pager'; pg.setAttribute('aria-label', 'Capítulos');
    const prev = chapters[i - 1], next = ch.dataset.next ? document.getElementById(ch.dataset.next) : chapters[i + 1];
    if (prev) pg.innerHTML += '<a href="#' + prev.id + '" class="pv"><span class="ar" aria-hidden="true">‹</span><span class="t"><small>Anterior</small><b></b></span></a>';
    if (next) pg.innerHTML += '<a href="#' + next.id + '" class="nx"><span class="t"><small>Siguiente</small><b></b></span><span class="ar" aria-hidden="true">›</span></a>';
    if (prev) pg.querySelector('.pv b').textContent = prev.dataset.short || prev.querySelector('h2').textContent;
    if (next) pg.querySelector('.nx b').textContent = next.dataset.short || next.querySelector('h2').textContent;
    w.appendChild(pg);
  });

  /* sidebar */
  let lastGroup = null, groupLi = null;
  const tocItems = [], groupLis = [];
  chapters.forEach(ch => {
    if (ch.dataset.group && ch.dataset.group !== lastGroup) {
      lastGroup = ch.dataset.group;
      groupLi = document.createElement('li'); groupLi.className = 'grp'; groupLi.textContent = lastGroup; toc.appendChild(groupLi); groupLis.push(groupLi);
    }
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#' + ch.id; a.dataset.ch = ch.id;
    const n = document.createElement('span'); n.className = 'n'; n.textContent = ch.dataset.n || '·';
    const t = document.createElement('span'); t.textContent = ch.dataset.short || ch.querySelector('h2').textContent;
    a.append(n, t); li.appendChild(a);
    tocItems.push({ ch: ch, li: li, t: t, grp: groupLi });
    const subs = [...ch.querySelectorAll('.walk h3[id]')];
    if (subs.length) {
      const ul = document.createElement('ul'); ul.hidden = true;
      subs.forEach(h => { const sa = document.createElement('a'); sa.href = '#' + h.id; sa.textContent = h.textContent; sa.dataset.sub = h.id; const sl = document.createElement('li'); sl.appendChild(sa); ul.appendChild(sl); });
      li.appendChild(ul);
    }
    toc.appendChild(li);
  });
  const tocFoot = document.createElement('div'); tocFoot.className = 'tocfoot';
  tocFoot.innerHTML = '<p class="tocnote"></p><button type="button" id="tocfull"></button><button type="button" id="tocreset">Volver a ocultar lo que va después de este capítulo</button>';
  side.appendChild(tocFoot);

  /* spoiler-safe index: only chapters already opened and the next one (without its title) */
  const titleOf = ch => ch.dataset.short || ch.querySelector('h2').textContent;
  const isExtra = ch => ch.dataset.count === 'no';
  const nextOf = ch => ch.dataset.next ? document.getElementById(ch.dataset.next) : chapters[chapters.indexOf(ch) + 1];
  const known = ch => !!store.fullToc || isExtra(ch) || !!store.visited[ch.id];
  const labelOf = ch => known(ch) ? titleOf(ch) : (/^\d+$/.test(ch.dataset.n || '') ? 'Capítulo ' + ch.dataset.n : 'Siguiente capítulo');
  function applyReveal() {
    const full = !!store.fullToc, nexts = new Set();
    chapters.forEach(ch => { if (store.visited[ch.id]) { const nx = nextOf(ch); if (nx) nexts.add(nx.id); } });
    const shown = new Set();
    tocItems.forEach(o => {
      const vis = full || isExtra(o.ch) || !!store.visited[o.ch.id] || nexts.has(o.ch.id);
      o.li.hidden = !vis;
      o.t.textContent = labelOf(o.ch);
      if (vis && o.grp) shown.add(o.grp);
    });
    groupLis.forEach(g => { g.hidden = !shown.has(g); });
    document.querySelectorAll('.pager a').forEach(a => { const tgt = document.getElementById(a.getAttribute('href').slice(1)); if (tgt) a.querySelector('b').textContent = labelOf(tgt); });
    tocFoot.querySelector('.tocnote').textContent = full ? 'Estás viendo el índice completo.' : 'Para no destripar nada, el índice solo muestra los capítulos que ya has abierto y el siguiente.';
    document.getElementById('tocfull').textContent = full ? 'Ocultar los capítulos que aún no has leído' : 'Mostrar el índice completo (con spoilers)';
  }
  document.getElementById('tocfull').addEventListener('click', () => { store.fullToc = !store.fullToc; save(); applyReveal(); });
  document.getElementById('tocreset').addEventListener('click', () => {
    const cur = chapters.indexOf(current); store.visited = {}; store.fullToc = false;
    chapters.forEach((c, i) => { if (i <= cur && !(i >= 4 && i <= 6 && c !== current && cur >= 4 && cur <= 6)) store.visited[c.id] = 1; });
    save(); applyReveal();
  });

  function refresh() {
    let d = 0;
    counted.forEach(ch => { if (store.done[ch.id]) d++; });
    if (progText) progText.textContent = d + ' de ' + counted.length + ' capítulos completados';
    if (progBar) progBar.style.width = (counted.length ? d / counted.length * 100 : 0) + '%';
    toc.querySelectorAll('a[data-ch]').forEach(a => a.classList.toggle('done', !!store.done[a.dataset.ch]));
    chapters.forEach(ch => {
      const its = ch.querySelectorAll('.it'), c = ch.querySelector('.lootc');
      if (c) c.textContent = its.length ? 'Tesoros ' + ch.querySelectorAll('.it.got').length + '/' + its.length : '';
    });
    const cont = document.getElementById('continue');
    if (cont) {
      const last = store.last && document.getElementById(store.last);
      cont.hidden = !last || last === chapters[0];
      if (last) { cont.href = '#' + last.id; cont.querySelector('b').textContent = last.dataset.short || last.querySelector('h2').textContent; }
    }
  }

  if (window.TGPaint) document.querySelectorAll('[data-scene]').forEach(el => { if (!el.closest('section.ch') && !el.firstElementChild) el.innerHTML = window.TGScene(el.dataset.scene); });

  /* the reader's own screenshots: capturas/lista.json lists files named <step-id>.jpg|png|webp */
  let shotList = null;
  const shotReady = fetch('capturas/lista.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []).then(l => { shotList = Array.isArray(l) ? l : []; });
  const placed = new Set();
  function shots(ch) {
    shotReady.then(() => {
      ch.querySelectorAll('.walk h3[id]').forEach(h => {
        if (placed.has(h.id)) return;
        const file = shotList.find(f => typeof f === 'string' && f.replace(/\.(jpe?g|png|webp)$/i, '') === h.id);
        if (!file) return;
        placed.add(h.id);
        const fig = document.createElement('figure'); fig.className = 'shot';
        const img = document.createElement('img'); img.loading = 'lazy'; img.src = 'capturas/' + encodeURIComponent(file); img.alt = 'Captura: ' + h.textContent;
        const cap = document.createElement('figcaption'); cap.textContent = 'Captura: ' + h.textContent;
        fig.append(img, cap); h.after(fig);
      });
    });
  }

  /* on-page list (rail and inline) with scroll spy */
  const jump = document.getElementById('jump');
  let spy = null;
  function buildJump(ch) {
    const hs = [...ch.querySelectorAll('.walk h3[id]')];
    const html = hs.map(h => '<li><a href="#' + h.id + '" data-j="' + h.id + '"></a></li>').join('');
    const lists = [jump, ch.querySelector('.onpage .jump')].filter(Boolean);
    lists.forEach(ul => { ul.innerHTML = html; ul.querySelectorAll('a').forEach((a, i) => { a.textContent = hs[i].textContent; }); });
    const card = document.getElementById('jumpcard'); if (card) card.hidden = !hs.length;
    if (spy) spy.disconnect();
    if (!('IntersectionObserver' in window) || !hs.length) return;
    spy = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) document.querySelectorAll('.jump a').forEach(a => a.classList.toggle('on', a.dataset.j === e.target.id)); });
    }, { rootMargin: '-10% 0px -75% 0px' });
    hs.forEach(h => spy.observe(h));
  }

  /* routing */
  let current = null;
  function show(hash, fromLoad) {
    let target = hash ? document.getElementById(hash) : null;
    let ch = target ? target.closest('section.ch') : null;
    if (!ch) { ch = chapters[0]; target = null; }
    if (ch !== current) {
      chapters.forEach(c => c.classList.toggle('show', c === ch));
      current = ch;
      if (window.TGPaint) window.TGPaint(ch);
      shots(ch); buildJump(ch);
      const tab = ch.id === 'inicio' ? 'inicio' : ch.id === 'grupo' ? 'grupo' : ch.id === 'personajes' ? 'personajes' : ch.id === 'fuentes' ? 'fuentes' : 'walk';
      document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
      if (crumb) crumb.textContent = ch.dataset.short || ch.querySelector('h2').textContent;
      document.title = (ch === chapters[0] ? '' : (ch.dataset.short || '') + ' · ') + (body.dataset.title || document.title);
      if (ch !== chapters[0]) store.last = ch.id;
      store.visited[ch.id] = 1; save();
    }
    toc.querySelectorAll('a[data-ch]').forEach(a => {
      const on = a.dataset.ch === ch.id;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      const ul = a.parentElement.querySelector('ul'); if (ul) ul.hidden = !on;
    });
    toc.querySelectorAll('a[data-sub]').forEach(a => a.classList.toggle('on', target && a.dataset.sub === target.id));
    if (target && target !== ch) target.scrollIntoView({ block: 'start' });
    else if (!fromLoad || hash) window.scrollTo(0, 0);
    const act = toc.querySelector('a.on');
    if (act && side.scrollHeight > side.clientHeight) { const r = act.getBoundingClientRect(), sr = side.getBoundingClientRect(); if (r.top < sr.top || r.bottom > sr.bottom) side.scrollTop += r.top - sr.top - 80; }
    refresh(); applyReveal();
  }
  window.addEventListener('hashchange', () => { show(location.hash.slice(1)); closeMenu(); });

  /* menu */
  const menuBtn = document.getElementById('menu');
  const narrow = () => window.matchMedia('(max-width:999px)').matches;
  function openMenu() { side.classList.add('open'); menuBtn.setAttribute('aria-expanded', 'true'); const a = toc.querySelector('a.on') || toc.querySelector('a'); if (a) a.focus({ preventScroll: true }); }
  function closeMenu() { if (!side.classList.contains('open')) return; side.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  const toggleMenu = () => side.classList.contains('open') ? closeMenu() : openMenu();
  if (menuBtn) menuBtn.addEventListener('click', toggleMenu);
  document.addEventListener('click', e => { if (narrow() && side.classList.contains('open') && !side.contains(e.target) && !menuBtn.contains(e.target)) closeMenu(); });
  toc.addEventListener('click', e => { const a = e.target.closest('a'); if (a && a.getAttribute('href') === location.hash) { show(location.hash.slice(1)); closeMenu(); } });

  /* text size */
  let fs = +store.fs || 0;
  const applyFs = () => { if (fs) doc.style.setProperty('--fs', fs + 'px'); else doc.style.removeProperty('--fs'); };
  applyFs();
  const step = d => { const base = fs || parseFloat(getComputedStyle(doc).getPropertyValue('--fs')) || 17; fs = Math.max(14, Math.min(24, base + d)); store.fs = fs; save(); applyFs(); };
  const fsm = document.getElementById('fsm'), fsp = document.getElementById('fsp');
  if (fsm) fsm.addEventListener('click', () => step(-1));
  if (fsp) fsp.addEventListener('click', () => step(1));

  /* search */
  const sbox = document.getElementById('sbox'), sin = document.getElementById('sin'), sres = document.getElementById('sres'), sBtn = document.getElementById('sbtn');
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const index = [];
  chapters.forEach(ch => {
    let anchor = ch.id, sub = '';
    ch.querySelectorAll('.walk h3, .walk p, .walk li, .walk td, .walk dd, details.boss > summary, .mis > summary .mn, aside.box p, .facts dd').forEach(el => {
      if (el.tagName === 'H3' && el.id) { anchor = el.id; sub = el.textContent; return; }
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t) index.push({ ch: ch, a: anchor, sub: sub, t: t, n: norm(t) });
    });
  });
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function runSearch() {
    const q = norm(sin.value.trim());
    if (q.length < 2) { sres.innerHTML = '<li><span>Escribe al menos dos letras: un objeto, un jefe, un pueblo…</span></li>'; return; }
    const out = [];
    for (const r of index) {
      const i = r.n.indexOf(q);
      if (i < 0) continue;
      const a = Math.max(0, i - 50), b = Math.min(r.t.length, i + q.length + 70);
      const snip = (a ? '…' : '') + esc(r.t.slice(a, i)) + '<mark>' + esc(r.t.slice(i, i + q.length)) + '</mark>' + esc(r.t.slice(i + q.length, b)) + (b < r.t.length ? '…' : '');
      out.push('<li><a href="#' + r.a + '" data-q="' + esc(sin.value.trim()) + '"><small>' + esc((r.ch.dataset.short || '') + (r.sub ? ' · ' + r.sub : '')) + '</small><span>' + snip + '</span></a></li>');
      if (out.length >= 40) break;
    }
    sres.innerHTML = out.length ? out.join('') : '<li><span>Sin resultados.</span></li>';
  }
  let st = 0;
  if (sin) sin.addEventListener('input', () => { clearTimeout(st); st = setTimeout(runSearch, 120); });
  const openSearch = () => { sbox.classList.add('open'); sBtn.setAttribute('aria-expanded', 'true'); sin.focus(); runSearch(); };
  const closeSearch = () => { sbox.classList.remove('open'); sBtn.setAttribute('aria-expanded', 'false'); };
  if (sBtn) sBtn.addEventListener('click', () => sbox.classList.contains('open') ? closeSearch() : openSearch());
  if (sres) sres.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; closeSearch(); setTimeout(() => { show(location.hash.slice(1)); mark(a.dataset.q); }, 60); });
  function mark(q) {
    if (!current || !q) return;
    current.querySelectorAll('mark.hl').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
    current.normalize();
    const nq = norm(q), walker = document.createTreeWalker(current.querySelector('.walk') || current, NodeFilter.SHOW_TEXT);
    const hits = []; let node;
    while ((node = walker.nextNode())) { const i = norm(node.nodeValue).indexOf(nq); if (i >= 0) hits.push([node, i]); }
    hits.forEach(([n, i]) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + q.length); const m = document.createElement('mark'); m.className = 'hl'; try { r.surroundContents(m); } catch (e) { /* split node */ } });
    current.querySelectorAll('mark.hl').forEach(m => { const d = m.closest('details'); if (d) d.open = true; });
    const first = current.querySelector('mark.hl'); if (first) first.scrollIntoView({ block: 'center' });
  }

  /* keyboard */
  const go = d => { const t = d > 0 ? nextOf(current) : chapters[chapters.indexOf(current) - 1]; if (t) location.hash = t.id; };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSearch(); closeMenu(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === ']') go(1);
    else if (e.key === 'ArrowLeft' || e.key === '[') go(-1);
    else if (e.key === '/') { e.preventDefault(); openSearch(); }
    else if (e.key === 'm') toggleMenu();
  });

  /* gamepad: L1/R1 change chapter, Start opens the menu, Select opens search, d-pad scrolls */
  let padOn = false; const prevBtns = {};
  function poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!pads.length) { padOn = false; return; }
    const p = pads[0], press = i => p.buttons[i] && p.buttons[i].pressed;
    const edge = i => { const v = press(i), was = prevBtns[i]; prevBtns[i] = v; return v && !was; };
    if (edge(4)) go(-1);
    if (edge(5)) go(1);
    if (edge(9)) toggleMenu();
    if (edge(8)) sbox.classList.contains('open') ? closeSearch() : openSearch();
    const box = side.classList.contains('open') && narrow() ? side : window;
    if (press(12)) box.scrollBy(0, -14);
    if (press(13)) box.scrollBy(0, 14);
    const ay = p.axes[1] || 0; if (Math.abs(ay) > 0.25) box.scrollBy(0, ay * 22);
    requestAnimationFrame(poll);
  }
  window.addEventListener('gamepadconnected', () => { if (!padOn) { padOn = true; requestAnimationFrame(poll); } });

  show(location.hash.slice(1), true);
  window.addEventListener('load', () => {
    const t = document.getElementById(location.hash.slice(1));
    if (!t || t.matches('section.ch')) requestAnimationFrame(() => window.scrollTo(0, 0));
    else requestAnimationFrame(() => t.scrollIntoView({ block: 'start' }));
  });
}
