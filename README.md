# Domain Expansion

The browser version of MotionTracker's JJK mode. Make a character's hand sign in front of your webcam, hold it, and the domain opens on screen. Megumi can also summon his nine shikigami.

Hand tracking runs locally with MediaPipe Hand Landmarker. The camera picture never leaves the browser.

## How it works

- `js/hands.js` turns the 21 hand points into finger states, a pinch flag and a pose vector, then checks the domain signs and the shikigami signs. Trained samples are checked first; built-in rules work without any training. The maths is the same as the Python app.
- `js/effects.js` draws the aura while a sign is held and the full-screen domain once it has been held for 1.6 seconds.
- `js/app.js` runs the camera, the screens, sounds and the hand pointer (pinch to click, point and hold, swipe an open hand left to go back).
- `megumi-templates.json` holds the Megumi samples recorded in the desktop app. New samples recorded on the site are kept in the browser's local storage.

## Keys

| Key | What it does |
|---|---|
| 1–6 | Pick a character on the home page |
| B / Esc | Back to the home page |
| , and . | Previous or next sign |
| C | Save one sample of the sign you're holding |
| R | Remove the last sample |
| M | Sound on or off |

## Run it locally

Any static server works, for example `npx serve .` or `python -m http.server`, then open the page and allow the camera.

## Credits

Unofficial, non-commercial fan project. Jujutsu Kaisen and its characters belong to Gege Akutami, Shueisha and MAPPA. Pictures and videos were made with Gemini. MediaPipe is by Google (Apache 2.0, see `vendor/mediapipe/LICENSE`).

Built by Yasamin Valishariatpanahi.
