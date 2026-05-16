const { useState } = React;
/* ===== Screen 4 — Project Meetings ===== */
const MeetingsScreen = ({ go, setTab, ctx }) => {
  const pid = ctx.project?.id;
  const projectMeetings = MEETINGS.filter(m => m.project_id === pid);

  return (
    <div className="screen" data-screen-label="04 Meetings">
      <Topbar
        left={<><BackButton onClick={() => go('home')}/><Brand /><ProjectCrumb ctx={ctx} /></>}
        center={<NavPill active="Meetings" onChange={setTab} />}
        right={<TopRight ctx={ctx} />}
      />

      <div className="page no-bar">
        <div className="page-inner">
          <div className="dash-head">
            <div>
              <h1>Meetings</h1>
              <p>{projectMeetings.length} session{projectMeetings.length !== 1 ? 's' : ''} in {ctx.project?.title || 'this project'}.</p>
            </div>
            <button className="btn btn-default btn-md" onClick={ctx.startRecording}>
              <Icons.Plus size={13}/> Start meeting
            </button>
          </div>

          <div className="meet-list">
            <div className="meet-row head">
              <span>ID</span>
              <span>Title</span>
              <span>Type</span>
              <span>Duration</span>
              <span>Date</span>
            </div>
            {projectMeetings.length === 0 && (
              <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--muted-foreground))', font: '450 13px Inter' }}>
                No meetings yet. Start one to begin capturing.
              </div>
            )}
            {projectMeetings.map(m => (
              <button key={m.id} className="meet-row" onClick={() => ctx.goToProject(pid, 'meeting')}>
                <span className="num-c">{m.n}</span>
                <span className="title-col">
                  {m.title}
                </span>
                <span className="type"><span className="ind"/>{m.type}</span>
                <span className="dur">{m.dur}</span>
                <span className="date">{m.date}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
Object.assign(window, { MeetingsScreen });
