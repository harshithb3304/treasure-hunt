# Treasure Hunt

A small 3D treasure hunt in the browser. Solve four riddles, piece together the
captain's map, then dig where the X is.

[![The open treasure chest. Click to watch the walkthrough.](docs/walkthrough.png)](docs/walkthrough.mp4)

**[Watch the 90-second walkthrough](docs/walkthrough.mp4)** (with sound, shows every solution)

Built with Vite, TypeScript, Three.js and Rapier physics. Every model, texture
and sound is generated in code, so there are no asset files to download.

```
npm install
npm run dev      # play at http://localhost:5173
npm run build    # type-check and build to dist/
```

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look (click the game to capture the cursor, Esc to release) |
| Shift / Space | Run / Jump |
| E | Pick up, or hold to dig |
| M | Open the map |
| H | Show a beam over your next goal |
| N | Mute |

## Layout

- `src/main.ts` starts the game and runs the loop
- `src/world/` holds terrain, sea, sky, plants and landmarks
- `src/game/` holds the player, physics, hunt logic, UI and sound
