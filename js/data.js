// Characters, their domain signs and Megumi's shikigami.
// Ported from the Python app (domains/characters.py and JJK/megumi_manager.py).

export const slug = (name) => name.toLowerCase().replace(/ /g, "-");

export const SIGNS = {
  unlimited_void: {
    id: "unlimited_void", name: "Unlimited Void", kanji: "無量空処", hands: 1,
    steps: [
      "Raise one hand, palm towards the camera.",
      "Cross your middle finger over your index finger, both pointing up.",
      "Fold your ring and little finger down and hold them with your thumb.",
    ],
  },
  malevolent_shrine: {
    id: "malevolent_shrine", name: "Malevolent Shrine", kanji: "伏魔御廚子", hands: 2,
    steps: [
      "Bring both hands together in front of your face.",
      "Point both middle and ring fingers straight up, pressed together.",
      "Bend your index and little fingers so their knuckles touch.",
    ],
    note: "Keep the backs of your hands towards you.",
  },
  chimera_shadow_garden: {
    id: "chimera_shadow_garden", name: "Chimera Shadow Garden", kanji: "嵌合暗翳庭", hands: 2,
    steps: [
      "Bring both hands together in front of your chest.",
      "Lace your fingers together.",
      "Fold the laced fingers inward, into your palms.",
    ],
  },
  coffin_iron_mountain: {
    id: "coffin_iron_mountain", name: "Coffin of the Iron Mountain", kanji: "蓋棺鉄囲山", hands: 2,
    steps: [
      "Hold both hands in front of you and fold your fingers down.",
      "Raise both little fingers.",
      "Press the tips of the little fingers together at the top.",
    ],
  },
  self_embodiment: {
    id: "self_embodiment", name: "Self-Embodiment of Perfection", kanji: "自閉円頓裹", hands: 2,
    steps: [
      "Hold both hands up, palms towards the camera.",
      "Touch your thumb tips together and your index tips together.",
      "Keep the other fingers spread, like a window between your hands.",
    ],
    note: "Mahito makes his seal inside his mouth, so this one is the app's own sign.",
  },
  idle_death_gamble: {
    id: "idle_death_gamble", name: "Idle Death Gamble", kanji: "坐殺博徒", hands: 2,
    steps: [
      "Hold one hand flat, palm towards the camera, fingers together.",
      "With the other hand, touch thumb and index tips to make a ring.",
      "Hold the ring in front of the flat hand.",
    ],
  },
};

export const CHARACTERS = [
  { id: "gojo", name: "Satoru Gojo", tagline: "The strongest, behind a blindfold", accent: "#9678ff", dark: "#28143c", signs: ["unlimited_void"] },
  { id: "sukuna", name: "Ryomen Sukuna", tagline: "King of Curses", accent: "#e6283c", dark: "#370a14", signs: ["malevolent_shrine"] },
  { id: "megumi", name: "Megumi Fushiguro", tagline: "Ten Shadows Technique", accent: "#3c96c8", dark: "#0c1c28", signs: ["chimera_shadow_garden"], shikigami: true },
  { id: "jogo", name: "Jogo", tagline: "Volcano-headed cursed spirit", accent: "#ff8c28", dark: "#3c1e0a", signs: ["coffin_iron_mountain"] },
  { id: "mahito", name: "Mahito", tagline: "Idle Transfiguration", accent: "#8cc8d2", dark: "#1e3237", signs: ["self_embodiment"] },
  { id: "hakari", name: "Kinji Hakari", tagline: "Gambler of Jujutsu High", accent: "#78dc5a", dark: "#193214", signs: ["idle_death_gamble"] },
];

export const SHIKIGAMI = [
  "Divine Dogs", "Nue", "Max Elephant", "Toad", "Great Serpent",
  "Rabbit Escape", "Piercing Ox", "Round Deer", "Mahoraga",
];

// What the built-in rules look for, shown under each shikigami (from the Python heuristics).
export const SHIKIGAMI_HINTS = {
  "Divine Dogs": "Both palms open, or one open palm.",
  "Nue": "Peace sign with both hands, or with one.",
  "Max Elephant": "Pinch on one hand and point with the other.",
  "Toad": "Pinch with both hands.",
  "Great Serpent": "Point with one hand, other palm open.",
  "Rabbit Escape": "Fist with one hand and point with the other.",
  "Piercing Ox": "One thumbs-up.",
  "Round Deer": "One open palm and one fist.",
  "Mahoraga": "Both hands closed into fists.",
};

export const TIMING = {
  HOLD: 1.6,        // hold a domain sign this long before the domain opens
  DOMAIN: 6.0,      // how long the domain stays
  COOLDOWN: 1.2,
  SUMMON_HOLD: 1.0, // hold a shikigami sign this long to summon it
  SUMMON: 5.0,      // how long the summon stays on screen
  DWELL: 1.2,       // point at a card this long to pick it
  GRACE: 0.25,      // a sign may flicker off this long without resetting the hold
};
