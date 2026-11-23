'use strict';
/* ================= تهران‌یاب — UI + map ================= */

/* ---------- settings ---------- */
const SET = Object.assign({ radius: 800, walkMps: 1.2, transferPenalty: 4, busKmh: MS.BUS_KMH },
  JSON.parse(localStorage.getItem('ty_settings') || '{}'));
const saveSettings = () => localStorage.setItem('ty_settings', JSON.stringify(SET));

const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag);
  if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

/* ---------- state ---------- */
const state = {
  origin: null,   // {kind:'point',lat,lon,label} | {kind:'node',nodeKey,label}
  dest: null,
  pick: 'origin', // map pick mode
  options: [], selected: -1,
  mapRoute: null,
};

/* ---------- tabs ---------- */
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
  if (b.dataset.view === 'map') setTimeout(mapResize, 60);
}));

/* ---------- search modal ---------- */
let searchTarget = 'origin'; // which field opened the modal
function openSearch(target) {
  searchTarget = target;
  $('#search-modal').classList.remove('hidden');
  const inp = $('#search-input'); inp.value = '';
  renderSearchResults('');
  inp.focus();
}
$('#field-origin').addEventListener('click', () => openSearch('origin'));
$('#field-dest').addEventListener('click', () => openSearch('dest'));
$('#field-origin').addEventListener('keydown', e => { if (e.key === 'Enter') openSearch('origin'); });
$('#field-dest').addEventListener('keydown', e => { if (e.key === 'Enter') openSearch('dest'); });
$('#search-close').addEventListener('click', () => $('#search-modal').classList.add('hidden'));
$('#search-modal').addEventListener('click', e => { if (e.target.id === 'search-modal') $('#search-modal').classList.add('hidden'); });
$('#search-input').addEventListener('input', e => renderSearchResults(e.target.value));
$('#search-map').addEventListener('click', () => {
  $('#search-modal').classList.add('hidden');
  document.querySelector('.tab[data-view="map"]').click();
  setPickMode(searchTarget);
  toast('روی نقشه ضربه بزنید تا ' + (searchTarget === 'origin' ? 'مبدأ' : 'مقصد') + ' انتخاب شود');
});

const KIND_META = { metro: { icon:'🚇', cls:'metro' }, bus: { icon:'🚌', cls:'bus' }, poi: { icon:'📍', cls:'poi' } };
function renderSearchResults(q) {
  const box = $('#search-results'); box.innerHTML = '';
  const items = searchPlaces(q, 30);
  if (!items.length) {
    box.appendChild(el('div', 'sr-empty', q ? 'چیزی پیدا نشد — عبارت دیگری را امتحان کنید' : 'نام ایستگاه یا مکان را بنویسید…'));
    return;
  }
  const groups = { metro: '🚇 ایستگاه‌های مترو', bus: '🚌 ایستگاه‌های اتوبوس', poi: '📍 مکان‌های مهم' };
  let last = null;
  for (const it of items) {
    if (it.t !== last) { box.appendChild(el('div', 'sr-group', groups[it.t])); last = it.t; }
    const km = KIND_META[it.t];
    const row = el('div', 'sr-item');
    row.innerHTML = `<div class="ic">${km.icon}</div>
      <div class="tx"><b>${escapeHtml(it.name)}</b><span>${escapeHtml(it.sub || '')}</span></div>`;
    row.addEventListener('click', () => {
      $('#search-modal').classList.add('hidden');
      if (it.t === 'metro') setOD(searchTarget, { kind:'node', nodeKey:'m'+it.id, label: it.name + ' (مترو)' });
      else if (it.t === 'bus') setOD(searchTarget, { kind:'node', nodeKey:'b'+it.id, label: it.name + ' (اتوبوس)' });
      else setOD(searchTarget, { kind:'point', lat: it.lat, lon: it.lon, label: it.name });
    });
    box.appendChild(row);
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function setOD(which, val) {
  state[which] = val;
  updateODFields();
  if (which === 'dest') $('#btn-clear-dest').classList.toggle('hidden', !val);
}
function updateODFields() {
  const o = $('#origin-label'), d = $('#dest-label');
  o.textContent = state.origin ? state.origin.label : 'انتخاب مبدأ…';
  d.textContent = state.dest ? state.dest.label : 'انتخاب مقصد…';
  o.classList.toggle('empty', !state.origin);
  d.classList.toggle('empty', !state.dest);
}
$('#btn-clear-dest').addEventListener('click', e => {
  e.stopPropagation(); setOD('dest', null);
});
$('#btn-swap').addEventListener('click', () => {
  const a = state.origin; setOD('origin', state.dest); setOD('dest', a);
});

/* ---------- GPS ---------- */
$('#btn-gps').addEventListener('click', e => {
  e.stopPropagation();
  if (!navigator.geolocation) return toast('مرورگر شما از موقعیت‌یابی پشتیبانی نمی‌کند');
  toast('در حال دریافت موقعیت…');
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lon } = pos.coords;
    setOD('origin', { kind:'point', lat, lon,
      label: `موقعیت GPS (${lat.toFixed(4)}، ${lon.toFixed(4)})` });
    toast('موقعیت ثبت شد ✓');
  }, err => {
    toast('دسترسی به موقعیت ممکن نشد (' + err.message + ') — دستی انتخاب کنید', 3500);
  }, { enableHighAccuracy: true, timeout: 12000 });
});

