// Hand features, sign detection and navigation gestures.
// Same maths as the Python app: points are 0..1, mirrored like the screen.

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const VECTOR_IDS = [0, 4, 8, 12, 16, 20];

// ---------- one hand ----------
// landmarks: 21 {x, y} from MediaPipe on the raw (unmirrored) camera image.
// label: MediaPipe's handedness for that raw image.
export function annotate(landmarks, rawLabel) {
  const points = landmarks.map((p) => [1 - p.x, p.y]);
  // The Python app mirrored the frame before detection, which flips MediaPipe's left/right.
  const label = rawLabel === "Left" ? "Right" : "Left";
  const P = points;
  const thumbUp = label === "Right" ? P[4][0] < P[3][0] : P[4][0] > P[3][0];
  const fingers = [thumbUp, P[8][1] < P[6][1], P[12][1] < P[10][1], P[16][1] < P[14][1], P[20][1] < P[18][1]];
  const palm = Math.max(d(P[0], P[9]), 1e-6);
  const pinch = d(P[4], P[8]) < 0.35 * palm;
  const vector = [];
  for (const id of VECTOR_IDS) vector.push((P[id][0] - P[0][0]) / palm, (P[id][1] - P[0][1]) / palm);
  for (const f of fingers) vector.push(f ? 1 : 0);
  vector.push(pinch ? 1 : 0);
  return {
    points, label, fingers, pinch, palm,
    thumb_up: fingers[0], index_up: fingers[1], middle_up: fingers[2], ring_up: fingers[3], pinky_up: fingers[4],
    up_count: fingers.filter(Boolean).length,
    wrist_x: P[0][0],
    vector,
  };
}

// ---------- domain signs: built-in rules ----------
const up = (p, tip, pip) => p[tip][1] < p[pip][1];
const two = (hands) => (hands.length >= 2 ? hands.slice(0, 2) : null);

const RULES = {
  unlimited_void(hands) {
    for (const h of hands) {
      const p = h.points, s = h.palm;
      if (!(up(p, 8, 6) && up(p, 12, 10))) continue;
      if (up(p, 16, 14) || up(p, 20, 18)) continue;
      const base = p[5][0] - p[9][0];
      const tips = p[8][0] - p[12][0];
      if (base * tips < 0 || d(p[8], p[12]) < 0.28 * s) return true;
    }
    return false;
  },
  malevolent_shrine(hands) {
    const pair = two(hands);
    if (!pair) return false;
    const [a, b] = pair, s = (a.palm + b.palm) / 2;
    if (d(a.points[0], b.points[0]) > 2.6 * s) return false;
    for (const h of pair) {
      const p = h.points;
      if (!(up(p, 12, 10) && up(p, 16, 14))) return false;
      if (Math.min(p[12][1], p[16][1]) > Math.min(p[8][1], p[20][1]) - 0.15 * s) return false;
    }
    return d(a.points[12], b.points[12]) < 0.9 * s;
  },
  chimera_shadow_garden(hands) {
    const pair = two(hands);
    if (!pair) return false;
    const [a, b] = pair, s = (a.palm + b.palm) / 2;
    return d(a.points[9], b.points[9]) < 1.3 * s && a.up_count <= 1 && b.up_count <= 1;
  },
  coffin_iron_mountain(hands) {
    const pair = two(hands);
    if (!pair) return false;
    const [a, b] = pair, s = (a.palm + b.palm) / 2;
    for (const h of pair) {
      const p = h.points;
      if (!up(p, 20, 18)) return false;
      if (up(p, 8, 6) || up(p, 12, 10) || up(p, 16, 14)) return false;
    }
    return d(a.points[20], b.points[20]) < 0.6 * s;
  },
  self_embodiment(hands) {
    const pair = two(hands);
    if (!pair) return false;
    const [a, b] = pair, s = (a.palm + b.palm) / 2;
    for (const h of pair) {
      const p = h.points;
      const n = [[12, 10], [16, 14], [20, 18]].filter(([t, j]) => up(p, t, j)).length;
      if (n < 2) return false;
    }
    return d(a.points[4], b.points[4]) < 0.5 * s && d(a.points[8], b.points[8]) < 0.5 * s;
  },
  idle_death_gamble(hands) {
    const pair = two(hands);
    if (!pair) return false;
    const [a, b] = pair;
    for (const [flat, ring] of [[a, b], [b, a]]) {
      if (flat.up_count >= 4 && !flat.pinch && ring.pinch) return true;
    }
    return false;
  },
};

