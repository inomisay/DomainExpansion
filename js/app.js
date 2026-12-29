// Domain Expansion: the browser version of MotionTracker's JJK mode.
// Hand tracking: MediaPipe Hand Landmarker, running locally in the browser.

import { FilesetResolver, HandLandmarker } from "../vendor/mediapipe/vision_bundle.mjs";
import { CHARACTERS, SIGNS, SHIKIGAMI, SHIKIGAMI_HINTS, TIMING, slug } from "./data.js";
import { annotate, detectDomain, matchShikigami, Gestures, Samples } from "./hands.js";
import * as FX from "./effects.js";

const $ = (id) => document.getElementById(id);
const canvas = $("stage");
const ctx = canvas.getContext("2d");
const video = $("cam");
const cursorEl = $("cursor");
const CONNECTIONS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

const state = {
  screen: "intro",
  landmarker: null,
  hands: [],
  lastVideoTime: -1,
  char: null,
  entries: [],
  sel: 0,
  soundOn: true,
  // domain
  held: null, heldSince: 0, lastSeen: 0, aura: 0, how: "",
  domain: null, domainStart: 0, cooldownUntil: 0, needRelease: false,
  // shikigami
  summon: null, summonStart: 0, shikiHeld: null, shikiSince: 0, shikiNeedRelease: false,
  // pointing at things
  dwellTarget: null, dwellSince: 0,
  recordUntil: 0, nextCapture: 0,
  last: performance.now() / 1000,
};

if (location.hostname === "127.0.0.1") window.__dx = state;   // for local tests
const domainSamples = new Samples("dx-domain-samples");
let shikiSamples = new Samples("dx-shikigami-samples");
const gestures = new Gestures();

// ---------- sound ----------
const audio = {};
function sound(name) {
  if (!state.soundOn) return null;
  const a = (audio[name] ||= new Audio(`media/sounds/${name}.mp3`));
  a.currentTime = 0;
  a.play().catch(() => {});
  return a;
}
function stopSounds() {
  for (const a of Object.values(audio)) { a.pause(); a.currentTime = 0; }
}

// ---------- start ----------
$("start").addEventListener("click", start);

async function start() {
  const btn = $("start"), status = $("start-status");
  btn.disabled = true;
  unlockVideo();
  status.textContent = "Asking for the camera…";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false });
    video.srcObject = stream;
    await video.play();
  } catch (err) {
    btn.disabled = false;
    status.textContent = err && err.name === "NotAllowedError"
      ? "The camera was blocked. Allow it in the address bar and try again."
      : "No camera found. Plug one in or try another browser.";
    return;
  }
  status.textContent = "Loading hand tracking (about 20 MB the first time)…";
  try {
    const files = await FilesetResolver.forVisionTasks(new URL("../vendor/mediapipe/wasm", import.meta.url).href);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: new URL("../vendor/mediapipe/hand_landmarker.task", import.meta.url).href, delegate },
      runningMode: "VIDEO", numHands: 2,
      minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6,
    });
    try { state.landmarker = await HandLandmarker.createFromOptions(files, options("GPU")); }
    catch { state.landmarker = await HandLandmarker.createFromOptions(files, options("CPU")); }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    status.textContent = "Hand tracking couldn't load. Reload the page and try again.";
    return;
  }
  // Megumi's samples from the desktop app are the starting point for the shikigami
  if (!localStorage.getItem("dx-shikigami-samples")) {
    try {
      const data = await (await fetch("megumi-templates.json")).json();
      shikiSamples = new Samples("dx-shikigami-samples", data);
    } catch { /* the built-in rules still work */ }
  }
  show("home");
  requestAnimationFrame(loop);
}

// Phones and Safari only let a video play with sound if it was started from a tap once.
function unlockVideo() {
  const v = $("summon");
  v.muted = true;
  v.src = "media/shikigami/divine-dogs.mp4";
  v.play().then(() => { v.pause(); v.muted = false; }).catch(() => { v.muted = false; });
}

// Megumi's videos load in the background as soon as his page opens, so a summon starts at once.
let preloaded = false;
function preloadShikigami() {
  if (preloaded) return;
  preloaded = true;
  for (const name of SHIKIGAMI) fetch(`media/shikigami/${slug(name)}.mp4`).catch(() => {});
}

