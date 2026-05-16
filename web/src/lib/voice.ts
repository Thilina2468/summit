/**
 * Voice recording hook — wraps MediaRecorder + getUserMedia.
 *
 * Usage:
 *   const { recording, start, stop, error } = useVoiceRecorder();
 *   await start();
 *   const blob = await stop();
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface VoiceRecorder {
  recording: boolean;
  start: () => Promise<void>;
  stop: () => Promise<Blob>;
  error: string | null;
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

export function useVoiceRecorder(): VoiceRecorder {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef<string>("audio/webm");
  const mountedRef = useRef(true);

  const cleanup = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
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
          // ignore — recorder may already be stopping
        }
      }
      cleanup();
    };
  }, [cleanup]);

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
      chunksRef.current = [];
      mr.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      streamRef.current = stream;
      recorderRef.current = mr;
      mimeRef.current = mime;
      mr.start();
      if (mountedRef.current) setRecording(true);
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setError(msg);
      cleanup();
      throw new Error(msg);
    }
  }, [cleanup]);

  const stop = useCallback((): Promise<Blob> => {
    const mr = recorderRef.current;
    if (!mr) {
      return Promise.reject(new Error("No active recording"));
    }
    return new Promise<Blob>((resolve, reject) => {
      const finish = () => {
        try {
          const type = mimeRef.current.split(";")[0] ?? "audio/webm";
          const blob = new Blob(chunksRef.current, { type });
          cleanup();
          if (mountedRef.current) setRecording(false);
          resolve(blob);
        } catch (err: unknown) {
          cleanup();
          if (mountedRef.current) setRecording(false);
          reject(err instanceof Error ? err : new Error(getErrorMessage(err)));
        }
      };
      mr.onstop = finish;
      mr.onerror = (ev: Event) => {
        cleanup();
        if (mountedRef.current) setRecording(false);
        const msg =
          ev instanceof ErrorEvent && ev.error instanceof Error
            ? ev.error.message
            : "MediaRecorder error";
        setError(msg);
        reject(new Error(msg));
      };
      try {
        if (mr.state !== "inactive") mr.stop();
        else finish();
      } catch (err: unknown) {
        const msg = getErrorMessage(err);
        setError(msg);
        cleanup();
        if (mountedRef.current) setRecording(false);
        reject(new Error(msg));
      }
    });
  }, [cleanup]);

  return { recording, start, stop, error };
}
