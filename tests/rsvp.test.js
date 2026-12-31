// Runs the Apps Script against a pretend sheet: node --test tests/
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const SEED = [['Group', 'Family/Person', 'Address', 'RSVP', 'Dietary Restrictions? ', 'Car?'],
  [1, 'Marie-Lou', '1 Secret St', '', '', ''], [1, 'Plus one', '', '', '', ''],
  [2, 'Dave Rivers', '2 Secret St', '', '', ''], [2, 'Hélène Rivers ', '', '', '', ''],
  [3, 'Sam Stone', '', '', '', ''], [4, 'Sam Stone', '', '', '', ''], [5, 'Marie Anne Dupont', '', '', '', '']];
function load(seed = SEED) {
  const g = seed.map(r => r.slice()), cache = {};
  const sheet = { getLastRow: () => g.length, getLastColumn: () => Math.max(...g.map(r => r.length)),
    getRange: (r, c, h = 1, w = 1) => ({ getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => g[r - 1 + i][c - 1 + j] ?? '')), setValue: v => { g[r - 1][c - 1] = v; } }) };
  const ctx = { console, SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }), flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; } }) },
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
  return { g, ctx, send: b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } })) };
}
const names = r => r.ok ? r.guests.map(x => x.name) : r.reason;
test('finds a party however the name is typed', () => {
  const { send } = load(), f = n => names(send({ action: 'find', name: n }));
  for (const n of ['Dave Rivers', ' david  RIVERS', 'helene rivers', 'Helenne Rivers', 'Dave J. Rivers']) assert.deepEqual(f(n), ['Dave Rivers', 'Hélène Rivers'], n);
  assert.deepEqual(f('Marie Lou Martin'), ['Marie-Lou', 'Plus one']);
  assert.deepEqual(f('Marie Dupont'), ['Marie Anne Dupont']);
});
test('gives nothing away for wrong or partial names', () => {
  const { send } = load(), f = n => names(send({ action: 'find', name: n }));
  assert.equal(f('Rivers'), 'full'); assert.equal(f('Dave'), 'full'); assert.equal(f('Plus one'), 'none');
  assert.equal(f('Sam Stone'), 'many'); assert.equal(f('Nobody Here'), 'none'); assert.equal(f(''), 'full');
  assert.doesNotMatch(JSON.stringify(send({ action: 'find', name: 'Dave Rivers' })), /Secret|Address/);
});
test('writes replies to the right rows and lets them change', () => {
  const { g, send } = load();
  const say = (a, b, diet = '') => send({ action: 'reply', name: 'Marie-Lou', replies: [{ id: 0, name: 'Marie-Lou', attending: a, dietary: diet }, { id: 1, name: 'Plus one', attending: b, dietary: '=1+1', plusOneName: 'Jo Lake' }] });
  assert.equal(say('yes', 'yes', 'no nuts').ok, true);
  assert.deepEqual(g[1].slice(3, 5), ['Yes', 'no nuts']); assert.deepEqual([g[2][3], g[2][4], g[2][6]], ['Yes', "'=1+1", 'Jo Lake']);
  assert.equal(g[3][3], ''); assert.equal(g[1][2], '1 Secret St'); assert.deepEqual(g[0].slice(6), ['Plus one name', 'Replied on']);
  const again = send({ action: 'find', name: 'Marie-Lou' });
  assert.equal(again.guests[0].hasDietary, true); assert.doesNotMatch(JSON.stringify(again), /nuts/);
  say('yes', 'no'); assert.equal(g[1][4], 'no nuts'); assert.deepEqual([g[2][3], g[2][4], g[2][6]], ['No', '', '']);
});
test('refuses extra, renamed or missing guests', () => {
  const { g, send } = load(), a = { id: 0, name: 'Dave Rivers', attending: 'yes' }, b = { id: 1, name: 'Hélène Rivers', attending: 'yes' };
  for (const r of [[a], [a, b, { id: 2, name: 'Extra', attending: 'yes' }], [a, { ...b, name: 'Extra' }], [a, { ...b, attending: 'maybe' }], null]) assert.equal(send({ action: 'reply', name: 'Dave Rivers', replies: r }).ok, false);
  assert.equal(g[3][3], '');
});
test('slows down guessing', () => { const { send } = load(); let r; for (let i = 0; i < 151; i++) r = send({ action: 'find', name: 'x y' }); assert.equal(r.reason, 'busy'); });