// ---------- screens ----------
function show(name) {
  state.screen = name;
  for (const s of document.querySelectorAll(".screen")) s.classList.toggle("active", s.id === name);
}

function buildCards() {
  const wrap = $("cards");
  CHARACTERS.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "card pickable";
    b.type = "button";
    b.dataset.pick = "";
    b.style.setProperty("--card-accent", c.accent);
    b.style.setProperty("--card-dark", c.dark);
    b.setAttribute("aria-label", `${c.name}: ${SIGNS[c.signs[0]].name} (key ${i + 1})`);
    b.innerHTML = `<img src="media/cards/${c.id}.webp" alt="" loading="eager"><span class="label">${c.name}</span>`;
    b.addEventListener("click", () => openCharacter(c));
    wrap.appendChild(b);
  });
}
buildCards();

function openCharacter(c) {
  resetDomain();
  state.char = c;
  state.entries = c.signs.map((id) => ({ kind: "domain", id, title: SIGNS[id].name }));
  if (c.shikigami) preloadShikigami();
  for (const id of c.signs) fetch(`media/domains/${slug(SIGNS[id].name)}.mp4`).catch(() => {});
  if (c.shikigami) state.entries.push(...SHIKIGAMI.map((name) => ({ kind: "shikigami", id: name, title: name })));
  state.sel = 0;
  document.documentElement.style.setProperty("--accent", c.accent);
  $("char-name").textContent = c.name;
  $("char-tag").textContent = c.tagline;
  const list = $("entries");
  list.innerHTML = "";
  state.entries.forEach((e, i) => {
    if (e.kind === "shikigami" && (i === 0 || state.entries[i - 1].kind !== "shikigami")) {
      const li = document.createElement("li");
      li.className = "group";
      li.textContent = "Ten Shadows: pick one, then make its sign";
      list.appendChild(li);
    }
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pickable";
    b.dataset.pick = "";
    b.innerHTML = `<span>${e.title}</span><span class="kind">${e.kind === "domain" ? "Domain" : "Shikigami"}</span>`;
    b.addEventListener("click", () => select(i));
    li.appendChild(b);
    list.appendChild(li);
  });
  select(0);
  show("character");
}

function select(i) {
  state.sel = (i + state.entries.length) % state.entries.length;
  const e = state.entries[state.sel];
  [...$("entries").querySelectorAll("button")].forEach((b, k) => b.setAttribute("aria-current", k === state.sel ? "true" : "false"));
  const img = $("howto-img");
  img.src = `media/howto/${slug(e.kind === "domain" ? SIGNS[e.id].name : e.id)}.webp`;
  img.alt = `How to make the ${e.title} sign`;
  if (e.kind === "domain") {
    const s = SIGNS[e.id];
    $("howto-title").innerHTML = `${s.name}<span class="jp" lang="ja">${s.kanji}</span>`;
    $("howto-steps").innerHTML = s.steps.map((x) => `<li>${x}</li>`).join("");
    $("howto-note").textContent = s.note || (s.hands === 2 ? "Use both hands." : "One hand is enough.");
  } else {
    $("howto-title").textContent = e.id;
    $("howto-steps").innerHTML = `<li>Make the sign from the picture with both hands together, and hold it for a second.</li><li>A simpler way that also works: ${SHIKIGAMI_HINTS[e.id].charAt(0).toLowerCase() + SHIKIGAMI_HINTS[e.id].slice(1)}</li>`;
    $("howto-note").textContent = "The camera can't tell laced fingers apart well, so the summon is always the one picked here. Recording your own samples below makes it stricter.";
  }
  updateCount();
}

function samplesFor(e) { return e.kind === "domain" ? domainSamples : shikiSamples; }
function updateCount() {
  const e = state.entries[state.sel];
  const n = samplesFor(e).count(e.id);
  $("sample-count").textContent = n ? `${n} samples of ${e.title} saved in this browser.` : `No samples of ${e.title} yet: the built-in rule is used.`;
}

function goHome() {
  stopSummon();
  $("domainvid").pause();
  stopSounds();
  resetDomain();
  show("home");
}

function resetDomain() {
  Object.assign(state, {
    held: null, heldSince: 0, lastSeen: 0, aura: 0, domain: null, domainStart: 0, cooldownUntil: 0, needRelease: false,
    summon: null, shikiHeld: null, shikiSince: 0, shikiNeedRelease: false, recordUntil: 0,
  });
  $("domain-text").hidden = true;
  $("pill").hidden = true;
}

