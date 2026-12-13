import {
defineAction,
z,
type ActionsModule,
} from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Pick a color from the tray");

const ingredient = z.object({
  id: z.string().min(1).max(30),
  scoops: z.number().int().min(1).max(3),
});

const slimeShape = z.object({
  id: z.number(),
  name: z.string(),
  color: z.string(),
  swirlColor: z.string().nullable(),
  slimeType: z.enum(["jelly", "fluffy", "butter", "crystal"]),
  ingredients: z.array(ingredient),
  bottleColor: z.string(),
  bottleShape: z.enum(["jar", "tall", "star", "heart"]),
  createdAt: z.string(),
});

function parseIngredients(raw: string): { id: string; scoops: number }[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = z.array(ingredient).safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export const Actions = {
  listSlimes: defineAction({
    description: "Lists every bottled slime on the shelf, newest first.",
    request: z.object({}),
    response: z.object({ slimes: z.array(slimeShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.slimes)
        .orderBy(desc(schema.slimes.id))
        .limit(200);
      return {
        slimes: rows.map((row) => ({
          id: row.id,
          name: row.name,
          color: row.color,
          swirlColor: row.swirlColor,
          slimeType: row.slimeType,
          ingredients: parseIngredients(row.ingredients),
          bottleColor: row.bottleColor,
          bottleShape: row.bottleShape,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  }),

  saveSlime: defineAction({
    description:
      "Bottles a finished slime — its colors, type, mix-ins, and chosen bottle — onto the shelf.",
    request: z.object({
      name: z.string().trim().min(1, "Give your slime a name").max(40),
      color: hexColor,
      swirlColor: hexColor.nullable(),
      slimeType: z.enum(["jelly", "fluffy", "butter", "crystal"]),
      ingredients: z.array(ingredient).max(12),
      bottleColor: hexColor,
      bottleShape: z.enum(["jar", "tall", "star", "heart"]),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.slimes)
        .values({
          name: args.name,
          color: args.color,
          swirlColor: args.swirlColor,
          slimeType: args.slimeType,
          ingredients: JSON.stringify(args.ingredients),
          bottleColor: args.bottleColor,
          bottleShape: args.bottleShape,
        })
        .returning();
      if (!inserted) throw new Error("The bottle slipped! Try again.");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteSlime: defineAction({
    description: "Tosses a bottled slime away for good.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.slimes).where(eq(schema.slimes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
