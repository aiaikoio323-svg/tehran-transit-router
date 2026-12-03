/* تست رگرسیون اتوبوس زنده (حالت زنده) — خط ۲۱۸ در ساعت سرویس:
   anchorها باید ETA واقعی برگردانند → status=live + سرعت کالیبره + مارکر متحرک */
(async function(){
  await startLiveBuses(33, 0);
  await new Promise(r => setTimeout(r, 9000));
  var before = LIVE.buses.map(Math.round);
  await new Promise(r => setTimeout(r, 3200));
  var after = LIVE.buses.map(Math.round);
  return JSON.stringify({
    status: LIVE.status, speed: LIVE.speedKmh && Math.round(LIVE.speedKmh),
    buses: after.length, moved: after.some(function(k,i){ return k > before[i]; }),
    markers: document.getElementById('livebusLayer').children.length,
    anchorsWithEta: LIVE.anchors.filter(function(a){ return a.data && a.data.byDest && a.data.byDest['218'] != null; }).length
  });
})()
