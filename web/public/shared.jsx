// shared.jsx — chrome (topbar, nav pill, chat bar with voice + text, theme toggle)

const { useState: useSt, useRef: useRf, useEffect: useEf } = React;

const API = '/api'; // Vite proxies to localhost:8000

// Simple markdown renderer
const Md = ({ text }) => {
  if (!text) return null;
  const lines = text.split('\n');
  const elements = [];
  let listItems = [];
  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(React.createElement('ul', { key: 'ul-' + elements.length, style: { margin: '6px 0', paddingLeft: 18 } }, ...listItems));
      listItems = [];
    }
  };
  const renderInline = (str) => {
    const parts = []; let last = 0;
    const re = /\*\*(.+?)\*\*|__(.+?)__/g; let match;
    while ((match = re.exec(str)) !== null) {
      if (match.index > last) parts.push(str.slice(last, match.index));
      parts.push(React.createElement('strong', { key: 'b-' + match.index }, match[1] || match[2]));
      last = re.lastIndex;
    }
    if (last < str.length) parts.push(str.slice(last));
    return parts.length > 0 ? parts : str;
  };
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) { flushList(); return; }
    if (trimmed.startsWith('### ')) { flushList(); elements.push(React.createElement('div', { key: i, style: { fontWeight: 600, marginTop: 10, marginBottom: 4 } }, renderInline(trimmed.slice(4)))); return; }
    if (trimmed.startsWith('## ')) { flushList(); elements.push(React.createElement('div', { key: i, style: { fontWeight: 600, marginTop: 12, marginBottom: 4 } }, renderInline(trimmed.slice(3)))); return; }
    if (trimmed.startsWith('# ')) { flushList(); elements.push(React.createElement('div', { key: i, style: { fontWeight: 600, marginTop: 12, marginBottom: 4 } }, renderInline(trimmed.slice(2)))); return; }
    const bulletMatch = trimmed.match(/^[\*\-\+]\s+(.*)/) || trimmed.match(/^\d+\.\s+(.*)/);
    if (bulletMatch) { listItems.push(React.createElement('li', { key: i, style: { marginBottom: 2 } }, renderInline(bulletMatch[1]))); return; }
    if (trimmed.startsWith('*') && trimmed.length > 1) { listItems.push(React.createElement('li', { key: i, style: { marginBottom: 2 } }, renderInline(trimmed.slice(1).trim()))); return; }
    flushList();
    elements.push(React.createElement('div', { key: i, style: { marginBottom: 4 } }, renderInline(trimmed)));
  });
  flushList();
  return React.createElement('div', null, ...elements);
};

const Topbar = ({ left, center, right }) => (
  <div className="topbar">
    <div className="left">{left}</div>
    {center && <div className="center">{center}</div>}
    <div className="right">{right}</div>
  </div>
);

const Brand = ({ onClick }) => (
  <button className="brand" onClick={onClick}>
    <span className="brand-mark"><Icons.SummitMark size={12} /></span>
    Summit
  </button>
);

const Crumb = ({ children, onClick }) => (
  <>
    <span className="crumb-sep"><Icons.ChevSlash size={12}/></span>
    <button className="crumb" onClick={onClick}>{children}</button>
  </>
);

const BackButton = ({ onClick }) => (
  <button className="btn btn-ghost btn-icon" onClick={onClick} aria-label="Back">
    <Icons.ArrowBack size={15} />
  </button>
);

const NavPill = ({ active, onChange }) => (
  <div className="tabs">
    {['Dashboard', 'Summit', 'Meetings'].map(tab => (
      <button
        key={tab}
        className={`tab ${active === tab ? 'active' : ''}`}
        onClick={() => onChange(tab)}
      >
        {tab}
      </button>
    ))}
  </div>
);

const ThemeToggle = ({ theme, onChange }) => (
  <button
    className="btn btn-ghost btn-icon"
    onClick={() => onChange(theme === 'dark' ? 'light' : 'dark')}
    aria-label="Toggle theme"
    title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
  >
    {theme === 'dark' ? <Icons.Sun size={15}/> : <Icons.Moon size={15}/>}
  </button>
);

