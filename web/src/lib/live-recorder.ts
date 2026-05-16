/**
 * Live recording hook — captures mic audio, slices it via MediaRecorder's
 * `timeslice`, ships each slice to `transcribeChunk`, and accumulates a full
 * blob to upload via `uploadMeetingAudio` on stop.
 *
 * Usage:
 *   const { recording, segments, start, stop, error } = useLiveRecorder({
 *     meetingId,
 *     chunkMs: 5000,
 *     onSegment: (seg) => console.debug(seg),
 *   });
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { transcribeChunk, uploadMeetingAudio } from "@/lib/api";
import type { Segment } from "@/types";

export interface UseLiveRecorderOptions {
  meetingId: string;
  chunkMs?: number;
  onSegment?: (segment: Segment) => void;
}

export interface UseLiveRecorderResult {
  recording: boolean;
  error: string | null;
  segments: Segment[];
  start: () => Promise<void>;
  stop: () => Promise<{ audioKey: string | null }>;
}

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "audio/webm";
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Unknown recording error";
}

export function useLiveRecorder(options: UseLiveRecorderOptions): UseLiveRecorderResult {
  const { meetingId, chunkMs = 5000, onSegment } = options;

  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeRef = useRef<string>("audio/webm");
  const allChunksRef = useRef<Blob[]>([]);
  const chunkIndexRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const meetingIdRef = useRef<string>(meetingId);
  const chunkMsRef = useRef<number>(chunkMs);
  const onSegmentRef = useRef<((segment: Segment) => void) | undefined>(onSegment);
  const inflightRef = useRef<Set<Promise<void>>>(new Set());

  useEffect(() => {
    meetingIdRef.current = meetingId;
  }, [meetingId]);

  useEffect(() => {
    chunkMsRef.current = chunkMs;
  }, [chunkMs]);

  useEffect(() => {
    onSegmentRef.current = onSegment;
  }, [onSegment]);

  const cleanup = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const mr = recorderRef.current;
      if (mr && mr.state !== "inactive") {
        try {
          mr.stop();
        } catch {
          // recorder may already be stopping
        }
      }
      cleanup();
    };
  }, [cleanup]);

  const handleChunk = useCallback((blob: Blob) => {
    if (blob.size === 0) return;
    allChunksRef.current.push(blob);
    const startMs = chunkIndexRef.current * chunkMsRef.current;
    chunkIndexRef.current += 1;
    const duration = chunkMsRef.current;

    const job = (async () => {
      try {
        const { segments: newSegments } = await transcribeChunk(
          meetingIdRef.current,
          blob,
          startMs,
          duration,
        );
        if (!mountedRef.current || newSegments.length === 0) return;
        setSegments((prev) => [...prev, ...newSegments]);
        const cb = onSegmentRef.current;
        if (cb) {
          for (const seg of newSegments) cb(seg);
        }
      } catch (err: unknown) {
        if (!mountedRef.current) return;
        setError(getErrorMessage(err));
      }
    })();

    inflightRef.current.add(job);
    void job.finally(() => {
      inflightRef.current.delete(job);
    });
  }, []);

  const start = useCallback(async (): Promise<void> => {
    setError(null);
    if (recorderRef.current) {
      throw new Error("Recording already in progress");
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const msg = "Microphone not available in this environment";
      setError(msg);
      throw new Error(msg);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMimeType();
      const mr = new MediaRecorder(stream, { mimeType: mime });

      allChunksRef.current = [];
      chunkIndexRef.current = 0;
      startTimeRef.current = Date.now();
      inflightRef.current = new Set();
      if (mountedRef.current) setSegments([]);

      mr.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) handleChunk(event.data);
      };

      mr.onerror = (ev: Event) => {
        const msg =
          ev instanceof ErrorEvent && ev.error instanceof Error
            ? ev.error.message
            : "MediaRecorder error";
        if (mountedRef.current) setError(msg);
      };

      streamRef.current = stream;
      recorderRef.current = mr;
      mimeRef.current = mime;
      mr.start(chunkMsRef.current);
      if (mountedRef.current) setRecording(true);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      cleanup();
      throw new Error(msg);
    }
  }, [cleanup, handleChunk]);

  const stop = useCallback(async (): Promise<{ audioKey: string | null }> => {
    const mr = recorderRef.current;
    if (!mr) {
      throw new Error("No active recording");
    }

    const stopped = new Promise<void>((resolve, reject) => {
      mr.onstop = () => resolve();
      mr.onerror = (ev: Event) => {
        const msg =
          ev instanceof ErrorEvent && ev.error instanceof Error
            ? ev.error.message
            : "MediaRecorder error";
        reject(new Error(msg));
      };
      try {
        if (mr.state !== "inactive") mr.stop();
        else resolve();
      } catch (err: unknown) {
        reject(err instanceof Error ? err : new Error(getErrorMessage(err)));
      }
    });

    try {
      await stopped;
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      cleanup();
      if (mountedRef.current) setRecording(false);
      throw new Error(msg);
    }

    cleanup();
    if (mountedRef.current) setRecording(false);

    // Wait for any pending chunk transcriptions to finish so the transcript is
    // complete by the time the caller navigates to the meeting detail view.
    const inflight = Array.from(inflightRef.current);
    if (inflight.length > 0) {
      await Promise.allSettled(inflight);
    }

    // Upload the full recording for archival.
    const type = mimeRef.current.split(";")[0] ?? "audio/webm";
    const fullBlob = new Blob(allChunksRef.current, { type });

    if (fullBlob.size === 0) {
      return { audioKey: null };
    }

    try {
      const result = await uploadMeetingAudio(meetingIdRef.current, fullBlob);
      return { audioKey: result.audio_key };
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      if (mountedRef.current) setError(msg);
      return { audioKey: null };
    }
  }, [cleanup]);

  return { recording, error, segments, start, stop };
}
