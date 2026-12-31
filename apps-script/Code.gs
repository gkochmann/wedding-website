/**
 * RSVP service for veroniqueandgrant.com.
 * Lives inside the wedding Google Sheet (Extensions > Apps Script) and reads and writes the Guests tab.
 *
 * It only ever sends back the names in one party and whether each has replied.
 * Addresses, dietary notes and every other column stay in the sheet.
 */
var TAB = 'Guests';
var COLUMNS = { group: 'Group', name: 'Family/Person', rsvp: 'RSVP', dietary: 'Dietary Restrictions?', plusOne: 'Plus one name', replied: 'Replied on' };

function doGet() { return json({ ok: true }); }

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.website) return json({ ok: true });            // a bot filled in the hidden field
    if (tooBusy()) return json({ ok: false, reason: 'busy' });
    if (body.action === 'find') return json(find(body.name));
    if (body.action === 'reply') return json(reply(body.name, body.replies));
    return json({ ok: false });
  } catch (err) {
    console.error(err);
    return json({ ok: false });
  }
}

function find(name) {
  var match = findParty(name, readGuests().guests);
  if (match.reason) return { ok: false, reason: match.reason };
  return { ok: true, guests: match.party.map(publicView) };
}

function reply(name, replies) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = readGuests(), match = findParty(name, data.guests);
    if (match.reason) return { ok: false, reason: match.reason };
    var party = match.party;
    // Everyone answered for must already be in this party, in the same order as when they looked it up.
    if (!Array.isArray(replies) || replies.length !== party.length) return { ok: false, reason: 'changed' };
    for (var i = 0; i < party.length; i++) {
      if (replies[i].id !== i || replies[i].name !== party[i].name || ['yes', 'no'].indexOf(replies[i].attending) < 0) return { ok: false, reason: 'changed' };
    }
    party.forEach(function (g, i) {
      var r = replies[i], yes = r.attending === 'yes', put = function (key, value) { data.sheet.getRange(g.row, data.at[key] + 1).setValue(value); };
      put('rsvp', yes ? 'Yes' : 'No');
      if (!yes) put('dietary', '');
      else if (clean(r.dietary, 300)) put('dietary', clean(r.dietary, 300));
      if (g.plusOne) put('plusOne', yes ? clean(r.plusOneName, 80) : '');
      put('replied', new Date());
    });
    SpreadsheetApp.flush();
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function readGuests() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); }), at = {};
  Object.keys(COLUMNS).forEach(function (k) {
    var i = head.indexOf(COLUMNS[k]);
    if (i < 0) {
      if (k !== 'plusOne' && k !== 'replied') throw new Error('The Guests tab has no "' + COLUMNS[k] + '" column');
      i = head.length; head.push(COLUMNS[k]); sheet.getRange(1, i + 1).setValue(COLUMNS[k]);
    }
    at[k] = i;
  });
  var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, head.length).getValues() : [];
  var guests = rows.map(function (r, i) {
    var name = String(r[at.name]).trim(), said = String(r[at.rsvp]).trim().toLowerCase();
    return { row: i + 2, group: String(r[at.group]).trim(), name: name, plusOne: /^(plus one|plus 1|\+ ?1|guest)$/i.test(name),
      plusOneName: String(r[at.plusOne] || ''), attending: said === 'yes' ? 'yes' : said === 'no' ? 'no' : null, hasDietary: !!String(r[at.dietary]).trim() };
  }).filter(function (g) { return g.name && g.group; });
  return { sheet: sheet, at: at, guests: guests };
}

function publicView(g, i) {
  var v = { id: i, name: g.name, attending: g.attending, hasDietary: g.hasDietary };
  if (g.plusOne) { v.plusOne = true; v.plusOneName = g.plusOneName; }
  return v;
}

/* ---- matching a typed name to one party ---- */

var NICKNAMES = ['alex alexander alexandra alexandria', 'ben benjamin', 'cale caleb', 'dan danny daniel', 'dave david', 'debbie deb deborah debra', 'drew andrew',
  'gabby gabriella gabrielle', 'jackie jaclyn jacqueline', 'jake jacob', 'jerry gerald jerome', 'jim jimmy james', 'joe joseph', 'katie kate katherine kathryn catherine',
  'max maxwell', 'mike michael', 'nick nicholas nicolas', 'nikki nicole', 'pat patty patricia', 'sam samuel samantha', 'steph stephanie', 'steve steven stephen', 'suzie susie susan suzanne',
  'tom thomas', 'vic victor', 'will william bill', 'wes weston'];

function words(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019.]/g, '').replace(/[^a-z]+/g, ' ').trim().split(' ').filter(String);
}

function findParty(typed, guests) {
  var t = words(String(typed || '').slice(0, 80));
  if (!t.length) return { reason: 'full' };
  var people = guests.filter(function (g) { return !g.plusOne; }), first = t[0], last = t[t.length - 1];
  var tests = [
    function (n) { return n.join(' ') === t.join(' '); },
    // first and last name match, ignoring middle names
    function (n) { return t.length > 1 && n.length > 1 && n[0] === first && n[n.length - 1] === last; },
    // Mike for Michael
    function (n) { return t.length > 1 && n.length > 1 && n[n.length - 1] === last && NICKNAMES.some(function (l) { l = l.split(' '); return l.indexOf(first) >= 0 && l.indexOf(n[0]) >= 0; }); },
    // the sheet only has a first name for this guest
    function (n) { return t.length > n.length && isFirstNameOnly(n) && n.every(function (w, i) { return w === t[i]; }); },
    // one small typo in the first or last name
    function (n) { return t.length > 1 && n.length > 1 && slip(n[0], first) + slip(n[n.length - 1], last) === 1; }
  ];
  for (var i = 0; i < tests.length; i++) {
    var hits = people.filter(function (g) { return tests[i](words(g.name)); }), groups = {};
    hits.forEach(function (g) { groups[g.group] = 1; });
    groups = Object.keys(groups);
    if (groups.length > 1) return { reason: 'many' };
    if (groups.length === 1) return { party: guests.filter(function (g) { return g.group === groups[0]; }) };
  }
  return { reason: t.length < 2 ? 'full' : 'none' };
}

function isFirstNameOnly(n) { return n.length === 1 || (n.length === 2 && n[0] === 'marie'); }

// 0 same, 1 one letter off (long enough words only), 9 different
function slip(a, b) {
  if (a === b) return 0;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return 9;
  var i = 0; while (a[i] === b[i]) i++;
  var x = a.slice(i), y = b.slice(i);
  if (x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1)) return 1;
  return x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2) ? 1 : 9;
}

/* ---- small helpers ---- */

// Plain text only: a leading quote stops the sheet from running anything as a formula.
function clean(s, max) { s = String(s || '').replace(/\s+/g, ' ').trim().slice(0, max); return /^[=+\-@']/.test(s) ? "'" + s : s; }

// A brake on anyone trying to guess their way through the guest list.
function tooBusy() {
  var c = CacheService.getScriptCache(), k = 'n' + Math.floor(Date.now() / 600000), n = Number(c.get(k) || 0) + 1;
  c.put(k, String(n), 900);
  return n > 150;
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
