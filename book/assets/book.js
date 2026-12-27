// 책장 넘김. 스크립트가 없거나 자리가 좁으면 본문은 스크롤로 읽힌다.
{
  const root = document.documentElement, $ = s => document.querySelector(s);
  const flow = $('#flow'), stage = $('#stage'), cover = $('#cover'), turn = $('#turn'), end = $('#end'), bar = $('#bar'), probe = $('#probe');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const keep = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch { } } };
  const near = { prev: $('link[rel=prev]')?.href, next: $('link[rel=next]')?.href };
  const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 60);
  // total은 채워 넣은 빈 면까지 센 면 수, count는 읽는 사람에게 보이는 쪽 수다
  let two = false, pw = 0, total = 1, count = 1, page = 0, heads = [], blanks = [], sheets = null, moving = null, turned = false;

  const paged = () => root.classList.contains('paged');
  const pageOf = el => Math.max(0, Math.floor((el.getClientRects()[0].left - flow.getBoundingClientRect().left) / pw + .02));
  // 변환 대신 left로 옮겨 글자가 흐려지지 않게 한다
  const shift = p => `calc(var(--pad) - ${p * pw}px)`;
  const first = p => two ? p - p % 2 : p;
  const headOf = p => heads.reduce((found, h) => h.page <= p ? h : found, { text: '', bare: true });
  const numberOf = p => p < total && !blanks.includes(p) ? p + 1 - blanks.filter(b => b < p).length : 0;

  function label(box, p) {
    const h = headOf(p), n = numberOf(p), shown = n && !h.bare;
    box.hd.textContent = shown && h.page !== p ? (p % 2 && two ? h.text : (two ? '걷는 이의 책' : h.text)) : '';
    box.ft.textContent = shown ? n : '';
  }

  // 넘어가는 종이에 쓸 사본. 지금 장만 담고, 보조기기와 키보드에서는 감춘다.
  function makeSheets() {
    turn.replaceChildren();
    const make = () => {
      const s = document.createElement('div'); s.className = 'sheet'; s.inert = true;
      s.innerHTML = '<div class="hd"></div><div class="win"></div><div class="ft"></div>';
      const copy = flow.cloneNode(true); copy.removeAttribute('id'); copy.style.left = '';
      copy.querySelectorAll('[id]').forEach(n => { if (n.tagName !== 'clipPath') n.removeAttribute('id') });
      s.querySelector('.win').append(copy);
      return { el: s, copy, hd: s.querySelector('.hd'), ft: s.querySelector('.ft') };
    };
    const still = make(), recto = make(), verso = make(), leaf = document.createElement('div');
    leaf.className = 'leaf'; verso.el.classList.add('verso');
    leaf.append(recto.el, verso.el); turn.append(still.el, leaf);
    sheets = { still, recto, verso, leaf };
  }
  function fill(sheet, p, side) {
    sheet.copy.style.left = shift(p); label(sheet, p);
    sheet.el.classList.toggle('on-left', side === 'left'); sheet.el.classList.toggle('on-right', side === 'right');
  }

  function show() {
    const b = first(page);
    flow.style.left = shift(b);
    const box = side => ({ hd: $(`.scroll-paper > .hd.${side}`), ft: $(`.scroll-paper > .ft.${side}`) });
    label(box('left'), b); if (two) label(box('right'), b + 1); else { box('right').hd.textContent = ''; box('right').ft.textContent = '' }
    const seen = [numberOf(b), two ? numberOf(b + 1) : 0].filter(Boolean);
    $('#where').textContent = `${seen.join('–')} / ${count}`;
    $('#prev').disabled = b === 0 && !near.prev; $('#next').disabled = b + (two ? 2 : 1) >= total && !near.next;
    const done = b / Math.max(1, total - 1);
    stage.style.setProperty('--thick-l', (2 + done * 8).toFixed(1)); stage.style.setProperty('--thick-r', (2 + (1 - done) * 8).toFixed(1));
  }

  function go(p, animate = true) {
    p = first(Math.max(0, Math.min(total - 1, p)));
    if (moving) moving.finish();
    const from = first(page); if (p === from) return show();
    page = p; turned = true;
    try { history.replaceState({ page, total }, '') } catch { }
    const ahead = p > from;
    if (!animate || calm.matches || !sheets) { show(); return say() }
    const { still, recto, verso, leaf } = sheets;
    leaf.style.left = two && ahead ? pw + 'px' : 0;
    leaf.style.transformOrigin = two && !ahead ? '100% 50%' : '0 50%';
    let frames;
    if (two) {
      still.el.style.display = ''; still.el.style.left = ahead ? 0 : pw + 'px';
      fill(still, ahead ? from : from + 1, ahead ? 'left' : 'right');
      fill(recto, ahead ? from + 1 : from, ahead ? 'right' : 'left');
      fill(verso, ahead ? p : p + 1, ahead ? 'left' : 'right');
      frames = [{ transform: 'rotateY(0)' }, { transform: `rotateY(${ahead ? -180 : 180}deg)` }];
    } else {
      // 한 쪽 보기: 앞으로는 지금 쪽이 들리고, 뒤로는 앞 쪽이 덮인다
      still.el.style.display = ahead ? 'none' : ''; still.el.style.left = 0;
      if (!ahead) fill(still, from);
      fill(recto, ahead ? from : p); verso.copy.style.left = '100vw'; verso.hd.textContent = verso.ft.textContent = '';
      frames = [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-105deg)' }]; if (!ahead) frames.reverse();
    }
    show();
    turn.classList.add('live');
    moving = leaf.animate(frames, { duration: two ? 760 : 420, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' });
    moving.onfinish = () => { const m = moving; moving = null; turn.classList.remove('live'); m?.cancel() };
    say();
  }
  const say = () => { $('#live').textContent = `${numberOf(first(page)) || numberOf(first(page) + 1)}쪽. ${headOf(page).text}` };
  // 장의 끝을 넘으면 다음 장 처음으로, 첫 쪽에서 뒤로 가면 앞 장 끝으로 간다
  function step(d) {
    const p = first(page) + d * (two ? 2 : 1);
    if (p >= 0 && p < total) return go(p);
    if (moving) moving.finish();
    const url = near[d > 0 ? 'next' : 'prev']; if (url) location.href = url + (d > 0 ? '' : '#end');
  }

  function layout(anchor) {
    if (moving) moving.finish();
    flow.querySelectorAll('.blank').forEach(n => n.remove());
    turn.replaceChildren(); sheets = null;
    const brief = flow.querySelector('.brief'), art = flow.querySelector('.art-plate img'); if (art) art.style.maxHeight = '';
    if (!paged()) { flow.style.left = ''; return }
    const vw = innerWidth, vh = innerHeight - bar.offsetHeight;
    two = vw >= 900 && vw / vh > 1.05; root.classList.toggle('two', two);
    const ph = two ? Math.min(vh - 44, 900) : vh;
    pw = Math.floor(two ? Math.min((vw - 72) / 2, ph * .76) : vw);
    const pad = Math.round(two ? pw * .115 : Math.max(24, (vw - 560) / 2)), pt = two ? 62 : 48, ch = Math.floor(ph - pt - (two ? 56 : 42));
    const put = { pw, ph, pad, pt, cw: pw - pad * 2, ch, bw: two ? pw * 2 : pw, top: (vh - ph) / 2 };
    for (const k in put) stage.style.setProperty('--' + k, put[k] + 'px');
    // 요약이 길어 그림이 다음 쪽으로 조금 넘치면, 4분의 3까지는 줄여서 같은 쪽에 둔다
    if (brief && art && pageOf(art) !== pageOf(brief)) {
      const room = ch - (brief.getBoundingClientRect().bottom - flow.getBoundingClientRect().top) - parseFloat(getComputedStyle(brief).marginBottom);
      if (room >= art.offsetHeight * .75) art.style.maxHeight = Math.floor(room) + 'px';
    }
    if (two) for (const s of flow.querySelectorAll('[data-side]')) if (pageOf(s) % 2 !== (s.dataset.side === 'right' ? 1 : 0)) {
      const b = document.createElement('div'); b.className = 'blank'; s.before(b);
    }
    blanks = [...flow.querySelectorAll('.blank')].map(pageOf);
    heads = [...flow.querySelectorAll('section')].map(s => ({ page: pageOf(s), text: s.dataset.head, bare: !s.dataset.head }));
    total = pageOf(end) + 1; if (two && total % 2) blanks.push(total++);
    count = total - blanks.length;
    if (anchor) page = pageOf(anchor);
    page = first(Math.min(page, total - 1));
    show();
    const made = [pw, total]; idle(() => { if (paged() && !sheets && made[0] === pw && made[1] === total) { makeSheets(); performance.mark('book-sheets') } });
  }
  const parts = 'p, h1, h2, h3, li, figure, dl > div, aside';
  // 창 크기나 글꼴이 바뀌어도 읽던 단락을 지킨다
  const reading = () => { const b = first(page); return [...flow.querySelectorAll(parts)].find(n => n.getClientRects().length && pageOf(n) >= b) };

  function open(yes) {
    root.classList.toggle('open', yes); if (cover) cover.inert = paged() && yes; stage.inert = bar.inert = paged() && !yes;
  }
  // 주소 끝의 #이름이 가리키는 곳을 편다. 표지가 있는 쪽은 이름이 없으면 표지를 보인다.
  function route(animate) {
    if (!paged()) return;
    const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (cover && (!target || target === cover)) return open(false);
    const wasOpen = root.classList.contains('open'); open(true);
    if (target && flow.contains(target)) go(target === end ? total - 1 : pageOf(target), animate && wasOpen);
  }
  // 다른 쪽에 갔다가 뒤로 오거나 새로 고치면 읽던 쪽을 편다. 그사이 배치가 달라졌으면 비율로 찾는다.
  const left = history.state?.total ? history.state : null;
  function arrive() {
    route(false);
    if (left && paged() && root.classList.contains('open')) go(Math.round(left.page / left.total * total), false);
    turned = false;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]'); if (!a || !paged() || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const url = new URL(a.getAttribute('href') ?? '', location.href); if (!url.hash || url.origin + url.pathname !== location.origin + location.pathname) return;
    e.preventDefault(); history.pushState(null, '', url.hash);
    route(true);
  });
  addEventListener('popstate', () => route(true));

  $('#prev').onclick = $('.edge.prev').onclick = () => step(-1);
  $('#next').onclick = $('.edge.next').onclick = () => step(1);
  addEventListener('keydown', e => {
    if (!paged() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!root.classList.contains('open')) { if (e.key === 'ArrowRight') { open(true); show() } return }
    const act = { ArrowRight: () => step(1), PageDown: () => step(1), ArrowLeft: () => step(-1), PageUp: () => step(-1), Home: () => go(0), End: () => go(total - 1) }[e.key];
    if (act) { e.preventDefault(); act() }
  });
  flow.addEventListener('focusin', e => { if (!paged()) return; const p = pageOf(e.target); if (first(p) !== first(page)) go(p, false) });
  let x0 = null, y0 = 0;
  stage.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (x0 === null || !paged()) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
  });

  function setMode(book, anchor) {
    root.classList.toggle('paged', book); if (!book) root.classList.remove('two');
    $('#mode').textContent = book ? '스크롤로' : '책장으로'; $('#mode').setAttribute('aria-label', book ? '스크롤로 읽기' : '책장 넘겨 읽기');
    layout(anchor); if (!book) { open(true); stage.inert = bar.inert = false; anchor?.scrollIntoView() }
  }
  // 창이 낮거나 글자를 크게 키워 한 쪽에 글이 얼마 담기지 않으면 책장 대신 스크롤로 읽는다. 기본 글자(16px)에서는 높이 560px이 기준이다.
  let wish = keep.get('book-mode') !== 'scroll';
  const letter = () => probe.getBoundingClientRect().height || 16;
  const roomy = () => innerHeight >= 35 * letter() && innerWidth >= 17 * letter();
  const here = () => paged() ? reading() : scrollY < innerHeight / 2 ? null : [...flow.querySelectorAll(parts)].find(n => n.getBoundingClientRect().bottom > 40);
  function choose(at) {
    const book = wish && roomy(), opened = !paged() ? !cover || !!at : root.classList.contains('open');
    $('#mode').disabled = !roomy();
    if (book === paged()) return book && layout(at);
    setMode(book, opened ? at : null); if (book) open(opened);
  }
  $('#mode').onclick = () => { wish = !paged(); keep.set('book-mode', wish ? 'book' : 'scroll'); choose(here()) };
  const setLight = night => { root.classList.toggle('night', night); $('#light').textContent = night ? '밝게' : '어둡게' };
  $('#light').onclick = () => { const night = !root.classList.contains('night'); keep.set('book-light', night ? 'night' : 'day'); setLight(night) };

  setLight(root.classList.contains('night'));
  setMode(wish && roomy()); $('#mode').disabled = !roomy(); arrive();
  // 글꼴이 들어오면 다시 배치한다. fonts.ready는 글꼴을 부르기 전에 끝날 수 있어 하나씩 직접 기다린다. 그사이 쪽을 넘겼으면 읽던 곳을 지킨다.
  Promise.allSettled([...document.fonts].map(f => f.load())).then(() => { if (paged()) { layout(turned ? reading() : null); if (!turned) arrive() } performance.mark('book-ready') });
  let timer; const again = () => { const at = here(); clearTimeout(timer); timer = setTimeout(() => choose(at), 120) };
  addEventListener('resize', again);
  let size = letter(); new ResizeObserver(() => { if (Math.abs(letter() - size) > .5) { size = letter(); again() } }).observe(probe);
}
