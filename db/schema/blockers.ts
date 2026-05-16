import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { projects } from "./projects";
import { meetings } from "./meetings";

export const blockers = sqliteTable("blockers", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  meetingId: text("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  owner: text("owner"),
  status: text("status", {
    enum: ["open", "resolved"],
  })
    .notNull()
    .default("open"),
  resolutionMeetingId: text("resolution_meeting_id"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
