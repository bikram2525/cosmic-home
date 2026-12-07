import { formatDistanceLy } from '../physics/constants.js';

export function TopTimeHeader({ telemetry }) {
  const lvl = telemetry?.level;
  const spanStr = telemetry ? formatDistanceLy(telemetry.spanLy) : '—';

  return (
    <header className="top-time-header" aria-label="Cosmic Hierarchy Telemetry Header">
      <div className="top-header-pill">
        <div className="metric-item">
          <span className="metric-label">LEVEL</span>
          <span className="metric-value mono-num" style={{ color: lvl?.accent || '#38bdf8' }}>
            {lvl ? `L${lvl.level} · ${lvl.shortName}` : 'L6 · Solar System'}
          </span>
        </div>
        <div className="metric-divider" />
        <div className="metric-item">
          <span className="metric-label">SCALE SPAN</span>
          <span className="metric-value mono-num">{spanStr}</span>
        </div>
        <div className="metric-divider" />
        <div className="metric-item">
          <span className="metric-label">INTEGRATOR</span>
          <span className="metric-value mono-num">{lvl ? lvl.stepLabel : 'Δt = 1 hr – 1 d'}</span>
        </div>
        <div className="metric-divider" />
        <div className="metric-item">
          <span className="metric-label">ANCHOR</span>
          <span className="metric-value">{lvl ? lvl.anchor : 'Solar Barycenter'}</span>
        </div>
        <div className="metric-divider" />
        <div className="metric-item">
          <span className="metric-label">PERF</span>
          <span
            className="metric-value mono-num"
            style={{ color: (telemetry?.fps ?? 60) >= 45 ? '#4ee8a8' : '#fbbf24' }}
          >
            {telemetry?.fps ?? 60} FPS · {telemetry?.frameMs ?? 16.6} ms
          </span>
        </div>
      </div>
    </header>
  );
}
