# IKEA Sky Runner

A 3D cloud-hopping game with IKEA-flavoured visuals. It's plain HTML/JS with no build or install step; three.js is bundled in `vendor/`.

## Play

Double-click `index.html`, or serve the folder (`python3 -m http.server`) and open it in Chrome or Edge. Your best score is saved in the browser.

- **Hop from cloud to cloud** across an endless sky that grows around you in every direction. Each new cloud you land on scores points.
- **Collect IKEA furnishings** that float above the clouds and between them: LACK, FADO, KALLAX, MALM, BILLY and POÄNG. Two of them have special effects:
  - **FRAKTA** gives an extra life (up to 5).
  - **KÖTTBULLAR** is a fika break that calms the storm.
- **Dodge the cute critters.** BLÅHAJ sharks spot you (look for the wiggle), then dash at you. Puffins circle the clouds and swoop when you get close. Both knock you off.
- **Fall off and you get IKEA product trivia.** Answer correctly to drop back onto your last cloud. A wrong answer costs a life and gives you another question. Lose all 3 lives and the game ends.
- **The storm builds every time you miss a cloud.** The sunny golden sky turns cloudy, then turbulent, then into a thunderstorm. Clouds billow and sway more, wind gusts push you around, rain falls and lightning lights the clouds from inside. Critters also get faster and more numerous. The storm slowly calms as you keep hopping.

| Action | Keyboard / mouse | Gamepad |
| --- | --- | --- |
| Run | W A S D / arrows | Left stick / D-pad |
| Jump (hold for higher) | Space | A / ✕ |
| Double jump in any direction | Space again in mid-air while steering | A / ✕ |
| Look around | Drag mouse, Q / E | Right stick |
| Zoom | Scroll | |
| Pause | Esc / P | Start / Options |
| Mute | M | |
| Answer trivia | 1–4 or click, Enter to continue | |

## Code map

- `js/world.js`: the sky dome shader with sun and high clouds, a procedural sea of clouds below, the puffy cloud platforms (merged sphere clusters with a custom soft-lit, turbulence-displaced shader), distant cumulus billboards, rain, lightning and particles. `setWeather(0..1)` blends everything from sunny to stormy.
- `js/models.js`: the furnishings (BILLY, POÄNG, LACK, KALLAX, FRAKTA, MALM, FADO, KÖTTBULLAR), the runner, BLÅHAJ and the puffin, all built from primitives. It also renders the product thumbnails used in the HUD and the trivia cards.
- `js/game.js`: runner physics (coyote time, jump buffering, directional double jump), cloud field generation, collectibles, critter AI, the storm meter, camera, HUD and game flow. `SR.debug` is exposed for poking at state from the console.
- `js/trivia.js`: the trivia questions and the popup.
- `js/audio.js`: procedural WebAudio for wind, rain, thunder, sound effects and a generative pad that shifts to minor chords in a storm.
