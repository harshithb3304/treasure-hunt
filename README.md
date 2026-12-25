# Treasure Hunt

A small 3D treasure hunt in the browser. Solve four riddles, piece together the
captain's map, then dig where the X is.

**[Play it now](https://treasure-hunt-dusky-ten.vercel.app)** (needs a computer with a keyboard and mouse)

[![Sped-up preview of the whole hunt. Click to watch the full video.](docs/walkthrough.gif)](https://treasure-hunt-dusky-ten.vercel.app/walkthrough.mp4)

**[Watch the 90-second walkthrough with sound](https://treasure-hunt-dusky-ten.vercel.app/walkthrough.mp4)** (it shows every solution)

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

- `src/main.ts` sets up the scene and runs the loop
- `src/game/` is the game itself: player, physics, input, hunt logic, map, UI and sound
- `src/world/` is the island: terrain, sea, sky and plants
- `src/world/landmarks/` has one file per location: camp, wreck, stone circle and lighthouse
- `src/world/layout.ts` holds every position, so moving a landmark is a one-line change

Run `npm run format` to tidy the code with Prettier.

Every push to `main` deploys to the live site through Vercel.
