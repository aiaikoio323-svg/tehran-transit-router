'use strict';
/* ================= تهران‌یاب — livebuses: موقعیت لحظه‌ای اتوبوس‌ها روی نقشه =================
   روش (ترکیب دیتای زنده + شبیه‌سازی، مطابق درخواست):
   1) چند «ایستگاه لنگر» در طول مسیر انتخاب می‌شود (هر ~۶ ایستگاه).
   2) از سرویس زنده BusStopETA برای هر لنگر، ETA اتوبوس‌های این خط را می‌گیریم.
   3) از اختلاف ETA دو لنگر مجاور، سرعت واقعی خط را کالیبره می‌کنیم
      (دو ایستگاه مجاور = معادله دو مجهول: سرعت + فاصله طی‌شده).
   4) موقعیت هر اتوبوس را روی زنجیره‌ی کیلومتری مسیر به‌صورت تقریبی می‌گذاریم
      و با تیک ۱ ثانیه به‌صورت متحرک پیش می‌بریم؛ هر ۴۵ ثانیه دوباره کالیبره می‌کنیم.
   5) اگر شبکه/سرویس نبود → «شبیه‌سازی آفلاین»: اتوبوس‌ها با سرفاصله جدول و
      سرعت پیش‌فرض روی مسیر حرکت می‌کنند (روی نقشه مشخص می‌شود که تخمینی است). */

const LIVE = {
  routeIdx: -1,        // خط انتخابی
  dir: 0,              // 0 = جهت اول (first→last)؛ 1 = جهت دوم
  buses: [],            // [{km, speed, plate?, eta0, dest, sim}]
  sim: false,          // true → حالت شبیه‌سازی آفلاین
  lastCalib: 0,        // ms آخرین کالیبراسیون موفق
  speedKmh: null,       // سرعت کالیبره‌شده (یا null)
  timer: null, tick: null,
  anchors: [],          // ایستگاه‌های لنگر [{stop, km}]
  chain: [],            // زنجیره مسیر جهت‌دار [{stop, km}]
  kmTotal: 0,
  status: 'idle',
};

const LB_FETCH = (code) => fetch('https://application2.irantracking.com/modsapi/api/PublicTransport/BusStopETA', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
  body: JSON.stringify({ BusStopCode: String(code) }),
}).then(r => r.ok ? r.json() : null).catch(() => null);

/* زنجیره‌ی کیلومتری جهت‌دار مسیر (خط + جهت) */
function lbChain(routeIdx, dir) {
  const ch = busRouteChain(routeIdx) || [];
  const seq = dir === 1 ? [...ch].reverse() : ch;
  let km = 0; const out = [];
  for (let i = 0; i < seq.length; i++) {
    if (i > 0) km += hav(seq[i - 1].lat, seq[i - 1].lon, seq[i].lat, seq[i].lon);
    out.push({ stop: seq[i], km });
  }
  return { chain: out, kmTotal: km };
}

/* نقطه روی مسیر در kilometre مشخص → [lon,lat] با درون‌یابی */
function lbPointAt(chain, km) {
  if (!chain.length) return null;
  if (km <= 0) { const s = chain[0].stop; return [s.lon, s.lat]; }
  const last = chain[chain.length - 1];
  if (km >= last.km) { const s = last.stop; return [s.lon, s.lat]; }
  let lo = 0, hi = chain.length - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; (chain[mid].km <= km) ? lo = mid : hi = mid; }
  const a = chain[lo], b = chain[hi];
  const t = (km - a.km) / Math.max(1e-6, b.km - a.km);
  return [a.stop.lon + (b.stop.lon - a.stop.lon) * t, a.stop.lat + (b.stop.lat - a.stop.lat) * t];
}

/* سرعت خط از اختلاف ETA دو لنگر: سرعت = فاصله / (ETA2 − ETA1) برای همان مقصد */
function lbCalibrate(anchors, routeCode) {
  const pairs = [];
  for (let i = 0; i + 1 < anchors.length; i++) {
    const a = anchors[i].data, b = anchors[i + 1].data;
    if (!a || !b) continue;
    const ea = (a.byDest || {})[routeCode], eb = (b.byDest || {})[routeCode];
    if (ea == null || eb == null) continue;
    const dkm = (anchors[i + 1].km - anchors[i].km) / 1000;
    const dtMin = eb - ea;                 // دقیقه
    if (dtMin > 0.4 && dkm > 0.2) pairs.push(dkm / (dtMin / 60));
  }
  if (!pairs.length) return null;
  pairs.sort((x, y) => x - y);
  return pairs[Math.floor(pairs.length / 2)];  // میانه — مقاوم به داده پرت
}