/* ---------- date/time ---------- */
function initDateTime() {
  const now = new Date();
  $('#inp-date').value = now.toISOString().slice(0, 10);
  $('#inp-time').value = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  updateDayBadge();
}
function chosenStart() {
  const [h, m] = $('#inp-time').value.split(':').map(Number);
  const d = new Date($('#inp-date').value + 'T00:00:00');
  return (h || 0) * 60 + (m || 0) + (d.getTime() ? 0 : 0);
}
function chosenDay() {
  const d = new Date($('#inp-date').value + 'T12:00:00');
  return dayTypeOf(d, DATA.metro.holidays);
}
function updateDayBadge() {
  const badge = $('#daytype-badge');
  badge.textContent = DAY_LABEL[chosenDay()] || '';
}
['#inp-date', '#inp-time'].forEach(s => $(s).addEventListener('change', updateDayBadge));
$('#btn-now').addEventListener('click', () => { initDateTime(); toast('زمان روی «الان» تنظیم شد'); });

/* ---------- plan ---------- */
$('#btn-plan').addEventListener('click', () => {
  if (!state.origin) return toast('ابتدا مبدأ را انتخاب کنید');
  if (!state.dest) return toast('ابتدا مقصد را انتخاب کنید');
  const sameNode = state.origin.kind === 'node' && state.dest.kind === 'node' &&
    state.origin.nodeKey === state.dest.nodeKey;
  const samePoint = state.origin.kind === 'point' && state.dest.kind === 'point' &&
    Math.abs(state.origin.lat - state.dest.lat) < 1e-4 &&
    Math.abs(state.origin.lon - state.dest.lon) < 1e-4;
  if (sameNode || samePoint) return toast('مبدأ و مقصد یکسان‌اند — مقصد دیگری انتخاب کنید');
  const t0 = performance.now();
  const options = planAll(state.origin, state.dest,
    { startMin: chosenStart(), day: chosenDay(),
      transferPenalty: SET.transferPenalty, busKmh: SET.busKmh });
  const ms = Math.round(performance.now() - t0);
  state.options = options; state.selected = options.length ? 0 : -1;
  renderResults(ms);
  if (options.length) drawRouteOnMap(options[0]);
});
function legPoints(L) {
  if (L.type === 'walk') return [];
  if (L.type === 'bus') return (L.codes || []).map(c => B.byCode.get(c)).filter(Boolean)
    .map(s => [s.lon, s.lat]);
  return (L.ids || []).map(id => M.byId.get(id)).filter(Boolean).map(s => [s.lon, s.lat]);
}
function renderResults(msTaken) {
  const box = $('#results'); box.innerHTML = '';
  if (!state.options.length) {
    box.appendChild(el('div', 'res-empty',
      'مسیری با وسایل نقلیه عمومی یافت نشد.<br>شاید سرویس در این ساعت فعال نیست — ساعت دیگری را امتحان کنید، یا شعاع دسترسی را در تنظیمات بیشتر کنید.'));
    return;
  }
  const tabs = el('div', 'opt-tabs');
  state.options.forEach((o, i) => {
    const chip = el('button', 'chip' + (i === 0 ? ' active' : ''),
      `${o.label} · ${faDigits(o.totalMin)} دقیقه`);
    chip.addEventListener('click', () => {
      state.selected = i;
      tabs.querySelectorAll('.chip').forEach((c, j) => c.classList.toggle('active', j === i));
      renderTimeline(o);
      drawRouteOnMap(o);
      document.getElementById('results').scrollIntoView({ behavior:'smooth', block:'nearest' });
    });
    tabs.appendChild(chip);
  });
  box.appendChild(tabs);
  renderTimeline(state.options[0]);
  if (msTaken > 60) toast('زمان محاسبه: ' + faDigits(msTaken) + ' میلی‌ثانیه');
}
function renderTimeline(o) {
  let box = $('#timeline');
  if (!box) {
    box = el('div'); box.id = 'timeline'; $('#results').appendChild(box);
  }
  box.innerHTML = '';
  /* summary card */
  const card = el('div', 'opt-card selected');
  const segBar = el('div', 'opt-seg');
  const tot = o.segs.reduce((a, s) => a + s.min, 0) || 1;
  o.segs.forEach(s => { const i = el('i'); i.style.flex = s.min;
    i.style.background = s.color; segBar.appendChild(i); });
  card.appendChild(el('div', 'opt-head',
    `<div class="opt-total">${faDigits(o.totalMin)} <small>دقیقه</small></div>
     <div style="text-align:left">
       <div style="font-size:.9rem">رسیدن: <b>${fmtHM(o.endMin)}</b></div>
       <div style="font-size:.72rem;color:var(--muted)">${faDigits(o.transfers)} تعویض · ${faDigits(Math.round(o.walkMeters))} متر پیاده</div>
     </div>`));
  card.appendChild(segBar);
  card.appendChild(el('div', 'opt-arrive', `برچسب: ${o.label} — طبق زمان‌بندی ${DAY_LABEL[chosenDay()]}`));
  box.appendChild(card);

  /* timeline legs */
  const tl = el('div', 'timeline');
  o.legs.forEach((L, idx) => {
    const g = el('div', 'leg ' + (L.type === 'walk' ? 'leg-walk' : ''));
    const rail = el('div', 'leg-rail');
    const nodeColor = L.type === 'metro' ? (L.color || '#37c9f0') :
      L.type === 'bus' ? '#f2b837' : 'var(--muted2)';
    rail.appendChild(el('div', 'leg-node'));
    const line = el('div', 'leg-line');
    if (L.type !== 'walk') { line.style.background = nodeColor; }
    rail.appendChild(line);
    const body = el('div', 'leg-body');
    let title = '';
    if (L.type === 'walk') {
      title = `<span class="t">🚶 پیاده‌روی</span>
        <span class="badge b-walk">~${faDigits(Math.round(L.meters || 0))} متر · ${faDigits(Math.round(L.min))} دقیقه</span>`;
      if (L.from && L.to) title += `<div class="leg-time">${escapeHtml(L.from.name || '')} ← ${escapeHtml(L.to.name || '')}</div>`;
    } else if (L.type === 'metro') {
      title = `<span class="linebadge" style="background:${L.color}">${faDigits((DATA.metro.lines.find(x => x.name === L.line) || {}).number || '')}</span>
        <span class="t">مترو ${escapeHtml(L.label || '')}</span>`;
      const a = L.stops && L.stops[0], b = L.stops && L.stops[L.stops.length - 1];
      title += `<div class="leg-time">از <b>${escapeHtml(a || '')}</b> به <b>${escapeHtml(b || '')}</b>` +
        (L.depT != null ? ` — حرکت ${fmtHM(L.depT)}` : '') +
        ` — رسیدن ${fmtHM(L.endMin)} · ${faDigits(L.stops ? Math.max(0, L.stops.length - 1) : 0)} ایستگاه</div>`;
    } else {
      title = `<span class="linebadge" style="background:#8a5a13">🚌 ${faDigits(L.code || '')}</span>
        <span class="t">اتوبوس به ${escapeHtml(L.dest || '')}</span>`;
      const a = L.stops && L.stops[0], b = L.stops && L.stops[L.stops.length - 1];
      title += `<div class="leg-time">از <b>${escapeHtml(a || '')}</b> به <b>${escapeHtml(b || '')}</b>` +
        (L.depT != null ? ` — حرکت ${fmtHM(L.depT)}` : '') +
        ` — رسیدن ${fmtHM(L.endMin)} · ${faDigits(L.stops ? Math.max(0, L.stops.length - 1) : 0)} ایستگاه</div>`;
    }
    body.appendChild(el('div', 'leg-title', title));
    if (L.type !== 'walk' && L.stops && L.stops.length > 2) {
      const det = el('details');
      det.className = 'leg-stations';
      const head = el('summary', null, `نمایش ${faDigits(L.stops.length)} ایستگاه`);
      head.style.color = 'var(--accent)'; head.style.cursor = 'pointer';
      det.appendChild(head);
      L.stops.forEach(s => det.appendChild(el('li', null, escapeHtml(s))));
      body.appendChild(det);
    }
    if (L.type === 'metro' && L.stations && L.stations.length) {
      const st = L.stations[0];
      if (st && st.facilities && st.facilities.length) {
        const fac = el('div', 'fac');
        st.facilities.slice(0, 6).forEach(f => fac.appendChild(el('span', null, escapeHtml(f))));
        body.appendChild(el('div', 'opt-arrive', 'امکانات ایستگاه مبدا این مرحله:'));
        body.appendChild(fac);
      }
    }
    /* live ETA button (online bonus) */
    if (L.type !== 'walk') {
      const etaTarget = L.type === 'bus'
        ? { kind:'bus', code: L.codes && L.codes[0] }
        : { kind:'metro', id: L.ids && L.ids[0] };
      const supported = etaTarget.kind === 'bus'
        ? !!(etaTarget.code && B.byCode.get(etaTarget.code))
        : !!(etaTarget.id && DATA.metro.eta && DATA.metro.eta[etaTarget.id]);
      if (supported) {
        const btn = el('button', 'chip eta-btn', '⏱ زمان‌های زنده این ایستگاه');
        const etaBox = el('div', 'eta-box hidden');
        btn.addEventListener('click', async () => {
          if (!etaBox.classList.contains('hidden')) {
            etaBox.classList.add('hidden'); return;
          }
          etaBox.classList.remove('hidden');
          etaBox.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
          const res = await fetchLiveETA(etaTarget);
          etaBox.innerHTML = '';
          if (!res || !res.length) {
            etaBox.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (شاید خارج سرویس یا آفلاین هستید)</div>';
            return;
          }
          res.forEach(r => etaBox.appendChild(r));
        });
        body.appendChild(btn);
        body.appendChild(etaBox);
      }
    }
    g.appendChild(rail); g.appendChild(body);
    tl.appendChild(g);
  });
  box.appendChild(tl);
}

