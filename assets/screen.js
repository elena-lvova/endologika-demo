(function () {
  const { IMG, PATIENT, NODES, SITUATIONS, FEEDBACK, CITIES } = SCN;
  const LET = ['А', 'Б', 'В', 'Г', 'Д'];
  const qs = new URLSearchParams(location.search);
  // мероприятие из ссылки (?event=…); код зала закреплён за мероприятием
  const S = SCN.loadSession(qs.get('event'));
  if (!qs.get('event')) { qs.set('event', S.id); history.replaceState(null, '', '?' + qs.toString()); }
  const room = (qs.get('room') || S.room).toUpperCase();
  const voteUrl = RT.baseUrl() + 'vote.html?room=' + room;
  const remoteUrl = RT.baseUrl() + 'remote.html?room=' + room;

  const $ = (s, el = document) => el.querySelector(s);
  const stage = $('#stage'), scene = $('#scene'), hud = $('#hud');
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- настройки программы из конструктора ----------
  const OWN = {}; // key -> objectURL своих роликов
  if (Array.isArray(S.sits) && S.sits.length) {
    const order = S.sits.map((x) => x.n); const off = new Set(S.sits.filter((x) => x.on === false).map((x) => x.n));
    const sorted = SITUATIONS.slice().sort((a, b) => order.indexOf(a.n) - order.indexOf(b.n)).filter((s) => !off.has(s.n));
    SITUATIONS.length = 0; sorted.forEach((s) => SITUATIONS.push(s));
  }
  async function initMedia() {
    const media = S.media || {};
    const keys = Object.values(media).filter((m) => m && m.key).map((m) => m.key).concat(S.seq.filter((it) => it.key).map((it) => it.key));
    for (const k of keys) { try { const b = await SCN.MEDIA.get(k); if (b) OWN[k] = URL.createObjectURL(b); } catch (e) {} }
    Object.keys(media).forEach((id) => {
      const m = media[id], n = NODES[id]; if (!n || !m) return;
      if (m.key && OWN[m.key]) { n.video = OWN[m.key]; n.blob = true; }
    });
  }

  // ---------- состояние ----------
  let pos = { seq: 0, node: null };
  const hist = [];
  const polls = {};
  const played = {};
  let lastVote = null, lastEndingImg = 'office', say = null;
  let game = newGame();
  const fb = {};
  let timers = [];
  const doneSit = new Set();
  let thStyle = (qs.get('thoughts') || localStorage.getItem('endo_thoughts') || 'a') === 'b' ? 'b' : 'a';
  function setTh(v) {
    thStyle = v; localStorage.setItem('endo_thoughts', v);
    const b = document.getElementById('bTh'); if (b) b.textContent = 'Мысли: вариант ' + (v === 'b' ? '2' : '1');
    toast(v === 'b' ? 'Мысли: вариант 2 — внутренний голос' : 'Мысли: вариант 1 — субтитры');
    const vv = view(); if (vv.kind === 'video') render();
  }
  function newGame() { return { trust: 2, time: 720, log: [], snap: {} }; }
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

  // ---------- масштаб сцены 16:9 ----------
  // В окне браузера сцена встаёт над панелью управления и ничего не перекрывает.
  // Во весь экран сцена занимает весь экран, панель появляется только у нижнего края.
  function fit() {
    const full = !!document.fullscreenElement;
    document.body.classList.toggle('is-full', full);
    const bar = $('#ctrl');
    if (full && bar) bar.classList.add('hide');
    const reserve = full || !bar ? 0 : bar.offsetHeight + 24;
    const H = innerHeight - reserve;
    const w = Math.min(innerWidth, H * 16 / 9);
    stage.style.width = w + 'px';
    stage.style.height = (w * 9 / 16) + 'px';
    stage.style.top = (H / 2) + 'px';
    stage.style.setProperty('--u', (w / 100) + 'px');
  }
  addEventListener('resize', fit); document.addEventListener('fullscreenchange', fit); fit();

  // ---------- связь ----------
  const net = RT.connect(room, onMsg, (on) => $('#netDot').classList.toggle('on', on));
  $('#roomCode').textContent = room;
  $('#evName').textContent = S.meta.city;
  document.title = 'Экран зала ' + room + ' — ' + S.meta.city;

  function view() {
    if (pos.node === '@fork') return { kind: 'fork' };
    if (pos.node) { const n = NODES[pos.node]; return { kind: n.kind, node: n, id: pos.node }; }
    const it = S.seq[pos.seq] || { type: 'finale' };
    if (it.type === 'video') { if (it.key && OWN[it.key]) return { kind: 'video', node: { kind: 'video', img: 'intro', label: it.name || 'Свой ролик', video: OWN[it.key], blob: true, subs: [] }, id: 'own_' + it.key, seqItem: it }; return { kind: 'video', node: NODES[it.node] || NODES.intro, id: it.node, seqItem: it }; }
    if (it.type === 'poll') return { kind: 'vote', node: { q: it.q, opts: it.opts.map((t) => ({ text: t })), label: 'Голосование' }, id: 'seq' + pos.seq, seqItem: it };
    return { kind: it.type, item: it };
  }
  function poll(key) { return polls[key] || (polls[key] = { votes: {}, open: false, closed: false }); }
  function counts(key, n) {
    const p = polls[key]; const c = new Array(n).fill(0);
    if (p) Object.values(p.votes).forEach((o) => { if (o >= 0 && o < n) c[o]++; });
    return c;
  }
  function label(v) {
    if (v.kind === 'fork') return 'Развилка';
    if (v.node) return v.node.label || v.node.q || 'Голосование';
    return { title: 'Титульный слайд', slide: 'Слайд спикера', menu: 'Меню ситуаций', feedback: 'Отзыв', finale: 'Итоги сеанса' }[v.kind] || v.kind;
  }
  function stateMsg() {
    const v = view();
    let pl = null;
    if (v.kind === 'vote') {
      const p = poll(v.id); const n = v.node.opts.length; const c = counts(v.id, n);
      pl = { key: v.id, q: v.node.q, opts: v.node.opts.map((o) => o.text), open: p.open, closed: p.closed, counts: c, total: c.reduce((a, b) => a + b, 0), pov: !!v.node.pov };
    }
    return {
      t: 'state', room, kind: v.kind, label: label(v), poll: pl,
      fb: v.kind === 'feedback', fbN: Object.keys(fb).length,
      menu: v.kind === 'menu' ? SITUATIONS.map((s) => ({ n: s.n, title: s.title, ok: s.ok })) : null,
      fork: v.kind === 'fork', canPrev: hist.length > 0, trust: game.trust,
      meta: { topic: S.meta.topic, city: S.meta.city, mode: S.meta.mode }
    };
  }
  let lastSent = 0, sendT = null;
  function broadcast(force) {
    const now = Date.now();
    const go = () => { lastSent = Date.now(); net.send(stateMsg()); };
    clearTimeout(sendT);
    if (force || now - lastSent > 2500) go(); else sendT = setTimeout(go, 2500 - (now - lastSent));
  }
  function onMsg(m) {
    if (m.t === 'hello') broadcast(false);
    else if (m.t === 'vote') {
      const p = polls[m.key];
      if (p && p.open && typeof m.opt === 'number') { p.votes[m.voter] = m.opt; updateVoteLive(); broadcast(false); }
    } else if (m.t === 'fb') { fb[m.voter] = m.data; if (view().kind === 'feedback') updateFb(); saveReport(); broadcast(false); }
    else if (m.t === 'cmd') cmd(m.a, m.arg);
  }

  // ---------- навигация ----------
  function go(p, push = true) {
    if (push) hist.push({ ...pos });
    pos = p; render(); broadcast(true);
  }
  function seqNext() { if (pos.seq < S.seq.length - 1) go({ seq: pos.seq + 1, node: null }); }
  function menuIndex() { const i = S.seq.findIndex((x) => x.type === 'menu'); return i < 0 ? pos.seq : i; }
  function goMenu() { go({ seq: menuIndex(), node: null }); }
  function goTarget(t) {
    if (!t) return seqNext();
    if (t === '@fork') return go({ seq: pos.seq, node: '@fork' });
    if (t === '@s2final') t = game.trust >= 4 ? 's2_end_good' : 's2_end_bad';
    go({ seq: pos.seq, node: t });
  }
  function enterSituation(n) {
    const s = SITUATIONS.find((x) => x.n === n); if (!s || !s.ok) return;
    const pre = 's' + n + '_';
    Object.keys(polls).forEach((k) => { if (k.startsWith(pre)) delete polls[k]; });
    Object.keys(played).forEach((k) => { if (k.startsWith(pre)) delete played[k]; });
    if (s.pov) game = newGame();
    say = null; lastVote = null; doneSit.add(n);
    go({ seq: menuIndex(), node: s.start });
  }
  function majority(key, n) {
    const c = counts(key, n); let best = 0;
    c.forEach((v, i) => { if (v > c[best]) best = i; });
    return best;
  }
  function branch(key, idx) {
    const v = view();
    if (key.startsWith('seq')) return seqNext();
    const node = NODES[key]; const opt = node.opts[idx]; if (!opt) return;
    (played[key] = played[key] || new Set()).add(idx);
    const distinct = new Set(node.opts.map((o) => o.next)).size > 1 || node.pov;
    if (distinct) lastVote = key;
    if (node.pov) {
      const sn = game.snap[key];
      if (sn) { game.trust = sn.trust; game.time = sn.time; game.log = sn.log.slice(); }
      game.trust = Math.max(0, Math.min(5, game.trust + (opt.trust || 0)));
      game.log.push(opt.text);
      say = { text: opt.text, delta: opt.trust || 0, pov: true };
    } else if (!node.single) {
      say = { text: opt.text, delta: 0, pov: false };
    } else say = null;
    goTarget(opt.next);
  }
  function next() {
    const v = view();
    if (v.kind === 'video') return pos.node ? goTarget(v.node.next) : seqNext();
    if (v.kind === 'vote') {
      const p = poll(v.id);
      if (p.open) return closePoll(v);
      if (p.closed) return branch(v.id, majority(v.id, v.node.opts.length));
      p.open = true; render(); return broadcast(true);
    }
    // кликер: «вперёд» в меню и на развилке запускает следующую непройденную ситуацию,
    // когда все пройдены — программа идёт дальше (отзыв, итоги)
    if (v.kind === 'menu' || v.kind === 'fork') {
      const s = nextSituation();
      if (s) return enterSituation(s.n);
      return cmd('seqnext');
    }
    seqNext();
  }
  function nextSituation() { return SITUATIONS.find((x) => x.ok && !doneSit.has(x.n)); }
  function prev() {
    if (!hist.length) return;
    pos = hist.pop(); say = null; render(); broadcast(true);
  }
  function closePoll(v) {
    const p = poll(v.id); p.open = false; p.closed = true;
    saveReport(); render(); broadcast(true);
  }
  function alt() {
    if (!lastVote) return;
    const node = NODES[lastVote]; const n = node.opts.length;
    const c = counts(lastVote, n);
    const order = c.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const pl = played[lastVote] || new Set();
    let idx = order.find((i) => !pl.has(i));
    if (idx === undefined) { played[lastVote] = new Set(); idx = order[1] !== undefined ? order[1] : order[0]; }
    branch(lastVote, idx);
  }
  function backToFork() { if (lastVote) { say = null; go({ seq: pos.seq, node: lastVote }); } }
  function cmd(a, arg) {
    if (a === 'next') next();
    else if (a === 'prev') prev();
    else if (a === 'alt') alt();
    else if (a === 'fork') backToFork();
    else if (a === 'menu') goMenu();
    else if (a === 'sit') enterSituation(+arg);
    else if (a === 'sim') simulate();
    else if (a === 'branch') { const v = view(); if (v.kind === 'vote' && poll(v.id).closed) branch(v.id, +arg); }
    else if (a === 'seqnext') { const i = menuIndex(); if (pos.node) { pos = { seq: i, node: null }; } seqNext(); }
  }

  // ---------- отрисовка ----------
  function render() {
    clearTimers();
    const v = view();
    const pov = (v.node && v.node.pov) || false;
    hud.hidden = !pov;
    stage.classList.toggle('hide-hud-log', v.kind === 'vote');
    if (v.kind === 'video') renderVideo(v);
    else if (v.kind === 'vote') renderVote(v);
    else if (v.kind === 'title') renderTitle();
    else if (v.kind === 'slide') renderSlide(v.item);
    else if (v.kind === 'menu') renderMenu();
    else if (v.kind === 'fork') renderFork();
    else if (v.kind === 'feedback') renderFb();
    else renderFinale();
    if (pov) renderHud(v.kind === 'vote');
    $('#ctrlState').textContent = label(v) + (v.kind === 'vote' ? (poll(v.id).open ? ' · идёт голосование' : poll(v.id).closed ? ' · итоги' : '') : '');
  }

  function afterVideo(n) {
    const tgt = n.next || '';
    const auto = tgt === '@fork' || tgt === '@s2final' || (NODES[tgt] && NODES[tgt].kind === 'vote');
    if (auto && pos.node) {
      goTarget(tgt);
      const nv = view(); if (nv.kind === 'vote') { poll(nv.id).open = true; render(); broadcast(true); }
    } else { const e = $('#vend'); if (e) e.classList.add('show'); }
  }
  // настоящий ролик (видеофайл) вместо демо-кадра
  function renderClip(v) {
    const n = v.node;
    scene.innerHTML = '<div class="vid clip"><video id="clip" playsinline preload="auto">' + (n.blob ? '<source src="' + n.video + '">' : '<source src="' + n.video + '" type="video/mp4"><source src="' + n.video.replace('.mp4', '.webm') + '" type="video/webm">') + '</video>' +
      '<div class="clip-sound" id="clipSound" hidden>Нажмите, чтобы включить звук</div>' +
      '<div class="vid-end" id="vend">Далее →</div><div class="vid-bar"><i id="vbar"></i></div></div>';
    const el = $('#clip'), bar = $('#vbar');
    const p = el.play();
    if (p && p.catch) p.catch(() => { el.muted = true; el.play(); const s = $('#clipSound'); s.hidden = false; s.onclick = () => { el.muted = false; s.hidden = true; }; });
    (function tick() { if (!bar.isConnected) return; if (el.duration) bar.style.width = (el.currentTime / el.duration * 100) + '%'; requestAnimationFrame(tick); })();
    el.addEventListener('ended', () => { if (el.isConnected) afterVideo(n); });
  }
  function renderVideo(v) {
    const n = v.node;
    if (n.video && !say) return renderClip(v);
    const subs = n.subs.slice();
    const mySay = say; say = null;
    if (mySay) {
      subs.unshift(mySay.pov ? { who: 'you', text: mySay.text } : { who: 'doctor', text: mySay.text });
    }
    const durs = subs.map((s) => Math.max(3000, s.text.length * 62));
    const capDelay = n.caption && !mySay ? 2200 : 400;
    const total = capDelay + durs.reduce((a, b) => a + b, 0) + 600;
    if (n.ending) lastEndingImg = n.img;
    scene.innerHTML = '<div class="vid' + (n.pov ? ' pov' : '') + '" style="--dur:' + (total / 1000) + 's">' +
      '<div class="vid-img" style="background-image:url(' + IMG[n.img] + ')"></div><div class="vid-shade"></div>' +
      (n.pov ? '<div class="hud-cross"></div>' : '') +
      '<div class="vid-demo">Демо-кадр · в проекте здесь видеоролик</div>' +
      (n.caption && !mySay ? '<div class="vid-caption"><b>' + esc(n.caption[0]) + '</b><span>' + esc(n.caption[1]) + '</span></div>' : '') +
      '<div class="think" id="think"></div><div class="subs" id="subs"></div><div class="vid-end" id="vend">Далее →</div><div class="vid-bar"><i id="vbar"></i></div></div>';
    const WHO = { thought: 'Мысли пациента', dthought: 'Мысли врача', patient: n.pov ? 'Пациент' : 'Андрей Николаевич', doctor: 'Врач', narrator: '', you: 'Вы говорите' };
    let t = capDelay;
    subs.forEach((s, i) => {
      later(() => {
        const vidEl = scene.querySelector('.vid');
        const isTh = s.who === 'thought' || s.who === 'dthought';
        if (thStyle === 'b') {
          // вариант 2: мысли — отдельный «внутренний голос»: кадр приглушается, текст проявляется по словам рядом с героем
          vidEl.classList.toggle('thinking', isTh);
          if (isTh) {
            $('#subs').innerHTML = '';
            const words = esc(s.text).split(' ').map((w, j) => '<span style="animation-delay:' + (j * 0.09) + 's">' + w + '</span>').join(' ');
            $('#think').className = 'think on ' + s.who + (n.pov ? ' pov' : ' at-' + (n.think || (n.img === 'office' ? 'left' : 'right')));
            $('#think').innerHTML = '<div class="think-k"><i></i><i></i><i></i>' + (s.who === 'dthought' ? 'Думает врач' : (n.pov ? 'Думает пациент' : 'Думает Андрей Николаевич')) + '</div><div class="think-t">' + words + '</div>';
            return;
          }
          $('#think').className = 'think';
          $('#subs').innerHTML = '<div class="sub b ' + s.who + '">' + (WHO[s.who] ? '<span class="who">' + (s.who === 'you' ? 'Вы говорите вслух' : WHO[s.who] + (s.who === 'patient' || s.who === 'doctor' ? ' говорит' : '')) + '</span>' : '') + esc(s.text) + '</div>';
          if (s.who === 'you' && mySay && mySay.delta) showDelta(mySay.delta);
          return;
        }
        $('#subs').innerHTML = '<div class="sub ' + s.who + '">' + (WHO[s.who] ? '<span class="who">' + WHO[s.who] + '</span>' : '') + (isTh || s.who === 'you' ? '«' + esc(s.text) + '»' : esc(s.text)) + '</div>';
        if (s.who === 'you' && mySay && mySay.delta) showDelta(mySay.delta);
      }, t);
      t += durs[i];
    });
    const bar = $('#vbar'); const t0 = performance.now();
    const timeFrom = game.time, timeTo = Math.max(0, game.time - (n.time || 0));
    (function tick() {
      const k = Math.min(1, (performance.now() - t0) / total);
      if (!bar.isConnected) return;
      bar.style.width = (k * 100) + '%';
      if (n.pov && n.time) { game.time = timeFrom + (timeTo - timeFrom) * k; updHudTime(); }
      if (k < 1) requestAnimationFrame(tick);
    })();
    later(() => {
      if (n.pov) game.time = timeTo;
      const tgt = n.next || '';
      const auto = tgt === '@fork' || tgt === '@s2final' || (NODES[tgt] && NODES[tgt].kind === 'vote');
      if (auto && pos.node) {
        if (NODES[tgt] && NODES[tgt].kind === 'vote' && NODES[tgt].pov) game.snap[tgt] = { trust: game.trust, time: game.time, log: game.log.slice() };
        goTarget(tgt);
        const nv = view(); if (nv.kind === 'vote') { poll(nv.id).open = true; render(); broadcast(true); }
      } else { const e = $('#vend'); if (e) e.classList.add('show'); }
    }, total);
  }

  function showDelta(d) {
    const el = document.createElement('div');
    el.className = 'delta ' + (d > 0 ? 'up' : 'down');
    el.textContent = (d > 0 ? '+' : '−') + Math.abs(d) + ' доверие';
    stage.appendChild(el); setTimeout(() => el.remove(), 2600);
    renderHud(false);
  }

  function qrSvg(url) {
    try { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    catch (e) { return ''; }
  }

  function renderVote(v) {
    const n = v.node; const p = poll(v.id);
    if (!p.open && !p.closed) p.open = true;
    if (n.pov && !game.snap[v.id]) game.snap[v.id] = { trust: game.trust, time: game.time, log: game.log.slice() };
    const bg = n.bg ? IMG[n.bg] : null;
    scene.innerHTML = '<div class="vote' + (n.pov ? ' pov' : '') + (p.closed ? ' closed' : '') + '">' +
      (bg ? '<div class="vote-bg" style="background-image:url(' + bg + ')"></div>' : '<div class="vote-bg" style="background:radial-gradient(100% 80% at 0% 0%, #2a1d4a, #0d0a14)"></div>') +
      '<div class="vote-main"><div><div class="u-tag">' + esc(n.pov ? 'Ваш ход' : (n.label || 'Голосование')) + '</div><h2 class="u-h2" style="margin-top:.35em">' + esc(n.q) + '</h2></div>' +
      '<div class="opts">' + n.opts.map((o, i) => '<button class="opt" data-i="' + i + '"><span class="fill"></span><span class="L">' + LET[i] + '</span><span class="tx">' + esc(o.text) + '</span><span class="pct"><span class="pv">0%</span><small class="pc">0</small></span></button>').join('') + '</div>' +
      (p.closed ? '<div class="hint">' + (n.single || v.id.startsWith('seq') ? 'Далее — продолжить' : 'Далее — запустить выбор зала. Лектор может нажать на любой вариант') + '</div>' : '') +
      '</div><div class="vote-side" id="vside"></div></div>';
    const side = $('#vside');
    if (!p.closed) {
      side.innerHTML = '<div class="qr-card"><div class="qr">' + qrSvg(voteUrl) + '</div><b>Голосуйте с телефона</b><div class="url">' + esc(voteUrl.replace(/^https?:\/\//, '')) + '</div><div class="code">Код зала <b>' + room + '</b></div></div><div class="count"><b id="vcount">0</b>проголосовали</div>';
    } else {
      side.innerHTML = '<div class="res-card"><div class="u-tag">Голосование закрыто</div><div class="big" id="vcount" style="margin-top:.3em">0</div><div class="hint">врачей проголосовали</div></div>';
    }
    scene.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => { if (poll(v.id).closed) branch(v.id, +b.dataset.i); }));
    updateVoteLive();
  }
  function updateVoteLive() {
    const v = view(); if (v.kind !== 'vote') return;
    const n = v.node.opts.length; const c = counts(v.id, n); const tot = c.reduce((a, b) => a + b, 0);
    const p = poll(v.id); const win = p.closed && tot ? majority(v.id, n) : -1;
    scene.querySelectorAll('.opt').forEach((el, i) => {
      const pct = tot ? Math.round(c[i] * 100 / tot) : 0;
      el.querySelector('.fill').style.width = pct + '%';
      el.querySelector('.pv').textContent = pct + '%';
      el.querySelector('.pc').textContent = c[i] + ' ' + plural(c[i], 'голос', 'голоса', 'голосов');
      el.classList.toggle('win', i === win);
      const wt = el.querySelector('.win-tag');
      if (i === win && !wt && !(v.node.single)) { const s = document.createElement('span'); s.className = 'win-tag'; s.textContent = 'Выбор зала'; el.appendChild(s); }
    });
    const vc = $('#vcount'); if (vc) vc.textContent = tot;
  }
  function plural(n, a, b, c) { const m = n % 10, h = n % 100; if (m === 1 && h !== 11) return a; if (m >= 2 && m <= 4 && (h < 10 || h >= 20)) return b; return c; }

  function fmtDate(d) {
    if (!d) return '';
    const m = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const [y, mo, da] = d.split('-').map(Number); if (!y) return d;
    return da + ' ' + m[mo - 1] + ' ' + y + ' года';
  }
  function renderTitle() {
    const M = S.meta; const cinema = true;
    scene.innerHTML = '<div class="title' + (cinema ? '' : ' reg') + '">' +
      '<div class="frames"><i></i><i></i><i></i>' + (cinema ? '<div class="ph" style="background-image:url(' + IMG.intro + ')"></div>' : '') + '</div>' +
      brandHTML(cinema ? 'Дозированно о главном' : 'Дозированно о главном') +
      '<div class="title-body"><div class="u-tag">' + (cinema ? 'Интерактивный кинотеатр' : 'Региональный клинический разбор') + '</div>' +
      '<h1 class="u-h1">' + (cinema ? 'История вашего пациента' : esc(M.topic)) + '</h1>' +
      (cinema ? '<div class="title-topic">' + esc(M.topic).replace(' и решения', '<br>и решения') + '</div>' : '') +
      '<div class="title-foot"><div><b>' + esc(M.lecturer) + '</b><div class="muted">' + esc(M.regalia) + '</div></div><div><b>' + esc(M.city) + '</b><div class="muted">' + esc(M.venue) + '<br>' + esc(fmtDate(M.date)) + '</div></div></div></div></div>';
  }
  function renderSlide(it) {
    if (it.img) { scene.innerHTML = '<div class="slide-img" style="background-image:url(' + it.img + ')"></div>'; return; }
    scene.innerHTML = '<div class="slide"><div class="u-tag">Слайды лектора</div><h1 class="u-h1">' + esc(it.title || '') + '</h1><div class="u-p">' + esc(it.text || '') + '</div>' +
      '<div class="slide-foot">' + brandHTML() + '<span>' + esc(S.meta.lecturer) + ' · ' + esc(S.meta.city) + '</span></div></div>';
  }
  function renderMenu() {
    scene.innerHTML = '<div class="menu"><div><div class="u-tag">Андрей Николаевич, 56 лет</div><h2 class="u-h2" style="margin-top:.3em">Выберите ситуацию</h2></div><div class="menu-grid">' +
      SITUATIONS.map((s, si) => '<button class="sit ' + (s.ok ? 'ok' : 'off') + (doneSit.has(s.n) ? ' done' : '') + '" data-n="' + s.n + '"' + (s.ok ? '' : ' disabled') + '>' +
        (s.img ? '<span class="ph" style="background-image:url(' + IMG[s.img] + ')"></span>' : '') +
        (s.pov ? '<span class="pov-tag">Игровой режим</span>' : '') +
        '<span class="n">' + (si + 1) + '</span><h3>' + esc(s.title) + '</h3><p>' + esc(s.sub) + '</p></button>').join('') +
      '</div><div class="hint">' + menuHint() + '</div></div>';
    scene.querySelectorAll('.sit.ok').forEach((b) => b.addEventListener('click', () => enterSituation(+b.dataset.n)));
  }
  function menuHint() {
    const s = nextSituation();
    const ok = SITUATIONS.map((x, i) => x.ok ? i + 1 : 0).filter(Boolean);
    return 'В демо доступны ситуации ' + ok.join(' и ') + '. Кликер «вперёд» — ' + (s ? 'ситуация ' + (SITUATIONS.indexOf(s) + 1) : 'дальше по программе: отзыв и итоги') + '. Можно выбрать любую ситуацию мышью';
  }
  function renderFork() {
    const node = lastVote ? NODES[lastVote] : null;
    let sum = '';
    if (node) {
      const n = node.opts.length; const c = counts(lastVote, n); const tot = c.reduce((a, b) => a + b, 0);
      if (tot) { const w = majority(lastVote, n); sum = 'Зал выбрал вариант <b>' + LET[w] + '</b> — ' + Math.round(c[w] * 100 / tot) + '% голосов.'; }
      if (node.pov) sum += ' Доверие пациента: <b>' + game.trust + ' из 5</b>.';
    }
    scene.innerHTML = '<div class="fork"><div class="fork-bg" style="background-image:url(' + IMG[lastEndingImg] + ')"></div>' +
      '<div><div class="u-tag">Развилка</div><h2 class="u-h2" style="margin-top:.3em">Что дальше?</h2></div>' +
      (sum ? '<div class="fork-sum">' + sum + '</div>' : '') +
      '<div class="fork-btns">' +
      '<button class="fbtn" data-a="fork"><span class="ic">↺</span>Вернуться к развилке<small>Итоги голосования, можно запустить любой вариант</small></button>' +
      '<button class="fbtn" data-a="alt"><span class="ic">⇄</span>Другая концовка<small>Показать окончание, которое зал не выбрал</small></button>' +
      '<button class="fbtn" data-a="menu"><span class="ic">▦</span>Выбрать другую ситуацию<small>Вернуться в меню ситуаций</small></button>' +
      '</div><div class="hint">Кликер: «вперёд» — ' + (nextSituation() ? 'ситуация ' + (SITUATIONS.indexOf(nextSituation()) + 1) : 'дальше по программе') + ' · кнопка затемнения (B) — другая концовка · «назад» — к окончанию</div></div>';
    scene.querySelectorAll('.fbtn').forEach((b) => b.addEventListener('click', () => cmd(b.dataset.a)));
  }
  function renderFb() {
    scene.innerHTML = '<div class="fb"><div><div class="u-tag">Обратная связь</div><h2 class="u-h2" style="margin-top:.3em">Оцените сеанс</h2>' +
      '<div class="u-p" style="margin-top:.6em">Три коротких вопроса на телефоне — меньше минуты</div>' +
      '<div class="kpis"><div class="kpi"><b id="fbN">0</b><span>ответов</span></div><div class="kpi"><b id="fbAvg">—</b><span>средняя оценка</span></div></div>' +
      '<div class="stars" id="fbStars" style="margin-top:.4em"></div>' +
      '<div class="mini-bars" id="fbBars"></div></div>' +
      '<div class="vote-side"><div class="qr-card"><div class="qr">' + qrSvg(voteUrl) + '</div><b>Отзыв с телефона</b><div class="code">Код зала <b>' + room + '</b></div></div></div></div>';
    updateFb();
  }
  function updateFb() {
    const arr = Object.values(fb); const N = arr.length;
    const e = $('#fbN'); if (!e) return;
    e.textContent = N;
    const avg = N ? arr.reduce((a, b) => a + (+b.rating || 0), 0) / N : 0;
    $('#fbAvg').textContent = N ? avg.toFixed(1).replace('.', ',') : '—';
    const r = Math.round(avg);
    $('#fbStars').innerHTML = N ? '★★★★★'.split('').map((s, i) => '<span class="' + (i < r ? '' : 'off') + '">★</span>').join('') : '';
    const c = FEEDBACK.q3opts.map((o) => arr.filter((x) => x.q3 === o).length);
    const mx = Math.max(1, ...c);
    $('#fbBars').innerHTML = N ? '<div class="hint" style="margin-bottom:.3em">' + esc(FEEDBACK.q3) + '</div>' + FEEDBACK.q3opts.map((o, i) => '<div class="mb"><span>' + esc(o) + '</span><span class="tr"><i style="width:' + (c[i] * 100 / mx) + '%"></i></span><span class="v">' + c[i] + '</span></div>').join('') : '';
  }
  function renderFinale() {
    const voters = new Set(); Object.values(polls).forEach((p) => Object.keys(p.votes).forEach((k) => voters.add(k)));
    Object.keys(fb).forEach((k) => voters.add(k));
    const key = polls.s1_q2 && Object.keys(polls.s1_q2.votes).length ? 's1_q2' : null;
    let cmpHtml = '';
    if (key) {
      const node = NODES.s1_q2; const c = counts(key, 3); const tot = c.reduce((a, b) => a + b, 0) || 1;
      const rows = [{ city: S.meta.city + ' (сегодня)', me: true, p: c.map((x) => Math.round(x * 100 / tot)) }].concat(CITIES.map((x) => ({ city: x.city, p: x.s1_q2 })));
      cmpHtml = '<div class="u-p" style="margin-top:1.2em;color:var(--text)">Ситуация 1. ' + esc(node.q) + '</div><div class="cmp"><span></span>' +
        node.opts.map((o, i) => '<span class="hd"><b>' + LET[i] + '.</b> ' + esc(o.text.length > 52 ? o.text.slice(0, 50) + '…' : o.text) + '</span>').join('') +
        rows.map((r) => '<span class="city' + (r.me ? ' me' : '') + '">' + esc(r.city) + '</span>' + r.p.map((v) => '<span class="cell' + (r.me ? ' me' : '') + '"><i style="width:' + v + '%"></i><span>' + v + '%</span></span>').join('')).join('') +
        '</div><div class="demo-note">Данные других городов в демо условные</div>';
    }
    const otherKeys = Object.keys(polls).filter((k) => k !== key && Object.keys(polls[k].votes).length && !(NODES[k] && NODES[k].single));
    cmpHtml += otherKeys.slice(0, key ? 1 : 2).map((k) => {
      let q, opts;
      if (k.startsWith('seq')) { const it = S.seq[+k.slice(3)]; if (!it) return ''; q = it.q; opts = it.opts; }
      else { q = (k.startsWith('s2') ? 'Ситуация 2. ' : 'Ситуация 1. ') + NODES[k].q; opts = NODES[k].opts.map((o) => o.text); }
      const c = counts(k, opts.length); const tot = c.reduce((a, b) => a + b, 0) || 1;
      return '<div class="u-p" style="margin-top:1.2em;color:var(--text)">' + esc(q) + '</div><div class="mini-bars" style="max-width:none">' + opts.map((o, i) => '<div class="mb" style="grid-template-columns:1fr calc(var(--u)*22) calc(var(--u)*5)"><span>' + LET[i] + '. ' + esc(o.length > 70 ? o.slice(0, 68) + '…' : o) + '</span><span class="tr"><i style="width:' + (c[i] * 100 / tot) + '%"></i></span><span class="v">' + Math.round(c[i] * 100 / tot) + '%</span></div>').join('') + '</div>';
    }).join('');
    scene.innerHTML = '<div class="fin"><div class="u-tag">Итоги сеанса</div><h2 class="u-h2" style="margin-top:.3em">Решения зала</h2>' +
      '<div class="kpis"><div class="kpi"><b>' + voters.size + '</b><span>участников голосования</span></div><div class="kpi"><b>' + Object.values(polls).filter((p) => p.closed).length + '</b><span>голосований</span></div><div class="kpi"><b>' + Object.keys(fb).length + '</b><span>отзывов</span></div></div>' +
      cmpHtml +
      '<div class="credits">' + brandHTML('Дозированно о главном') + '<span>Спасибо за участие · ' + esc(S.meta.lecturer) + ' · ' + esc(S.meta.city) + '</span></div></div>';
    saveReport();
  }

  // ---------- HUD ----------
  function renderHud(voting) {
    const tr = game.trust;
    hud.innerHTML = '<div class="hud-card' + (voting ? ' mini' : '') + '"><div class="hud-k">Пациент</div><h4>' + esc(PATIENT.name) + '</h4><div class="m">' + esc(PATIENT.meta) + '</div><table>' +
      PATIENT.rows.map((r) => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</table></div>' +
      '<div class="hud-right"><div class="hud-box"><div class="hud-k">Время приёма</div><div class="hud-time" id="hTime"></div><div class="hud-sub">осталось из 12 минут</div></div>' +
      '<div class="hud-box"><div class="hud-k">Доверие пациента</div><div class="trust' + (tr <= 1 ? ' low' : '') + '">' + [0, 1, 2, 3, 4].map((i) => '<i class="' + (i < tr ? 'on' : '') + '"></i>').join('') + '</div></div></div>' +
      '<div class="hud-log"><div class="hud-k">Журнал приёма</div>' + (game.log.length ? game.log.slice(-2).map((l) => '<p>Вы: «' + esc(l) + '»</p>').join('') : '<p class="empty">Пока без записей</p>') + '</div>';
    updHudTime();
  }
  function updHudTime() {
    const e = document.getElementById('hTime'); if (!e) return;
    const s = Math.max(0, Math.round(game.time)); e.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    e.classList.toggle('low', s < 240);
  }

  // ---------- симуляция зала ----------
  function simulate() {
    const v = view();
    const N = 32;
    if (v.kind === 'vote') {
      const p = poll(v.id); if (!p.open) { toast('Голосование закрыто'); return; }
      const n = v.node.opts.length;
      const w = v.node.sim || Array.from({ length: n }, () => 0.5 + Math.random());
      const sw = w.reduce((a, b) => a + b, 0);
      for (let k = 0; k < N; k++) {
        later(() => {
          let r = Math.random() * sw, o = 0; while (r > w[o] && o < n - 1) { r -= w[o]; o++; }
          if (p.open) { p.votes['sim' + k] = o; updateVoteLive(); }
          if (k === N - 1) broadcast(false);
        }, 150 + Math.random() * 4500);
      }
      toast('Голосуют 32 врача');
    } else if (v.kind === 'feedback') {
      for (let k = 0; k < 26; k++) later(() => { fb['sim' + k] = { rating: Math.random() < .7 ? 5 : 4, q2: Math.random() < .6 ? 5 : 4, q3: FEEDBACK.q3opts[Math.floor(Math.random() * 4)] }; updateFb(); if (k === 25) { saveReport(); broadcast(false); } }, 150 + Math.random() * 4000);
      toast('Отвечают 26 врачей');
    } else toast('Симуляция работает на голосовании и отзыве');
  }
  function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 2200); }

  // ---------- отчёт ----------
  function saveReport() {
    let all = {}; try { all = JSON.parse(localStorage.getItem('endo_reports') || '{}'); } catch (e) {}
    const P = {};
    Object.entries(polls).forEach(([k, p]) => {
      let q, opts;
      if (k.startsWith('seq')) { const it = S.seq[+k.slice(3)]; if (!it) return; q = it.q; opts = it.opts; }
      else { q = NODES[k].q; opts = NODES[k].opts.map((o) => o.text); }
      const c = counts(k, opts.length);
      P[k] = { q, opts, counts: c, total: c.reduce((a, b) => a + b, 0), closed: p.closed, label: k.startsWith('seq') ? 'Голосование' : (k.startsWith('s1') ? 'Ситуация 1' : 'Ситуация 2') };
    });
    const voters = new Set(); Object.values(polls).forEach((p) => Object.keys(p.votes).forEach((k) => voters.add(k)));
    all[room] = { room, meta: S.meta, updated: Date.now(), polls: P, fb: Object.values(fb), voters: voters.size };
    try { localStorage.setItem('endo_reports', JSON.stringify(all)); } catch (e) {}
  }

  // ---------- управление ----------
  $('#bNext').onclick = next; $('#bPrev').onclick = prev; $('#bSim').onclick = simulate;
  $('#bFull').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
  $('#bReport').href = 'report.html?room=' + room;
  $('#bTh').textContent = 'Мысли: вариант ' + (thStyle === 'b' ? '2' : '1');
  $('#bTh').onclick = () => setTh(thStyle === 'b' ? 'a' : 'b');
  $('#bRemote').onclick = () => {
    $('#modalBody').innerHTML = '<div class="tag">Пульт лектора</div><h3 style="margin:.4em 0 0">Откройте на телефоне</h3><div class="qr">' + qrSvg(remoteUrl) + '</div><a href="' + remoteUrl + '" target="_blank" rel="noopener">' + esc(remoteUrl) + '</a>';
    $('#modal').hidden = false;
  };
  $('#modalX').onclick = () => ($('#modal').hidden = true);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; });
  addEventListener('keydown', (e) => {
    if (e.target.matches('input,textarea')) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (['b', 'B', 'и', 'И', '.', 'ю'].includes(e.key)) { e.preventDefault(); if (lastVote) alt(); }
    else if (e.key === 's' || e.key === 'ы') simulate();
    else if (e.key === 't' || e.key === 'е' || e.key === 'T') setTh(thStyle === 'b' ? 'a' : 'b');
    else if (e.key === 'f' || e.key === 'а') $('#bFull').click();
    else if (e.key === 'Escape') $('#modal').hidden = true;
  });
  const ctrl = $('#ctrl'); let hideT;
  const showCtrl = (e) => {
    if (document.fullscreenElement && e && e.clientY !== undefined && e.clientY < innerHeight - 120) return;
    ctrl.classList.remove('hide'); clearTimeout(hideT); hideT = setTimeout(() => { if (!ctrl.matches(':hover')) ctrl.classList.add('hide'); }, 3500); };
  addEventListener('mousemove', showCtrl); addEventListener('touchstart', showCtrl); showCtrl();

  initMedia().then(() => { render(); broadcast(true); });
  window.__endo = { view, polls, game, cmd };
})();
