// injected into the page to test live-ETA correction on a bus-boarding route
(function () {
  function dump(r) {
    return r.map(function (x) {
      return { label: x.label, total: x.totalMin, live: x.live,
        buses: x.legs.filter(function (L) { return L.type === 'bus'; }).map(function (L) {
          return { code: L.code, board: L.codes && L.codes[0], dep: Math.round(L.depT),
            liveDep: L.liveDep != null ? Math.round(L.liveDep) : null,
            liveWait: L.liveWait != null ? Math.round(L.liveWait) : null }; }) };
    });
  }
  var t = searchPlaces('آزادگان', 1)[0];
  var o = { kind: 'point', lat: 35.8051, lon: 51.4329, label: 'مترو تجریش' };
  var dest = { kind: 'node', nodeKey: 'm' + t.id };
  var before = dump(planAll(o, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  /* inject fake live: stop 1469 route 218 next bus in 7 min (planned ~605 at start 600) */
  __TY.LIVE.map.set(1469, new Map([['218', 7]]));
  __TY.LIVE.ok = true; __TY.LIVE.at = Date.now();
  var after = dump(planAll(o, dest, { startMin: 600, day: 'sat_wed', tempo: 'balanced' }));
  window.__LIVE_TEST = { before: before, after: after };
  return JSON.stringify(window.__LIVE_TEST);
})()
