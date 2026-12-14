/* RunCal widget. Paste where the calendar should appear:
   <div data-runcal data-city="pune" data-limit="8"></div>
   <script src="https://runcal.link/widget.js" async></script>
   data-city: a city slug from runcal.link/city/..., data-distance: marathon | half-marathon | 10k | 5k | ultra */
(function () {
  var base = 'https://runcal.link';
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
    f.style.cssText = 'width:100%;max-width:560px;border:1px solid #e3e2dc;border-radius:10px;height:' + (limit * 53 + 40) + 'px';
    el.appendChild(f);
    var a = document.createElement('a');
    a.href = base + '/';
    a.textContent = 'Indian race calendar by RunCal';
    a.style.cssText = 'display:block;font:12px sans-serif;color:#737981;margin-top:6px';
    el.appendChild(a);
  }
})();
