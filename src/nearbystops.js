'use strict';
/* ================= تهران‌یاب — nearbystops: ایستگاه‌های نزدیک من =================
   بر اساس لوکیشن کاربر (GPS یا انتخاب دستی از نقشه) نزدیک‌ترین ایستگاه‌های اتوبوس
   و مترو را با فاصله پیاده و خطوط عبوری نشان می‌دهد؛ برای هر ایستگاه:
   • استعلام زنده (irantracking BusStopETA)
   • برآورد آفلاین (نیم‌سرفاصله جدول)
   • استعلام بدون اینترنت: USSD *713*22# (tel:) + پیامک به ۷۱۰۰۱۰۰۰۱۰ (sms: با متن کد)
   • مبدأ/مقصد گذاشتن، نمایش روی نقشه */

const NB = { pos: null, rows: [] };

/* خطوط عبوری از ایستگاه اتوبوس (روی کدراه تکراری حذف) */
function nbRoutesThrough(code) {
  const seen = new Set(), out = [];
  for (const e of (B.edges.get(code) || [])) {
    if (seen.has(e.routeIdx)) continue;
    seen.add(e.routeIdx);
    const r = DATA.bus.routes[e.routeIdx] || [];
    out.push({ code: r[1], dest: r[5], brt: isBRT(e.routeIdx), routeIdx: e.routeIdx });
  }
  return out;
}

/* دیپ‌لینک استعلام بدون اینترنت — USSD + پیامک */
function nbSmsLinks(code) {
  /* USSD: کد دستوری رسمی شهرداری؛ کد ایستگاه داخل جلسه شماره‌گیری وارد می‌شود */
  const ussd = `tel:${encodeURIComponent('*713*22#')}`;
  /* پیامک سامانه پیامکی حمل‌ونقل: متن = کد ایستگاه، گیرنده ۷۱۰۰۱۰۰۰۱۰ (50001111 قدیمی) */
  const body = encodeURIComponent(String(code));
  const smsA = `sms:7100100010?body=${body}`;      // اندروید/اکسپلورر
  const smsB = `sms:7100100010&body=${body}`;      // iOS قدیمی
  const smsC = `sms:50001111?body=${body}`;        // کانال قدیمی
  return { ussd, smsA, smsB, smsC };
}

function nbWalkMinutes(m) { return Math.max(1, Math.round(m / 80)); }  // ~۸۰m/min پیاده

/* ساخت لیست ایستگاه‌های نزدیک */
function nbBuildList(pos) {
  NB.pos = pos;
  const bus = nearby(pos.lat, pos.lon, 900, 'bus').slice(0, 8);
  const metro = nearby(pos.lat, pos.lon, 1400, 'metro').slice(0, 4);
  NB.rows = [];
  for (const { s, d } of bus) NB.rows.push({ kind: 'bus', s, d });
  for (const { s, d } of metro) NB.rows.push({ kind: 'metro', s, d });
  NB.rows.sort((a, b) => a.d - b.d);
  NB.rows = NB.rows.slice(0, 10);
  return NB.rows.length;
}

