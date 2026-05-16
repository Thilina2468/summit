import { real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { meetings } from "./meetings";

export const decisions = sqliteTable("decisions", {
  id: text("id").primaryKey(),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  topicId: text("topic_id"),
  statement: text("statement").notNull(),
  rationale: text("rationale"),
  dissenters: text("dissenters"), // JSON array of speaker labels
  citations: text("citations"), // JSON: [{ segmentId, startMs, endMs }]
  status: text("status", {
    enum: ["active", "revised", "reversed"],
  })
    .notNull()
    .default("active"),
  confidence: real("confidence"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