async function lbRefresh() {
  if (LIVE.routeIdx < 0) return;
  const route = DATA.bus.routes[LIVE.routeIdx];
  const code = String(route[1]);          // شماره خط = RouteCode سرویس ETA
  const now = Date.now();
  const day = dayTypeOf(new Date(), DATA.metro.holidays);
  const tt = (BTT.get(LIVE.routeIdx) || {})[day] || BTT_DEFAULT;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const inService = nowMin >= tt.first - 5 && nowMin <= tt.last;
  if (!inService) {          /* خارج از سرویس: نمایش صادقانه، بدون مارکر */
    LIVE.sim = true; LIVE.status = 'off'; LIVE.buses = [];
    lbRender(); return;
  }

  /* 1) استعلام زنده‌ی لنگرها */
  let liveOK = false;
  if (inService) {
    const snaps = await Promise.all(LIVE.anchors.map(a => LB_FETCH(a.stop.code)));
    snaps.forEach((data, i) => {
      if (!data || !Array.isArray(data)) { LIVE.anchors[i].data = null; return; }
      const byDest = {};
      for (const it of data) {
        const det = (it.Details || []).filter(d => d && d.ETAValue != null && d.ETAValue >= 0);
        if (!det.length) continue;
        const key = String(it.RouteCode || '').trim() === code ? code : String(it.RouteCode || '').trim();
        const v = Math.min(...det.map(d => d.ETAValue));
        byDest[key] = Math.min(byDest[key] ?? Infinity, v);
      }
      LIVE.anchors[i].data = { raw: data, byDest };
    });
    liveOK = LIVE.anchors.some(a => a.data && a.data.byDest && a.data.byDest[code] != null);
  }

  /* 2) کالیبره سرعت + مارکرها */
  if (liveOK) {
    const v = lbCalibrate(LIVE.anchors, code);
    if (v && v > 5 && v < 60) { LIVE.speedKmh = v; LIVE.lastCalib = now; }
    LIVE.sim = false;
    /* اتوبوس‌ها = هر ETA مشاهد‌شده در لنگرها → موقعیت تقریبی: km لنگر − eta×سرعت */
    const sp = LIVE.speedKmh || MS.BUS_KMH;
    const seen = [];
    for (const a of LIVE.anchors) {
      const eta = a.data && a.data.byDest ? a.data.byDest[code] : null;
      if (eta == null) continue;
      seen.push(Math.max(0, a.km - eta * 60 * sp * 1000 / 3600));  // eta دقیقه × سرعت km/h → متر
    }
    seen.sort((x, y) => x - y);
    /* حذف اعداد تکراری/خیلی نزدیک (همان اتوبوس دیده‌شده از دو لنگر) */
    LIVE.buses = seen.filter((km, i) => i === 0 || km - seen[i - 1] > 400);
    LIVE.status = 'live';
  } else {
    /* 3) شبیه‌سازی آفلاین: اتوبوس‌ها با فاز سرفاصله روی مسیر */
    LIVE.sim = true;
    const sp = LIVE.speedKmh || MS.BUS_KMH;
    const gapMin = Math.max(4, tt.gap);
    const runMin = LIVE.kmTotal / 1000 / sp * 60;   // مدت یک دور کامل
    const nBus = Math.max(1, Math.round(runMin / gapMin));
    const tMin = nowMin - tt.first;
    LIVE.buses = [];
    for (let i = 0; i < nBus; i++) {
      /* فاز چرخه‌ای: هر اتوبوس در چرخه‌ی خودش، با تفاوت سرفاصله */
      const phase = ((tMin - i * gapMin) % runMin + runMin) % runMin;
      LIVE.buses.push(phase / runMin * LIVE.kmTotal);
    }
    LIVE.status = 'sim';
  }
  lbRender();
}