function nbRender() {
  const card = $('#nb-card'); if (!card) return;
  const list = $('#nb-list');
  if (!NB.rows.length) {
    card.classList.remove('hidden');
    list.innerHTML = '<div class="eta-loading">در ۹۰۰ متری شما ایستگاهی ثبت نشده است — نقطه دیگری را امتحان کنید.</div>';
    return;
  }
  card.classList.remove('hidden');
  let h = '';
  for (const row of NB.rows) {
    const { s, d, kind } = row;
    const walk = nbWalkMinutes(d);
    const badges = kind === 'bus'
      ? nbRoutesThrough(s.code).slice(0, 5).map(r =>
          `<span class="linebadge${r.brt ? ' brt' : ''}" style="background:${r.brt ? '#0A7D7B' : '#8a5a13'}">${faDigits(r.code)}</span>`).join(' ')
      : (s.lines || []).map(lid => {
          const L = LID2LINE.get(lid); if (!L) return '';
          return `<span class="linebadge" style="background:${lineColor(L.name)}">${faDigits(L.number)}</span>`;
        }).join(' ');
    const nm = kind === 'bus' ? `🚌 ${escapeHtml(s.name)}` : `🚇 ${escapeHtml(s.name)}`;
    const codeCh = kind === 'bus'
      ? `<span class="nb-code">کد ${faDigits(s.code)}</span>` : '<span class="nb-code">مترو</span>';
    const links = nbSmsLinks(s.code);
    const stopId = kind === 'bus' ? s.code : s.id;
    h += `<div class="nb-item" data-kind="${kind}" data-code="${stopId}">
      <div class="nb-head">
        <div class="nb-name">${nm} ${codeCh}</div>
        <div class="nb-dist">🚶 ${faDigits(Math.round(d))} م · ~${faDigits(walk)} دقیقه</div>
      </div>
      <div class="nb-lines">${badges}</div>
      <div class="nb-actions">
        <button class="chip nb-live" data-code="${stopId}" data-kind="${kind}">⏱ زنده</button>
        <button class="chip nb-eta" data-code="${stopId}" data-kind="${kind}">📱 استعلام بدون اینترنت</button>
        <button class="chip nb-map" data-lat="${s.lat}" data-lon="${s.lon}">📍 نقشه</button>
        <button class="chip nb-org" data-code="${s.code}" data-kind="${kind}" data-name="${escapeHtml(s.name)}">🎯 مبدأ</button>
      </div>
      <div class="nb-eta-box hidden" id="nb-eta-${kind === 'bus' ? s.code : 'm' + s.id}"></div>
      ${kind === 'bus' ? `
      <div class="nb-sms hidden" id="nb-sms-${s.code}">
        <div class="nb-sms-row">
          <a class="chip q-dial" href="${links.ussd}">📞 شماره‌گیری ${BUS_QUERY_USSD} و وارد کردن ${faDigits(s.code)}</a>
        </div>
        <div class="nb-sms-row">
          <a class="chip q-dial" href="${links.smsA}">📩 پیامک «${faDigits(s.code)}» به ۷۱۰۰۱۰۰۰۱۰</a>
          <a class="chip q-dial" href="${links.smsC}">📩 کانال قدیمی ۵۰۰۰۱۱۱۱</a>
        </div>
        <div class="eta-loading">بدون اینترنت: کد ایستگاه را در جلسه USSD وارد کنید یا پیامک بدهید؛ پاسخ برایتان پیامک می‌شود.</div>
      </div>` : ''}
    </div>`;
  }
  list.innerHTML = h;
}

/* استعلام زنده هر ردیف (روی دکمه ⏱ زنده) */
async function nbQueryLive(code, kind, boxId) {
  const box = $('#' + boxId); if (!box) return;
  box.classList.remove('hidden');
  if (kind === 'metro') {
    if (!DATA.metro.eta || !DATA.metro.eta[code]) {
      box.innerHTML = '<div class="eta-loading">برای این ایستگاه مترو زمان زنده در دسترس نیست — از جدول خطوط ببینید.</div>';
      return;
    }
    box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
    const rows = await fetchLiveETA({ kind: 'metro', id: code });
    box.innerHTML = '';
    if (!rows || !rows.length) { box.innerHTML = '<div class="eta-loading">زمان زنده گزارش نشد (آفلاین؟)</div>'; return; }
    rows.forEach(r => box.appendChild(r));
    return;
  }
  box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
  const txt = await renderQueryOnline(code);
  box.innerHTML = txt;
}

/* برآورد آفلاین (نیم‌سرفاصله) برای ردیف اتوبوس */
function nbQueryOffline(code, boxId) {
  const box = $('#' + boxId); if (!box) return;
  box.classList.remove('hidden');
  box.innerHTML = renderQueryOffline(code);
}

/* نمایش ایستگاه روی نقشه (مرکز + زوم) */
function nbShowOnMap(lat, lon) {
  document.querySelector('.tab[data-view="map"]').click();
  /* مرکز روی نقطه: scale=8؛ transform = translate(tx,ty) scale(1/scale)
     screen = (world/scale + t) × k → برای مرکز‌شدن: tx = svgW/(2k) − lon/scale */
  map.scale = 8;
  const svg = map.svg.getBoundingClientRect();
  const kx = svg.width / map.vb.w, ky = svg.height / map.vb.h;   // svg px per world unit
  map.tx = svg.width / (2 * kx) - lon / map.scale;
  map.ty = svg.height / (2 * ky) - (-lat) / map.scale;
  applyTransform();
  toast('ایستگاه روی نقشه مرکز شد — برای دیدن همه شبکه دکمه ⌂ را بزنید');
}

