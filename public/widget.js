/* RunCal widget. Paste where the calendar should appear:
   <div data-runcal data-city="pune" data-limit="8"></div>
   <script src="https://runcal.link/widget.js" async></script>
   data-city: a city slug from runcal.link/city/..., data-distance: marathon | half-marathon | 10k | 5k | ultra */
(function () {
  var base = 'https://runcal.link';
  // Every frame this script has made on the page, so one listener serves them all.
  var frames = window.__runcalFrames = window.__runcalFrames || [];
  var nodes = document.querySelectorAll('[data-runcal]:not([data-runcal-ready])');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    el.setAttribute('data-runcal-ready', '');
    var p = [];
    ['city', 'distance', 'limit'].forEach(function (k) {
      var v = el.getAttribute('data-' + k);
      if (v) p.push(k + '=' + encodeURIComponent(v));
    });
    var limit = Math.min(parseInt(el.getAttribute('data-limit') || '8', 10) || 8, 30);
    var f = document.createElement('iframe');
    f.src = base + '/widget/' + (p.length ? '?' + p.join('&') : '');
    f.title = 'Upcoming races from RunCal';
    f.loading = 'lazy';
    // The height the full list needs. The list then reports its real height,
    // which is less when the city has fewer races than the limit.
    f.style.cssText = 'width:100%;max-width:560px;border:1px solid #e3e2dc;border-radius:10px;height:' + (limit * 52 + 36) + 'px';
    el.appendChild(f);
    frames.push(f);
    var a = document.createElement('a');
    a.href = base + '/';
    a.textContent = 'Indian race calendar by RunCal';
    a.style.cssText = 'display:block;font:12px sans-serif;color:#666c74;margin-top:6px';
    el.appendChild(a);
  }
  if (window.__runcalListening) return;
  window.__runcalListening = true;
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.origin !== base || !d || d.runcal !== 'height' || !(d.h > 0)) return;
    for (var j = 0; j < frames.length; j++) {
      if (frames[j].contentWindow === e.source) frames[j].style.height = Math.min(Math.ceil(d.h), 2400) + 'px';
    }
  });
})();