/* رندر مارکرها + وضعیت */
function lbRender() {
  const layer = document.getElementById('livebusLayer');
  if (!layer) return;
  layer.innerHTML = '';
  const sp = LIVE.speedKmh || MS.BUS_KMH;
  const busy = LIVE.status === 'live' || LIVE.status === 'sim';
  for (const km of LIVE.buses) {
    const p = lbPointAt(LIVE.chain, km);
    if (!p) continue;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    /* هاله جهت‌دار + مثلث کوچک سمت حرکت + نقطه اتوبوس */
    const ahead = lbPointAt(LIVE.chain, Math.min(LIVE.kmTotal, km + 30));
    const ang = ahead ? Math.atan2(-(ahead[1] - p[1]), ahead[0] - p[0]) * 180 / Math.PI : 0;
    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    halo.setAttribute('cx', p[0]); halo.setAttribute('cy', -p[1]);
    halo.setAttribute('r', 0.011); halo.setAttribute('fill', LIVE.sim ? '#f2b83744' : '#37c9f066');
    const bus = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bus.setAttribute('cx', p[0]); bus.setAttribute('cy', -p[1]);
    bus.setAttribute('r', 0.0058);
    bus.setAttribute('fill', LIVE.sim ? '#f2b837' : '#37c9f0');
    bus.setAttribute('stroke', '#0b1220'); bus.setAttribute('stroke-width', 0.0012);
    const tri = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    tri.setAttribute('points', '0,-0.012 0.007,0.006 -0.007,0.006');
    tri.setAttribute('transform', `translate(${p[0]},${-p[1]}) rotate(${(ang + 180).toFixed(1)})`);
    tri.setAttribute('fill', LIVE.sim ? '#f2b837' : '#37c9f0'); tri.setAttribute('opacity', '0.85');
    g.appendChild(halo); g.appendChild(bus); g.appendChild(tri);
    g.dataset.km = String(km);
    layer.appendChild(g);
  }
  const box = document.getElementById('livebus-status');
  if (box) {
    const v = Math.round(sp);
    box.textContent = busy
      ? (LIVE.sim
        ? `🎮 شبیه‌سازی آفلاین · ${faDigits(LIVE.buses.length)} اتوبوس · ${faDigits(v)} km/h تخمینی`
        : `🟢 زنده · ${faDigits(LIVE.buses.length)} اتوبوس · سرعت کالیبره ${faDigits(v)} km/h · رفرش ۴۵ ثانیه`)
      : 'خارج از سرویس — شبیه‌سازی چرخه‌ی روز بعد';
    box.className = 'livebus-status ' + (busy ? (LIVE.sim ? 'sim' : 'live') : 'off');
  }
}

/* تیک انیمیشن: هر ثانیه، اتوبوس‌ها به‌اندازه سرعت جلو می‌روند */
function lbTick() {
  if (LIVE.routeIdx < 0 || !LIVE.buses.length) return;
  const sp = (LIVE.speedKmh || MS.BUS_KMH) / 3.6;   // km/h → متر بر ثانیه
  const layer = document.getElementById('livebusLayer');
  LIVE.buses = LIVE.buses.map(km => Math.min(LIVE.kmTotal, km + sp));
  /* در شبیه‌سازی، اتوبوسی که به انتها رسید از ابتدای چرخه ادامه می‌دهد */
  if (LIVE.sim) LIVE.buses = LIVE.buses.map(km => km >= LIVE.kmTotal ? 0 : km);
  else LIVE.buses = LIVE.buses.filter(km => km < LIVE.kmTotal);
  void 0;
  if (layer) {
    [...layer.children].forEach((g, i) => {
      const km = LIVE.buses[i]; if (km == null) { g.remove(); return; }
      const p = lbPointAt(LIVE.chain, km);
      if (!p) return;
      g.querySelectorAll('circle').forEach(c => {
        c.setAttribute('cx', p[0]); c.setAttribute('cy', -p[1]);
      });
      const tri = g.querySelector('polygon');
      if (tri) tri.setAttribute('transform', `translate(${p[0]},${-p[1]})`);
      g.dataset.km = String(km);
    });
  }
  if (!LIVE.sim && Date.now() - LIVE.lastCalib > 45000) { lbRefresh(); }
}

