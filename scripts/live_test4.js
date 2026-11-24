// same as live_test3 but with ETA=25 (clearly later than planned dep 608-600=8)
(function () {
  function d(r) {
    return r.map(function (x) {
      return { label: x.label, total: x.totalMin,
        buses: x.legs.filter(function (L) { return L.type === 'bus'; }).map(function (L) {
          return { code: L.code, dep: Math.round(L.depT),
            liveDep: L.liveDep != null ? Math.round(L.liveDep) : null,
            liveWait: L.liveWait != null ? Math.round(L.liveWait) : null }; }) };
    });
  }
  var f = searchPlaces('میدان تجریش', 1)[0];
  var t = searchPlaces('آزادگان', 1)[0];
  var org = { kind: 'node', nodeKey: (f.t === 'bus' ? 'b' : 'm') + f.id };
  var dest = { kind: 'node', nodeKey: 'm' + t.id };
  __TY.LIVE.map.set(1447, new Map([['220', 25]]));
  __TY.LIVE.ok = true; __TY.LIVE.at = Date.now();
  var r = planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  return JSON.stringify({ after: d(r) });
})()