/* ---------- live ETA (online feature, graceful offline) ---------- */
const ETA_API = 'https://application2.irantracking.com/modsapi/api/PublicTransport';
async function fetchLiveETA(target) {
  try {
    const url = target.kind === 'bus' ? ETA_API + '/BusStopETA' : ETA_API + '/SubwayStationETA';
    const body = target.kind === 'bus'
      ? { BusStopCode: String(target.code) } : { StationID: DATA.metro.eta[target.id] };
    const r = await fetch(url, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body) });
    if (!r.ok) return null;
    const data = await r.json();
    const rows = [];
    for (const item of (data || [])) {
      const det = (item.Details || []).filter(d => d && d.ETAValue != null && d.ETAValue >= 0);
      if (!det.length) continue;
      const eta = Math.min(...det.map(d => d.ETAValue));
      const row = el('div', 'eta-row');
      if (target.kind === 'bus') {
        row.innerHTML = `<span class="linebadge" style="background:#8a5a13">🚌 ${faDigits(item.RouteCode || '')}</span>
          <span class="eta-dir">${escapeHtml(item.DestinationName || '')}</span>
          <b class="eta-min">${eta < 1 ? 'همین حالا' : faDigits(eta) + ' دقیقه'}</b>`;
      } else {
        row.innerHTML = `<span class="linebadge" style="background:#0A7D7B">🚇</span>
          <span class="eta-dir">به ${escapeHtml(item.DestinationName || '')}</span>
          <b class="eta-min">${eta < 1 ? 'همین حالا' : faDigits(eta) + ' دقیقه'}</b>`;
      }
      rows.push(row);
    }
    rows.sort((a, b) => a.textContent && b.textContent ? 0 : 0);
    return rows;
  } catch (e) {
    return null;
  }
}

