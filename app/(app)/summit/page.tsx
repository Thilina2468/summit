export const dynamic = "force-dynamic";

export default function SummitPage() {
  return (
    <>
      <div className="summit-sub">Your workspace at a glance</div>
      <div className="summit-stage">
        <div className="summit-circle">
          <div style={{ textAlign: "center" }}>
            <div className="num">4</div>
            <div className="lbl">meetings</div>
          </div>
        </div>
        <div className="summit-stats">
          <div className="stat">
            <div className="n">3</div>
            <div className="l">Projects</div>
          </div>
          <div className="stat">
            <div className="n">4</div>
            <div className="l">Decisions</div>
          </div>
          <div className="stat">
            <div className="n">4</div>
            <div className="l">Action Items</div>
          </div>
        </div>
      </div>
    </>
  );
}
