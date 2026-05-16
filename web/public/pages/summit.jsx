const { useState } = React;
// Summit voice screen
/* ===== Screen 3 — Summit (voice agent) ===== */
const SummitScreen = ({ go, setTab, ctx }) => {
  const [state, setState] = useState('idle');
  const [messages, setMessages] = useState([]);
  const orbConfig = React.useRef({ active: false, volume: 0 });
  const analyserRef = React.useRef(null);  // AudioContext AnalyserNode from TTS playback
  const freqDataRef = React.useRef(null);  // Uint8Array for frequency data

  const micVolumeRef = React.useRef(0);  // live mic volume for orb during listening

  // Handle streamed responses from ChatBar (with TTS sync)
  const handleResponse = (ev) => {
    if (ev.type === 'listening_start') {
      setState('listening');
      return;
    }
    if (ev.type === 'mic_level') {
      micVolumeRef.current = ev.volume;
      return;
    }
    if (ev.type === 'user') {
      setMessages(prev => [...prev, { role: 'user', text: ev.text }]);
      setState('thinking');
    } else if (ev.type === 'thinking') {
      setState('thinking');
    } else if (ev.type === 'stream') {
      // Text-only response — show progressively, no cursor
      setState('speaking');
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'assistant' && last.textOnly) {
          return [...prev.slice(0, -1), { ...last, text: ev.text }];
        }
        return [...prev, { role: 'assistant', text: ev.text, textOnly: true }];
      });
    } else if (ev.type === 'answer_ready') {
      // Full text collected — waiting for TTS audio to reveal it (voice mode)
      setMessages(prev => [...prev, { role: 'assistant', text: '', streaming: true }]);
    } else if (ev.type === 'tts_start') {
      setState('speaking');
    } else if (ev.type === 'tts_word') {
      // TTS is playing — reveal text word by word synced to audio
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'assistant' && last.streaming) {
          return [...prev.slice(0, -1), { ...last, text: ev.text }];
        }
        return prev;
      });
    } else if (ev.type === 'tts_end') {
      // TTS finished — show full text
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'assistant') {
          return [...prev.slice(0, -1), { ...last, text: ev.text, streaming: false }];
        }
        return [...prev, { role: 'assistant', text: ev.text, streaming: false }];
      });
      setState('idle');
    } else if (ev.type === 'done') {
      // Fallback (no TTS) — show text immediately
      if (ev.answer) {
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant') {
            return [...prev.slice(0, -1), { ...last, text: ev.answer, streaming: false }];
          }
          return [...prev, { role: 'assistant', text: ev.answer, streaming: false }];
        });
      }
      setState('idle');
    } else if (ev.type === 'error') {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Error: ' + ev.text, streaming: false }]);
      setState('idle');
    }
  };

  // Orb volume — driven by REAL AudioContext frequency data during TTS playback
  React.useEffect(() => {
    let raf = 0;
    const tick = () => {
      const t = performance.now();
      const analyser = analyserRef.current;

      if (state === 'speaking' && analyser) {
        // Real frequency analysis from TTS audio
        if (!freqDataRef.current || freqDataRef.current.length !== analyser.frequencyBinCount) {
          freqDataRef.current = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqDataRef.current);

        // Compute RMS volume from frequency bins
        const data = freqDataRef.current;
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length) / 255;

        // Compute spectral centroid for frequency-based movement variation
        let weightedSum = 0, totalWeight = 0;
        for (let i = 0; i < data.length; i++) {
          weightedSum += i * data[i];
          totalWeight += data[i];
        }
        const centroid = totalWeight > 0 ? weightedSum / totalWeight / data.length : 0.5;

        // Map to orb: louder = bigger deformation, higher freq = faster variation
        orbConfig.current.active = true;
        orbConfig.current.volume = Math.min(0.9, rms * 1.8 + centroid * 0.15);
      } else if (state === 'speaking') {
        // Speaking without analyser — use mic_level from browser TTS word events
        orbConfig.current.active = true;
        const mic = micVolumeRef.current;
        if (mic > 0.05) {
          // Browser TTS is sending word pulses
          orbConfig.current.volume = Math.max(0.1, mic * 0.85 + (Math.random() - 0.5) * 0.08);
        } else {
          // Fallback simulated pulse
          orbConfig.current.volume = Math.max(0,
            0.45 + Math.sin(t / 200) * 0.25 + Math.sin(t / 70) * 0.1 + (Math.random() - 0.5) * 0.06);
        }
      } else if (state === 'listening') {
        // React to real mic input volume
        orbConfig.current.active = true;
        const mic = micVolumeRef.current;
        orbConfig.current.volume = Math.max(0.05, mic * 0.7 + Math.sin(t / 800) * 0.03);
      } else if (state === 'thinking') {
        orbConfig.current.active = true;
        // Gentle breathing pulse while waiting for answer
        orbConfig.current.volume = Math.max(0, 0.08 + Math.sin(t / 500) * 0.04);
      } else {
        orbConfig.current.active = false;
        orbConfig.current.volume = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [state]);

  const active = messages.length > 0;

  // Auto-scroll
  const scrollRef = React.useRef(null);
  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  return (
    <div className="screen" data-screen-label="03 Summit">
      <Topbar
        left={<><BackButton onClick={() => go('home')}/><Brand /><ProjectCrumb ctx={ctx} /></>}
        center={<NavPill active="Summit" onChange={setTab} />}
        right={<TopRight ctx={ctx} />}
      />

      <div className="summit-voice" data-active={active}>
        {active && (
          <div className="transcript" ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>{m.text}</div>
            ))}
            {state === 'thinking' && (
              <div className="msg assistant thinking-msg">
                <span className="thinking-dots"><span/><span/><span/></span>
              </div>
            )}
          </div>
        )}
        <div className="orb-shelf">
          <div className="wrap">
            <div className="orb3d-wrap" data-state={state}>
              <div className="orb3d-halo" />
              <Orb3D config={orbConfig} size={520} intensity={3} color={0xc7d2fe} />
            </div>
          </div>
        </div>
      </div>

      <ChatBar
        placeholder="Ask Summit anything…"
        projectId={ctx.project?.id}
        hideOverlay
        onResponse={handleResponse}
        analyserRef={analyserRef}
      />
    </div>
  );
};
Object.assign(window, { SummitScreen });