/* ================= MAP ================= */
const map = { svg: null, world: null, vb: { x:0, y:0, w:100, h:100 },
  scale: 1, tx: 0, ty: 0, initW: 100, initH: 100 };
function project(lon, lat) { return [lon, -lat]; }

function buildMapBase() {
  const svg = $('#map'); map.svg = svg;
  /* bounds over metro */
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const s of M.list) {
    minLon = Math.min(minLon, s.lon); maxLon = Math.max(maxLon, s.lon);
    minLat = Math.min(minLat, s.lat); maxLat = Math.max(maxLat, s.lat);
  }
  const pad = 0.02;
  const x0 = minLon - pad, x1 = maxLon + pad, y0 = -(maxLat + pad), y1 = -(minLat - pad);
  map.vb = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  svg.innerHTML = '';
  const world = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  world.id = 'world'; map.world = world;
  svg.appendChild(world);

  /* bus dots (hidden by default) */
  const busLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  busLayer.id = 'busLayer'; busLayer.style.display = 'none';
  for (const s of B.list) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', 0.0035); c.setAttribute('fill', '#5a6b8c'); c.setAttribute('fill-opacity', '0.65');
    busLayer.appendChild(c);
  }
  world.appendChild(busLayer);

  /* metro lines */
  const lineLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  for (const L of DATA.metro.lines) {
    const edges = DATA.metro.connections.filter(c => c[0] === L.id);
    if (!edges.length) continue;
    const adj = new Map();
    const deg = new Map();
    for (const [, a, b] of edges) {
      if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b);
      if (!adj.has(b)) adj.set(b, []); adj.get(b).push(a);
      deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1);
    }
    const used = new Set();
    const chains = [];
    const walk = (n) => {
      const chain = [n]; used.add(n);
      let cur = n;
      for (;;) {
        const nxt = (adj.get(cur) || []).filter(x => !used.has(x));
        if (!nxt.length) break;
        const pick = nxt.find(x => (deg.get(x) || 9) > 2 ? false : true) || nxt[0];
        /* prefer degree-1 continuation */
        chain.push(pick); used.add(pick); cur = pick;
      }
      return chain;
    };
    for (const [n, d] of deg) {
      if (d === 1 && !used.has(n)) chains.push(walk(n));
    }
    for (const n of adj.keys()) if (!used.has(n)) chains.push(walk(n));
    const color = lineColor(L.name);
    for (const chain of chains) {
      if (chain.length < 2) continue;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      p.setAttribute('points', chain.map(id => {
        const s = M.byId.get(id); return s ? `${s.lon},${-s.lat}` : '';
      }).filter(Boolean).join(' '));
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
      p.setAttribute('stroke-width', 0.0055); p.setAttribute('stroke-opacity', '0.9');
      p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      lineLayer.appendChild(p);
    }
  }
  world.appendChild(lineLayer);

  /* route layer + markers layer */
  const routeLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  routeLayer.id = 'routeLayer';
  const markerLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  markerLayer.id = 'markerLayer';
  world.appendChild(routeLayer); world.appendChild(markerLayer);

  /* metro stations (interactive) */
  const stLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  for (const s of M.list) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.dataset.sid = s.id;
    const main = (s.lines || [])[0];
    const L = LID2LINE.get(main);
    const color = L ? lineColor(L.name) : '#9aa5b5';
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', s.transfer ? 0.008 : 0.0048);
    c.setAttribute('fill', s.transfer ? '#e8eefc' : color);
    c.setAttribute('stroke', color); c.setAttribute('stroke-width', 0.0028);
    g.appendChild(c);
    g.addEventListener('click', ev => { ev.stopPropagation(); showStationPopup(s); });
    stLayer.appendChild(g);
  }
  world.appendChild(stLayer);
  initPanZoom();
}

