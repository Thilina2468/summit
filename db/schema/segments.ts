import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { meetings } from "./meetings";

export const transcriptSegments = sqliteTable("transcript_segments", {
  id: text("id").primaryKey(),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  startMs: integer("start_ms").notNull(),
  endMs: integer("end_ms").notNull(),
  speaker: text("speaker").notNull(),
  text: text("text").notNull(),
  confidence: real("confidence"),
  embedding: text("embedding"), // JSON-stringified float array
});
