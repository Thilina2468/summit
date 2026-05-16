import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { meetings } from "./meetings";

export const highlights = sqliteTable("highlights", {
  id: text("id").primaryKey(),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  startMs: integer("start_ms").notNull(),
  endMs: integer("end_ms").notNull(),
  label: text("label").notNull(),
  rationale: text("rationale"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