$("back").addEventListener("click", goHome);
$("sound").addEventListener("click", toggleSound);
function toggleSound() {
  state.soundOn = !state.soundOn;
  $("sound").textContent = state.soundOn ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(state.soundOn));
  if (!state.soundOn) stopSounds();
  $("summon").muted = !state.soundOn;
}

$("record").addEventListener("click", () => {
  state.recordUntil = performance.now() / 1000 + 6;   // 3 s to get ready, then 3 s of samples
  toast("Make the sign… recording starts in 3 seconds");
});
$("undo").addEventListener("click", () => {
  const e = state.entries[state.sel];
  samplesFor(e).removeLast(e.id);
  updateCount();
});

addEventListener("keydown", (ev) => {
  if (ev.target.closest && ev.target.closest("input, textarea")) return;
  const k = ev.key.toLowerCase();
  if (state.screen === "home" && k >= "1" && k <= "6") openCharacter(CHARACTERS[+k - 1]);
  if (state.screen !== "character") return;
  if (k === "escape" || k === "b") goHome();
  else if (k === ",") select(state.sel - 1);
  else if (k === ".") select(state.sel + 1);
  else if (k === "m") toggleSound();
  else if (k === "c") {
    const e = state.entries[state.sel];
    const n = samplesFor(e).capture(e.id, state.hands);
    toast(n ? `Saved sample ${n} of ${e.title}` : "No hands in view");
    updateCount();
  } else if (k === "r") $("undo").click();
});

let toastTimer = 0;
function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- camera picture, covering the screen, mirrored ----------
function coverRect(W, H) {
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  const s = Math.max(W / vw, H / vh);
  return { s, dx: (W - vw * s) / 2, dy: (H - vh * s) / 2, vw, vh };
}
function drawCamera(c, W, H) {
  const r = coverRect(W, H);
  c.save();
  c.translate(W, 0);
  c.scale(-1, 1);
  c.drawImage(video, r.dx, r.dy, r.vw * r.s, r.vh * r.s);
  c.restore();
}
const toPx = (p, W, H) => {
  const r = coverRect(W, H);
  return [r.dx + p[0] * r.vw * r.s, r.dy + p[1] * r.vh * r.s];
};

// ---------- main loop ----------
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now() / 1000;
  const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (state.landmarker && video.readyState >= 2 && video.currentTime !== state.lastVideoTime) {
    state.lastVideoTime = video.currentTime;
    const res = state.landmarker.detectForVideo(video, performance.now());
    state.hands = (res.landmarks || []).map((lm, i) => annotate(lm, res.handedness?.[i]?.[0]?.categoryName || "Right"));
  }
  const hands = state.hands;
  const handsPx = hands.map((h) => h.points.map((p) => toPx(p, W, H)));
  const g = gestures.update(hands, now);

  ctx.clearRect(0, 0, W, H);
  if (state.screen === "character") {
    characterFrame(now, W, H, hands, handsPx, g);
  }
  pointerFrame(now, W, H, g);
  state.last = now;
}

