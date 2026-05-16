-- FTS5 virtual table for full-text search on transcript segments
CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
  text,
  content='transcript_segments',
  content_rowid='rowid'
);

-- Triggers to keep FTS index in sync with transcript_segments table
CREATE TRIGGER IF NOT EXISTS segments_fts_insert AFTER INSERT ON transcript_segments BEGIN
  INSERT INTO segments_fts(rowid, text) VALUES (NEW.rowid, NEW.text);
END;

CREATE TRIGGER IF NOT EXISTS segments_fts_delete AFTER DELETE ON transcript_segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', OLD.rowid, OLD.text);
END;

CREATE TRIGGER IF NOT EXISTS segments_fts_update AFTER UPDATE ON transcript_segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES('delete', OLD.rowid, OLD.text);
  INSERT INTO segments_fts(rowid, text) VALUES (NEW.rowid, NEW.text);
END;
