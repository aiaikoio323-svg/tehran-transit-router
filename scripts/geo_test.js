/* ============ تست جامع ۱۵+ سناریو از نقاط مختلف تهران + خارج محدوده ============
   نقاط: تجریش (شمال‌غرب)، پیروزی (شرق)، آزادی (غرب)، ولیعصر جنوب، بازار,
   ونک، اقددسیه، تهرانپارس، شهرك قائم (خارج شرق), گرمدره/کرج (خارج غرب),
   حرم مطهر (جنوب), پیامبر اعظم... + سناریوهای خاص
   خروجی: برای هر مسیر M=مودها، T=مجموع دقیقه، X=انتقال، W=پیاده م
   + اسنپ/تپسی: دیپ‌لینک، متن برآورد
=========================================================================== */
(function(){
  var P = { /* نقاط واقعی شهر */
    tajrish:   { lat:35.8007, lon:51.4295 },  // تجریش
    vanak:     { lat:35.7575, lon:51.4103 },  // ونک
    aghdasiyeh:{ lat:35.7720, lon:51.4760 },  // اقددسیه (شمال‌شرق)
    tehranpars:{ lat:35.7360, lon:51.5290 },  // تهرانپارس (شرق)
    pirouzi:   { lat:35.7130, lon:51.4620 },  // پیروزی (شرق-مرکز)
    azadi:     { lat:35.6999, lon:51.4015 },  // آزادی (غرب)
    bazaar:    { lat:35.6712, lon:51.4137 },  // بازار بزرگ (جنوب)
    shahed:    { lat:35.6450, lon:51.3900 },  // شهید (جنوب‌غرب)
    sadeqiye:  { lat:35.7000, lon:51.3390 },  // صادقیه (غرب)
    narmak:    { lat:35.7280, lon:51.5100 },  // نارمک
    pirooziS:  { lat:35.6950, lon:51.4800 },  // پیروزی جنوبی
    qods:      { lat:35.7950, lon:51.4180 },  // قدس/قلهک
    /* خارج از محدوده */
    qaim:      { lat:35.7330, lon:51.5860 },  // شهرک قائم (خارج شرق)
    varamin:   { lat:35.6600, lon:51.6500 },  // ورامین (خارج جنوب‌شرق)
    garmdareh: { lat:35.7400, lon:51.2300 },  // گرمدره (خارج غرب)
    haram:     { lat:35.5900, lon:51.3900 }   // حرم مطهر (خارج جنوب)
  };
  function pt(p) { return { kind:'point', lat:p.lat, lon:p.lon }; }
  function route(o, d, opt) {
    var opts = { startMin: (opt && opt.startMin) || 480,
                 day: (opt && opt.day) || 'sat_wed',
                 tempo: 'balanced', transferPenalty: SET.transferPenalty, busKmh: SET.busKmh };
    var r = planAll(pt(o), pt(d), opts);
    return r.length ? r[0] : null;
  }
  function summarize(s) {
    if (!s) return null;
    return {
      T: Math.round(s.totalMin),                       // مجموع دقیقه
      X: s.transfers,                                   // انتقال
      M: s.legs.map(function(l){                        // توالی مودها
        if (l.type === 'walk') return 'w' + Math.round(l.min);
        if (l.type === 'bus') return 'B' + (DATA.bus.routes[l.routeIdx] || [])[1];
        if (l.type === 'metro') return 'M' + l.line;
        return '?';
      }).join('>'),
      W: Math.round(s.legs.filter(function(l){ return l.type === 'walk'; })
               .reduce(function(a, l){ return a + l.min; }, 0)),   // پیاده کل (دقیقه)
      walkM: Math.round(s.legs.filter(function(l){ return l.type === 'walk'; })
               .reduce(function(a, l){ return a + (l.meters || 0); }, 0)),  // پیاده کل (متر)
      end: Math.round(s.endMin)
    };
  }
  var out = {};
  /* ۱ تجریش→بازار (شمال→جنوب کلاسیک) */
  out.taj_baz = summarize(route(P.tajrish, P.bazaar));
  /* ۲ تجریش→آزادی (شمال→غرب) */
  out.taj_azadi = summarize(route(P.tajrish, P.azadi));
  /* ۳ ونک→تهرانپارس (مرکز→شرق) */
  out.van_tpars = summarize(route(P.vanak, P.tehranpars));
  /* ۴ اقددسیه→صادقیه (شمال‌شرق→غرب) */
  out.agh_sadegh = summarize(route(P.aghdasiyeh, P.sadeqiye));
  /* ۵ نارمک→بازار (شرق→جنوب) */
  out.nrmk_baz = summarize(route(P.narmak, P.bazaar));
  /* ۶ پیروزی→قدس (شرق→شمال) */
  out.pir_qods = summarize(route(P.pirouzi, P.qods));
  /* ۷ بازار→شهید (جنوب→جنوب‌غرب کوتاه) */
  out.baz_shahed = summarize(route(P.bazaar, P.shahed));
  /* ۸ صادقیه→اقددسیه (غرب→شمال‌شرق بلند) */
  out.sadg_agh = summarize(route(P.sadeqiye, P.aghdasiyeh));
  /* ۹ تهرانپارس→آزادی (شرق→غرب عرضی) */
  out.tpar_azadi = summarize(route(P.tehranpars, P.azadi));
  /* ۱۰ شهرک قائم→بازار (خارج شرق→مرکز) */
  out.qaim_baz = summarize(route(P.qaim, P.bazaar));
  /* ۱۱ گرمدره→تجریش (خارج غرب→شمال) */
  out.garm_taj = summarize(route(P.garmdareh, P.tajrish));
  /* ۱۲ حرم→تجریش (خارج جنوب→شمال بلندترین) */
  out.haram_taj = summarize(route(P.haram, P.tajrish));
  /* ۱۳ ورامین→ونک (خارج جنوب‌شرق→مرکز) */
  out.varamin_vanak = summarize(route(P.varamin, P.vanak));
  /* ۱۴ تجریش→تجریش (هم‌مکان — باید walk-only یا خیلی کوتاه) */
  out.same_place = summarize(route(P.tajrish, { lat:35.8010, lon:51.4300 }));
  /* ۱۵ شب ۲۳:۰۰ تجریش→بازار (مترو بسته → BRT شبانه‌روزی؟) */
  out.night_23 = summarize(route(P.tajrish, P.bazaar, { startMin: 1380 }));
  /* ۱۶ بامداد ۴:۳۰ بازار→ونک */
  out.dawn_430 = summarize(route(P.bazaar, P.vanak, { startMin: 270 }));
  /* ۱۷ جمعه ۱۰ صبح تجریش→تهرانپارس */
  out.fri_morning = summarize(route(P.tajrish, P.tehranpars, { day: 'friday' }));
  /* ۱۸ پیاده خالص؟ نقطه→۴۰۰م بعدی */
  out.short_hop = summarize(route({ lat:35.7560, lon:51.4100 }, { lat:35.7540, lon:51.4120 }));
  return JSON.stringify(out, null, 1);
})()