function showStationPopup(s) {
  const pop = $('#map-popup');
  pop.classList.remove('hidden');
  const lineBadges = (s.lines || []).map(lid => {
    const L = LID2LINE.get(lid); if (!L) return '';
    return `<span class="linebadge" style="background:${lineColor(L.name)}">${faDigits(L.number)}</span>`;
  }).join(' ');
  pop.innerHTML = `<h3>${escapeHtml(s.name)}</h3>
    <div class="sub">${lineBadges} ${s.nameEn ? '· ' + escapeHtml(s.nameEn) : ''}</div>
    ${s.address ? `<div class="sub">${escapeHtml(s.address)}</div>` : ''}
    ${s.facilities && s.facilities.length ? `<div class="fac">${s.facilities.map(f => `<span>${escapeHtml(f)}</span>`).join('')}</div>` : ''}
    ${DATA.metro.eta && DATA.metro.eta[s.id] ? '<div id="pop-eta" class="eta-box"></div>' : ''}
    <div class="row">
      <button class="chip" id="pop-origin">🎯 مبدأ</button>
      <button class="chip" id="pop-dest">🏁 مقصد</button>
      <button class="chip" id="pop-live">⏱ زنده</button>
      <button class="chip" id="pop-close">بستن</button>
    </div>`;
  $('#pop-close').addEventListener('click', () => pop.classList.add('hidden'));
  $('#pop-live').addEventListener('click', async () => {
    const box = $('#pop-eta');
    if (!box) return;
    box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
    const rows = await fetchLiveETA({ kind:'metro', id: s.id });
    box.innerHTML = '';
    if (!rows || !rows.length) {
      box.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (آفلاین؟)</div>';
      return;
    }
    rows.forEach(r => box.appendChild(r));
  });
  $('#pop-origin').addEventListener('click', () => {
    setOD('origin', { kind:'node', nodeKey:'m'+s.id, label: s.name + ' (مترو)' });
    pop.classList.add('hidden'); placeMarker('origin');
    document.querySelector('.tab[data-view="plan"]').click();
  });
  $('#pop-dest').addEventListener('click', () => {
    setOD('dest', { kind:'node', nodeKey:'m'+s.id, label: s.name + ' (مترو)' });
    pop.classList.add('hidden'); placeMarker('dest');
    document.querySelector('.tab[data-view="plan"]').click();
  });
}

