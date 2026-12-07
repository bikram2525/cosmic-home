import { COSMIC_LEVELS, formatDistanceLy, LOG_SCALE_MAX, LOG_SCALE_MIN } from '../physics/constants.js';

const SPEED_OPTIONS = [0.2, 0.5, 1, 2, 5];

export function UnifiedTimelineDock({
  telemetry,
  logScale,
  onLogScaleChange,
  onStepZoom,
  isPlaying,
  onTogglePlay,
  speed,
  onSpeedChange,
  onSelectLevel,
  onPrevLevel,
  onNextLevel,
  nightSkyMode,
  onToggleNightSky,
  inspectorOpen,
  onToggleInspector,
  hudHidden,
  onToggleHud,
  isFullscreen,
  onToggleFullscreen,
}) {
  if (hudHidden) {
    return null;
  }

  const activeLvl = telemetry?.level?.level ?? 6;
  const spanLabel = telemetry ? formatDistanceLy(telemetry.spanLy) : '—';

  return (
    <footer className="unified-dock" aria-label="Cosmic Hierarchy Timeline and View Controls">
      <div className="dock-row-controls">
        <div className="transport-group">
          <button
            type="button"
            className="dock-btn icon-btn"
            onClick={onPrevLevel}
            title="Step Inward (Smaller Scale)"
          >
            ◀
          </button>
          <button
            type="button"
            className={`dock-btn play-btn ${isPlaying ? 'playing' : ''}`}
            onClick={onTogglePlay}
            title="Play / Pause Orbital Physics (Space)"
          >
            {isPlaying ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button
            type="button"
            className="dock-btn icon-btn"
            onClick={onNextLevel}
            title="Step Outward (Larger Scale)"
          >
            ▶
          </button>
        </div>

        <div className="scrubber-group" title="Synchronized 26-Order-of-Magnitude Scale (Scroll Wheel / Slider / - +)">
          <span className="scrubber-readout mono-num">{spanLabel}</span>
          <button
            type="button"
            className="dock-btn icon-btn"
            onClick={() => onStepZoom(-0.45)}
            title="Zoom In (-)"
          >
            +
          </button>
          <input
            type="range"
            className="timeline-slider"
            min={LOG_SCALE_MIN}
            max={LOG_SCALE_MAX}
            step={0.02}
            value={logScale}
            onChange={(e) => onLogScaleChange(parseFloat(e.target.value))}
            aria-label="Cosmic Logarithmic Scale"
          />
          <button
            type="button"
            className="dock-btn icon-btn"
            onClick={() => onStepZoom(0.45)}
            title="Zoom Out (+)"
          >
            −
          </button>
        </div>

        <div className="tuning-group">
          <div className="control-cluster" title="Orbital Rotation Speed">
            <span className="cluster-label">Speed</span>
            <div className="pill-switch">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`mini-pill ${speed === opt ? 'active' : ''}`}
                  onClick={() => onSpeedChange(opt)}
                >
                  {opt}x
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`dock-btn ${nightSkyMode ? 'active-dock-btn' : ''}`}
            onClick={onToggleNightSky}
            title="Switch to Earth Night-Sky Perspective (60.2° Milky Way)"
          >
            Night Sky
          </button>

          <button
            type="button"
            className={`dock-btn ${inspectorOpen ? 'active-dock-btn' : ''}`}
            onClick={onToggleInspector}
            title="Toggle Inspector, Settings & 5 Presets"
          >
            Lab / Settings
          </button>

          <button
            type="button"
            className={`dock-btn ${isFullscreen ? 'active-dock-btn' : ''}`}
            onClick={onToggleFullscreen}
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? 'Exit Full' : 'Full (F)'}
          </button>

          <button
            type="button"
            className="dock-btn"
            onClick={onToggleHud}
            title="Hide HUD for Clean Showcase (H)"
          >
            Showcase (H)
          </button>
        </div>
      </div>

      {/* Row 2: Clean 7 Cosmic Hierarchy Level Tabs */}
      <div className="dock-row-levels" role="tablist" aria-label="7 Nested Cosmic Scales">
        {[...COSMIC_LEVELS].reverse().map((lvl) => {
          const isActive = lvl.level === activeLvl;
          return (
            <button
              key={lvl.level}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`epoch-chip ${isActive ? 'active' : ''}`}
              onClick={() => onSelectLevel(lvl)}
              title={`${lvl.name} (${lvl.spanLabel})`}
            >
              <span className="chip-code">L{lvl.level} · {lvl.spanLabel.split(' ')[0]}</span>
              <span className="chip-name">{lvl.shortName}</span>
            </button>
          );
        })}
      </div>
    </footer>
  );
}
