// Static (GitHub Pages) API: same signatures/shapes as the server actions in
// server/src/actions.ts, but bottled slimes are saved in this browser's
// localStorage instead of a server database. Each device/browser therefore
// has its own shelf.

export type SlimeType = "jelly" | "fluffy" | "butter" | "crystal";
export type BottleShape = "jar" | "tall" | "star" | "heart";

export interface Slime {
  id: number;
  name: string;
  color: string;
  swirlColor: string | null;
  slimeType: SlimeType;
  ingredients: { id: string; scoops: number }[];
  bottleColor: string;
  bottleShape: BottleShape;
  createdAt: string;
}

export interface SaveSlimeInput {
  name: string;
  color: string;
  swirlColor: string | null;
  slimeType: SlimeType;
  ingredients: { id: string; scoops: number }[];
  bottleColor: string;
  bottleShape: BottleShape;
}

const STORAGE_KEY = "slime-app:bottles:v1";

function load(): Slime[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Slime[]) : [];
  } catch {
    return [];
  }
}

function store(slimes: Slime[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slimes));
  } catch {
    // Storage full/blocked: keep playing, the bottle just won't persist.
  }
}

export const api = {
  async listSlimes(_args: Record<string, never>): Promise<{ slimes: Slime[] }> {
    const slimes = load().sort((a, b) => b.id - a.id).slice(0, 200);
    return { slimes };
  },

  async saveSlime(args: SaveSlimeInput): Promise<{ id: number }> {
    const slimes = load();
    const id = slimes.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    const slime: Slime = {
      id,
      name: args.name.trim().slice(0, 40) || "Squishy",
      color: args.color,
      swirlColor: args.swirlColor,
      slimeType: args.slimeType,
      ingredients: args.ingredients,
      bottleColor: args.bottleColor,
      bottleShape: args.bottleShape,
      createdAt: new Date().toISOString(),
    };
    store([slime, ...slimes]);
    return { id };
  },

  async deleteSlime(args: { id: number }): Promise<{ ok: boolean }> {
    store(load().filter((s) => s.id !== args.id));
    return { ok: true };
  },
};

export type ApiResponse<_Api, Method extends keyof typeof api> = Awaited<
  ReturnType<(typeof api)[Method]>
>;
export type ApiRequest<_Api, Method extends keyof typeof api> = Parameters<
  (typeof api)[Method]
>[0];