// ---------- trained samples (kept in this browser) ----------
const THRESHOLD = 0.34;

function frameSample(hands) {
  if (!hands.length) return null;
  const sorted = [...hands].sort((x, y) => x.wrist_x - y.wrist_x).slice(0, 2);
  const size = sorted[0].vector.length;
  const vector = [];
  for (const h of sorted) vector.push(...h.vector);
  for (let i = sorted.length; i < 2; i++) vector.push(...new Array(size).fill(0));
  return { hand_count: sorted.length, vector };
}

function distance(a, b) {
  if (a.vector.length !== b.vector.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.vector.length; i++) sum += Math.abs(a.vector[i] - b.vector[i]);
  return sum / a.vector.length + 0.24 * Math.abs(a.hand_count - b.hand_count);
}

export class Samples {
  constructor(key, defaults = {}) {
    this.key = key;
    this.data = {};
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      this.data = saved && typeof saved === "object" ? saved : structuredClone(defaults);
    } catch {
      this.data = structuredClone(defaults);
    }
  }
  count(id) { return (this.data[id] || []).length; }
  capture(id, hands) {
    const s = frameSample(hands);
    if (!s) return 0;
    const list = (this.data[id] ||= []);
    list.push(s);
    if (list.length > 80) list.splice(0, list.length - 80);
    this.save();
    return list.length;
  }
  removeLast(id) {
    (this.data[id] || []).pop();
    this.save();
    return this.count(id);
  }
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* private mode: keep in memory */ }
  }
  match(hands, ids) {
    const s = frameSample(hands);
    if (!s) return null;
    let best = null, bestD = Infinity;
    for (const id of ids) for (const t of this.data[id] || []) {
      const dd = distance(s, t);
      if (dd < bestD) { best = id; bestD = dd; }
    }
    if (!best || bestD > THRESHOLD) return null;
    return { id: best, conf: 1 - bestD / THRESHOLD };
  }
}

export function detectDomain(hands, ids, samples) {
  if (!hands.length) return null;
  const m = samples.match(hands, ids);
  if (m) return { id: m.id, how: `your sample ${Math.round(m.conf * 100)}%` };
  for (const id of ids) if (RULES[id]?.(hands)) return { id, how: "built-in rule" };
  return null;
}

// ---------- Megumi's shikigami ----------
// The anime signs lace the fingers together, and a hand tracker reads laced fingers as two fists,
// so guessing which of the nine signs you mean from the fingers alone lands on Mahoraga most of the time.
// Instead you pick the shikigami in the list, and the app checks your hands against that one sign:
// your own samples if you recorded some, else its simple rule, else both hands held together.
const isOpen = (h) => h.up_count >= 4;
const isFist = (h) => h.up_count === 0;
const isPeace = (h) => h.index_up && h.middle_up && !h.ring_up && !h.pinky_up;
const isPoint = (h) => h.index_up && !h.middle_up && !h.ring_up && !h.pinky_up;
const isThumbs = (h) => h.thumb_up && !h.index_up && !h.middle_up && !h.ring_up && !h.pinky_up;
const either = (a, b, f, g) => (f(a) && g(b)) || (f(b) && g(a));
const pair = (hands, f) => hands.length >= 2 && f(hands[0], hands[1]);

