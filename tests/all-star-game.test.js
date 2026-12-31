// All-Star Game: offered only to those in it, settled once, box score kept, season stats and standings untouched.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const end = 'module.exports = API; else root.HW = API;';
const mod = { exports: {} };
new Function('module', html.slice(html.indexOf('(function (root) {'), html.indexOf(end) + end.length) + '\n})(this);')(mod);
const HW = mod.exports;

// Teams 0 and 1 are East, 2 and 3 West, twelve players each. Team 0 holds the East's best, or its worst when the user is shut out.
function league(user, extra) {
  const players = {}, y = 1990;
  for (let id = 1; id <= 48; id++) {
    const team = (id - 1) % 4, pos = ['PG', 'SG', 'SF', 'PF', 'C'][id % 5];
    players[id] = { id, name: `P${id}`, pos, age: 25, ovr: 75, team, inj: 0, prof: { pts: 15, reb: 6, ast: 3, stl: 1, blk: 0.6, tov: 2, t3: 1, fg: 0.47, ft: 0.75 },
      hist: { [y]: { g: 40, pts: 600, reb: 240, ast: 120, stl: 40, blk: 24, tov: 80, min: 1200, fgm: 240, fga: 500, tpm: 30, tpa: 90, ftm: 90, fta: 120 } } };
  }
  const teams = [0, 1, 2, 3].map(i => ({ abbr: 'T' + i, conf: i < 2 ? 'East' : 'West', w: 20, l: 20, pf: 4000, pa: 4000 }));
  return Object.assign({ year: y, phase: 'regular', day: 90, user, teams, players, news: [] }, extra);
}
const season = L => JSON.stringify([L.teams, L.tstats, Object.values(L.players).map(p => [p.hist, p.phist, p.inj, p.mor])]);
const check = L => {
  const W = L.allstar[1990], pts = tm => W.box.lines.filter(l => l.tm === tm).reduce((s, l) => s + l.pts, 0);
  assert.ok(!W.open);
  assert.deepStrictEqual([pts('East'), pts('West')], [W.es, W.ws]);
  const best = HW.boxStar(W.box, W.es > W.ws ? 'East' : 'West');
  assert.strictEqual(W.mvp, best.id);
  assert.strictEqual(L.awards[1990].asgmvp.pid, W.mvp);
  return [Object.keys(W).sort(), Object.keys(W.box.lines[0]).sort()];
};

test('a user with All-Stars is asked; simulated and played results record the same, once', () => {
  const shapes = [false, true].map(played => {
    const L = league(0), before = season(L);
    HW.allStarGame(L);
    const o = HW.allStarOffer(L);
    assert.ok(o && o.side === 'East' && o.mine.length > 0 && !L.allstar[1990].es);
    const res = played ? { f: 1, ot: 0, t: { 100: { pts: 40, p: {}, tot: {} }, 101: { pts: 60, p: {}, tot: {} } } } : undefined;
    HW.allStarPlay(L, res);
    if (played) assert.ok(L.allstar[1990].ws > L.allstar[1990].es, 'the arcade winner wins');
    const after = JSON.stringify(L.allstar);
    HW.allStarPlay(L); HW.allStarGame(L);
    assert.strictEqual(JSON.stringify(L.allstar), after);
    assert.strictEqual(season(L), before);
    assert.strictEqual(L.awards[1990].allstar.length, 24);
    return check(L);
  });
  assert.deepStrictEqual(shapes[0], shapes[1]);
});

test('no offer without your players: the game is simulated and recorded', () => {
  for (const L of [league(-1), league(0, { career: { pid: 45 } })]) {
    if (L.career) L.players[45].hist[1990].g = 1;   // too few games to be picked
    else L.user = 9;
    HW.allStarGame(L);
    assert.strictEqual(HW.allStarOffer(L), null);
    check(L);
  }
});

test('a selected career player is asked, unless too hurt to play', () => {
  for (const [inj, asked] of [[0, true], [10, false]]) {
    const L = league(0, { career: { pid: 1 } });
    Object.assign(L.players[1], { inj, ovr: 95 });
    HW.allStarGame(L);
    assert.ok(L.allstar[1990].East.includes(1));
    assert.strictEqual(!!HW.allStarOffer(L), asked);
    if (!asked) assert.ok(!L.allstar[1990].box.lines.some(l => l.id === 1));
  }
});

test('an unanswered game is simulated by the next sim day', () => {
  const L = league(0);
  HW.allStarGame(L);
  L.schedule = Array.from({ length: 160 }, () => []);
  L.teams.forEach(t => { t.coach = { off: 'bal', def: 'man', tempo: 50 }; });
  try { HW.simDay(L); } catch (e) { /* this bare league can't run a whole day; the game is settled first */ }
  check(L);
});

test('an All-Star entry from an old save is left as it was', () => {
  const old = { East: [1], West: [3], es: 120, ws: 110, mvp: 1, line: '20 pts' };
  const L = league(0, { allstar: { 1990: { ...old } } });
  HW.allStarGame(L); HW.allStarPlay(L);
  assert.strictEqual(HW.allStarOffer(L), null);
  assert.deepStrictEqual(L.allstar[1990], old);
});
