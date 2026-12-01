/* ============================================================
   کرایه آنلاین اسنپ / تپسی — ماژول استعلام زنده
   API-ها از پروژه‌های open-source مهندسی معکوس شدند:
   - اسنپ:  POST app.snapp.taxi/api/api-base/v2/passenger/newprice/s/6/0
   - تپسی:  POST api.tapsi.cab/api/v2.4/ride/preview
   هر دو سرویس API عمومی بی‌احراز ندارند (تست زنده: 403/401)؛
   توکن شخصی مسافر لازم است و فقط روی دستگاه کاربر می‌ماند.
   یافته‌های تست زنده:
   - تپسی CORS آزاد (*) → استعلام مستقیم از اپ تک‌فایل کار می‌کند.
     هدر Cookie در fetch ممنوع است و credentials:'include' با
     allow-origin:* تضاد دارد → فقط x-authorization.
   - اسنپ بدون هدر CORS → از مرورگر ناممکن؛ fallback وب‌اپ رسمی.
   ============================================================ */
const FARE_API = {
  snapp: 'https://app.snapp.taxi/api/api-base/v2/passenger/newprice/s/6/0',
  tapsi: 'https://api.tapsi.cab/api/v2.4/ride/preview',
};
function rideTokens() {
  try { return JSON.parse(localStorage.getItem('ty_ride_tokens') || '{}') || {}; }
  catch (e) { return {}; }
}
function saveRideToken(kind, val) {
  const t = rideTokens();
  t[kind] = String(val || '').trim();
  localStorage.setItem('ty_ride_tokens', JSON.stringify(t));
}
function clearRideToken(kind) {
  const t = rideTokens(); delete t[kind];
  localStorage.setItem('ty_ride_tokens', JSON.stringify(t));
}
async function snappLiveFare(oLat, oLng, dLat, dLng) {
  const tok = rideTokens().snapp;
  if (!tok) return { err: 'no-token' };
  let r;
  try {
    r = await fetch(FARE_API.snapp, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + tok },
      body: JSON.stringify({
        points: [{ lat: +oLat, lng: +oLng }, { lat: +dLat, lng: +dLng }, null],
        round_trip: false, service_types: [1, 2], priceriderecom: false,
      }),
    });
  } catch (e) { return { err: 'cors' }; }
  if (r.status === 401 || r.status === 403) return { err: 'unauthorized' };
  if (!r.ok) return { err: 'http-' + r.status };
  const j = await r.json();
  if (j && j.status === 200 && j.data && j.data.prices) {
    const eco = j.data.prices.find(p => String(p.type) === '1') || j.data.prices[0];
    if (eco && eco.final != null) return { toman: Math.round(eco.final / 10) };
  }
  return { err: 'bad-shape' };
}
async function tapsiLiveFare(oLat, oLng, dLat, dLng) {
  const tok = rideTokens().tapsi;
  if (!tok) return { err: 'no-token' };
  const pad = v => Number(v).toFixed(7);
  let r;
  try {
    r = await fetch(FARE_API.tapsi, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-agent': 'v2.2|passenger|WEBAPP|6.1.4||5.0',
        'x-authorization': tok,
      },
      body: JSON.stringify({
        origin: { latitude: +pad(oLat), longitude: +pad(oLng) },
        destinations: [{ latitude: +pad(dLat), longitude: +pad(dLng) }],
        hasReturn: false, waitingTime: 0, gateway: 'CAB', initiatedVia: 'WEB',
      }),
    });
  } catch (e) { return { err: 'net' }; }
  if (r.status === 401 || r.status === 403) return { err: 'unauthorized' };
  if (!r.ok) return { err: 'http-' + r.status };
  const j = await r.json();
  if (j && j.result === 'OK' && j.data && j.data.categories) {
    const normal = j.data.categories.find(c => c.key === 'NORMAL');
    const svc = normal && normal.services && normal.services.find(s => s.key === 'STANDARD');
    if (svc && svc.prices && svc.prices[0] && svc.prices[0].passengerShare != null) {
      const p = svc.prices[0];
      return { toman: Math.round(p.passengerShare), discount: Math.round(p.discount || 0) };
    }
  }
  return { err: 'bad-shape' };
}
async function rideLiveFares(oLat, oLng, dLat, dLng) {
  const [s, t] = await Promise.all([
    snappLiveFare(oLat, oLng, dLat, dLng).catch(e => ({ err: String(e.message || e) })),
    tapsiLiveFare(oLat, oLng, dLat, dLng).catch(e => ({ err: String(e.message || e) })),
  ]);
  return { snapp: s, tapsi: t };
}
/* refreshable price row — goes inside any taxi card */
function ridePriceRow(container, oLat, oLng, dLat, dLng, est) {
  const row = el('div', 'fare-live-row');
  row.innerHTML =
    `<span class="fl-label">کرایه آنلاین:</span>
     <button class="chip fl-btn" data-p="snapp">اسنپ: <b class="v" data-v="snapp">—</b> ↻</button>
     <button class="chip fl-btn" data-p="tapsi">تپسی: <b class="v" data-v="tapsi">—</b> ↻</button>
     <span class="fl-note"></span>`;
  const note = row.querySelector('.fl-note');
  const setV = (p, txt, ok) => {
    const b = row.querySelector('[data-v="' + p + '"]');
    b.textContent = txt;
    b.closest('.fl-btn').classList.toggle('ok', !!ok);
  };
  const refresh = async () => {
    const toks = rideTokens();
    if (!toks.snapp && !toks.tapsi) {
      note.textContent = 'بدون توکن — عدد «برآورد آفلاین» است. برای قیمت واقعی، توکن شخصی را در تنظیمات وارد کنید.';
      setV('snapp', 'برآورد ' + faDigits(est.mid.toLocaleString('fa-IR')), false);
      setV('tapsi', 'برآورد ' + faDigits(est.mid.toLocaleString('fa-IR')), false);
      return;
    }
    row.classList.add('loading');
    const r = await rideLiveFares(oLat, oLng, dLat, dLng);
    row.classList.remove('loading');
    for (const p of ['snapp', 'tapsi']) {
      const res = r[p];
      if (res && res.toman != null) {
        let txt = faDigits(res.toman.toLocaleString('fa-IR')) + ' ت';
        if (res.discount) txt += ' (با تخفیف ' + faDigits((res.toman + res.discount).toLocaleString('fa-IR')) + ')';
        setV(p, txt, true);
      } else if (res && res.err === 'no-token') {
        setV(p, '—', false);
      } else if (res && res.err === 'unauthorized') {
        setV(p, 'توکن منقضی', false);
        note.textContent = 'توکن ' + (p === 'snapp' ? 'اسنپ' : 'تپسی') + ' منقضی/نامعتبر است — از تنظیمات دوباره بگیرید.';
      } else if (res && res.err === 'cors') {
        setV(p, 'برآورد آفلاین', false);
        note.textContent = 'API اسنپ از مرورگر قابل استعلام نیست (بدون CORS). برای قیمت واقعی اسنپ، دکمه «اسنپ» را بزنید.';
      } else {
        setV(p, 'خطا', false);
        note.textContent = 'استعلام آنلاین ناموفق (شبکه) — عدد «برآورد آفلاین» نمایش داده می‌شود.';
      }
    }
    if (!note.textContent) note.textContent = 'قیمت لحظه‌ای هر دو سرویس ✓ (تومان)';
  };
  row.querySelectorAll('.fl-btn').forEach(b =>
    b.addEventListener('click', e => { e.stopPropagation(); refresh(); }));
  refresh();
  container.appendChild(row);
  return row;
}
