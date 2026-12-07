import { COSMIC_LEVELS } from '../physics/constants.js';

const TARGET_QUICK_JUMPS = [
  { id: 'sun', label: 'Sun (3D Flames)', logScale: -7.5 },
  { id: 'mercury', label: 'Mercury', logScale: -7.9 },
  { id: 'venus', label: 'Venus', logScale: -7.7 },
  { id: 'earth', label: 'Earth + Moon', logScale: -7.45 },
  { id: 'mars', label: 'Mars', logScale: -7.6 },
  { id: 'ceres', label: 'Main Belt / Ceres', logScale: -4.2 },
  { id: 'jupiter', label: 'Jupiter + Galilean', logScale: -6.9 },
  { id: 'saturn', label: 'Saturn Rings', logScale: -6.75 },
  { id: 'uranus', label: 'Uranus (97.8°)', logScale: -7.05 },
  { id: 'neptune', label: 'Neptune + Triton', logScale: -7.05 },
  { id: 'pluto', label: 'Pluto–Charon', logScale: -7.55 },
  { id: 'milky-way', label: 'Sgr A* / Milky Way', logScale: 4.82 },
  { id: 'andromeda-m31', label: 'Andromeda (M31)', logScale: 6.45 },
];

export function ScaleNavigator({ telemetry, settings, onSelectLevel, onFocusBody, onUpdateSettings }) {
  const activeLvlNum = telemetry?.level?.level ?? 6;

  return (
    <aside className="hud-panel side-column">
      <div className="section-heading">
        <span>7 Cosmic Frames (26 OOM)</span>
        <span className="mono" style={{ color: 'var(--accent-cyan)' }}>
          10⁻⁵→10¹¹ ly
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {COSMIC_LEVELS.map((lvl) => {
          const isActive = lvl.level === activeLvlNum;
          return (
            <button
              key={lvl.level}
              type="button"
              className={`level-row ${isActive ? 'active' : ''}`}
              onClick={() => onSelectLevel(lvl)}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>
                  <span className="mono" style={{ color: lvl.accent, marginRight: 6 }}>
                    L{lvl.level}
                  </span>
                  {lvl.shortName}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{lvl.anchor}</div>
              </div>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                {lvl.spanLabel.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="section-heading" style={{ marginTop: 6 }}>
        <span>Focus Celestial Anchor</span>
      </div>
      <div className="chip-grid">
        {TARGET_QUICK_JUMPS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip-btn ${settings.targetBodyId === item.id && !settings.nightSkyMode ? 'active' : ''}`}
            onClick={() => onFocusBody(item.id, item.logScale)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 8 }}>
        <button
          type="button"
          className={`level-row ${settings.nightSkyMode ? 'active' : ''}`}
          onClick={() => onUpdateSettings({ nightSkyMode: !settings.nightSkyMode, tourMode: false })}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>Night Sky View from Earth</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              Internal 60.2° Galactic Plane View
            </div>
          </div>
          <span className="mono" style={{ fontSize: 11, color: 'var(--accent-cyan)' }}>
            {settings.nightSkyMode ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>
    </aside>
  );
}
