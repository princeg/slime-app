import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const slimes = sqliteTable("slimes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").notNull(),
  swirlColor: text("swirl_color"),
  slimeType: text("slime_type", {
    enum: ["jelly", "fluffy", "butter", "crystal"],
  }).notNull(),
  // JSON array of { id, scoops } mix-ins the kid stirred in.
  ingredients: text("ingredients").notNull(),
  bottleColor: text("bottle_color").notNull(),
  bottleShape: text("bottle_shape", {
    enum: ["jar", "tall", "star", "heart"],
  }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
