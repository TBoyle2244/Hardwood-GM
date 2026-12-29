// The arcade hot hand: the real Game code and the real crowd code, pulled out of the page.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const between = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const { Game } = new Function(`${between('const ARC = (() => {', "if (typeof module !== 'undefined') module.exports = ARC;")} return ARC;`)();

function newGame(user) {
  const team = (tid, abbr) => ({ tid, abbr, name: abbr, players: Array.from({ length: 8 }, (_, i) => ({ id: tid * 100 + i, name: `${abbr} Player${i}`, pos: ['PG', 'SG', 'SF', 'PF', 'C'][i % 5], age: 25, ovr: 70, prof: {} })) });
  const g = new Game({ teams: [team(1, 'AAA'), team(2, 'BBB')], year: 1990, qsec: 120, user });
  g.state = 'live'; g.poss = 0; g.ball.holder = null;   // past the opening jump ball
  return g;
}
// put a shot in the air and run the game's own code until it is decided
function shot(g, pl, o) {
  const h = g.hoopOf(pl.side);
  g.pendFT = null; g.ball.holder = null; g.state = 'shot';
  g.ball.flight = Object.assign({ kind: 'shot', by: pl, from: { x: h.x - 6, y: h.y, z: 9 }, t: 0, T: 1, make: true, three: false, blocked: false, dunk: false, style: null, hold: 0, foul: null }, o);
  g.ballStep(0.5, {});
  if (g.ball.flight) g.ballStep(0.6, {});
}
const light = (g, pl) => { for (let i = 0; i < 3; i++) shot(g, pl); };

test('three makes light him, two do not', () => {
  const g = newGame(null), pl = g.T[0].P[0];
  shot(g, pl); shot(g, pl);
  assert.strictEqual(pl.hot, false);
  assert.strictEqual(g.hotPl(), null);
  shot(g, pl);
  assert.strictEqual(pl.hot, true);
  assert.strictEqual(g.hotPl(), pl);
});

test('the strip goes to the latest man on fire who is on the floor, and a sub does not cool him', () => {
  const g = newGame(null), a = g.T[0].P[0], b = g.T[1].P[1];
  light(g, a); light(g, b);
  assert.strictEqual(g.hotPl(), b);
  g.sub(1, 1, 0);
  assert.strictEqual(b.hot, true);
  assert.strictEqual(g.hotPl(), a);
});

test('a miss and a block put him out', () => {
  const g = newGame(null), pl = g.T[0].P[0];
  for (const bad of [{ make: false }, { make: false, blocked: true }]) {
    light(g, pl);
    shot(g, pl, bad);
    assert.strictEqual(pl.hot, false);
    assert.strictEqual(pl.streak, 0);
  }
});

test('a fouled miss and free throws change nothing', () => {
  const g = newGame(null), pl = g.T[0].P[0], foul = g.T[1].P[0];
  light(g, pl);
  shot(g, pl, { make: false, foul });
  assert.strictEqual(pl.hot, true);
  const rand = Math.random;
  try {
    for (const r of [0, 0.999]) {   // two makes, then two misses
      g.foulShot(pl, 2, false); Math.random = () => r;
      for (let i = 0; i < 600 && pl.st.fta < (r ? 4 : 2); i++) g.ftStep(0.05, {});
      Math.random = rand;
    }
  } finally { Math.random = rand; }
  assert.strictEqual(pl.st.fta, 4);
  assert.strictEqual(pl.st.ftm, 2);
  assert.strictEqual(pl.hot, true);
  assert.strictEqual(pl.streak, 3);
});

