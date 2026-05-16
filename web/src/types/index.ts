export interface Project {
  id: string;
  name: string;
  category: string;
  description: string;
  created_at: string;
  meeting_count?: number;
  folder_id?: string | null;
}

export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
}

export interface Meeting {
  id: string;
  project_id: string;
  title: string | null;
  type: string;
  duration_sec: number | null;
  status: string;
  audio_key: string | null;
  recorded_at: string | null;
  created_at: string;
}

export interface Segment {
  id: string;
  meeting_id: string;
  start_ms: number;
  end_ms: number;
  speaker: string;
  text: string;
  confidence: number | null;
}

export interface Decision {
  id: string;
  meeting_id: string;
  statement: string;
  rationale: string | null;
  citations: string | null;
  confidence: number | null;
  status: string;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  project_id: string;
  title: string;
  owner_speaker: string | null;
  due_date: string | null;
  priority: string;
  status: string;
  evidence: string | null;
  confidence: number | null;
}

export interface Highlight {
  id: string;
  meeting_id: string;
  start_ms: number;
  end_ms: number;
  label: string;
  rationale: string | null;
}

export interface Speaker {
  id: string;
  project_id: string;
  label: string;
  resolved_name: string | null;
  total_talk_ms: number;
  turn_count: number;
}

export interface SearchResult {
  id: string;
  meeting_id: string;
  start_ms: number;
  end_ms: number;
  speaker: string;
  text: string;
  score: number;
}

export interface MeetingDetail {
  meeting: Meeting;
  segments: Segment[];
  decisions: Decision[];
  action_items: ActionItem[];
  highlights: Highlight[];
}

export interface Attachment {
  id: string;
  project_id: string;
  meeting_id: string | null;
  kind: string;
  title: string;
  /** S3 key for uploaded files, or absolute URL for web sources. */
  content: string;
  version: number;
  created_at: string;
}

export interface ProjectStats {
  project: Project;
  counts: {
    meetings: number;
    decisions: number;
    action_items: number;
    open_action_items: number;
    blockers: number;
    topics: number;
    speakers: number;
    files: number;
    changes: number;
  };
}