/* ---------- markers & route overlay ---------- */
function nodeCoord(v) {
  if (v.kind === 'point') return [v.lon, v.lat];
  const k = v.nodeKey;
  if (k[0] === 'm') { const s = M.byId.get(+k.slice(1)); return s ? [s.lon, s.lat] : null; }
  const s = B.byCode.get(+k.slice(1)); return s ? [s.lon, s.lat] : null;
}
function placeMarker(which) {
  const layer = document.getElementById('markerLayer'); if (!layer) return;
  let m = document.getElementById('marker-' + which);
  if (m) m.remove();
  const v = state[which]; if (!v) return;
  const c = nodeCoord(v); if (!c) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.id = 'marker-' + which;
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  ring.setAttribute('cx', c[0]); ring.setAttribute('cy', -c[1]);
  ring.setAttribute('r', 0.014); ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', which === 'origin' ? '#7ee0a4' : '#f27b63');
  ring.setAttribute('stroke-width', 0.004);
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('cx', c[0]); dot.setAttribute('cy', -c[1]);
  dot.setAttribute('r', 0.007);
  dot.setAttribute('fill', which === 'origin' ? '#7ee0a4' : '#f27b63');
  g.appendChild(ring); g.appendChild(dot);
  layer.appendChild(g);
}
function drawRouteOnMap(o) {
  placeMarker('origin'); placeMarker('dest');
  const layer = document.getElementById('routeLayer'); if (!layer) return;
  layer.innerHTML = '';
  for (const L of o.legs) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    let pts = [], color = '#6b7a9c', dash = null, w = 0.006;
    if (L.type === 'walk') {
      const from = L._from || L.from, to = L._to || L.to;
      const cf = legEndpointCoord(o, L, 'from'), ct = legEndpointCoord(o, L, 'to');
      if (cf && ct) pts = [cf, ct];
      dash = '0.008 0.008'; w = 0.0035; color = '#9db3d8';
    } else {
      pts = legPoints(L);
      color = L.type === 'metro' ? (L.color || '#37c9f0') : '#f2b837';
      if (L.type === 'bus') w = 0.0045;
    }
    if (pts.length < 2) continue;
    p.setAttribute('points', pts.map(x => `${x[0]},${-x[1]}`).join(' '));
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', w); p.setAttribute('stroke-opacity', '0.95');
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    if (dash) p.setAttribute('stroke-dasharray', dash);
    layer.appendChild(p);
  }
}
function legEndpointCoord(o, L, which) {
  const idx = o.legs.indexOf(L);
  if (which === 'from') {
    const w = L.from || {}; if (w.kind) return epCoord(w);
    if (idx > 0) { const prev = o.legs[idx-1]; const pl = prev.stops; if (pl && pl.length) return stopCoord(o.legs[idx-1], pl[pl.length-1]); }
    const st = L.stops && L.stops[0]; if (st) return stopCoord(L, st);
    return nodeCoord(state.origin);
  } else {
    const w = L.to || {}; if (w.kind) return epCoord(w);
    const st = L.stops && L.stops[L.stops.length-1]; if (st) return stopCoord(L, st);
    if (idx < o.legs.length-1) { const nx = o.legs[idx+1]; const ns = nx.stops && nx.stops[0]; if (ns) return stopCoord(nx, ns); }
    return nodeCoord(state.dest);
  }
}
function epCoord(w) {
  if (w.kind === 'point') return null;
  if (w.kind === 'metro') { const s = M.list.find(x => x.name === w.name); return s ? [s.lon, s.lat] : null; }
  const s = B.list.find(x => x.name === w.name); return s ? [s.lon, s.lat] : null;
}
function stopCoord(L, name) {
  if (L.type === 'metro') { const s = M.list.find(x => x.name === name); return s ? [s.lon, s.lat] : null; }
  const s = B.list.find(x => x.name === name); return s ? [s.lon, s.lat] : null;
}

