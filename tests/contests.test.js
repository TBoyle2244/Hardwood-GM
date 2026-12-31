// Playable contests: held for an invited career player, settled once, in the same records as simulated ones.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const end = 'module.exports = API; else root.HW = API;';
const mod = { exports: {} };
new Function('module', html.slice(html.indexOf('(function (root) {'), html.indexOf(end) + end.length) + '\n})(this);')(mod);
const HW = mod.exports;

function league(extra) {
  const players = {};
  for (let id = 1; id <= 20; id++) players[id] = { id, name: `P${id}`, pos: 'SG', age: 24, ovr: 75, team: 0, prof: { t3: 1, ft: 0.8 },
    hist: { 1990: { g: 40, pts: 600, fgm: 240, fga: 500, tpm: 50, tpa: 130 } } };
  players[1].sk = { ath: 95 }; players[1].ovr = 95; players[1].prof.ft = 0.93;
  return Object.assign({ year: 1990, phase: 'regular', user: 0, career: { pid: 1 }, teams: [{ abbr: 'AAA', w: 20, l: 20 }], players, allstar: { 1990: {} }, news: [] }, extra);
}
// invitations carry some luck, so try until player 1 is in both
function held() {
  for (;;) {
    const L = league(); HW.allStarSaturday(L, true);
    const w = L.allstar[1990].wait;
    if (w && w.dunk && w.three) return L;
  }
}
const awards = (L, k) => Object.values(L.players).flatMap(p => (p.awards || []).filter(a => a.a === k));
const settled = (L, k) => {
  const rounds = L.allstar[1990][k];
  assert.strictEqual(awards(L, k).length, 1);
  assert.strictEqual(L.news.filter(n => n.s.startsWith(k === 'dunk' ? 'Slam Dunk' : 'Three-Point')).length, 1);
  const before = JSON.stringify([L.allstar, L.news, L.players]);
  HW.contestRound(L, k, 999); HW.contestSim(L, k);
  assert.strictEqual(JSON.stringify([L.allstar, L.news, L.players]), before, 'settled once');
  return rounds;
};

test('nothing is shown or awarded until your contest is settled', () => {
  const L = held();
  assert.deepStrictEqual(HW.allStarOffer(L), { contest: 'dunk' });
  assert.ok(!L.allstar[1990].dunk && !L.allstar[1990].three);
  assert.deepStrictEqual([L.news, awards(L, 'dunk'), awards(L, 'three')], [[], [], []]);
});

test('winning goes through every round into the rounds, award and news', () => {
  const L = held();
  for (const [k, top] of [['dunk', 100], ['three', 30]]) {
    for (let i = 0; i < 3; i++) HW.contestRound(L, k, top);
    const rounds = settled(L, k);
    assert.deepStrictEqual(rounds.map(r => r.length), [8, 4, 2]);
    assert.strictEqual(rounds[2][0].id, 1);
    assert.strictEqual(awards(L, k)[0], L.players[1].awards.find(a => a.a === k));
  }
  assert.strictEqual(HW.allStarOffer(L), null);
});

test('going out in the first round simulates the rest', () => {
  const L = held();
  HW.contestRound(L, 'dunk', 0);
  const rounds = settled(L, 'dunk');
  assert.strictEqual(rounds.length, 3);
  assert.ok(!rounds[1].some(e => e.id === 1) && awards(L, 'dunk')[0] !== (L.players[1].awards || [])[0]);
  assert.deepStrictEqual(HW.allStarOffer(L), { contest: 'three' });
});

test('simulating, and an unanswered offer on a saved copy, fill the same rounds', () => {
  const L = JSON.parse(JSON.stringify(held()));
  HW.contestSim(L, 'dunk'); HW.contestSim(L, 'three');
  for (const k of ['dunk', 'three']) assert.deepStrictEqual(settled(L, k).map(r => r.length), [8, 4, 2]);
  assert.strictEqual(L.allstar[1990].wait, undefined);
});

test('not invited: no offer, simulated at once. GM mode: nothing', () => {
  const L = league({ career: { pid: 99 } });
  HW.allStarSaturday(L, true);
  assert.ok(L.allstar[1990].dunk && L.allstar[1990].three && !L.allstar[1990].wait);
  assert.strictEqual(HW.allStarOffer(L), null);
  const gm = league({ career: undefined });
  HW.allStarSaturday(gm, true);
  assert.deepStrictEqual([gm.allstar[1990], gm.news, HW.allStarOffer(gm)], [{}, [], null]);
});

test('an old save with contests already decided is not offered them again', () => {
  const old = { dunk: [[{ id: 1, n: 'P1', tm: 0, s: 90 }]], three: [[{ id: 1, n: 'P1', tm: 0, s: 20 }]], East: [], West: [], es: 1, ws: 2 };
  const L = league({ allstar: { 1990: JSON.parse(JSON.stringify(old)) } });
  assert.strictEqual(HW.allStarOffer(L), null);
  HW.contestSim(L);
  assert.deepStrictEqual(L.allstar[1990], old);
});

test('ratings and timing both change the score', () => {
  const avg = f => { let s = 0; for (let i = 0; i < 400; i++) s += f(); return s / 400; };
  assert.ok(HW.shotChance(0.7, 0) > HW.shotChance(0.45, 0) && HW.shotChance(0.7, 0) > HW.shotChance(0.7, 0.3));
  assert.ok(HW.shotWindow(0.7) > HW.shotWindow(0.45));
  assert.ok(HW.dunkWindow(90, 2) > HW.dunkWindow(65, 2) && HW.dunkWindow(80, 1) > HW.dunkWindow(80, 3));
  assert.ok(avg(() => HW.dunkScore(90, 2, 0)) > avg(() => HW.dunkScore(65, 2, 0)));
  assert.ok(avg(() => HW.dunkScore(65, 2, 0)) > avg(() => HW.dunkScore(90, 2, 0.4)) + 8);
});
