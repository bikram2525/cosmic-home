import { formatDistanceLy } from '../physics/constants.js';

export function TelemetryHUD({ telemetry, onTogglePanel, panelsOpen }) {
  const lvl = telemetry?.level;
  const spanLabel = telemetry ? formatDistanceLy(telemetry.spanLy) : '—';

  return (
    <header className="hud-panel top-telemetry-bar">
      <div className="brand-cluster">
        <span className="display-title" style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.04em' }}>
          COSMIC HOME
        </span>
        {lvl && (
          <span className="level-pill mono" style={{ color: lvl.accent }}>
            L{lvl.level} · {lvl.shortName}
          </span>
        )}
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {lvl ? lvl.anchor : 'Initializing...'}
        </span>
      </div>

      <div className="telemetry-metrics">
        <div className="metric-item">
          <span className="metric-label">Scale Span (26 OOM)</span>
          <span className="metric-value mono">{spanLabel}</span>
        </div>
        <div className="metric-item">
          <span className="metric-label">Integrator Step</span>
          <span className="metric-value mono">{lvl ? lvl.stepLabel : '—'}</span>
        </div>
        <div className="metric-item">
          <span className="metric-label">Kinematic Law</span>
          <span className="metric-value" style={{ maxWidth: 260, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {lvl ? lvl.law : 'Symplectic Verlet'}
          </span>
        </div>
        <div className="metric-item">
          <span className="metric-label">Performance</span>
          <span className="metric-value mono" style={{ color: (telemetry?.fps || 60) >= 45 ? 'var(--accent-green)' : 'var(--accent-gold)' }}>
            {telemetry?.fps ?? 60} FPS · {telemetry?.frameMs ?? 16.6} ms
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="collapse-pill"
            onClick={() => onTogglePanel('left')}
            title="Toggle Scale & Target Navigator"
          >
            {panelsOpen.left ? 'Hide Map' : 'Show Map'}
          </button>
          <button
            type="button"
            className="collapse-pill"
            onClick={() => onTogglePanel('right')}
            title="Toggle Physics Inspector & Experiments"
          >
            {panelsOpen.right ? 'Hide Lab' : 'Show Lab'}
          </button>
        </div>
      </div>
    </header>
  );
}
