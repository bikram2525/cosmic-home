import { useState } from 'react';
import { PRESET_EXPERIMENTS } from '../data/presets.js';
import { SOLAR_SYSTEM_CATALOG } from '../data/solarSystemCatalog.js';

export function CelestialInspector({
  isOpen,
  hudHidden,
  telemetry,
  settings,
  activePresetId,
  onSelectBody,
  onUpdateSettings,
  onRunPreset,
  onFocusGalaxy,
}) {
  const [tab, setTab] = useState('body');
  const [collapsed, setCollapsed] = useState(false);

  if (hudHidden || !isOpen) return null;

  const activeBody = telemetry?.body?.meta || SOLAR_SYSTEM_CATALOG[3];

  return (
    <aside className="celestial-inspector" aria-label="Celestial Inspector & Settings">
      {/* Body Quick-Focus Pills (matching Big Bang inspector selector) */}
      <div className="inspector-selector">
        {SOLAR_SYSTEM_CATALOG.map((body) => (
          <button
            key={body.id}
            type="button"
            className={`body-pill ${settings.targetBodyId === body.id ? 'active' : ''}`}
            onClick={() => onSelectBody(body)}
          >
            <span className="body-dot" style={{ backgroundColor: body.color }} />
            {body.name === 'The Sun' ? 'Sun' : body.name}
          </button>
        ))}
        <button
          type="button"
          className={`body-pill ${settings.targetBodyId === 'milky-way' ? 'active' : ''}`}
          onClick={() => onFocusGalaxy('milky-way', 4.82)}
        >
          <span className="body-dot" style={{ backgroundColor: '#ffcf7d' }} />
          Milky Way
        </button>
        <button
          type="button"
          className={`body-pill ${settings.targetBodyId === 'andromeda-m31' ? 'active' : ''}`}
          onClick={() => onFocusGalaxy('andromeda-m31', 6.45)}
        >
          <span className="body-dot" style={{ backgroundColor: '#cfe0ff' }} />
          Andromeda
        </button>
      </div>

      <div className="inspector-card">
        <div className="inspector-header">
          <div>
            <span className="inspector-category">{activeBody.classification || activeBody.category}</span>
            <h2 className="inspector-title">{activeBody.name}</h2>
          </div>
          <button
            type="button"
            className="reset-focus-btn"
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? 'Expand' : 'Minimize'}
          </button>
        </div>

        {!collapsed && (
          <>
            <div className="tab-strip" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={`tab-pill ${tab === 'body' ? 'active' : ''}`}
                onClick={() => setTab('body')}
              >
                Body Vector
              </button>
              <button
                type="button"
                className={`tab-pill ${tab === 'settings' ? 'active' : ''}`}
                onClick={() => setTab('settings')}
              >
                Settings & Λ
              </button>
              <button
                type="button"
                className={`tab-pill ${tab === 'presets' ? 'active' : ''}`}
                onClick={() => setTab('presets')}
              >
                5 Presets
              </button>
            </div>

            {tab === 'body' && (
              <>
                <p className="inspector-desc">{activeBody.desc}</p>
                <div className="inspector-grid">
                  <div className="stat-box">
                    <span className="stat-label">Semi-Major Axis & e</span>
                    <span className="stat-val mono-num">
                      {activeBody.semiMajorAxisAU > 0
                        ? `${activeBody.semiMajorAxisAU} AU · e=${activeBody.eccentricity}`
                        : activeBody.distanceAU}
                    </span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Inclination & Tilt</span>
                    <span className="stat-val mono-num">
                      i={activeBody.inclinationDeg}° · {activeBody.obliquityDeg}°
                    </span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Orbital Period</span>
                    <span className="stat-val mono-num">{activeBody.orbitalPeriod}</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Rotation Period</span>
                    <span className="stat-val mono-num">{activeBody.rotationPeriod}</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Diameter & Mass</span>
                    <span className="stat-val">{activeBody.diameterKm} · {activeBody.massEarth}</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Density & Temp</span>
                    <span className="stat-val">{activeBody.densityGcm3} · {activeBody.meanTempC}</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Atmosphere</span>
                    <span className="stat-val">{activeBody.atmosphereComposition} ({activeBody.surfacePressure})</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">Moons & Features</span>
                    <span className="stat-val">{activeBody.notableMoonsOrRings}</span>
                  </div>
                </div>
              </>
            )}

            {tab === 'settings' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div className="toggle-row">
                  <span>Planet Radii Scale</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.scaleMode === 'true' ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ scaleMode: settings.scaleMode === 'true' ? 'orrery' : 'true' })}
                  >
                    {settings.scaleMode === 'true' ? 'TRUE-SCALE' : 'ORRERY'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>Auto-Exposure (1/r² Lux)</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.autoExposure ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ autoExposure: !settings.autoExposure })}
                  >
                    {settings.autoExposure ? 'AUTO' : 'FIXED'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>Space Object Labels</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showLabels ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showLabels: !settings.showLabels })}
                  >
                    {settings.showLabels ? 'SHOWN' : 'HIDDEN'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>Solar Flames & Corona Volume</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showSolarWind ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showSolarWind: !settings.showSolarWind })}
                  >
                    {settings.showSolarWind ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>NFW Dark Matter Halo</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showNfwHalo ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showNfwHalo: !settings.showNfwHalo })}
                  >
                    {settings.showNfwHalo ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>Hollow-Core Potential (L4 Instability)</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.hollowCore ? 'warn' : ''}`}
                    onClick={() => onUpdateSettings({ hollowCore: !settings.hollowCore })}
                  >
                    {settings.hollowCore ? 'HOLLOW' : 'FILLED'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>Bipolar Fermi Bubbles (±25 kly)</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showFermiBubbles ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showFermiBubbles: !settings.showFermiBubbles })}
                  >
                    {settings.showFermiBubbles ? 'SHOWN' : 'HIDDEN'}
                  </button>
                </div>
                <div className="toggle-row">
                  <span>CMB Dipole Horizon Overlay</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showCmbDipole ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showCmbDipole: !settings.showCmbDipole })}
                  >
                    {settings.showCmbDipole ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div style={{ marginTop: 4 }}>
                  <div className="toggle-row">
                    <span>Dark Energy Multiplier (k_Λ)</span>
                    <span className="mono-num" style={{ color: settings.darkEnergyFactor > 1.6 ? 'var(--accent-red)' : 'var(--accent-cyan)' }}>
                      {settings.darkEnergyFactor.toFixed(2)}× Λ₀
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="4.5"
                    step="0.05"
                    value={settings.darkEnergyFactor}
                    onChange={(e) => onUpdateSettings({ darkEnergyFactor: parseFloat(e.target.value) })}
                    style={{ width: '100%', accentColor: 'var(--accent-cyan)' }}
                  />
                </div>

                <div>
                  <div className="toggle-row">
                    <span>Negative-Mass Belt Emitter</span>
                    <span className="mono-num" style={{ color: settings.emitterStrength > 0.1 ? '#f472b6' : 'var(--text-muted)' }}>
                      {settings.emitterStrength.toFixed(1)} G⁻
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="4.0"
                    step="0.1"
                    value={settings.emitterStrength}
                    onChange={(e) => onUpdateSettings({ emitterStrength: parseFloat(e.target.value) })}
                    style={{ width: '100%', accentColor: '#f472b6' }}
                  />
                </div>
              </div>
            )}

            {tab === 'presets' && (
              <div>
                {PRESET_EXPERIMENTS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-card ${activePresetId === preset.id ? 'active' : ''}`}
                    onClick={() => onRunPreset(preset)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700 }}>
                        #{preset.number} · {preset.title}
                      </span>
                      <span className="mono-num" style={{ fontSize: 9.5, color: 'var(--accent-amber)' }}>
                        {preset.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                      {preset.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
