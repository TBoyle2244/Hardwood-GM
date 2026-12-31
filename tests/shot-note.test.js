// The note after your shot: it comes from the real shot code, only once the result is known.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const between = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const { Game } = new Function(`${between('const ARC = (() => {', "if (typeof module !== 'undefined') module.exports = ARC;")} return ARC;`)();

function newGame() {
  const team = (tid, abbr) => ({ tid, abbr, name: abbr, players: Array.from({ length: 8 }, (_, i) => ({ id: tid * 100 + i, name: `${abbr} Player${i}`, pos: ['PG', 'SG', 'SF', 'PF', 'C'][i % 5], age: 25, ovr: 70, prof: {} })) });
  const g = new Game({ teams: [team(1, 'AAA'), team(2, 'BBB')], year: 1990, qsec: 120, user: 0 });
  g.state = 'live'; g.poss = 0; g.ball.holder = null;
  return g;
}
// a jump shot with nobody near, released at `at` times the top of the jump, played out until it drops or not
function jumper(at, user) {
  const g = newGame(), pl = g.T[0].P[0], h = g.hoopOf(0);
  pl.r.dunk = false; pl.r.fg2 = 0.45; pl.x = h.x - g.dir(0) * 15; pl.y = h.y;
  g.T[1].P.forEach(d => { d.x = pl.x; d.y = pl.y + 30; });
  g.ball.holder = pl; pl.shooting = { t: 0.4 * at, apex: 0.4, user };
  const rand = Math.random;
  try { Math.random = () => 0.999; g.releaseShot(pl); } finally { Math.random = rand; }   // a sure miss, so the note lists what hurt
  assert.ok(!(g.noteT > 0), 'nothing is said while the ball is in the air');
  for (let i = 0; i < 200 && g.ball.flight; i++) g.ballStep(0.05, {});
  return g;
}

test('your release is called early, late or good', () => {
  assert.match(jumper(0.2, true).note, /^Miss: Way early/);
  assert.match(jumper(1.8, true).note, /^Miss: Way late/);
  const g = jumper(1, true);
  assert.ok(g.noteT > 0);
  assert.match(g.note, /^Miss: Just didn’t drop · Good timing/);
});

test('your free throw gets a note when it lands, and the computer’s does not', () => {
  for (const user of [0, null]) {
    const g = newGame(), pl = g.T[0].P[0];
    g.user = user; g.foulShot(pl, 1, false);
    for (let i = 0; i < 600 && !pl.st.fta; i++) g.ftStep(0.05, { shootDown: true, shootUp: !!pl.shooting });
    assert.strictEqual(g.noteT > 0, user === 0);
    if (user === 0) assert.match(g.note, /early/);
  }
});

test('a shot the computer released gets no note', () => {
  assert.ok(!(jumper(0.2, false).noteT > 0));
});

test('a dunk gets no timing talk', () => {
  const g = newGame(), pl = g.T[0].P[0], h = g.hoopOf(0);
  pl.r.dunk = true; pl.x = h.x - g.dir(0) * 2; pl.y = h.y;
  g.ball.holder = pl; pl.shooting = { t: 0, apex: 0.4, user: true };
  g.releaseShot(pl);
  for (let i = 0; i < 200 && g.ball.flight; i++) g.ballStep(0.05, {});
  assert.ok(g.noteT > 0);
  assert.doesNotMatch(g.note, /early|late|timing/i);
});
