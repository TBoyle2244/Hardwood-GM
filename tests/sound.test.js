// Music and sound effects, run against small fakes of the browser's sound system.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const kit = scripts.find(s => s.includes('window.GameSound = (() => {'));
const arcadeSfx = html.slice(html.indexOf('const SFX = (() => {'), html.indexOf('// the Music and Sound effects switches (shown in'));

// A browser with just enough in it: storage, event listeners, a timer and an AudioContext that records what was made
function browser(saved = {}) {
  const made = { contexts: [], nodes: [], closed: 0, listeners: {} };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  class AudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; made.contexts.push(this); }
    node() {
      const n = { gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(), connect() {}, disconnect() { n.disconnected = true; }, start() { n.started = true; }, stop() { n.stopped = true; } };
      made.nodes.push(n); return n;
    }
    createGain() { return this.node(); }
    createOscillator() { return this.node(); }
    createBiquadFilter() { return this.node(); }
    createConvolver() { return this.node(); }
    createDynamicsCompressor() { return this.node(); }
    createBufferSource() { return this.node(); }
    createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { made.closed++; }
  }
  const store = { ...saved };
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const document = { hidden: false, addEventListener: (e, f) => { (made.listeners[e] = made.listeners[e] || []).push(f); } };
  const window = { AudioContext };
  let tick = null;
  new Function('window', 'document', 'localStorage', 'setInterval', kit)(window, document, localStorage, f => { tick = f; return 1; });
  const fire = e => (made.listeners[e] || []).forEach(f => f());
  const G = window.GameSound;
  const create = () => G.createSound({ key: 'hw', songs: G.SONGS, fx: G.FX });
  return { G, window, document, store, made, create, fire, tick: () => tick() };
}

test('nothing is made before a tap', () => {
  const b = browser(), s = b.create();
  s.music('office'); s.sfx('tap'); s.toggle('music');
  assert.strictEqual(b.made.contexts.length, 0);
  assert.strictEqual(s.bus(), null);
  b.fire('pointerdown'); b.fire('keydown');
  assert.strictEqual(b.made.contexts.length, 1);
});

test('every song and effect runs without error', () => {
  const b = browser(), s = b.create();
  b.fire('pointerdown');
  const ctx = b.made.contexts[0];
  for (const name in b.G.FX) {
    ctx.currentTime += 10; const before = b.made.nodes.length;
    s.sfx(name);
    assert.ok(b.made.nodes.length > before, `${name} made no sound`);
  }
  for (const name in b.G.SONGS) {
    const song = b.G.SONGS[name], len = b.G.songBeats(song) * 60 / song.bpm, before = b.made.nodes.length;
    s.music(name);
    for (const end = ctx.currentTime + len; ctx.currentTime < end; ctx.currentTime += 0.4) b.tick();
    assert.ok(b.made.nodes.length > before, `${name} made no sound`);
  }
});

test('music and effects switch separately and are remembered', () => {
  const b = browser(), s = b.create();
  s.toggle('music');
  assert.deepStrictEqual({ ...s.on }, { music: false, fx: true });
  assert.deepStrictEqual({ ...b.create().on }, { music: false, fx: true });
  s.toggle('music'); s.toggle('fx');
  assert.deepStrictEqual({ ...b.create().on }, { music: true, fx: false });
});

test('hiding the page suspends sound', () => {
  const b = browser(), s = b.create(); b.fire('pointerdown');
  b.document.hidden = true; b.fire('visibilitychange');
  assert.strictEqual(s.state, 'suspended');
  b.document.hidden = false; b.fire('visibilitychange');
  assert.strictEqual(s.state, 'running');
});

test('the old arcade Sound setting carries over once', () => {
  const off = browser({ arcSound: 'off' });
  off.G.carryArcSound();
  assert.deepStrictEqual({ ...off.create().on }, { music: false, fx: false });
  assert.ok(!('arcSound' in off.store));
  const chosen = browser({ arcSound: 'off', 'hw-music': '1' });
  chosen.G.carryArcSound();
  assert.deepStrictEqual({ ...chosen.create().on }, { music: true, fx: true });
  assert.ok(!('arcSound' in chosen.store));
  const on = browser({ arcSound: 'on' });
  on.G.carryArcSound();
  assert.deepStrictEqual({ ...on.create().on }, { music: true, fx: true });
});

test('arcade games share the one audio context and leave one crowd loop', () => {
  assert.ok(arcadeSfx.length > 500);
  assert.ok(!/AudioContext/.test(arcadeSfx), 'the arcade must not make its own AudioContext');
  assert.ok(!/\.close\(\)/.test(arcadeSfx), 'the arcade must not close the shared one');
  const b = browser(), s = b.create(); b.fire('pointerdown');
  b.window.HW_SOUND = { on: s.on, bus: s.bus };
  const game = () => new Function('window', `${arcadeSfx}; return SFX;`)(b.window);
  const loops = () => b.made.nodes.filter(n => n.loop && n.started && !n.stopped);
  const first = game(); first.init(); first.init(); first.play('rim'); first.blip();
  assert.strictEqual(loops().length, 1);
  first.stop(); first.init();
  assert.strictEqual(loops().length, 0);
  const second = game(); second.init();
  assert.strictEqual(loops().length, 1);
  assert.strictEqual(b.made.contexts.length, 1);
  assert.strictEqual(b.made.closed, 0);
});

test('the arcade stays quiet without the hook', () => {
  const SFX = new Function('window', `${arcadeSfx}; return SFX;`)({});
  SFX.init(); SFX.blip(); SFX.play('rim'); SFX.sync(); SFX.stop();
});