function drawSkeleton(handsPx, color) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  for (const pts of handsPx) {
    ctx.beginPath();
    for (const [a, b] of CONNECTIONS) { ctx.moveTo(...pts[a]); ctx.lineTo(...pts[b]); }
    ctx.stroke();
    ctx.fillStyle = "#fff";
    for (const p of pts) { ctx.beginPath(); ctx.arc(p[0], p[1], 2.5, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

function characterFrame(now, W, H, hands, handsPx, g) {
  const c = state.char;
  const dt = Math.min(0.1, now - state.last);
  const cam = (cx, w, h) => drawCamera(cx, w, h);
  drawCamera(ctx, W, H);

  if (g.swipeLeft && !state.domain && !state.summon) { goHome(); return; }

  // recording samples for the selected sign
  if (state.recordUntil) {
    const left = state.recordUntil - now;
    const e = state.entries[state.sel];
    if (left <= 0) { state.recordUntil = 0; updateCount(); toast(`Done: ${samplesFor(e).count(e.id)} samples of ${e.title}`); }
    else if (left <= 3 && now >= state.nextCapture && hands.length) {
      samplesFor(e).capture(e.id, hands);
      state.nextCapture = now + 0.15;
      $("sample-count").textContent = `Recording… ${samplesFor(e).count(e.id)} samples`;
    } else if (left > 3) {
      $("sample-count").textContent = `Get ready… ${Math.ceil(left - 3)}`;
    }
  }

  // ----- domain -----
  let sid = null;
  const picked = state.entries[state.sel];
  if (!state.domain && !state.summon && !state.recordUntil && picked.kind === "domain") {
    const found = detectDomain(hands, c.signs, domainSamples);
    if (found) { sid = found.id; state.how = found.how; }
  }
  updateDomain(sid, now, dt);

  $("character").classList.toggle("immersed", !!(state.domain || state.summon));
  if (state.domain) {
    const t = now - state.domainStart;
    // your video covers the whole screen
    const dv = $("domainvid");
    const ready = dv.readyState >= 2;
    const mix = ready ? Math.min(1, (t - (state.videoAt ??= t)) / 0.6) : 0;
    if (mix < 1) {   // until the video plays: the camera fades to black, no drawn shapes
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.85, t / 0.4)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (ready) {
      const sc = Math.max(W / dv.videoWidth, H / dv.videoHeight);
      ctx.save();
      ctx.globalAlpha = mix;
      ctx.drawImage(dv, (W - dv.videoWidth * sc) / 2, (H - dv.videoHeight * sc) / 2, dv.videoWidth * sc, dv.videoHeight * sc);
      ctx.restore();
    }
    $("pill").hidden = true;
    return;
  }
  $("domain-text").hidden = true;

  if (state.aura > 0.02 && state.held) FX.aura(ctx, now, state.aura, handsPx, c.accent, state.held);
  drawSkeleton(handsPx, c.accent);

  if (state.held) {
    const charge = Math.min(1, (now - state.heldSince) / TIMING.HOLD);
    pill(SIGNS[state.held].name, `hold it…  (${state.how})`, charge);
  } else if ((picked.kind === "shikigami" || state.summon) && !state.recordUntil) {
    updateSummon(now, W, H, hands, handsPx);
  } else {
    $("pill").hidden = true;
  }
  $("no-hands").textContent = hands.length ? "" : "Show your hands to the camera";
}

function pill(name, how, charge) {
  $("pill").hidden = false;
  $("pill-name").textContent = name;
  $("pill-how").textContent = how;
  $("pill-bar").style.width = `${Math.round(charge * 100)}%`;
}

function updateDomain(sid, now, dt) {
  if (state.domain) {
    if (now - state.domainStart >= TIMING.DOMAIN) {
      state.domain = null;
      state.cooldownUntil = now + TIMING.COOLDOWN;
      state.held = null;
      state.needRelease = true;
      $("domain-text").hidden = true;
      $("domainvid").pause();
    }
    return;
  }
  if (state.needRelease) {   // after a domain, drop your hands before the next one can start
    if (sid) state.lastSeen = now;
    else if (now - state.lastSeen > TIMING.GRACE) state.needRelease = false;
    state.aura += (0 - state.aura) * Math.min(1, dt * 6);
    return;
  }
  if (sid) {
    state.lastSeen = now;
    if (sid !== state.held) { state.held = sid; state.heldSince = now; state.chargePlayed = false; }
  } else if (state.held && now - state.lastSeen > TIMING.GRACE) {
    if (state.chargeAudio) state.chargeAudio.pause();
    state.held = null;
  }
  state.aura += ((state.held ? 1 : 0) - state.aura) * Math.min(1, dt * 6);
  if (state.held) {
    const elapsed = now - state.heldSince;
    if (elapsed > 0.15 && !state.chargePlayed) {
      state.chargeAudio = sound(Math.random() < 0.5 ? "charge-1" : "charge-2");
      state.chargePlayed = true;
    }
    if (elapsed >= TIMING.HOLD && now >= state.cooldownUntil) openDomain(state.held, now);
  }
}

function openDomain(id, now) {
  const s = SIGNS[id];
  state.domain = id;
  state.domainStart = now;
  state.videoAt = undefined;
  if (state.chargeAudio) state.chargeAudio.pause();
  sound(slug(s.name));
  const dv = $("domainvid");
  dv.src = `media/domains/${slug(s.name)}.mp4`;
  dv.currentTime = 0;
  dv.play().catch(() => {});
  $("domain-kanji").textContent = s.kanji;
  $("domain-name").textContent = s.name;
  const el = $("domain-text");
  el.hidden = false;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

// ----- Megumi's Ten Shadows: hold a shikigami sign for a second and it is summoned -----
function updateSummon(now, W, H, hands, handsPx) {
  if (state.summon) {
    const v = $("summon");
    if (v.readyState < 3 && now - state.summonAsked < 4) state.summonStart = now;   // still loading: the 5 s start when it plays
    if (now - state.summonStart >= TIMING.SUMMON) { stopSummon(); state.shikiNeedRelease = true; }
    $("pill").hidden = true;
    return;
  }
  const found = matchShikigami(hands, state.entries[state.sel].id, shikiSamples);
  const name = found ? found.id : null;
  if (state.shikiNeedRelease) {
    if (!name) state.shikiNeedRelease = false;
    $("pill").hidden = true;
    return;
  }
  if (name && name === state.shikiHeld) {
    const held = now - state.shikiSince;
    FX.aura(ctx, now, Math.min(1, held / TIMING.SUMMON_HOLD), handsPx, state.char.accent, "chimera_shadow_garden");
    pill(name, `summoning…  (${found.how})`, Math.min(1, held / TIMING.SUMMON_HOLD));
    if (held >= TIMING.SUMMON_HOLD) startSummon(name, now);
  } else {
    state.shikiHeld = name;
    state.shikiSince = now;
    $("pill").hidden = true;
  }
}

function startSummon(name, now) {
  state.summon = name;
  state.summonStart = now;
  state.summonAsked = now;
  state.shikiHeld = null;
  const v = $("summon");
  v.src = `media/shikigami/${slug(name)}.mp4`;
  v.muted = !state.soundOn;
  v.currentTime = 0;
  // if the browser won't play it with sound, play it without rather than not at all
  v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  v.classList.add("show");
  const n = $("summon-name");
  n.textContent = name;
  n.hidden = false;
  const i = state.entries.findIndex((e) => e.id === name);
  if (i >= 0) select(i);
}

function stopSummon() {
  const v = $("summon");
  v.classList.remove("show");
  setTimeout(() => { if (!state.summon) v.pause(); }, 500);
  $("summon-name").hidden = true;
  state.summon = null;
}

// ---------- the hand as a pointer: pinch to click, point and hold ----------
function pointerFrame(now, W, H, g) {
  const busy = state.screen === "character" && (state.held || state.domain || state.summon || state.shikiHeld);
  if (!g.cursor || busy || state.screen === "intro") {
    cursorEl.hidden = true;
    state.dwellTarget = null;
    clearHover();
    return;
  }
  const [x, y] = toPx(g.cursor, W, H);
  cursorEl.hidden = false;
  cursorEl.style.transform = `translate(${x}px, ${y}px)`;
  cursorEl.classList.toggle("pinched", gestures.pinched);
  const under = document.elementFromPoint(x, y);
  if (state.screen === "character" && !(under && under.closest("#panel, .corner"))) {
    cursorEl.hidden = true;
    state.dwellTarget = null;
    clearHover();
    return;
  }
  const target = pickableAt(x, y);
  clearHover(target);
  if (target) target.classList.add("hover");

  if (g.click && target) { target.click(); state.dwellTarget = null; return; }
  if (g.pointing && target) {
    if (target !== state.dwellTarget) { state.dwellTarget = target; state.dwellSince = now; }
    const p = Math.min(1, (now - state.dwellSince) / TIMING.DWELL);
    cursorEl.querySelector(".fill").style.strokeDashoffset = String(100.5 * (1 - p));
    cursorEl.classList.add("dwelling");
    if (p >= 1) { target.click(); state.dwellTarget = null; state.dwellSince = now + 1; }
  } else {
    state.dwellTarget = null;
    cursorEl.querySelector(".fill").style.strokeDashoffset = "100.5";
    cursorEl.classList.remove("dwelling");
  }
}

function pickableAt(x, y) {
  const el = document.elementFromPoint(x, y);
  return el ? el.closest("[data-pick]") : null;
}
function clearHover(keep) {
  for (const el of document.querySelectorAll(".hover")) if (el !== keep) el.classList.remove("hover");
}
