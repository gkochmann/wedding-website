(function () {
  var cfg = window.WEDDING || {}, id = function (x) { return document.getElementById(x); };
  var demo = /[?&]demo\b/.test(location.search), who = '', guests = [];
  var find = id('find'), party = id('party'), done = id('done');
  var findBtn = find.querySelector('.btn'), sendBtn = party.querySelector('.btn');

  if (!cfg.rsvp && !demo) { find.hidden = true; id('closed').hidden = false; return; }

  // ?demo tries the form with a made-up party. Nothing is saved.
  var sample = [{ id: 0, name: 'Alex Example', attending: null }, { id: 1, name: 'Jamie Example', attending: null }, { id: 2, name: 'Plus one', plusOne: true, attending: null }];
  function call(body) {
    if (demo) return new Promise(function (ok) {
      setTimeout(function () { ok(body.action === 'find' ? (/^alex example$/i.test(body.name.trim()) ? { ok: true, guests: sample } : { ok: false, reason: 'none' }) : { ok: true }); }, 500);
    });
    return fetch(cfg.rsvp, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  var trouble = 'Something went wrong on our side. Please try again in a minute, or text us and we’ll add you.';
  var says = {
    none: 'We couldn’t find that name. Try it the way it’s written on your invitation, or the name of someone else in your party. If that doesn’t work, let us know.',
    many: 'More than one invitation matches. Please type your full first and last name.',
    full: 'Please type both your first and last name.',
    busy: 'A lot of people are replying right now. Please try again in a few minutes.',
    changed: 'The guest list changed while you were filling this in. Please look up your name again.'
  };
  function show(step) { [find, party, done].forEach(function (n) { n.hidden = n !== step; }); id('due').hidden = step === done; }
  function wait(b, on, text) { if (on) { b.dataset.t = b.textContent; b.textContent = text; b.disabled = true; } else { b.textContent = b.dataset.t; b.disabled = false; } }
  function el(tag, attrs, text) { var n = document.createElement(tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (text) n.textContent = text; return n; }

  find.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = id('name').value.trim(), err = id('find-err'); err.textContent = '';
    if (name.length < 2) { err.textContent = says.full; id('name').focus(); return; }
    wait(findBtn, true, 'Looking…');
    call({ action: 'find', name: name }).then(function (r) {
      if (!r.ok) { err.textContent = says[r.reason] || trouble; return; }
      who = name; guests = r.guests; build(); show(party); id('hello').focus({ preventScroll: true }); scrollTo(0, 0);
    }).catch(function () { err.textContent = trouble; }).then(function () { wait(findBtn, false); });
  });

  function build() {
    var replied = guests.some(function (g) { return g.attending !== null; });
    id('hello').textContent = replied ? 'We already have a reply from you. Change anything you need to and send it again.'
      : guests.length > 1 ? 'We found your party. Let us know who’s coming on Sunday, June 20th.' : 'We found you. Will you be there on Sunday, June 20th?';
    sendBtn.textContent = guests.length > 1 ? 'Send our RSVP' : 'Send my RSVP';
    var box = id('guests'); box.textContent = '';
    guests.forEach(function (g) {
      var f = el('fieldset', { 'class': 'guest' });
      f.appendChild(el('legend', {}, g.plusOne ? (g.plusOneName || 'Your plus one') : g.name));
      var c = el('div', { 'class': 'choice' });
      [['yes', 'Will be there'], ['no', 'Can’t make it']].forEach(function (o) {
        var l = el('label', { 'class': o[0] }), r = el('input', { type: 'radio', name: 'a' + g.id, value: o[0] });
        if (g.attending === o[0]) r.checked = true;
        r.addEventListener('change', function () { more.classList.toggle('show', o[0] === 'yes'); });
        l.appendChild(r); l.appendChild(el('span', {}, o[1])); c.appendChild(l);
      });
      f.appendChild(c);
      var more = el('div', { 'class': 'more' + (g.attending === 'yes' ? ' show' : '') }), inner = el('div');
      if (g.plusOne) {
        inner.appendChild(el('label', { 'for': 'p' + g.id }, 'Their name'));
        var p = el('input', { type: 'text', id: 'p' + g.id, maxlength: 80, autocomplete: 'off' }); p.value = g.plusOneName || ''; inner.appendChild(p);
      }
      inner.appendChild(el('label', { 'for': 'd' + g.id }, 'Allergies or dietary restrictions'));
      var d = el('input', { type: 'text', id: 'd' + g.id, maxlength: 300, autocomplete: 'off', placeholder: g.hasDietary ? 'We have your note. Type here to replace it.' : 'Leave blank if none' });
      inner.appendChild(d); more.appendChild(inner); f.appendChild(more); box.appendChild(f);
    });
  }

  party.addEventListener('submit', function (e) {
    e.preventDefault();
    var err = id('party-err'); err.textContent = '';
    var missing = null, replies = guests.map(function (g) {
      var c = party.querySelector('input[name="a' + g.id + '"]:checked');
      if (!c) { missing = missing || g; return null; }
      var p = id('p' + g.id);
      return { id: g.id, name: g.name, attending: c.value, dietary: id('d' + g.id).value.trim(), plusOneName: p ? p.value.trim() : '' };
    });
    if (missing) { err.textContent = 'Please choose an answer for ' + (missing.plusOne ? 'your plus one' : missing.name) + '.'; party.querySelector('input[name="a' + missing.id + '"]').focus(); return; }
    var unnamed = replies.filter(function (r, i) { return guests[i].plusOne && r.attending === 'yes' && !r.plusOneName; })[0];
    if (unnamed) { err.textContent = 'Please add your plus one’s name.'; id('p' + unnamed.id).focus(); return; }
    wait(sendBtn, true, 'Sending…');
    call({ action: 'reply', name: who, replies: replies, website: party.elements.website.value }).then(function (r) {
      if (!r.ok) { err.textContent = says[r.reason] || trouble; return; }
      replies.forEach(function (x, i) {
        var g = guests[i]; g.attending = x.attending; g.plusOneName = x.plusOneName;
        if (x.attending === 'no') g.hasDietary = false; else if (x.dietary) g.hasDietary = true;
      });
      finish(replies);
    }).catch(function () { err.textContent = trouble; }).then(function () { wait(sendBtn, false); });
  });

  function finish(replies) {
    var yes = replies.filter(function (r) { return r.attending === 'yes'; }).length, ul = id('summary'); ul.textContent = '';
    replies.forEach(function (r) { ul.appendChild(el('li', {}, (r.plusOneName || (guests[replies.indexOf(r)].plusOne ? 'Your plus one' : r.name)) + (r.attending === 'yes' ? ' will be there' : ' can’t make it'))); });
    id('thanks').textContent = yes ? 'See you in the lavender!' : 'We’ll miss you';
    id('after').textContent = yes ? 'Your RSVP is in. If anything changes before May 20th, come back here and update it.' : 'Thank you for letting us know. If your plans change before May 20th, come back here and update your reply.';
    show(done); id('thanks').focus({ preventScroll: true }); scrollTo(0, 0);
  }
  id('back').addEventListener('click', function () { show(find); id('name').value = ''; id('name').focus(); });
  id('edit').addEventListener('click', function () { build(); show(party); });
})();
