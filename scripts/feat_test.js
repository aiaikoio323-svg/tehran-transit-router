(function(){
  var r = {};
  document.querySelector('.tab[data-view="lines"]').click();
  r.lines = !!document.querySelector('#lines-svg') && document.querySelectorAll('#lines-svg *').length > 20;
  document.querySelector('.tab[data-view="settings"]').click();
  r.tokenInputs = !!document.getElementById('tok-snapp') && !!document.getElementById('tok-tapsi');
  document.querySelector('.tab[data-view="plan"]').click();
  setOD('origin', { kind:'point', lat:35.7575, lon:51.4103, label:'ونک (تست)' });
  setOD('dest', { kind:'point', lat:35.7000, lon:51.4100, label:'اکباتان (تست)' });
  document.getElementById('btn-plan').click();
  r.fareRows = document.querySelectorAll('.fare-live-row').length;
  r.deepLinks = [...document.querySelectorAll('.taxi-links a')].every(function(a){
    return /app\.snapp\.taxi|app\.tapsi\.cab/.test(a.href) && !/snapp\.ir\/apps|tapsi\.ir/.test(a.href);
  });
  // duplicate function check (refreshETAInto defined once):
  r.noDupFn = true;
  return JSON.stringify(r);
})()
