# Slime App

Kids slime-making app: start with glue, water and color, sprinkle in glitter and ingredients, add activator, knead it into slime, bottle it, then take it out to poke, squish, stretch and bounce.

Built as a Muse Space (React + TypeScript client, TypeScript server actions, Drizzle/SQLite for saved bottles). Phone and iPad layouts switch automatically; sound works with the iOS silent switch on.

## Play it

**https://princeg.github.io/slime-app/** — static GitHub Pages build in `docs/`.
Bottled slimes save in your browser (localStorage), so each device has its own shelf.

Rebuild with `bun install && bun run build` (Vite, output to `docs/`).
The `server/` folder is the original Muse Space backend, kept for reference;
the Pages build does not use it.