/* ---------- pan/zoom ---------- */
function initPanZoom() {
  const svg = map.svg;
  let drag = null, pointers = new Map(), pinch = null;
  svg.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY };
    else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { d: Math.hypot(pts[0][0]-pts[1][0], pts[0][1]-pts[1][1]), scale: map.scale };
      drag = null;
    }
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size === 2) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0][0]-pts[1][0], pts[0][1]-pts[1][1]);
      const ns = Math.min(60, Math.max(0.8, pinch.scale * d / pinch.d));
      applyZoom(ns);
    } else if (drag) {
      const rect = svg.getBoundingClientRect();
      const kx = map.vb.w / rect.width, ky = map.vb.h / rect.height;
      map.tx += (e.clientX - drag.x) * kx / map.scale;
      map.ty += (e.clientY - drag.y) * ky / map.scale;
      drag = { x: e.clientX, y: e.clientY };
      applyTransform();
    }
  });
  const up = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (drag && Math.abs(e.clientX - drag.x) < 4 && Math.abs(e.clientY - drag.y) < 4) onMapTap(e);
      drag = null;
    }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    applyZoom(map.scale * (e.deltaY < 0 ? 1.18 : 0.85));
  }, { passive: false });
  $('#map-zin').addEventListener('click', () => applyZoom(map.scale * 1.35));
  $('#map-zout').addEventListener('click', () => applyZoom(map.scale / 1.35));
  $('#map-reset').addEventListener('click', () => { map.scale = 1; map.tx = 0; map.ty = 0; applyTransform(); });
  $('#map-bus').addEventListener('click', e => {
    const layer = document.getElementById('busLayer');
    const on = layer.style.display !== 'none';
    layer.style.display = on ? 'none' : '';
    e.currentTarget.classList.toggle('on', !on);
  });
}
function applyZoom(ns) {
  map.scale = Math.min(60, Math.max(0.8, ns));
  applyTransform();
}
function applyTransform() {
  if (!map.world) return;
  map.world.setAttribute('transform',
    `translate(${map.tx} ${map.ty}) scale(${1/map.scale})`);
}
function svgToLonLat(e) {
  const svg = map.svg, pt = svg.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  const ctm = svg.getScreenCTM(); if (!ctm) return null;
  const p = pt.matrixTransform(ctm.inverse());
  return { lon: p.x, lat: -p.y };
}
function onMapTap(e) {
  const ll = svgToLonLat(e); if (!ll) return;
  setOD(state.pick, { kind:'point', lat: ll.lat, lon: ll.lon,
    label: `نقطه نقشه (${ll.lat.toFixed(4)}، ${ll.lon.toFixed(4)})` });
  placeMarker(state.pick);
  toast((state.pick === 'origin' ? 'مبدأ' : 'مقصد') + ' روی نقشه ثبت شد');
  setPickMode(state.pick === 'origin' ? 'dest' : 'origin');
}
function setPickMode(which) {
  state.pick = which;
  document.querySelectorAll('#pick-mode .chip').forEach(c =>
    c.classList.toggle('active', c.dataset.pick === which));
  const hint = $('#map-hint');
  hint.textContent = which === 'origin' ? '🎯 روی نقشه مبدأ را انتخاب کنید' : '🏁 روی نقشه مقصد را انتخاب کنید';
}
document.querySelectorAll('#pick-mode .chip').forEach(c =>
  c.addEventListener('click', () => setPickMode(c.dataset.pick)));
