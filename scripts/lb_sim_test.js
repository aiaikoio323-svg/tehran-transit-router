(async function(){
  // prepare chain for route 0 dir 0:
  var { chain, kmTotal } = lbChain(0, 0);
  LIVE.chain = chain; LIVE.kmTotal = kmTotal; LIVE.routeIdx = 0;
  // anchors not needed — emulate sim directly with noon tMin:
  var tt = (BTT.get(0) || {})['sat_wed'] || BTT_DEFAULT;
  var sp = 22, runMin = kmTotal/1000/sp*60, tMin = 12*60 - tt.first, gapMin = Math.max(4, tt.gap);
  var nBus = Math.max(1, Math.round(runMin/gapMin));
  LIVE.buses = [];
  for (var i=0;i<nBus;i++){
    var phase = ((tMin - i*gapMin) % runMin + runMin) % runMin;
    LIVE.buses.push(phase/runMin*kmTotal);
  }
  LIVE.sim = true; LIVE.status = 'sim'; LIVE.speedKmh = null;
  lbRender();
  var markersBefore = document.getElementById('livebusLayer').children.length;
  var kmBefore = LIVE.buses.map(function(k){ return Math.round(k); });
  // manual 3 ticks (~3s):
  lbTick(); lbTick(); lbTick();
  var kmAfter = LIVE.buses.map(function(k){ return Math.round(k); });
  var markersAfter = document.getElementById('livebusLayer').children.length;
  var label = document.getElementById('livebus-status').textContent;
  // interpolation sanity: point at km=0 must equal first stop coords; mid km must be between neighbors:
  var p0 = lbPointAt(chain, 0);
  var pMid = lbPointAt(chain, kmTotal/2);
  var pEnd = lbPointAt(chain, kmTotal);
  return JSON.stringify({
    nBus: nBus, markersBefore: markersBefore, markersAfter: markersAfter,
    kmBefore: kmBefore, kmAfter: kmAfter, deltaM: kmAfter.map(function(k,i){ return k - kmBefore[i]; }),
    label: label,
    endpoints: {
      startLon: +p0[0].toFixed(4), midLon: +pMid[0].toFixed(4), endLon: +pEnd[0].toFixed(4),
      startIsFirstStop: (Math.abs(p0[0]-chain[0].stop.lon)<1e-9 && Math.abs(p0[1]-chain[0].stop.lat)<1e-9),
      endIsLastStop: (Math.abs(pEnd[0]-chain[chain.length-1].stop.lon)<1e-9 && Math.abs(pEnd[1]-chain[chain.length-1].stop.lat)<1e-9)
    }
  });
})()
