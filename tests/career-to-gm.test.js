// A retired player who takes a GM job brings no contest news with him: the contests are career mode only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const end = "if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HC = API;";
const win = {};
// engine, legends and career mode, loaded the way the browser loads them
new Function('window', 'module', html.slice(html.indexOf('(function (root) {'), html.indexOf(end) + end.length) + '\n})(window);')(win);
const { HW, HC } = win;

test('taking a GM job clears all contest news and keeps the rest', () => {
  const imp = HW.fromBundle(JSON.parse(fs.readFileSync(`${__dirname}/../nba-data.json`, 'utf8')));
  const L = HC.careerNew(imp, { type: 'created', year: 1987, name: 'Test Leaper', pos: 'SG', ans: {} });
  const contest = /Slam Dunk|Three-Point Contest|All-Star Saturday/;
  assert.ok(L.news.some(n => contest.test(n.s)), 'the season before the draft held the contests');
  for (const s of ['All-Star Saturday: Test Leaper reached the final of the Slam Dunk Contest.', 'Slam Dunk Contest champion (1987-88)!', 'Three-Point Contest champion (1987-88)!', 'Test Leaper signed.']) HC.feed(L, s);
  assert.strictEqual(HC.retire(L), null);
  assert.strictEqual(HC.careerToGM(L, HC.gmJobs(L)[0]), null);
  assert.deepStrictEqual(L.news.filter(n => contest.test(n.s)), []);
  assert.ok(L.news.some(n => n.s === 'Test Leaper signed.'));
});
