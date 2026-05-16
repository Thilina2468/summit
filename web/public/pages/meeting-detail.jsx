const { useState } = React;
/* ===== Screens 5 / 6 — Meeting Detail (NotebookLM-style) ===== */
const AddSourceModal = ({ open, onClose, onUpload }) => {
  const fileInputRef = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="add-source-modal" onClick={e => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>
        <div className="body">
          <h2>
            Add sources to <span className="accent">your project</span>
          </h2>

          <div className="web-search-box">
            <div className="top">Search the web for new sources</div>
            <div className="row">
              <button className="web-pill">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
                Web <Icons.Chevron size={11}/>
              </button>
              <button className="web-pill">
                <Icons.Sparkle size={12}/> Fast Research <Icons.Chevron size={11}/>
              </button>
              <span className="spacer"/>
              <button className="go"><Icons.Search size={14}/></button>
            </div>
          </div>

          <div className="drop-zone">
            <div className="heading">
              <div className="t">or drop your files</div>
              <div className="s">pdf, images, docs, audio, <u>and more</u></div>
            </div>
            <div className="options">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.pdf,.docx,.pptx,.xlsx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && onUpload) {
                    onUpload(file);
                    onClose();
                  }
                  e.target.value = '';
                }}
              />
              <button className="drop-opt" onClick={() => fileInputRef.current?.click()}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/></svg>
                Upload files
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                Websites
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M12 2 4 16h6L18 2zM10 16l-4 6h12l-2-3M14 16l4 6"/></svg>
                Drive
              </button>
              <button className="drop-opt">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>
                Copied text
              </button>
            </div>
          </div>
        </div>
        <div className="modal-progress">
          <div className="bar"><div className="fill"/></div>
          <span className="count">1 / 300</span>
        </div>
      </div>
    </div>
  );
};

