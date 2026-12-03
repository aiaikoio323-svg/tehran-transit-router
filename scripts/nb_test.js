/* تست رگرسیون ایستگاه‌های نزدیک (nearbystops.js) */
(function(){
  var out = {};
  // 1) build list at ونک:
  var n = nbBuildList({ lat:35.7575, lon:51.4103 });
  nbRender();
  out.count = n;
  out.items = document.querySelectorAll('.nb-item').length;
  var first = document.querySelector('.nb-item');
  out.firstHasDist = !!first.querySelector('.nb-dist').textContent.match(/م/);
  out.firstHasActions = first.querySelectorAll('.nb-actions .chip').length === 4;
  // 2) multi-route stop badges:
  var s = B.byCode.get(5097);
  nbBuildList({ lat:s.lat, lon:s.lon }); nbRender();
  out.multiBadges = document.querySelectorAll('.nb-item')[0].querySelectorAll('.nb-lines .linebadge').length;
  // 3) SMS deep links shape:
  var it = document.querySelector('.nb-item');
  it.querySelector('.nb-eta').click();
  var box = document.getElementById('nb-sms-' + it.dataset.code);
  var links = Array.from(box.querySelectorAll('a')).map(function(a){ return a.getAttribute('href'); });
  out.ussdLink = links[0] === 'tel:' + encodeURIComponent('*713*22#');
  out.smsLink = /^sms:7100100010\?body=\d+$/.test(links[1]);
  out.oldSms = /^sms:50001111\?body=\d+$/.test(links[2]);
  // 4) routes-through correctness for 5097:
  out.routes5097 = nbRoutesThrough(5097).length;
  return JSON.stringify(out);
})()