/* بارگذاری: GPS یا نقشه */
function nbLocate() {
  if (!navigator.geolocation) {
    toast('مرورگر از موقعیت‌یابی پشتیبانی نمی‌کند — از نقشه نقطه بزنید');
    return;
  }
  toast('در حال دریافت موقعیت…');
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lon } = pos.coords;
    NB.pos = { lat, lon };
    const n = nbBuildList(NB.pos);
    nbRender();
    toast(n ? `نزدیک‌ترین ${faDigits(n)} ایستگاه پیدا شد ✓` : 'ایستگاهی نزدیک شما پیدا نشد');
  }, err => {
    toast('دسترسی به موقعیت ممکن نشد (' + err.message + ') — نقطه را از نقشه انتخاب کنید', 3500);
  }, { enableHighAccuracy: true, timeout: 12000 });
}

function nbPickOnMap() {
  /* حالت انتخاب نقطه از نقشه برای کارت نزدیکی */
  state.pick = 'nearby';
  document.querySelector('.tab[data-view="map"]').click();
  const hint = $('#map-hint');
  if (hint) hint.textContent = '📍 نقطه‌ی خود را روی نقشه بزنید تا ایستگاه‌های نزدیکش را ببینید';
}

/* init: دکمه‌ها + رویدادها */
function initNearbyStops() {
  const card = document.createElement('div');
  card.className = 'card nb-card hidden';
  card.id = 'nb-card';
  card.innerHTML = `<h2>📍 ایستگاه‌های نزدیک من</h2>
    <div class="nb-controls">
      <button class="chip" id="nb-gps">📡 با GPS من</button>
      <button class="chip" id="nb-pick">🗺 انتخاب نقطه از نقشه</button>
      <button class="chip hidden" id="nb-close">بستن</button>
    </div>
    <div id="nb-list"></div>
    <div class="q-hint small muted">فاصله پیاده با سرعت ~۸۰ متر بر دقیقه تخمین زده می‌شود. «استعلام بدون اینترنت» USSD و پیامک رسمی را شماره‌گیری می‌کند.</div>`;
  const form = document.querySelector('#view-plan .form-card');
  form.after(card);
  $('#nb-gps').addEventListener('click', nbLocate);
  $('#nb-pick').addEventListener('click', nbPickOnMap);
  $('#nb-close').addEventListener('click', () => card.classList.add('hidden'));
  /* کلیک‌های هر ردیف */
  card.addEventListener('click', async e => {
    const t = e.target.closest('.chip'); if (!t) return;
    if (t.id === 'nb-gps' || t.id === 'nb-pick' || t.id === 'nb-close') return;
    const kind = t.dataset.kind, code = +t.dataset.code;
    const boxId = kind === 'bus' ? 'nb-eta-' + code : 'nb-eta-m' + t.closest('.nb-item').dataset.code;
    if (t.classList.contains('nb-live')) {
      await nbQueryLive(code, kind, boxId);
    } else if (t.classList.contains('nb-eta')) {
      if (kind === 'bus') {
        const sms = $('#nb-sms-' + code);
        if (sms) sms.classList.toggle('hidden');
      } else {
        const box = $('#' + boxId);
        if (box) {
          box.classList.toggle('hidden');
          box.innerHTML = kind === 'metro'
            ? '<div class="eta-loading">استعلام پیامکی فقط برای ایستگاه اتوبوس فعال است — برای مترو از پنل استعلام یا نمایش زنده استفاده کنید.</div>'
            : renderQueryOffline(code);
        }
      }
    } else if (t.classList.contains('nb-map')) {
      nbShowOnMap(+t.dataset.lat, +t.dataset.lon);
    } else if (t.classList.contains('nb-org')) {
      const s = kind === 'bus' ? B.byCode.get(code) : M.byId.get(code);
      if (!s) return;
      setOD('origin', { kind: 'node', nodeKey: (kind === 'bus' ? 'b' : 'm') + code, label: s.name + (kind === 'bus' ? ' (اتوبوس)' : ' (مترو)') });
      placeMarker('origin');
      toast('مبدأ ثبت شد: ' + s.name);
    }
  });
}

/* هوک onMapTap: وقتی state.pick === 'nearby' → کارت نزدیکی با آن نقطه */
function nbHandleMapPick(lat, lon) {
  NB.pos = { lat, lon };
  state.pick = 'origin';  // بازگشت به حالت عادی انتخاب
  document.querySelector('.tab[data-view="plan"]').click();
  const n = nbBuildList(NB.pos);
  nbRender();
  toast(n ? `نزدیک این نقطه ${faDigits(n)} ایستگاه پیدا شد` : 'ایستگاهی نزدیک این نقطه نبود');
}

window.__TY.nbHandleMapPick = nbHandleMapPick;
