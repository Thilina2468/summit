import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projects } from "./projects";

export const meetings = sqliteTable("meetings", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title"),
  type: text("type", { enum: ["in_person", "online"] })
    .notNull()
    .default("in_person"),
  durationSec: integer("duration_sec"),
  status: text("status", {
    enum: ["recording", "processing", "ready", "failed"],
  })
    .notNull()
    .default("recording"),
  audioKey: text("audio_key"),
  recordedAt: text("recorded_at"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
