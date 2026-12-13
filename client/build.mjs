// Static build entry point (GitHub Pages). The real configuration lives in
// ../vite.config.ts; run `bun run build` from the repo root.
import { execSync } from "node:child_process";
execSync("bunx vite build", { stdio: "inherit", cwd: new URL("..", import.meta.url) });