const SHIKI_RULES = {
  "Divine Dogs": (hs) => pair(hs, (a, b) => isOpen(a) && isOpen(b)),
  "Nue": (hs) => pair(hs, (a, b) => isPeace(a) && isPeace(b)),
  "Max Elephant": (hs) => pair(hs, (a, b) => either(a, b, (h) => h.pinch, isPoint)),
  "Toad": (hs) => pair(hs, (a, b) => a.pinch && b.pinch),
  "Great Serpent": (hs) => pair(hs, (a, b) => either(a, b, isPoint, isOpen)),
  "Rabbit Escape": (hs) => pair(hs, (a, b) => either(a, b, isFist, isPoint)),
  "Piercing Ox": (hs) => hs.some(isThumbs),
  "Round Deer": (hs) => pair(hs, (a, b) => either(a, b, isOpen, isFist)),
  "Mahoraga": (hs) => pair(hs, (a, b) => isFist(a) && isFist(b)),
};

// Both hands close together, the way every Ten Shadows sign is made
export function handsTogether(hands) {
  if (hands.length < 2) return false;
  const [a, b] = hands;
  return d(a.points[9], b.points[9]) < 2.2 * ((a.palm + b.palm) / 2);
}

export function matchShikigami(hands, name, samples) {
  if (!hands.length || !name) return null;
  if (samples.count(name)) {
    const m = samples.match(hands, [name]);
    return m ? { id: name, how: `your sample ${Math.round(m.conf * 100)}%` } : null;
  }
  if (SHIKI_RULES[name]?.(hands)) return { id: name, how: "built-in rule" };
  if (handsTogether(hands)) return { id: name, how: "hands together" };
  return null;
}

// ---------- moving around: pinch to click, point and hold, swipe left to go back ----------
const PINCH_ON = 0.30, PINCH_OFF = 0.45, SWIPE_DIST = 0.22, SWIPE_TIME = 0.45, SWIPE_COOLDOWN = 1.0;
const fingerOut = (p, tip, pip) => d(p[0], p[tip]) > d(p[0], p[pip]) * 1.12;
const openHand = (p) => [[8, 6], [12, 10], [16, 14], [20, 18]].every(([t, j]) => fingerOut(p, t, j));
const pointingHand = (p) => fingerOut(p, 8, 6) && !fingerOut(p, 12, 10) && !fingerOut(p, 16, 14);

export class Gestures {
  constructor() { this.pinched = false; this.history = []; this.lastSwipe = -1e9; }
  update(hands, now) {
    const out = { cursor: null, pointing: false, click: null, swipeLeft: false };
    if (!hands.length) { this.pinched = false; this.history = []; return out; }
    const p = hands[0].points;
    const size = Math.max(1e-4, d(p[0], p[9]));
    const gap = d(p[4], p[8]) / size;
    const mid = [(p[4][0] + p[8][0]) / 2, (p[4][1] + p[8][1]) / 2];
    if (!this.pinched && gap < PINCH_ON) { this.pinched = true; out.click = mid; }
    else if (this.pinched && gap > PINCH_OFF) this.pinched = false;
    if (this.pinched || gap < PINCH_OFF * 1.6) out.cursor = mid;
    else if (fingerOut(p, 8, 6)) out.cursor = p[8];
    out.pointing = pointingHand(p) && !this.pinched;

    const cx = [0, 5, 9, 13, 17].reduce((s, i) => s + p[i][0], 0) / 5;
    const last = this.history[this.history.length - 1];
    if (last && Math.abs(last[1] - cx) > 0.12) this.history = [];
    if (openHand(p)) this.history.push([now, cx]); else this.history = [];
    while (this.history.length && now - this.history[0][0] > SWIPE_TIME) this.history.shift();
    const start = Math.max(cx, ...this.history.map((h) => h[1]));
    if (this.history.length >= 3 && now - this.lastSwipe > SWIPE_COOLDOWN && start - cx > SWIPE_DIST) {
      out.swipeLeft = true; this.lastSwipe = now; this.history = [];
    }
    return out;
  }
}
