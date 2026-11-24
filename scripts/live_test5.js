// live correction test — ETA=25 at stop 1447 route 220, start=nowMin
(function () {
  var now = new Date();
  var nowMin = now.getHours() * 60 + now.getMinutes();
  __TY.LIVE.map.set(1447, new Map([['220', 25]]));
  __TY.LIVE.ok = true; __TY.LIVE.nowMin = nowMin; __TY.LIVE.at = Date.now();
  var f = searchPlaces('میدان تجریش', 1)[0];
  var t = searchPlaces('آزادگان', 1)[0];
  var r = planAll({ kind: 'node', nodeKey: (f.t === 'bus' ? 'b' : 'm') + f.id },
    { kind: 'node', nodeKey: 'm' + t.id },
    { startMin: nowMin, day: 'sat_wed', tempo: 'balanced' });
  return JSON.stringify({ nowMin: nowMin, opts: r.map(function (x) {
    return { label: x.label, total: x.totalMin, liveApplied: x.liveApplied,
      buses: x.legs.filter(function (L) { return L.type === 'bus'; }).map(function (L) {
        return { code: L.code, dep: Math.round(L.depT),
          liveDep: L.liveDep != null ? Math.round(L.liveDep) : null,
          liveWait: L.liveWait != null ? Math.round(L.liveWait) : null }; }) };
  }) });
})()