const MeetingDetail = ({ go, ctx }) => {
  const [addOpen, setAddOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(null);
  const [recPanelOpen, setRecPanelOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recPanelRef = React.useRef(null);
  const [recState, setRecState] = useState('recording');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatThinking, setChatThinking] = useState(false);

  // Dynamic sources from API
  const [uploadedSources, setUploadedSources] = useState([]);
  const [meetingId, setMeetingId] = useState(null);

  // Fetch real project + meeting + sources from API
  const realProjectId = ctx.project?.id || null;
  const [meetingTitle, setMeetingTitle] = useState('');
  React.useEffect(() => {
    // Reset when switching projects
    setMeetingId(null);
    setUploadedSources([]);
    setMeetingTitle('');

    if (!realProjectId) return;

    // Fetch meetings for this project directly (ID is already the real API ID)
    fetch(API + '/meetings?project_id=' + realProjectId).then(r => r.json()).then(meetings => {
      const mtgList = Array.isArray(meetings) ? meetings : [];
      if (mtgList.length === 0) return;
      const mtg = mtgList[0];
      setMeetingId(mtg.id);
      setMeetingTitle(mtg.title || 'Meeting');

      fetch(API + '/meetings/' + mtg.id + '/sources').then(r => r.json()).then(d => {
        setUploadedSources(d.sources || []);
      }).catch(() => {});
    }).catch(() => {});
  }, [realProjectId]);

  const [selected, setSelected] = useState({});
  React.useEffect(() => {
    setSelected(Object.fromEntries(uploadedSources.map(s => [s.id, true])));
  }, [uploadedSources]);
  const selCount = Object.values(selected).filter(Boolean).length;
  const toggleSel = (id) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const allOn = uploadedSources.length > 0 && selCount === uploadedSources.length;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const performDelete = async () => {
    const ids = Object.entries(selected).filter(([, v]) => v).map(([k]) => k);
    if (ids.length === 0) { setConfirmDelete(false); return; }
    setDeleting(true);
    await Promise.all(ids.map(id => fetch(API + '/sources/' + id, { method: 'DELETE' }).catch(() => {})));
    setUploadedSources(prev => prev.filter(s => !ids.includes(s.id)));
    setSelected(prev => {
      const next = { ...prev };
      ids.forEach(id => delete next[id]);
      return next;
    });
    setDeleting(false);
    setConfirmDelete(false);
  };
  const setAll = (v) => setSelected(Object.fromEntries(uploadedSources.map(s => [s.id, v])));

  // ── Sources search + filter ──
  const [searchQuery, setSearchQuery] = useState('');
  const [fileFilter, setFileFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState(null);
  const [openFilter, setOpenFilter] = useState(null);

  const fileTypes = React.useMemo(
    () => [...new Set(uploadedSources.map(s => s.file_type))].sort(),
    [uploadedSources]
  );

  const filteredSources = React.useMemo(() => uploadedSources.filter(s => {
    if (searchQuery && !s.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (fileFilter === 'selected' && !selected[s.id]) return false;
    if (typeFilter && s.file_type !== typeFilter) return false;
    return true;
  }), [uploadedSources, searchQuery, fileFilter, typeFilter, selected]);

  React.useEffect(() => {
    if (!openFilter) return;
    const close = () => setOpenFilter(null);
    const id = setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
    return () => { clearTimeout(id); document.removeEventListener('click', close); };
  }, [openFilter]);

  const sourceColors = {
    transcript: 'priya',
    pdf:        'sara',
    doc:        'priya',
    data:       'dex',
    md:         'adel',
    link:       'dex',
  };

  const STUDIO_TILES = [
    { ico: <Icons.Doc size={18}/>,    label: 'Meeting Summary',  sub: 'Recap & outcomes', type: 'meeting_summary' },
    { ico: <Icons.Table size={18}/>,  label: 'Action Items',     sub: 'Tasks · owners · due', type: 'action_items' },
  ];

  const [generatedDocs, setGeneratedDocs] = useState([]);
  const [generating, setGenerating] = useState(null);
  const chatScrollRef = React.useRef(null);
  React.useEffect(() => {
    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [chatMessages, chatThinking]);

  // Generate PDF document
  const generateDoc = async (docType, label) => {
    if (!meetingId || generating) return;
    setGenerating(docType);
    try {
      const res = await fetch(API + '/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meeting_id: meetingId, doc_type: docType, source_ids: Object.entries(selected).filter(([, v]) => v).map(([k]) => k) }),
      });
      if (!res.ok) throw new Error('Generate failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${label.replace(/\s+/g, '_').toLowerCase()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setGeneratedDocs(prev => [...prev, { label, type: docType, time: new Date().toLocaleTimeString() }]);
    } catch (err) {
      console.error('Generate error:', err);
    }
    setGenerating(null);
  };

  // Upload source file
  const handleFileUpload = async (file) => {
    if (!meetingId || !realProjectId) return;
    const form = new FormData();
    form.append('project_id', realProjectId);
    form.append('file', file);
    try {
      const res = await fetch(API + '/meetings/' + meetingId + '/sources', { method: 'POST', body: form });
      const data = await res.json();
      if (data.id) {
        setUploadedSources(prev => [...prev, data]);
      }
    } catch (err) {
      console.error('Upload error:', err);
    }
  };

  // Send chat message (analyze selected sources)
  const sendChatMessage = async (text) => {
    if (!text.trim() || chatThinking) return;
    const selectedIds = Object.entries(selected).filter(([, v]) => v).map(([k]) => k);
    setChatMessages(prev => [...prev, { role: 'user', text }]);
    setChatInput('');
    setChatThinking(true);

    try {
      const res = await fetch(API + '/sources/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_ids: selectedIds,
          question: text,
          project_id: realProjectId,
          meeting_id: meetingId,
        }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '', full = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(line.slice(6).trim());
              if (parsed.type === 'answer') {
                full += parsed.text;
                setChatMessages(prev => {
                  const last = prev[prev.length - 1];
                  if (last?.role === 'assistant' && last.streaming) {
                    return [...prev.slice(0, -1), { ...last, text: full }];
                  }
                  return [...prev, { role: 'assistant', text: full, streaming: true }];
                });
              }
            } catch {}
          }
        }
      }
      setChatMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'assistant') return [...prev.slice(0, -1), { ...last, streaming: false }];
        return prev;
      });
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'assistant', text: 'Error: ' + err.message }]);
    }
    setChatThinking(false);
  };

  return (
    <div className="screen" data-screen-label="05 Meeting Detail">
      <Topbar
        left={
          <>
            <BackButton onClick={() => go('meetings')}/>
            <Brand />
            <Crumb onClick={() => go('home')}>{ctx.project ? ctx.project.title : 'Workspace'}</Crumb>
            <Crumb>{meetingTitle || 'Meeting'}</Crumb>
          </>
        }
        right={
          <>
            <ThemeToggle theme={ctx.theme} onChange={ctx.setTheme} />
            <div style={{ width: 1, height: 18, background: 'hsl(var(--border))', margin: '0 4px' }} />
            <button className="btn btn-ghost" style={{ padding: 0, borderRadius: '50%' }} onClick={ctx.openAvatar}>
              <div className="avatar avatar-grad">JS</div>
            </button>
          </>
        }
      />

      <div className="nb-page">
        {/* ============ Sources panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Sources</h3>
          </div>

          <div style={{ padding: '0 12px 12px' }}>
            <button className="nb-add" onClick={() => setAddOpen(true)}><Icons.Plus size={13}/> Add source</button>
          </div>

          <div style={{ padding: '0 12px 8px' }}>
            <div className="nb-search">
              <div className="nb-search-input">
                <Icons.Search size={13}/>
                <input placeholder="Search sources..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              </div>
              <div className="nb-search-row">
                <div style={{ position: 'relative' }}>
                  <button className="nb-mode" onClick={e => { e.stopPropagation(); setOpenFilter(openFilter === 'file' ? null : 'file'); }}>
                    <Icons.Doc size={11}/> {fileFilter === 'selected' ? 'Selected only' : 'All files'}
                    <Icons.Chevron size={11}/>
                  </button>
                  {openFilter === 'file' && (
                    <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 20, minWidth: 140, padding: 4, background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, boxShadow: '0 4px 16px -2px rgba(0,0,0,0.2)' }}>
                      {[['all', 'All files'], ['selected', 'Selected only']].map(([val, label]) => (
                        <button key={val} onClick={() => { setFileFilter(val); setOpenFilter(null); }} style={{ width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 4, background: fileFilter === val ? 'hsl(var(--accent))' : 'transparent', color: 'hsl(var(--foreground))', font: '450 12px Inter', cursor: 'pointer', border: 'none' }}>{label}</button>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ position: 'relative' }}>
                  <button className="nb-mode" onClick={e => { e.stopPropagation(); setOpenFilter(openFilter === 'type' ? null : 'type'); }}>
                    <Icons.Filter size={11}/> {typeFilter ? typeFilter.toUpperCase() : 'Type'}
                    <Icons.Chevron size={11}/>
                  </button>
                  {openFilter === 'type' && (
                    <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 20, minWidth: 120, padding: 4, background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, boxShadow: '0 4px 16px -2px rgba(0,0,0,0.2)' }}>
                      <button onClick={() => { setTypeFilter(null); setOpenFilter(null); }} style={{ width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 4, background: typeFilter === null ? 'hsl(var(--accent))' : 'transparent', color: 'hsl(var(--foreground))', font: '450 12px Inter', cursor: 'pointer', border: 'none' }}>All types</button>
                      {fileTypes.map(t => (
                        <button key={t} onClick={() => { setTypeFilter(t); setOpenFilter(null); }} style={{ width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 4, background: typeFilter === t ? 'hsl(var(--accent))' : 'transparent', color: 'hsl(var(--foreground))', font: '450 12px Inter', cursor: 'pointer', border: 'none' }}>{t.toUpperCase()}</button>
                      ))}
                      {fileTypes.length === 0 && <div style={{ padding: '6px 8px', color: 'hsl(var(--muted-foreground))', font: '450 12px Inter' }}>No sources yet</div>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="nb-body" style={{ paddingTop: 0 }}>
            <div className="nb-select-all">
              <span>Select all</span>
              <span
                className={`checkbox ${allOn ? 'checked' : ''}`}
                onClick={() => setAll(!allOn)}
              />
            </div>

            {uploadedSources.length === 0 && (
              <div style={{ padding: '16px 12px', color: 'hsl(var(--muted-foreground))', font: '450 12px/1.5 Inter', textAlign: 'center' }}>
                No sources yet. Upload files to get started.
              </div>
            )}
            {uploadedSources.length > 0 && filteredSources.length === 0 && (
              <div style={{ padding: '16px 12px', color: 'hsl(var(--muted-foreground))', font: '450 12px/1.5 Inter', textAlign: 'center' }}>
                No sources match your filters.
              </div>
            )}
            {filteredSources.map((s) => (
              <div key={s.id} className="nb-source" onClick={() => toggleSel(s.id)}>
                <span className={`src-ico ${sourceColors[s.file_type] || 'priya'}`}>
                  <Icons.Pdf size={14}/>
                </span>
                <div className="src-meta">
                  <div className="src-name">{s.name}</div>
                  <div className="src-sub">{s.file_type.toUpperCase()} · {s.size_bytes > 1024 ? Math.round(s.size_bytes / 1024) + ' KB' : s.size_bytes + ' B'}</div>
                </div>
                <span className={`checkbox ${selected[s.id] ? 'checked' : ''}`} />
              </div>
            ))}
          </div>
          {selCount > 0 && (
            <div style={{ padding: '10px 12px', borderTop: '1px solid hsl(var(--border))' }}>
              <button onClick={() => setConfirmDelete(true)} style={{
                width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                height: 34, borderRadius: 8, border: 'none', cursor: 'pointer',
                background: 'hsl(var(--destructive) / 0.12)', color: 'hsl(var(--destructive))',
                font: '550 12.5px Inter', transition: 'background 0.15s',
              }}
                onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--destructive) / 0.2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'hsl(var(--destructive) / 0.12)'}
              >
                <Icons.Trash size={13}/> Delete {selCount} source{selCount === 1 ? '' : 's'}
              </button>
            </div>
          )}
        </div>

        {/* ============ Chat (center) panel ============ */}
        <div className="nb-panel nb-chat">
          <div className="nb-hd">
            <h3>Chat</h3>
          </div>

          <div className="nb-chat-scroll" ref={chatScrollRef}>
            <h1 className="nb-doc-title">{meetingTitle || 'Meeting'}</h1>
            <div className="nb-doc-meta">{selCount} source{selCount !== 1 ? 's' : ''} selected · {uploadedSources.length} total</div>

            {chatMessages.length === 0 && (
              <div className="nb-overview">
                Ask questions about the selected sources. Summit will analyze the content and respond with relevant insights.
              </div>
            )}

            {chatMessages.map((m, i) => (
              <div key={i} style={{
                padding: '10px 14px', margin: '8px 0', borderRadius: 12,
                background: m.role === 'user' ? 'hsl(var(--indigo) / 0.12)' : 'hsl(var(--muted) / 0.3)',
                font: '450 13px/1.6 Inter', color: 'hsl(var(--foreground))',
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '90%', whiteSpace: 'pre-wrap',
              }}>
                {m.role === 'assistant' && <div style={{ font: '600 10px/1 Inter', color: 'hsl(var(--indigo))', marginBottom: 4 }}>Summit</div>}
                {m.text}
              </div>
            ))}
            {chatThinking && (
              <div style={{ padding: '10px 14px', font: '450 12px Inter', color: 'hsl(var(--muted-foreground))' }}>
                <span className="thinking-dots"><span/><span/><span/></span>
              </div>
            )}
          </div>

          <div className="nb-chat-foot">
            <RecordingPanel
              ref={recPanelRef}
              open={recPanelOpen}
              onClose={() => setRecPanelOpen(false)}
              onRecordingChange={setIsRecording}
              meetingId={meetingId}
              projectId={realProjectId}
              onSessionEnd={(data) => {
                // Transcript saved as source — refresh sources list
                if (meetingId) {
                  fetch(API + '/meetings/' + meetingId + '/sources').then(r => r.json()).then(d => {
                    setUploadedSources(d.sources || []);
                  }).catch(() => {});
                }
              }}
            />
            <div className="md-chat-bar">
              <div className="md-input-wrap">
                <input
                  className="md-input-bare"
                  placeholder="Ask anything"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && chatInput.trim()) {
                      sendChatMessage(chatInput);
                    }
                  }}
                  disabled={chatThinking}
                  style={{ paddingLeft: 12 }}
                />
                <div className="md-input-actions">
                  <div className="md-rec-pill" aria-label="Recording controls">
                    {chatInput.trim() ? (
                      <button
                        className="toggle send-toggle"
                        onClick={() => sendChatMessage(chatInput)}
                        aria-label="Send"
                      >
                        <Icons.Send size={13} />
                      </button>
                    ) : (
                      <button
                        className={`toggle ${isRecording ? 'recording' : ''}`}
                        onClick={() => {
                          if (isRecording) {
                            recPanelRef.current?.endSession();
                          } else {
                            setRecPanelOpen(true);
                            recPanelRef.current?.startRec();
                          }
                        }}
                        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
                      >
                        {isRecording ? (
                          <span style={{ width: 10, height: 10, background: '#fff', borderRadius: 2, display: 'inline-block' }} />
                        ) : (
                          <div className="wave">
                            <span className="b" /><span className="b" /><span className="b" />
                          </div>
                        )}
                      </button>
                    )}
                    <button className="chev" aria-label={recPanelOpen ? 'Collapse' : 'Expand'} onClick={() => setRecPanelOpen(o => !o)}>
                      <Icons.Chevron size={11} dir={recPanelOpen ? 'down' : 'up'}/>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============ Studio panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Studio</h3>
            <button className="btn btn-ghost btn-icon"><Icons.Grid size={14}/></button>
          </div>

          <div className="nb-body">
            <div className="nb-studio-grid">
              {STUDIO_TILES.map((t, i) => (
                <button
                  key={i}
                  className="studio-tile"
                  onClick={() => generateDoc(t.type, t.label)}
                  disabled={generating || !meetingId}
                  style={generating === t.type ? { opacity: 0.6 } : {}}
                >
                  <div className="row">
                    {generating === t.type ? <span className="thinking-dots" style={{transform:'scale(0.7)'}}><span/><span/><span/></span> : t.ico}
                    <Icons.Chevron size={12} dir="right"/>
                  </div>
                  <div>
                    <div className="label">{generating === t.type ? 'Generating...' : t.label}</div>
                    <div className="tile-sub">{t.sub}</div>
                  </div>
                </button>
              ))}
            </div>

            {generatedDocs.length > 0 && (
              <>
                <div className="nb-section-h">Generated</div>
                {generatedDocs.map((doc, i) => (
                  <button key={i} className="studio-item" onClick={() => generateDoc(doc.type, doc.label)}>
                    <span className="ico"><Icons.Doc size={14}/></span>
                    <div className="body">
                      <div className="name">{doc.label}</div>
                      <div className="sub">Downloaded · {doc.time}</div>
                    </div>
                    <span className="more"><Icons.More size={14}/></span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      <AddSourceModal   open={addOpen}      onClose={() => setAddOpen(false)} onUpload={handleFileUpload} />
      <ShareModal       open={shareOpen}    onClose={() => setShareOpen(false)} />
      <DocViewerModal   open={!!docOpen}    name={docOpen} onClose={() => setDocOpen(null)} />

      {confirmDelete && (
        <div className="dialog-backdrop" onClick={() => !deleting && setConfirmDelete(false)}>
          <div className="dialog" onClick={e => e.stopPropagation()} style={{ width: 380, padding: 0 }}>
            <div style={{ padding: '20px 22px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                <span style={{
                  width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center',
                  background: 'hsl(var(--destructive) / 0.12)', color: 'hsl(var(--destructive))', flexShrink: 0,
                }}>
                  <Icons.Trash size={18}/>
                </span>
                <div>
                  <h2 style={{ font: '600 16px/1.25 Inter', margin: 0, color: 'hsl(var(--foreground))' }}>
                    Delete {selCount} source{selCount === 1 ? '' : 's'}?
                  </h2>
                  <div style={{ font: '450 12.5px/1.4 Inter', color: 'hsl(var(--muted-foreground))', marginTop: 3 }}>
                    This cannot be undone.
                  </div>
                </div>
              </div>
            </div>
            <div style={{
              display: 'flex', justifyContent: 'flex-end', gap: 8,
              padding: '12px 16px', borderTop: '1px solid hsl(var(--border))',
              background: 'hsl(var(--muted) / 0.3)', borderRadius: '0 0 14px 14px',
            }}>
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} style={{
                height: 32, padding: '0 14px', borderRadius: 7,
                background: 'transparent', border: '1px solid hsl(var(--border))',
                color: 'hsl(var(--foreground))', font: '500 12.5px Inter', cursor: 'pointer',
                opacity: deleting ? 0.5 : 1,
              }}>Cancel</button>
              <button onClick={performDelete} disabled={deleting} style={{
                height: 32, padding: '0 14px', borderRadius: 7,
                background: 'hsl(var(--destructive))', border: 'none',
                color: 'hsl(var(--destructive-foreground))', font: '550 12.5px Inter', cursor: 'pointer',
                opacity: deleting ? 0.7 : 1,
              }}>{deleting ? 'Deleting...' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

Object.assign(window, { MeetingDetail });
