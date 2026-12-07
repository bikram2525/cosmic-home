import { PRESET_EXPERIMENTS } from '../data/presets.js';
import { MathFormula } from './MathFormula.jsx';

export function PhysicsInspector({
  telemetry,
  settings,
  activePresetId,
  onUpdateSettings,
  onRunPreset,
}) {
  const body = telemetry?.body;
  const gal = telemetry?.galactic;
  const activeLvl = telemetry?.level;
  const isCosmicView = activeLvl && activeLvl.level <= 4;

  const activeEnergy = isCosmicView ? gal?.energy : body?.energy;

  return (
    <aside className="hud-panel side-column side-column-wide">
      {/* Live Orbital Energy & Vector Telemetry */}
      <div className="section-heading">
        <span>{isCosmicView ? 'Galactic Potential Stability' : 'Body Orbital Vector'}</span>
        {activeEnergy && (
          <span
            className="mono"
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: activeEnergy.regimeColor,
            }}
          >
            {activeEnergy.regime}
          </span>
        )}
      </div>

      <div
        style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.07)',
          borderRadius: 8,
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 700 }}>
          {isCosmicView ? 'Milky Way Solar Circle (8.18 kpc)' : body?.name ?? 'Earth'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
          {isCosmicView ? activeLvl.description : body?.facts}
        </div>

        <div style={{ fontSize: 11.5, padding: '4px 0', color: 'var(--accent-cyan)' }}>
          <MathFormula
            latex={String.raw`\mathcal{E} = \frac{1}{2}v^2 + \Phi_{\mathrm{eff}}(r) = ${
              activeEnergy ? activeEnergy.epsilon.toFixed(0) : '-887'
            }\;\mathrm{km^2\,s^{-2}}`}
          />
        </div>

        <div
          className="mono"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '4px 10px',
            fontSize: 11,
            color: 'var(--text-secondary)',
          }}
        >
          <div>
            r: <strong style={{ color: 'var(--text-primary)' }}>{isCosmicView ? '26,670 ly' : `${body?.rAU?.toFixed(3) ?? '1.000'} AU`}</strong>
          </div>
          <div>
            v_orb: <strong style={{ color: 'var(--text-primary)' }}>{isCosmicView ? `${gal?.vCirc?.toFixed(1) ?? '220'} km/s` : `${body?.vOrbKms?.toFixed(2) ?? '29.78'} km/s`}</strong>
          </div>
          <div>
            v_esc: <strong style={{ color: 'var(--text-primary)' }}>{isCosmicView ? `${gal?.vEsc?.toFixed(1) ?? '550'} km/s` : `${body?.vEscKms?.toFixed(2) ?? '42.13'} km/s`}</strong>
          </div>
          <div>
            {activeLvl?.level <= 2 ? 'v_H₀:' : 'a_net:'}{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {activeLvl?.level <= 2
                ? `${Math.round(telemetry?.hubbleV ?? 0).toLocaleString()} km/s`
                : isCosmicView
                  ? `${gal?.aNet?.toFixed(2) ?? '-6.1'} km/s·Myr`
                  : `${body?.aNetMmS2?.toFixed(3) ?? '5.93'} mm/s²`}
            </strong>
          </div>
        </div>
      </div>

      {/* Physical Environment Controls & Anti-Gravity Lab */}
      <div className="section-heading" style={{ marginTop: 4 }}>
        <span>Astrophysics & Perturbation Lab</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="toggle-row">
          <span>Planet Radii Scale</span>
          <button
            type="button"
            className={`toggle-switch ${settings.scaleMode === 'true' ? 'on' : ''}`}
            onClick={() =>
              onUpdateSettings({ scaleMode: settings.scaleMode === 'true' ? 'orrery' : 'true' })
            }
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
          <span>Hollow-Core Potential (Instability)</span>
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
          <span>Parker Spiral & Current Sheet</span>
          <button
            type="button"
            className={`toggle-switch ${settings.showSolarWind ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ showSolarWind: !settings.showSolarWind })}
          >
            {settings.showSolarWind ? 'ACTIVE' : 'OFF'}
          </button>
        </div>

        <div className="toggle-row">
          <span>CMB Dipole Overlay</span>
          <button
            type="button"
            className={`toggle-switch ${settings.showCmbDipole ? 'on' : ''}`}
            onClick={() => onUpdateSettings({ showCmbDipole: !settings.showCmbDipole })}
          >
            {settings.showCmbDipole ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Cosmological Lambda & Repulsive Emitter Sliders */}
      <div className="slider-control" style={{ marginTop: 4 }}>
        <div className="toggle-row">
          <span>Dark Energy Multiplier (k_Λ)</span>
          <span className="mono" style={{ color: settings.darkEnergyFactor > 1.6 ? 'var(--accent-red)' : 'var(--accent-cyan)' }}>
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
        />
      </div>

      <div className="slider-control">
        <div className="toggle-row">
          <span>Negative-Mass Belt Emitter</span>
          <span className="mono" style={{ color: settings.emitterStrength > 0.1 ? 'var(--accent-rose)' : 'var(--text-muted)' }}>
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
        />
      </div>

      {/* 5 Preset Astrophysical Experiments */}
      <div className="section-heading" style={{ marginTop: 6 }}>
        <span>5 Astrophysical Experiments</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {PRESET_EXPERIMENTS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`preset-card ${activePresetId === preset.id ? 'active' : ''}`}
            onClick={() => onRunPreset(preset)}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700 }}>
                #{preset.number} · {preset.title}
              </span>
              <span className="mono" style={{ fontSize: 9.5, color: 'var(--accent-gold)' }}>
                {preset.badge}
              </span>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
              {preset.subtitle}
            </div>
          </button>
        ))}
      </div>
    </aside>
  );
}
