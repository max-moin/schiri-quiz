import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const quelle = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const tick = () => new Promise(resolve => setImmediate(resolve));

function umgebung() {
  class Element {
    constructor(tag) {
      this.tag = tag; this.children = []; this.events = {}; this.attrs = {}; this.inert = false;
      this.classList = { add() {}, remove() {}, toggle() {} };
    }
    append(...kinder) { this.children.push(...kinder); }
    appendChild(kind) { this.append(kind); }
    replaceChildren(...kinder) { this.children = kinder; }
    setAttribute(k, v) { this.attrs[k] = v; }
    addEventListener(k, fn) { this.events[k] = fn; }
    focus() { this.focused = true; }
    click() { this.events.click?.(); }
    contains(e) { return e === this || this.children.some(c => c.contains(e)); }
  }
  const ids = new Map(["video-gross-overlay", "video-gross-spieler-halter", "video-gross-schliessen-button"].map(id => [id, new Element("div")]));
  const hintergrund = new Element("main");
  const overlay = ids.get("video-gross-overlay");
  overlay.hidden = true;
  const document = {
    getElementById: id => ids.get(id), createElement: tag => new Element(tag),
    addEventListener() {}, contains: () => true,
    body: new Element("body"),
  };
  document.body.append(hintergrund, overlay);
  let config, instanz;
  const intervalle = new Map(); let timer = 0;
  const YT = { PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } };
  YT.Player = class {
    constructor(_el, c) { config = c; instanz = this; this.zustand = 2; this.zeit = 12; this.zerstoert = false; }
    getCurrentTime() { return this.zeit; }
    getDuration() { return 100; }
    getPlayerState() { return this.zustand; }
    playVideo() { this.zustand = 1; }
    pauseVideo() { this.zustand = 2; }
    destroy() { this.zerstoert = true; }
    mute() { this.stumm = true; }
    unMute() { this.stumm = false; }
    unloadModule() {}
    setOption() {}
  };
  const window = {
    YT, location: { protocol: "https:", origin: "https://example.invalid" },
    setTimeout: () => ++timer, clearTimeout() {},
    setInterval: fn => { intervalle.set(++timer, fn); return timer; },
    clearInterval: id => intervalle.delete(id),
  };
  const ctx = vm.createContext({ document, window, SchiriQuizUtils: { extrahiereYoutubeId: () => "abcdefghijk" } });
  vm.runInContext(quelle("src/features/video-player.js"), ctx);
  const finden = (e, klasse) => e.className === klasse ? e : e.children.map(c => finden(c, klasse)).find(Boolean);
  return {
    api: ctx.SchiriQuizVideoPlayer, ids, hintergrund, intervalle,
    get config() { return config; }, get player() { return instanz; }, finden,
  };
}

test("Szenencheck geht am Ausschnittende nach Aufräumen direkt zur Antwort", async () => {
  const u = umgebung(); let enden = 0, schliessen = 0;
  const wrap = u.api.baueVideoEinbettungModal("youtube", 10, 20, true, "", {
    beiEnde() { enden++; assert.equal(u.hintergrund.inert, false); },
    beiSchliessen() { schliessen++; },
  });
  u.finden(wrap, "video-platzhalter").click();
  await tick();
  u.config.events.onReady();
  assert.equal(u.hintergrund.inert, true);
  assert.equal(u.config.playerVars.controls, 0);
  assert.equal(u.intervalle.size, 1);
  u.player.zeit = 20;
  [...u.intervalle.values()][0]();
  assert.equal(enden, 1);
  assert.equal(schliessen, 1);
  assert.equal(u.player.zerstoert, true);
  assert.equal(u.intervalle.size, 0);
  assert.equal(u.ids.get("video-gross-overlay").hidden, true);
  u.config.events.onStateChange();
  assert.equal(enden, 1);
});

test("Wochenquiz behält seine Endkarte und kann weiterhin wiederholen", async () => {
  const u = umgebung();
  const wrap = u.api.baueVideoEinbettungModal("youtube", 10, 20, true);
  u.finden(wrap, "video-platzhalter").click(); await tick();
  u.config.events.onReady();
  u.player.zustand = 0; u.config.events.onStateChange();
  assert.equal(u.ids.get("video-gross-overlay").hidden, false);
  const karte = u.finden(u.ids.get("video-gross-spieler-halter"), "video-dialog-karte");
  assert.ok(karte);
  assert.equal(karte.children[1].textContent, "Ausschnitt beendet");
  u.finden(karte, "video-dialog-primaer-button").click(); await tick();
  assert.equal(u.config.playerVars.start, 10);
  u.api.schliesseVideoGrossansicht();
  assert.equal(u.hintergrund.inert, false);
});

test("Schließen räumt den Player auf, ohne ein gesehenes Clipende vorzutäuschen", async () => {
  const u = umgebung(); let enden = 0, schliessen = 0;
  const wrap = u.api.baueVideoEinbettungModal("youtube", 10, 20, true, "", { beiEnde() { enden++; }, beiSchliessen() { schliessen++; } });
  u.finden(wrap, "video-platzhalter").click(); await tick();
  u.config.events.onReady();
  u.api.schliesseVideoGrossansicht();
  assert.equal(enden, 0); assert.equal(schliessen, 1);
  assert.equal(u.player.zerstoert, true);
  assert.equal(u.intervalle.size, 0);
});

test("Entscheiden kann Ton umschalten und die Entscheidung ohne Clipende öffnen", async () => {
  const u = umgebung(); const ton = []; let sprung = 0, ende = 0;
  const wrap = u.api.baueVideoEinbettungModal("youtube", 10, 20, true, "", {
    beiTonwechsel(stumm) { ton.push(stumm); },
    beiSprung() { sprung++; u.api.schliesseVideoGrossansicht(); },
    beiEnde() { ende++; },
  });
  u.finden(wrap, "video-platzhalter").click(); await tick();
  u.config.events.onReady();
  const halter = u.ids.get("video-gross-spieler-halter");
  const tonKnopf = u.finden(halter, "video-zusatz-button video-ton-button");
  assert.equal(tonKnopf.attrs["aria-pressed"], "false");
  assert.equal(u.player.stumm, true);
  u.player.pauseVideo();
  tonKnopf.click();
  assert.equal(u.player.stumm, false);
  assert.equal(u.player.zustand, 2, "Ein Tonwechsel startet kein pausiertes Video.");
  assert.equal(tonKnopf.attrs["aria-pressed"], "true");
  u.finden(halter, "video-reset-button").click(); await tick();
  u.config.events.onReady();
  assert.equal(u.player.stumm, false, "Die Tonwahl bleibt beim Wiederholen erhalten.");
  u.finden(halter, "video-zusatz-button video-sprung-button").click();
  assert.deepEqual(ton, [false]);
  assert.equal(sprung, 1);
  assert.equal(ende, 0);
  assert.equal(u.ids.get("video-gross-overlay").hidden, true);
});
