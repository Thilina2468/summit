// app.jsx — root router + scaled stage

const { useState, useEffect, useLayoutEffect, useRef } = React;

function App() {
  // route: 'home' | 'dashboard' | 'summit' | 'meetings' | 'meeting'
  const [route, setRoute] = useState('home');

  // Nav pill switches stay within the workspace; back goes home.
  const setTab = (tab) => {
    if (tab === 'Dashboard') setRoute('dashboard');
    else if (tab === 'Summit') setRoute('summit');
    else setRoute('meetings');
  };

  // Scale to fit viewport while keeping 1440x1024 canvas
  const stageRef = useRef(null);
  const canvasRef = useRef(null);

  useLayoutEffect(() => {
    const fit = () => {
      const W = window.innerWidth, H = window.innerHeight;
      const s = Math.min(W / 1440, H / 1024);
      if (canvasRef.current) {
        canvasRef.current.style.transform = `scale(${s}) translate(-50%, -50%)`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Keyboard shortcuts: Esc to go home
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'Escape' && route !== 'home') setRoute('home');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [route]);

  return (
    <div className="stage" ref={stageRef}>
      <div className="canvas" ref={canvasRef}>
        {route === 'home'      && <HomeScreen      go={setRoute} />}
        {route === 'dashboard' && <DashboardScreen go={setRoute} setTab={setTab} />}
        {route === 'summit'    && <SummitScreen    go={setRoute} setTab={setTab} />}
        {route === 'meetings'  && <MeetingsScreen  go={setRoute} setTab={setTab} />}
        {route === 'meeting'   && <MeetingDetail   go={setRoute} />}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
