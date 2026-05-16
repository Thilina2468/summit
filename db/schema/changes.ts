import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projects } from "./projects";
import { meetings } from "./meetings";

export const changes = sqliteTable("changes", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  kind: text("kind", {
    enum: [
      "new_decision",
      "modified_decision",
      "reversed_decision",
      "resolved_blocker",
      "repeated_issue",
    ],
  }).notNull(),
  entityType: text("entity_type").notNull(), // 'decision' | 'action_item' | 'blocker' | 'topic'
  entityId: text("entity_id").notNull(),
  description: text("description").notNull(),
  beforeSnapshot: text("before_snapshot"), // JSON
  afterSnapshot: text("after_snapshot"), // JSON
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