// ── Voice-enabled ChatBar with TTS + AudioContext for orb frequency ──
const ChatBar = ({ placeholder = 'Ask Summit anything...', projectId, onResponse, hideOverlay = false, analyserRef }) => {
  const [text, setText] = useSt('');
  const [recording, setRecording] = useSt(false);
  const [thinking, setThinking] = useSt(false);
  const [answer, setAnswer] = useSt('');
  const [transcript, setTranscript] = useSt('');
  const mediaRef = useRf(null);
  const chunksRef = useRf([]);
  const inputRef = useRf(null);
  const audioCtxRef = useRf(null);

  // Resolve project ID — use first project if not provided
  const projIdRef = useRf(projectId || null);
  useEf(() => {
    if (!projIdRef.current) {
      fetch(API + '/projects').then(r => r.json()).then(data => {
        const list = Array.isArray(data) ? data : [];
        if (list.length > 0) projIdRef.current = list[0].id;
      }).catch(() => {});
    }
  }, []);

  // ── Play TTS audio through AudioContext + AnalyserNode (Orpheus) ──
  const playTTSAudio = async (base64Wav, fullText) => {
    try {
      console.log('[TTS] Decoding', base64Wav.length, 'chars of base64...');
      const binary = atob(base64Wav);
      const arrayBuf = new ArrayBuffer(binary.length);
      const view = new Uint8Array(arrayBuf);
      for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);

      if (!audioCtxRef.current) audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();

      const buffer = await ctx.decodeAudioData(arrayBuf);
      console.log('[TTS] Orpheus audio:', buffer.duration.toFixed(2), 's');
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      if (analyserRef) analyserRef.current = analyser;

      const audioDurationMs = buffer.duration * 1000;
      const words = fullText.split(/\s+/).filter(w => w.length > 0);
      const msPerWord = audioDurationMs / Math.max(words.length, 1);
      let wordIdx = 0;

      if (onResponse) onResponse({ type: 'tts_start', durationMs: audioDurationMs });

      const revealTimer = setInterval(() => {
        wordIdx++;
        if (onResponse) onResponse({ type: 'tts_word', text: words.slice(0, wordIdx).join(' '), wordIndex: wordIdx, total: words.length });
        if (wordIdx >= words.length) clearInterval(revealTimer);
      }, msPerWord);

      source.onended = () => {
        clearInterval(revealTimer);
        if (onResponse) onResponse({ type: 'tts_end', text: fullText });
        if (analyserRef) analyserRef.current = null;
      };
      source.start(0);
    } catch (err) {
      console.warn('[TTS] Orpheus playback failed, using browser voice:', err);
      speakBrowser(fullText);
    }
  };

  // ── Fallback: browser SpeechSynthesis (free, unlimited) ──
  const speakBrowser = (fullText) => {
    if (!window.speechSynthesis) {
      if (onResponse) onResponse({ type: 'tts_end', text: fullText });
      return;
    }
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.rate = 1.0;
    utter.pitch = 1.0;

    const words = fullText.split(/\s+/).filter(w => w.length > 0);
    if (onResponse) onResponse({ type: 'tts_start', durationMs: words.length * 350 });

    let boundaryFired = false;
    utter.onboundary = (e) => {
      if (e.name === 'word') {
        boundaryFired = true;
        const revealed = fullText.slice(0, e.charIndex + (e.charLength || 1));
        if (onResponse) onResponse({ type: 'tts_word', text: revealed });
        // Simulate orb volume from word length
        const wLen = e.charLength || 4;
        const vol = Math.min(1, 0.3 + wLen * 0.06 + Math.random() * 0.1);
        if (onResponse) onResponse({ type: 'mic_level', volume: vol });
      }
    };

    utter.onend = () => {
      if (onResponse) onResponse({ type: 'tts_end', text: fullText });
      if (onResponse) onResponse({ type: 'mic_level', volume: 0 });
    };

    utter.onerror = () => {
      if (onResponse) onResponse({ type: 'tts_end', text: fullText });
    };

    speechSynthesis.speak(utter);

    // Fallback: if no boundary events fire in 600ms, do timed reveal
    setTimeout(() => {
      if (!boundaryFired) {
        console.log('[TTS] No boundary events, using timed reveal');
        let idx = 0;
        const timer = setInterval(() => {
          idx++;
          if (onResponse) onResponse({ type: 'tts_word', text: words.slice(0, idx).join(' ') });
          if (onResponse) onResponse({ type: 'mic_level', volume: 0.3 + Math.random() * 0.3 });
          if (idx >= words.length) clearInterval(timer);
        }, 350);
      }
    }, 600);
  };

  // ── Helper: read SSE stream ──
  const readSSE = async (res, handlers) => {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const raw = line.slice(6).trim();
          if (raw === '[DONE]') continue;
          try { await handlers(JSON.parse(raw)); } catch {}
        }
      }
    }
  };

  // ── Text input → text-only response (no TTS) ──
  const sendText = async (question) => {
    if (!question.trim() || thinking) return;
    const pid = projIdRef.current;
    if (!pid) { setAnswer('No project found. Seed the database first.'); return; }

    setThinking(true);
    setAnswer('');
    setText('');
    setTranscript(question);
    if (onResponse) onResponse({ type: 'user', text: question });
    if (onResponse) onResponse({ type: 'thinking' });

    try {
      const form = new FormData();
      form.append('project_id', pid);
      form.append('question', question.trim());

      const res = await fetch(API + '/voice/text', { method: 'POST', body: form });
      let full = '';
      await readSSE(res, (parsed) => {
        if (parsed.type === 'answer') {
          full += parsed.text;
          setAnswer(full);
          if (onResponse) onResponse({ type: 'stream', text: full });
        }
      });
      if (onResponse) onResponse({ type: 'done', question, answer: full });
    } catch (err) {
      setAnswer('Error: ' + err.message);
      if (onResponse) onResponse({ type: 'error', text: err.message });
    }
    setThinking(false);
  };

  // ── Voice input → voice response (with TTS) ──
  const sendVoice = async (audioBlob) => {
    const pid = projIdRef.current;
    if (!pid) { setAnswer('No project found.'); return; }

    setThinking(true);
    setAnswer('');
    setTranscript('Transcribing...');
    if (onResponse) onResponse({ type: 'thinking' });

    try {
      const form = new FormData();
      form.append('project_id', pid);
      form.append('audio', audioBlob, 'recording.webm');

      const res = await fetch(API + '/voice/full', { method: 'POST', body: form });
      let full = '';
      await readSSE(res, async (parsed) => {
        if (parsed.type === 'transcription') {
          setTranscript(parsed.text);
          if (onResponse) onResponse({ type: 'user', text: parsed.text });
        } else if (parsed.type === 'answer') {
          full += parsed.text;
          setAnswer(full);
        } else if (parsed.type === 'answer_done') {
          full = parsed.full_text || full;
          if (onResponse) onResponse({ type: 'answer_ready', text: full });
        } else if (parsed.type === 'audio') {
          await playTTSAudio(parsed.data, full);
        } else if (parsed.type === 'audio_unavailable') {
          // Orpheus rate-limited — fall back to browser voice
          console.log('[TTS] Orpheus unavailable, using browser SpeechSynthesis');
          if (onResponse) onResponse({ type: 'answer_ready', text: full });
          speakBrowser(full);
        }
      });
    } catch (err) {
      setAnswer('Error: ' + err.message);
      if (onResponse) onResponse({ type: 'error', text: err.message });
    }
    setThinking(false);
  };

  const silenceTimerRef = useRf(null);
  const vadCtxRef = useRf(null);
  const hadSpeechRef = useRf(false);

  // ── Start mic recording with silence detection ──
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        // Clean up VAD
        if (silenceTimerRef.current) { clearInterval(silenceTimerRef.current); silenceTimerRef.current = null; }
        if (vadCtxRef.current) { vadCtxRef.current.close().catch(() => {}); vadCtxRef.current = null; }
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (blob.size > 1000) {
          sendVoice(blob);
        } else if (onResponse) {
          // Too short — probably just noise, go back to idle
          onResponse({ type: 'done', question: '', answer: '' });
        }
      };
      mr.start(250); // collect chunks every 250ms
      mediaRef.current = mr;
      setRecording(true);
      setAnswer('');
      setTranscript('Listening...');
      hadSpeechRef.current = false;

      // ── Voice Activity Detection (VAD) — auto-stop after 5s silence ──
      const vadCtx = new (window.AudioContext || window.webkitAudioContext)();
      vadCtxRef.current = vadCtx;
      const source = vadCtx.createMediaStreamSource(stream);
      const analyser = vadCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      const vadData = new Uint8Array(analyser.frequencyBinCount);
      const SILENCE_THRESHOLD = 15;  // RMS below this = silence
      const SILENCE_TIMEOUT = 5000;  // 5 seconds of silence → auto-stop
      let silentSince = null;

      // Also feed mic levels to orb while listening
      if (onResponse) onResponse({ type: 'listening_start' });

      silenceTimerRef.current = setInterval(() => {
        if (!mediaRef.current || mediaRef.current.state !== 'recording') return;
        analyser.getByteFrequencyData(vadData);
        let sum = 0;
        for (let i = 0; i < vadData.length; i++) sum += vadData[i];
        const avg = sum / vadData.length;

        if (avg > SILENCE_THRESHOLD) {
          // Speech detected
          silentSince = null;
          hadSpeechRef.current = true;
          if (onResponse) onResponse({ type: 'mic_level', volume: Math.min(1, avg / 80) });
        } else {
          // Silence
          if (onResponse) onResponse({ type: 'mic_level', volume: 0.02 });
          if (hadSpeechRef.current) {
            // Only start silence timer after speech was detected
            if (!silentSince) silentSince = Date.now();
            if (Date.now() - silentSince > SILENCE_TIMEOUT) {
              // 5s silence after speech → auto-stop
              console.log('[VAD] 5s silence detected, auto-stopping...');
              stopRecording();
            }
          }
        }
      }, 100);

    } catch (err) {
      setAnswer('Mic access denied: ' + err.message);
    }
  };

  // ── Stop mic recording ──
  const stopRecording = () => {
    if (mediaRef.current && mediaRef.current.state === 'recording') {
      mediaRef.current.stop();
    }
    setRecording(false);
    setTranscript('Transcribing...');
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendText(text);
    }
  };

  return (
    <>
      {/* Answer overlay — hidden when parent handles display */}
      {!hideOverlay && (answer || transcript) && (
        <div style={{
          position: 'absolute', left: '50%', bottom: 80, transform: 'translateX(-50%)',
          width: 'min(700px, 90%)', maxHeight: 300, overflow: 'auto',
          background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))',
          borderRadius: 16, padding: '16px 20px', zIndex: 65,
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
          animation: 'chatIn 0.25s ease',
        }}>
          {transcript && (
            <div style={{ font: '500 12px/1.4 Inter', color: 'hsl(var(--muted-foreground))', marginBottom: 8 }}>
              {recording ? '🎙 ' : '💬 '}{transcript}
            </div>
          )}
          {thinking && !answer && (
            <div style={{ font: '450 13px/1.5 Inter', color: 'hsl(var(--muted-foreground))' }}>
              Thinking...
            </div>
          )}
          {answer && (
            <div style={{ font: '450 13px/1.6 Inter', color: 'hsl(var(--foreground))', whiteSpace: 'pre-wrap' }}>
              {answer}
            </div>
          )}
          <button
            onClick={() => { setAnswer(''); setTranscript(''); }}
            style={{
              position: 'absolute', top: 8, right: 8,
              background: 'none', border: 'none', color: 'hsl(var(--muted-foreground))',
              cursor: 'pointer', font: '500 16px Inter',
            }}
          >x</button>
        </div>
      )}

      {/* Chat input bar */}
      <div className="chat-bar">
        <div className="chat-wrap">
          <span className="chat-lead"><Icons.Search size={14}/></span>
          <input
            ref={inputRef}
            className="chat-input-bare"
            placeholder={placeholder}
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={handleKey}
            disabled={thinking}
          />
          <button
            className={`btn ${recording ? 'btn-danger' : 'btn-ghost'} btn-icon`}
            aria-label={recording ? 'Stop recording' : 'Voice input'}
            onClick={recording ? stopRecording : startRecording}
            disabled={thinking && !recording}
            style={recording ? { background: 'hsl(0 80% 55%)', color: '#fff', borderRadius: 8 } : {}}
          >
            {recording
              ? <span style={{ width: 12, height: 12, borderRadius: 2, background: '#fff', display: 'block' }} />
              : <Icons.Mic size={14} />
            }
          </button>
          <button
            className="btn btn-default btn-icon"
            aria-label="Send"
            onClick={() => sendText(text)}
            disabled={thinking || !text.trim()}
          >
            <Icons.Send size={13} />
          </button>
        </div>
      </div>
    </>
  );
};

Object.assign(window, { Topbar, Brand, BackButton, Crumb, NavPill, ChatBar, ThemeToggle, Md });
