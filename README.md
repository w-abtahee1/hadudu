# Ha-du-du

A Kabaddi game for the browser: play against the computer, or share a link and play with friends.

Live: https://hadudu.vercel.app

Plain HTML and JavaScript with three.js: nothing to build. It uses JavaScript modules, so open it through a local server (such as Live Server in VS Code), not by double-clicking `index.html`.

- `js/rules.js`, `js/match.js`, `js/physics.js`: the game
- `js/brain.js`: computer players
- `js/p2p.js`, `js/room.js`: matches with friends, straight between browsers (PeerJS)
- `assets/`: players, faces and movement data

Credits to keep: `CREDITS.txt`.

## Updating

Every change on the `main` branch goes live by itself through Vercel. A change on any other branch gets its own preview link, so it can be checked first. Do not drop a zip into Vercel any more: the next update from GitHub would replace it.
