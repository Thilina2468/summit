// shared.jsx — chrome (topbar, nav pill, chat bar with voice + text, theme toggle)

const { useState: useSt, useRef: useRf, useEffect: useEf } = React;

const API = '/api'; // Vite proxies to localhost:8000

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

// ── Voice-enabled ChatBar ──
const ChatBar = ({ placeholder = 'Ask Summit anything...', projectId, onResponse }) => {
  const [text, setText] = useSt('');
  const [recording, setRecording] = useSt(false);
  const [thinking, setThinking] = useSt(false);
  const [answer, setAnswer] = useSt('');
  const [transcript, setTranscript] = useSt('');
  const mediaRef = useRf(null);
  const chunksRef = useRf([]);
  const inputRef = useRf(null);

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

  // ── Send text question ──
  const sendText = async (question) => {
    if (!question.trim() || thinking) return;
    const pid = projIdRef.current;
    if (!pid) { setAnswer('No project found. Seed the database first.'); return; }

    setThinking(true);
    setTranscript(question);
    setAnswer('');
    setText('');

    try {
      const form = new FormData();
      form.append('project_id', pid);
      form.append('question', question);

      const res = await fetch(API + '/voice/text', { method: 'POST', body: form });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let full = '';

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
            try {
              const parsed = JSON.parse(raw);
              if (parsed.type === 'answer') {
                full += parsed.text;
                setAnswer(full);
              }
            } catch {}
          }
        }
      }
      if (onResponse) onResponse({ question, answer: full });
    } catch (err) {
      setAnswer('Error: ' + err.message);
    }
    setThinking(false);
  };

  // ── Start mic recording ──
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        sendAudio(blob);
      };
      mr.start();
      mediaRef.current = mr;
      setRecording(true);
      setAnswer('');
      setTranscript('Listening...');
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

  // ── Send recorded audio to /voice ──
  const sendAudio = async (blob) => {
    const pid = projIdRef.current;
    if (!pid) { setAnswer('No project found.'); return; }

    setThinking(true);
    try {
      const form = new FormData();
      form.append('project_id', pid);
      form.append('audio', blob, 'recording.webm');

      const res = await fetch(API + '/voice', { method: 'POST', body: form });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let full = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const raw = line.slice(6).trim();
            try {
              const parsed = JSON.parse(raw);
              if (parsed.type === 'transcription') {
                setTranscript(parsed.text);
              } else if (parsed.type === 'answer') {
                full += parsed.text;
                setAnswer(full);
              }
            } catch {}
          }
        }
      }
      if (onResponse) onResponse({ question: transcript, answer: full });
    } catch (err) {
      setAnswer('Error: ' + err.message);
    }
    setThinking(false);
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendText(text);
    }
  };

  return (
    <>
      {/* Answer overlay */}
      {(answer || transcript) && (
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

Object.assign(window, { Topbar, Brand, BackButton, Crumb, NavPill, ChatBar, ThemeToggle });