test('the end of a quarter and of the game puts everyone out, and a streak of 2 carries over', () => {
  const g = newGame(null), hot = g.T[0].P[0], warm = g.T[0].P[1], sat = g.T[1].P[0];
  light(g, hot); light(g, sat); shot(g, warm); shot(g, warm);
  g.sub(1, 0, 0);
  g.endQuarter();
  assert.deepStrictEqual([hot.hot, hot.streak, sat.hot, sat.streak, warm.streak], [false, 0, false, 0, 2]);
  g.q = 4; g.T[0].score += 1; light(g, hot);
  g.endQuarter();
  assert.strictEqual(g.over, true);
  assert.strictEqual(hot.hot, false);
});

test('a third make at the buzzer counts, then the quarter puts him out', () => {
  const g = newGame(null), pl = g.T[0].P[0];
  shot(g, pl); shot(g, pl);
  g.clock = 0;
  shot(g, pl);
  assert.strictEqual(g.state, 'break');
  assert.strictEqual(g.hotN, 1);
  assert.deepStrictEqual([pl.hot, pl.streak], [false, 0]);
});

test('a hot hand forgives an off-time release, and a perfect one is worth the same', () => {
  const g = newGame(0), pl = g.T[0].P[0];
  pl.r.dunk = false;
  const timing = (hot, at, user) => {
    pl.hot = hot; pl.x = 60; pl.y = 25; g.ball.holder = pl; pl.shooting = { t: 0.4 * at, apex: 0.4, user };
    g.releaseShot(pl); return g.timingNote;
  };
  for (const user of [true, false]) {
    assert.ok(timing(true, 0.6, user) > timing(false, 0.6, user));
    assert.strictEqual(timing(true, 1, user), 1);
    assert.strictEqual(timing(false, 1, user), 1);
  }
});

test('the hot hand stays out of the saved player and the box score', () => {
  const g = newGame(null), pl = g.T[0].P[0];
  light(g, pl);
  for (const o of [pl.p, pl.st, g.result().t[1].p[pl.p.id]]) assert.ok(!('hot' in o) && !('streak' in o));
});

test('the crowd gets louder while someone is hot, cheers come back to that level, then it drops', () => {
  const loops = [], gains = [];
  const param = () => ({ value: 0, ramps: [], setValueAtTime() {}, linearRampToValueAtTime(v) { this.ramps.push(v); this.value = v; }, exponentialRampToValueAtTime(v) { this.ramps.push(v); this.value = v; }, cancelScheduledValues() {} });
  const node = () => { const n = { gain: param(), frequency: param(), Q: param(), connect(to) { n.to = to; }, disconnect() {}, start() { if (n.loop) loops.push(n); }, stop() {} }; return n; };
  const ctx = { state: 'running', currentTime: 0, sampleRate: 8000, createGain: () => { const n = node(); gains.push(n); return n; }, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createBuffer: (c, len) => { const d = new Float32Array(len); return { getChannelData: () => d }; } };
  const window = { HW_SOUND: { on: { fx: true }, bus: () => ({ ctx, out: {} }) } };
  const g = newGame(null), pl = g.T[0].P[0];
  const code = between('const SFX = (() => {', '// the Music and Sound effects switches (shown in') + between('const sndSeen = {', 'const tipSeen = {') + 'return { SFX, sounds };';
  const { SFX, sounds } = new Function('window', 'game', code)(window, g);
  light(g, pl);
  sounds(0.016);   // sound has not started yet
  SFX.init();
  assert.strictEqual(loops.length, 1);
  const bed = loops[0].to.to.gain;   // loop, filter, crowd level
  assert.strictEqual(bed.value, 0.1);
  SFX.play('cheer', 1);
  assert.strictEqual(bed.value, 0.1);
  shot(g, pl, { make: false }); sounds(0.016);
  assert.strictEqual(bed.value, 0.05);
  bed.ramps.length = 0;
  light(g, pl); sounds(0.016);
  assert.strictEqual(Math.max(...bed.ramps), 0.05 + 0.25 * 2);
  assert.deepStrictEqual(bed.ramps.slice(-2), [0.05 + 0.25 * 2, 0.1]);   // the big cheer is the last word
  assert.strictEqual(loops.length, 1);
});
