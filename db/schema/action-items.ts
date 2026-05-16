import { real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { meetings } from "./meetings";
import { projects } from "./projects";

export const actionItems = sqliteTable("action_items", {
  id: text("id").primaryKey(),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  ownerSpeaker: text("owner_speaker"),
  dueDate: text("due_date"),
  priority: text("priority", {
    enum: ["low", "medium", "high", "urgent"],
  })
    .notNull()
    .default("medium"),
  status: text("status", {
    enum: ["open", "in_progress", "done", "cancelled"],
  })
    .notNull()
    .default("open"),
  evidence: text("evidence"), // JSON: { quote, segmentId, startMs }
  confidence: real("confidence"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
