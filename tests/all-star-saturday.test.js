// All-Star Saturday: each contest only from its real first season, and the winner gets the award.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const start = html.indexOf('(function (root) {');
const mod = { exports: {} };
// the engine only: the career code further down the same script wants real files
const end = 'module.exports = API; else root.HW = API;';
new Function('module', html.slice(start, html.indexOf(end) + end.length) + '\n})(this);')(mod);
const HW = mod.exports;

function held(year) {
  const players = {};
  for (let id = 1; id <= 20; id++) players[id] = { id, name: `P${id}`, pos: 'SG', age: 24, ovr: 75, team: 0, prof: { t3: 1, ft: 0.8 },
    hist: { [year]: { g: 40, pts: 600, fgm: 240, fga: 500, tpm: 50, tpa: 130 } } };
  const L = { year, user: 0, career: { pid: 1 }, teams: [{ abbr: 'AAA', w: 20, l: 20 }], players, allstar: { [year]: {} }, news: [] };
  HW.allStarSaturday(L);
  return L;
}

test('dunk invitations go to leapers over big scorers', () => {
  const L = held(1990);
  const set = (id, name, ppg, stl, blk) => Object.assign(L.players[id], { name, pos: 'SF', prof: { t3: 1, ft: 0.8, stl, ...(blk == null ? {} : { blk }) }, hist: { 1990: { g: 40, pts: ppg * 40, fgm: 200, fga: 420 } } });
  set(1, 'Gunner', 30, 0.5);   // no blocks recorded at all
  set(2, 'Leaper', 10, 1.8, 1.2);
  for (let id = 3; id <= 20; id++) set(id, `P${id}`, 14, 1.2, 0.6);
  const invited = { Gunner: 0, Leaper: 0 };
  for (let i = 0; i < 500; i++) {
    L.allstar[1990] = {};
    HW.allStarSaturday(L);
    for (const e of L.allstar[1990].dunk[0]) if (e.n in invited) invited[e.n]++;
  }
  assert.ok(invited.Leaper > 450, `leaper ${invited.Leaper}`);
  assert.ok(invited.Gunner < invited.Leaper / 2, `gunner ${invited.Gunner}`);
});

test('a career player’s athleticism gets him invited to dunk', () => {
  const L = held(1990);
  for (let id = 1; id <= 20; id++) Object.assign(L.players[id].prof, { stl: 1.3, blk: 0.5 });
  const invited = ath => {
    L.players[1].sk = { ath };
    L.players[1].name = 'Career';
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      L.allstar[1990] = {};
      HW.allStarSaturday(L);
      if (L.allstar[1990].dunk[0].some(e => e.n === 'Career')) n++;
    }
    return n;
  };
  const low = invited(60), high = invited(90);
  assert.ok(high > 800 && high > low * 1.5, `ath 60: ${low}, ath 90: ${high}`);
});

test('nothing happens outside career mode', () => {
  const L = held(1990);
  delete L.career; L.allstar[1990] = {}; L.news = []; L.players[1].awards = [];
  HW.allStarSaturday(L);
  assert.deepStrictEqual([L.allstar[1990], L.news, L.players[1].awards], [{}, [], []]);
});

test('three-point invitations need the rating, the season and enough attempts', () => {
  const L = held(1990);
  const set = (id, name, ft, tpm, tpa) => { L.players[id].name = name; L.players[id].prof.ft = ft; Object.assign(L.players[id].hist[1990], { tpm, tpa }); };
  set(1, 'Both', 0.92, 80, 180);
  set(2, 'NoTouch', 0.55, 40, 170);   // poor rating and a poor season
  set(3, 'TooFew', 0.92, 9, 10);
  const n = { Both: 0, NoTouch: 0, TooFew: 0 };
  for (let i = 0; i < 300; i++) {
    L.allstar[1990] = {};
    HW.allStarSaturday(L);
    for (const e of L.allstar[1990].three[0]) if (e.n in n) n[e.n]++;
  }
  assert.ok(n.Both > 290 && n.NoTouch < 30 && n.TooFew === 0, JSON.stringify(n));
});

test('a hot hand on few threes ranks behind a high-volume shooter', () => {
  const L = held(1987);
  const set = (id, name, tpm, tpa) => { L.players[id].name = name; Object.assign(L.players[id].hist[1987], { g: 36, tpm, tpa }); };   // 36 games: the hot hand still qualifies
  for (let id = 1; id <= 20; id++) set(id, `P${id}`, 40, 110);
  set(1, 'HotHand', 20, 36);
  set(2, 'Volume', 73, 189);
  const n = { HotHand: 0, Volume: 0 };
  for (let i = 0; i < 500; i++) {
    L.allstar[1987] = {};
    HW.allStarSaturday(L);
    for (const e of L.allstar[1987].three[0]) if (e.n in n) n[e.n]++;
  }
  assert.ok(n.Volume > 450 && n.HotHand < n.Volume * 0.7, JSON.stringify(n));
});

test('contests follow real history', () => {
  for (const [year, keys] of [[1976, []], [1982, []], [1983, ['dunk']], [1985, ['dunk', 'three']], [1997, ['three']], [1999, ['dunk', 'three']]])
    assert.deepStrictEqual(Object.keys(held(year).allstar[year]), keys, String(year));
});

test('rounds narrow to a winner, who gets the award', () => {
  const L = held(1990);
  for (const k of ['dunk', 'three']) {
    const rounds = L.allstar[1990][k];
    assert.deepStrictEqual(rounds.map(r => r.length), [8, 4, 2]);
    const w = L.players[rounds[2][0].id];
    assert.ok(w.awards.some(a => a.a === k && a.y === 1990));
    assert.strictEqual(HW.careerScore(w), HW.careerScore({ ...w, awards: [] }));   // no Hall of Fame weight
  }
});
