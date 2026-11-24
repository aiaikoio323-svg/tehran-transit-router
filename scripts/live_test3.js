// test live-ETA correction on an OD whose fastest route boards a bus
(function () {
  function d(r) {
    return r.map(function (x) {
      return { label: x.label, total: x.totalMin, live: x.live,
        buses: x.legs.filter(function (L) { return L.type === 'bus'; }).map(function (L) {
          return { code: L.code, board: L.codes && L.codes[0], dep: Math.round(L.depT),
            liveDep: L.liveDep != null ? Math.round(L.liveDep) : null,
            liveWait: L.liveWait != null ? Math.round(L.liveWait) : null }; }) };
    });
  }
  var f = searchPlaces('میدان تجریش', 1)[0];
  var t = searchPlaces('آزادگان', 1)[0];
  var org = { kind: 'node', nodeKey: (f.t === 'bus' ? 'b' : 'm') + f.id };
  var dest = { kind: 'node', nodeKey: 'm' + t.id };
  var before = d(planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  /* find boarding stop + route code of the first option's bus leg */
  var r0 = planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  var busLeg = r0[0].legs.filter(function (L) { return L.type === 'bus'; })[0];
  var inject = null;
  if (busLeg) {
    var boardCode = busLeg.codes[0];
    var rc = busLeg.code;
    /* planned dep ~605 from start 600 → inject ETA 11 min (later than plan) */
    __TY.LIVE.map.set(boardCode, new Map([[String(rc), 11]]));
    __TY.LIVE.ok = true; __TY.LIVE.at = Date.now();
    inject = { stop: boardCode, route: rc };
  }
  var after = d(planAll(org, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  return JSON.stringify({ before: before, inject: inject, after: after });
})()
