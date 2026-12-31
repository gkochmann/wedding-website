(function () {
  var cfg = window.WEDDING || {}, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // links from config.js
  $$('[data-link]').forEach(function (a) {
    var url = cfg[a.dataset.link]; if (!url) return;
    a.href = url; a.hidden = false;
    $$('[data-soon="' + a.dataset.link + '"]').forEach(function (n) { n.hidden = true; });
  });

  // header
  var top = document.querySelector('.top'), btn = document.querySelector('.menu');
  function menu(open) { top.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); btn.textContent = open ? 'Close' : 'Menu'; document.body.style.overflow = open ? 'hidden' : ''; }
  btn.addEventListener('click', function () { menu(!top.classList.contains('open')); });
  $$('.top a').forEach(function (a) { a.addEventListener('click', function () { menu(false); }); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && top.classList.contains('open')) { menu(false); btn.focus(); } });
  matchMedia('(min-width:861px)').addEventListener('change', function (e) { if (e.matches) menu(false); });

  // things that settle in as they are reached
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } });
  }, { threshold: .15, rootMargin: '0px 0px -6% 0px' });
  $$('.in,.reveal,.stop').forEach(function (n) { io.observe(n); });

  // the winding line through the event plan, drawn as you scroll
  var track = document.querySelector('.track'), path = track && track.querySelector('path'), len = 0;
  function wind() {
    if (!track) return;
    var box = track.getBoundingClientRect(), pts = $$('.stop', track).map(function (s) {
      var d = s.querySelector('.dot'), r = s.getBoundingClientRect(), narrow = innerWidth <= 760;
      var sway = narrow ? 0 : parseFloat(getComputedStyle(s).getPropertyValue('--sway'));
      return [r.left - box.left + d.offsetLeft + 5.5 + (narrow ? 0 : sway), r.top - box.top + r.height / 2];
    });
    var a = pts[0], small = innerWidth <= 760, k = small ? 6 : 34;
    var d = 'M' + a[0] + ' ' + (a[1] - (small ? 40 : 62));
    // a small loop, like the one on the invitation
    if (!small) d += ' c 4 26 -8 34 -30 36 s -36 -20 -16 -26 s 44 22 46 52'; else d += ' L' + a[0] + ' ' + a[1];
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i - 1], q = pts[i], h = (q[1] - p[1]) / 2, s = (i % 2 ? 1 : -1) * k;
      d += ' C' + (p[0] + (small ? -k : k * .9 * (p[0] > q[0] ? 1 : -1) * .6)) + ' ' + (p[1] + h) + ' ' + (q[0] + (small ? s : k * .9 * (q[0] > p[0] ? 1 : -1) * .6)) + ' ' + (q[1] - h) + ' ' + q[0] + ' ' + q[1];
    }
    path.setAttribute('d', d); len = path.getTotalLength(); path.style.strokeDasharray = len; draw();
  }
  var wides = $$('[data-drift]');
  function draw() {
    top.classList.toggle('solid', top.classList.contains('inner') || scrollY > innerHeight * .55);
    if (track) {
      var r = track.getBoundingClientRect(), t = (innerHeight * .72 - r.top) / r.height;
      path.style.strokeDashoffset = calm ? 0 : len * (1 - Math.max(0, Math.min(1, t)));
    }
    if (!calm) wides.forEach(function (w) {
      var r = w.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
      var t = (r.top + r.height / 2 - innerHeight / 2) / (innerHeight + r.height);
      w.firstElementChild.style.transform = 'translateY(' + (t * -14).toFixed(2) + '%)';
    });
  }
  var tick = false;
  addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; draw(); }); } }, { passive: true });
  if (track && 'ResizeObserver' in window) new ResizeObserver(wind).observe(track);
  if (document.fonts) document.fonts.ready.then(wind);
  addEventListener('resize', wind); wind(); draw();

  // map: each address lights up its pin, and the shuttle drives its route
  $$('.places li').forEach(function (li) {
    var pin = document.querySelector('.pin[data-pin="' + li.dataset.pin + '"]');
    ['mouseenter', 'focusin'].forEach(function (e) { li.addEventListener(e, function () { pin.classList.add('on'); }); });
    ['mouseleave', 'focusout'].forEach(function (e) { li.addEventListener(e, function () { pin.classList.remove('on'); }); });
  });
  var route = document.getElementById('route'), ride = document.querySelector('.ride');
  if (route) {
    var L = route.getTotalLength(), at = function (t) { var p = route.getPointAtLength(L * t); ride.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + (p.y + 5).toFixed(1) + ')'); };
    at(calm ? .5 : .12);
    var start = null, on = false;
    var step = function (now) {
      if (!on) { start = null; return; }
      if (start === null) start = now;
      var s = ((now - start) / 1000) % 20, t = s < 8 ? s / 8 : s < 10 ? 1 : s < 18 ? 1 - (s - 10) / 8 : 0;
      t = t * t * (3 - 2 * t); at(.12 + t * .8); requestAnimationFrame(step);
    };
    if (!calm) new IntersectionObserver(function (e) { var was = on; on = e[0].isIntersecting; if (on && !was) requestAnimationFrame(step); }).observe(route.ownerSVGElement);
  }
})();
