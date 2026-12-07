import { useCallback, useEffect, useRef, useState } from 'react';
import { PhysicsInspector } from './components/PhysicsInspector.jsx';
import { ScaleNavigator } from './components/ScaleNavigator.jsx';
import { TelemetryHUD } from './components/TelemetryHUD.jsx';
import { CosmicEngine } from './engine/CosmicEngine.js';
import { formatDistanceLy, LOG_SCALE_MAX, LOG_SCALE_MIN } from './physics/constants.js';

export default function App() {
  const mountRef = useRef(null);
  const engineRef = useRef(null);

  const [telemetry, setTelemetry] = useState(null);
  const [activePresetId, setActivePresetId] = useState(null);
  const [panelsOpen, setPanelsOpen] = useState({ left: true, right: true });
  const [settings, setSettings] = useState({
    targetBodyId: 'earth',
    nightSkyMode: false,
    paused: false,
    timeScale: 1.0,
    scaleMode: 'orrery',
    autoExposure: true,
    showSolarWind: true,
    showFermiBubbles: true,
    showNfwHalo: true,
    hollowCore: false,
    showZodiacalDust: true,
    showCmbDipole: false,
    darkEnergyFactor: 1.0,
    emitterStrength: 0.0,
    oortTideBoost: 1.0,
    tourMode: false,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const engine = new CosmicEngine(container, (snap) => {
      setTelemetry(snap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.updateSettings(patch);
      return next;
    });
  }, []);

  const handleSelectLevel = useCallback((lvl) => {
    setActivePresetId(null);
    engineRef.current?.updateSettings({ nightSkyMode: false, tourMode: false });
    engineRef.current?.setTargetLogScale(lvl.defaultLog);
    setSettings((prev) => ({ ...prev, nightSkyMode: false, tourMode: false }));
  }, []);

  const handleFocusBody = useCallback((id, logScale) => {
    setActivePresetId(null);
    engineRef.current?.focusBody(id, logScale);
    setSettings((prev) => ({ ...prev, targetBodyId: id, nightSkyMode: false, tourMode: false }));
  }, []);

  const handleRunPreset = useCallback((preset) => {
    setActivePresetId(preset.id);
    engineRef.current?.applyPreset(preset);
    setSettings((prev) => ({
      ...prev,
      ...preset.config,
      targetBodyId: preset.targetBody || 'earth',
      nightSkyMode: false,
    }));
  }, []);

  const handleTogglePanel = useCallback((side) => {
    setPanelsOpen((prev) => ({ ...prev, [side]: !prev[side] }));
  }, []);

  const currentLogScale = telemetry?.logScale ?? -4.45;

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />

      <div className="hud-shell">
        <TelemetryHUD
          telemetry={telemetry}
          panelsOpen={panelsOpen}
          onTogglePanel={handleTogglePanel}
        />

        <div className="middle-columns">
          {panelsOpen.left ? (
            <ScaleNavigator
              telemetry={telemetry}
              settings={settings}
              onSelectLevel={handleSelectLevel}
              onFocusBody={handleFocusBody}
              onUpdateSettings={handleUpdateSettings}
            />
          ) : (
            <div />
          )}

          {panelsOpen.right ? (
            <PhysicsInspector
              telemetry={telemetry}
              settings={settings}
              activePresetId={activePresetId}
              onUpdateSettings={handleUpdateSettings}
              onRunPreset={handleRunPreset}
            />
          ) : (
            <div />
          )}
        </div>

        {/* Bottom Synchronized 26-OOM Zoom + Symplectic Cadence Bar */}
        <footer className="hud-panel bottom-dock">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleUpdateSettings({ paused: !settings.paused })}
              title={settings.paused ? 'Resume Physics' : 'Pause Physics'}
            >
              {settings.paused ? '▶' : '❚❚'}
            </button>
            {[0.25, 1, 4, 12].map((spd) => (
              <button
                key={spd}
                type="button"
                className={`chip-btn mono ${settings.timeScale === spd ? 'active' : ''}`}
                onClick={() => handleUpdateSettings({ timeScale: spd, paused: false })}
              >
                {spd}×
              </button>
            ))}
          </div>

          <div className="zoom-strip">
            <span className="metric-label" style={{ minWidth: 86 }}>
              Zoom (26 OOM)
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => engineRef.current?.stepZoom(-0.45)}
              title="Zoom In (10^-5 ly)"
            >
              +
            </button>
            <input
              type="range"
              min={LOG_SCALE_MIN}
              max={LOG_SCALE_MAX}
              step="0.02"
              value={currentLogScale}
              onChange={(e) => {
                engineRef.current?.updateSettings({ tourMode: false });
                engineRef.current?.setTargetLogScale(parseFloat(e.target.value));
              }}
              style={{ flex: 1, accentColor: 'var(--accent-cyan)', cursor: 'pointer' }}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => engineRef.current?.stepZoom(0.45)}
              title="Zoom Out (10^11 ly)"
            >
              −
            </button>
            <span className="mono" style={{ fontSize: 11.5, minWidth: 118, textAlign: 'right', color: 'var(--accent-gold)' }}>
              {telemetry ? formatDistanceLy(telemetry.spanLy) : '—'}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