function mapResize() { /* svg viewBox auto-scales; nothing needed */ }

/* ---------- settings UI ---------- */
function bindSeg(id, key, cast) {
  const box = $(id);
  const sync = () => [...box.querySelectorAll('button')].forEach(b =>
    b.classList.toggle('active', cast(b.dataset.v) === SET[key]));
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    SET[key] = cast(b.dataset.v); saveSettings(); sync();
  });
  sync();
}
bindSeg('#set-radius', 'radius', Number);
bindSeg('#set-walk', 'walkMps', Number);
bindSeg('#set-penalty', 'transferPenalty', Number);
bindSeg('#set-busspeed', 'busKmh', Number);
$('#btn-reset-settings').addEventListener('click', () => {
  localStorage.removeItem('ty_settings');
  location.reload();
});

/* ---------- init ---------- */
function init() {
  initDateTime();
  updateODFields();
  buildMapBase();
  setPickMode('origin');
  $('#data-info').innerHTML =
    `ایستگاه مترو: <b>${faDigits(M.list.length)}</b> · خط/شاخه مترو: <b>${faDigits(DATA.metro.lines.length)}</b>` +
    ` · ایستگاه اتوبوس: <b>${faDigits(B.list.length)}</b> · مسیر اتوبوس: <b>${faDigits(DATA.bus.routes.length)}</b>` +
    ` · مکان مهم: <b>${faDigits(DATA.poi.length)}</b><br>` +
    `زمان‌بندی قطارها: ${faDigits(Object.values(DATA.metro.timetables).reduce((a, d) => a + Object.keys(d).length, 0))} جهت × ۳ نوع روز — به‌روزرسانی ۱۴۰۵`;
  /* first-use hint */
  if (!localStorage.getItem('ty_seen')) {
    localStorage.setItem('ty_seen', '1');
    toast('خوش آمدید! مبدأ و مقصد را انتخاب کنید', 3200);
  }
}
init();

/* ---------- test hooks ---------- */
window.__TY.test = {
  setODByNames(fromName, toName, time, day) {
    const f = searchPlaces(fromName, 1)[0], t = searchPlaces(toName, 1)[0];
    if (!f || !t) return { error: 'station not found', f: !!f, t: !!t };
    const mk = it => it.t === 'metro' ? { kind:'node', nodeKey:'m'+it.id } :
      it.t === 'bus' ? { kind:'node', nodeKey:'b'+it.id } :
      { kind:'point', lat: it.lat, lon: it.lon };
    return { options: planAll(mk(f), mk(t),
      { startMin: time, day: day || 'sat_wed', transferPenalty: SET.transferPenalty, busKmh: SET.busKmh }) };
  },
  state, SET,
};
