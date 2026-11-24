// UI flow: set OD from real stations at current time, click plan
(function () {
  var f = searchPlaces('میدان تجریش', 1)[0];
  var t = searchPlaces('آزادگان', 1)[0];
  setOD('origin', { kind: 'node', nodeKey: (f.t === 'bus' ? 'b' : 'm') + f.id, label: f.name });
  setOD('dest', { kind: 'node', nodeKey: 'm' + t.id, label: t.name });
  var now = new Date();
  document.querySelector('#inp-time').value =
    String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  document.querySelector('#btn-plan').click();
  return 'planned at ' + document.querySelector('#inp-time').value;
})()
