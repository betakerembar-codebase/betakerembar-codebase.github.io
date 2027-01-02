{
  const c = window.BETA || {};
  const $ = s => document.querySelector(s);

  // contact details and social links
  const local = /^(localhost|127\.0\.0\.1|)$/.test(location.hostname);
  const href = { phone: v => 'tel:' + v.replace(/[^\d+]/g, ''), whatsapp: v => 'https://wa.me/' + v.replace(/\D/g, ''), email: v => 'mailto:' + v };
  for (const el of document.querySelectorAll('[data-link]')) {
    const key = el.dataset.link, value = (c[key] || '').trim(), icon = 'icon' in el.dataset;
    const box = el.closest('li') || el;
    if (value) {
      el.href = href[key] ? href[key](value) : value;
      if (!icon && !el.textContent) el.textContent = value;
      if (!/^(tel|mailto):/.test(el.href)) { el.target = '_blank'; el.rel = 'noopener'; }
      box.hidden = false;
    } else if (local && (icon || box !== el)) {
      if (icon) el.title = 'חסר'; else el.textContent = 'חסר';
      el.removeAttribute('dir');
      el.classList.add('missing');
      box.hidden = false;
    }
  }

  // in the sidebar, over the opening hours, and inside the frame on phones
  for (const soon of document.querySelectorAll('.opening')) {
    soon.textContent = c.openingSoon || '';
    soon.hidden = !c.openingSoon;
  }

  // mobile menu
  const side = $('.side'), burger = $('.burger');
  const toggle = on => { side.classList.toggle('show', on); burger.setAttribute('aria-expanded', on); };
  burger.addEventListener('click', () => toggle(!side.classList.contains('show')));
  document.addEventListener('click', e => { if (e.target.closest('nav a') || !side.contains(e.target)) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && side.classList.contains('show')) { toggle(false); burger.focus(); } });

  // underline the section being read
  const links = [...document.querySelectorAll('nav a')], sections = links.map(a => $(a.hash));
  const spy = () => {
    let i = sections.findLastIndex ? sections.findLastIndex(s => s.getBoundingClientRect().top < Math.min(innerHeight * .4, 200)) : 0;
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4) i = links.length - 1;
    links.forEach((a, n) => n === Math.max(i, 0) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  };
  addEventListener('scroll', spy, { passive: true });
  addEventListener('resize', spy);
  spy();

  // enlarge photos, and move between the photos of the same gallery
  const dialog = $('dialog'), big = dialog.querySelector('img'), count = dialog.querySelector('.count'), caption = dialog.querySelector('.caption');
  let photos = [], at = 0;
  const go = i => {
    const n = photos.length;
    at = (i + n) % n;
    big.src = photos[at].href;
    big.alt = photos[at].querySelector('img').alt;
    caption.textContent = photos[at].dataset.caption || '';
    caption.hidden = !caption.textContent;
    caption.scrollTop = 0;
    count.textContent = n > 1 ? `${at + 1} / ${n}` : '';
    for (const near of [at + 1, at - 1]) new Image().src = photos[(near + n) % n].href;
  };
  $('main').addEventListener('click', e => {
    const a = e.target.closest('.photo, .posts a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    photos = [...a.parentElement.children];
    for (const b of dialog.querySelectorAll('[data-step]')) b.hidden = photos.length < 2;
    big.removeAttribute('src');   // otherwise the last photo flashes first
    go(photos.indexOf(a));
    dialog.showModal();
  });
  dialog.addEventListener('click', e => {
    const b = e.target.closest('[data-step]');
    if (b) go(at + +b.dataset.step);
    else if (e.target !== big && e.target !== caption) dialog.close();
  });
  // the page reads right to left, so the next photo is the one on the left
  dialog.addEventListener('keydown', e => {
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    go(at + step);
  });
  let touch = null;
  dialog.addEventListener('touchstart', e => { touch = e.touches.length === 1 && !(window.visualViewport?.scale > 1.01) ? e.touches[0] : null; }, { passive: true });
  dialog.addEventListener('touchend', e => {
    if (!touch) return;
    const x = e.changedTouches[0].clientX - touch.clientX, y = e.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.5) go(at + (x > 0 ? 1 : -1));
  });

  // open / closed, from the staff's Google Sheet
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const DAYS_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const HOURS_TAB = 'שעות פתיחה';   // the name of the tab in the sheet
  const badge = $('.badge');
  const id = ((c.sheet || '').match(/\/d\/([\w-]+)/) || [])[1];
  const soonText = $('#hours .soon').textContent;
  let hours = null;   // seven entries: { from, to } in minutes, or undefined when closed that day

  const minutes = t => { const m = /^\s*(\d{1,2})[:.](\d{2})/.exec(t); return m && +m[1] < 25 && +m[2] < 60 ? m[1] * 60 + +m[2] : null; };
  const clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const jerusalem = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: p.hour * 60 + +p.minute };
  };
  const dayName = d => d === 6 ? 'בשבת' : 'ביום ' + DAYS[d];

  function closedText() {
    // before the bar opens for the first time, the weekly hours do not apply yet
    if (c.openingSoon) return 'סגור, ' + c.openingSoon;
    if (!hours || !hours.some(Boolean)) return 'סגור, שעות הפתיחה יפורסמו בקרוב';
    const now = jerusalem();
    for (let i = 0; i < 8; i++) {
      const d = (now.day + i) % 7, h = hours[d];
      if (!h) continue;
      if (i === 0) {
        if (now.min < h.from) return 'סגור, נפתח היום ב-' + clock(h.from);
        // opening time has just passed and staff have not switched to open yet
        if (now.min < h.from + 60) return 'סגור כרגע, נפתח בקרוב';
        continue;
      }
      return 'סגור, נפתח ' + dayName(d) + ' ב-' + clock(h.from);
    }
  }
  // "open now", with tonight's hours when they are known. After midnight that is still last night's row
  function openText() {
    const now = jerusalem(), t = hours && hours[now.day], y = hours && hours[(now.day + 6) % 7];
    const h = y && y.to !== null && y.to < y.from && now.min < y.to ? y : t && now.min >= t.from ? t : null;
    return 'פתוח עכשיו' + (h && h.to !== null ? ' | \u2066' + clock(h.from) + '–' + clock(h.to) + '\u2069' : '');
  }
  function show(status) {
    const open = /^(פתוח|open)$/i.test(status), closed = /^(סגור|closed?)$/i.test(status);
    const text = open ? openText() : closed ? closedText() : '';
    badge.hidden = !text;
    badge.classList.toggle('open', open);
    if (badge.textContent !== text) badge.textContent = text;
  }
  function showHours() {
    const any = hours && hours.some(Boolean), dl = $('#hours dl');
    $('#hours .soon').hidden = any;
    dl.hidden = !any;
    if (!any) return;
    dl.replaceChildren(...DAYS.map((name, d) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = hours[d] ? clock(hours[d].from) + (hours[d].to === null ? '' : ' עד ' + clock(hours[d].to)) : 'סגור';
      row.append(dt, dd);
      return row;
    }));
  }

  // times arrive as Date(1899,11,30,18,0,0), whatever way the sheet displays them
  const cell = v => {
    const t = /^Date\(\d+,\d+,\d+,(\d+),(\d+)/.exec(v?.v);
    return t ? t[1] + ':' + t[2].padStart(2, '0') : String(v?.f ?? v?.v ?? '').trim();
  };
  // Google serves the sheet as a script that calls back with the rows
  let n = 0;
  const read = (tab, headers) => new Promise((ok, fail) => {
    const cb = 'betaSheet' + ++n, s = document.createElement('script');
    const end = f => v => { clearTimeout(timer); s.remove(); window[cb] = () => {}; f(v); };
    const timer = setTimeout(() => end(fail)(), 10000);
    window[cb] = r => r.status === 'error' || !r.table ? end(fail)() : end(ok)(r.table.rows.map(x => x.c.map(cell)));
    s.onerror = () => end(fail)();
    s.src = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=responseHandler:${cb}&headers=${headers}&sheet=${encodeURIComponent(tab)}&_=${Date.now()}`;
    document.head.append(s);
  });
  // live updates: while the page is on screen, check the status every 10 seconds and the hours every 5 minutes
  let busy = false, timer, status = '', statusAt = 0, hoursAt = 0;
  async function refresh() {
    clearTimeout(timer);
    if (busy || document.hidden) return;
    busy = true;
    const due = Date.now() - hoursAt > 300000;
    const [st, hr] = await Promise.allSettled([read('status', 0), due && read(HOURS_TAB, 0)]);
    busy = false;
    if (due && hr.status === 'fulfilled') {
      hoursAt = Date.now();
      hours = DAYS.map((name, d) => {
        const r = hr.value.find(x => (x[0] || '').replace(/^יום /, '') === name || (x[0] || '').toLowerCase().startsWith(DAYS_EN[d]));
        const from = r ? minutes(r[1] || '') : null;
        return from === null ? undefined : { from, to: minutes(r[2] || '') };
      });
      $('#hours .soon').textContent = soonText;
      showHours();
    } else if (!hours) $('#hours .soon').textContent = 'לא הצלחנו לטעון את השעות כרגע';
    if (st.status === 'fulfilled') {
      // the status is the first cell that says open or closed, with or without a heading above it.
      // Google answers with the first tab when a tab is missing, so a sheet with one cell is enough
      status = st.value.flat().find(v => /^(פתוח|סגור|open|closed?)$/i.test(v)) || '';
      statusAt = Date.now();
    } else if (Date.now() - statusAt > 60000) status = '';   // a short drop keeps the last answer, a longer one hides the badge
    show(hours || /^(פתוח|open)$/i.test(status) ? status : '');
    timer = setTimeout(refresh, st.status === 'fulfilled' ? 10000 : 30000);
  }
  if (id) {
    refresh();
    document.addEventListener('visibilitychange', refresh);
  } else show(c.statusWithoutSheet || '');
}