/* انتخاب خط + جهت و شروع */
async function startLiveBuses(routeIdx, dir) {
  stopLiveBuses();
  if (routeIdx == null || routeIdx < 0) return;
  LIVE.routeIdx = routeIdx; LIVE.dir = dir || 0;
  const { chain, kmTotal } = lbChain(routeIdx, LIVE.dir);
  if (!chain.length) return;
  LIVE.chain = chain; LIVE.kmTotal = kmTotal;
  /* لنگرها: هر ~۶ ایستگاه، حداکثر ۶ لنگر */
  LIVE.anchors = [];
  const step = Math.max(1, Math.floor(chain.length / 6));
  for (let i = Math.floor(step / 2); i < chain.length && LIVE.anchors.length < 6; i += step)
    LIVE.anchors.push({ stop: chain[i].stop, km: chain[i].km, data: null });
  await lbRefresh();
  LIVE.timer = setInterval(lbTick, 1000);
}

function stopLiveBuses() {
  clearInterval(LIVE.timer); clearInterval(LIVE.tick);
  LIVE.timer = null; LIVE.routeIdx = -1; LIVE.buses = [];
  const layer = document.getElementById('livebusLayer');
  if (layer) layer.innerHTML = '';
}

/* پنل انتخاب خط/جهت روی نقشه */
function buildLiveBusPanel() {
  let panel = document.getElementById('livebus-panel');
  if (panel) return;
  panel = el('div', 'livebus-panel');
  panel.id = 'livebus-panel';
  const wrap = document.getElementById('map-wrap') || document.getElementById('view-map');
  if (!wrap) return;
  wrap.appendChild(panel);
  const routes = DATA.bus.routes;
  const sel = el('select');
  sel.id = 'lb-route';
  /* خطوط BRT اول، سپس پرتردد‌ها */
  const order = routes.map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r[3] === 1) - (a.r[3] === 1));
  for (const { r, i } of order) {
    const o = document.createElement('option');
    o.value = i; o.textContent = (r[3] === 1 ? '⭐ ' : '') + `خط ${faDigits(String(r[1]))} — ${r[4]}`;
    sel.appendChild(o);
  }
  panel.appendChild(sel);
  const dirSeg = el('div', 'seg', `
    <button data-d="0" class="active">جهت ${escapeHtml(routes[order[0].i][4])}</button>
    <button data-d="1">جهت ${escapeHtml(routes[order[0].i][5])}</button>`);
  dirSeg.id = 'lb-dir';
  panel.appendChild(dirSeg);
  const btns = el('div', 'row gap', `
    <button class="chip" id="lb-start">▶ نمایش زنده</button>
    <button class="chip" id="lb-stop">⏹ توقف</button>`);
  panel.appendChild(btns);
  const st = el('div', 'livebus-status off', 'غیرفعال');
  st.id = 'livebus-status';
  panel.appendChild(st);
  const syncDir = () => {
    const i = +sel.value;
    dirSeg.querySelectorAll('button').forEach(b => {
      b.textContent = 'جهت ' + (b.dataset.d === '0' ? routes[i][4] : routes[i][5]);
    });
  };
  sel.addEventListener('change', syncDir);
  dirSeg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    dirSeg.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
  });
  document.getElementById('lb-start').addEventListener('click', () => {
    startLiveBuses(+sel.value, +dirSeg.querySelector('button.active').dataset.d);
    toast('استعلام زنده ایستگاه‌های لنگر آغاز شد — موقعیت‌ها تقریبی و متحرک است');
  });
  document.getElementById('lb-stop').addEventListener('click', () => {
    stopLiveBuses();
    const s = document.getElementById('livebus-status');
    if (s) { s.textContent = 'غیرفعال'; s.className = 'livebus-status off'; }
  });
}

/* لایه مارکرها (باید در buildMapBase بعد از routeLayer اضافه شود) */
function ensureLiveBusLayer() {
  let layer = document.getElementById('livebusLayer');
  if (!layer && map.world) {
    layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.id = 'livebusLayer';
    map.world.appendChild(layer);
  }
  return layer;
}

window.__TY.startLiveBuses = startLiveBuses;
window.__TY.stopLiveBuses = stopLiveBuses;
