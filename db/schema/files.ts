import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projects } from "./projects";
import { meetings } from "./meetings";

export const files = sqliteTable("files", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  meetingId: text("meeting_id").references(() => meetings.id, { onDelete: "set null" }),
  kind: text("kind", {
    enum: ["master", "summary", "decisions", "actions", "risks", "custom"],
  }).notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  version: integer("version").notNull().default(1),
  promptVersion: text("prompt_version"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
