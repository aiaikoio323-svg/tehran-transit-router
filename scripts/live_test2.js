// test live-ETA correction when the trip actually boards bus route 218 at stop 1469
(function () {
  function d(r) {
    return r.map(function (x) {
      return { label: x.label, total: x.totalMin,
        buses: x.legs.filter(function (L) { return L.type === 'bus'; }).map(function (L) {
          return { code: L.code, board: L.codes && L.codes[0], dep: Math.round(L.depT),
            liveDep: L.liveDep != null ? Math.round(L.liveDep) : null,
            liveWait: L.liveWait != null ? Math.round(L.liveWait) : null }; }) };
    });
  }
  var t = searchPlaces('آزادگان', 1)[0];
  var dest = { kind: 'node', nodeKey: 'm' + t.id };
  var org = { kind: 'node', nodeKey: 'b1469' };
  var before = d(planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  __TY.LIVE.map.set(1469, new Map([['218', 7]]));
  __TY.LIVE.ok = true; __TY.LIVE.at = Date.now();
  var after = d(planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  return JSON.stringify({ before: before, after: after });
})()
