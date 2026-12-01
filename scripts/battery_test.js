/* باتری تست فراگیر: چند OD × چند ساعت × روزهای مختلف — از داخل خود اپ (همان موتور) */
(async function () {
  const OD = {
    tajrish2nmazi:  { o: { kind: 'point', lat: 35.8112, lon: 51.4351, label: 'تجریش' },
                      d: { kind: 'point', lat: 35.6412, lon: 51.3981, label: 'نمازی' } },
    west2azadi:   { o: { kind: 'point', lat: 35.7411, lon: 51.3162, label: 'ستاری کوروش' },
                      d: { kind: 'point', lat: 35.6993, lon: 51.3339, label: 'میدان آزادی' } },
    north2southeast: { o: { kind: 'point', lat: 35.8062, lon: 51.4551, label: 'قلهک' },
                      d: { kind: 'point', lat: 35.6602, lon: 51.4801, label: 'نارمک شرقی' } },
    farGPS:         { o: { kind: 'point', lat: 35.5950, lon: 51.2500, label: 'GPS دور جنوب‌غرب' },
                      d: { kind: 'point', lat: 35.8200, lon: 51.4700, label: 'GPS دور شمال‌شرق' } },
    station2station: { o: { kind: 'node', nodeKey: 'm1', label: 'مترو تجریش' },
                      d: { kind: 'node', nodeKey: 'm60', label: 'مترو کهریزک' } },
  };
  const times = [
    { name: 'صبح ۷:۱۰', t: '07:10', day: '2026-12-01' },
    { name: 'عصر ۱۷:۳۰', t: '17:30', day: '2026-12-01' },
    { name: 'شب ۲۲:۳۰', t: '22:30', day: '2026-12-01' },
    { name: '۳ بامداد', t: '03:00', day: '2026-12-02' },
    { name: 'پنجشنبه عصر', t: '18:00', day: '2026-12-04' },
    { name: 'جمعه ظهر', t: '12:00', day: '2026-12-05' },
  ];
  const results = [];
  for (const [odKey, od] of Object.entries(OD)) {
    for (const tm of times) {
      setOD('origin', od.o); setOD('dest', od.d);
      $('#inp-date').value = tm.day; $('#inp-time').value = tm.t;
      updateDayBadge();
      const t0 = performance.now();
      document.getElementById('btn-plan').click();
      const ms = Math.round(performance.now() - t0);
      const opts = state.options;
      const first = opts[0];
      const cards = {
        fm: !!document.querySelector('.taxi-card.first-mile'),
        lm: !!document.querySelector('.taxi-card.last-mile'),
        full: !!document.querySelector('.taxi-card:not(.first-mile):not(.last-mile)'),
      };
      const liveRows = document.querySelectorAll('.fare-live-row').length;
      const walkOpt = opts.find(o => o.tag === 'walk');
      results.push({
        od: odKey, time: tm.name,
        opts: opts.length,
        first: first ? {
          total: first.totalMin, transfers: first.transfers,
          modes: first.legs.map(l => l.type).join('>'),
          endHM: fmtHM(first.endMin),
        } : null,
        walkDirect: walkOpt ? { min: Math.round(walkOpt.totalMin) } : null,
        cards, liveRows, ms,
        note: document.querySelector('.res-empty') ?
          document.querySelector('.res-empty').textContent.slice(0, 40) : null,
      });
    }
  }
  return JSON.stringify(results);
})()
