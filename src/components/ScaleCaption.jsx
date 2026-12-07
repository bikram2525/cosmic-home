import { MathFormula } from './MathFormula.jsx';

export function ScaleCaption({ telemetry, nightSkyMode }) {
  const lvl = telemetry?.level;
  const body = telemetry?.body;
  const gal = telemetry?.galactic;
  const isCosmic = lvl && lvl.level <= 4;

  const eps = (isCosmic ? gal?.energy : body?.energy);
  const latex = isCosmic
    ? String.raw`\mathcal{E} = \frac{1}{2}v^2 + \Phi_{\mathrm{eff}}(r) = ${eps ? eps.epsilon.toFixed(0) : '-128450'}\;\mathrm{km^2\,s^{-2}}`
    : String.raw`T^2 = \frac{4\pi^2}{GM_\odot}a^3 \quad|\quad \mathcal{E} = ${eps ? eps.epsilon.toFixed(0) : '-887'}\;\mathrm{km^2\,s^{-2}}`;

  return (
    <div className="hud-lower-band">
      <section className="chapter-caption">
        <div className="chapter-eyebrow-row">
          <span className="chapter-badge">
            {nightSkyMode ? 'EARTH SKY VIEW · 60.2° TILT' : `LEVEL ${lvl?.level ?? 6} · ${lvl?.spanLabel ?? '200,000 AU'}`}
          </span>
          <span className="chapter-term">{lvl?.law ?? 'Symplectic Verlet'}</span>
        </div>
        <h2 className="chapter-big-title">
          {nightSkyMode ? 'MILKY WAY FROM EARTH' : (lvl?.name ?? 'Solar System & Oort Cloud').toUpperCase()}
        </h2>
        <p className="chapter-banner-sub">
          {nightSkyMode
            ? 'Viewing outward from R₀ = 26,670 ly (z₀ = +68 ly) in the Orion Spur through the 60.2°-tilted Galactic band.'
            : lvl?.description}
        </p>
      </section>

      <aside className="equation-scientist-card">
        <div className="eq-header-row">
          <span className="eq-label">GOVERNING ASTROPHYSICS</span>
          {eps && (
            <span className="eq-scientist-badge" style={{ color: eps.regimeColor }}>
              {eps.regime}
            </span>
          )}
        </div>
        <MathFormula latex={latex} />
        <p className="eq-desc">
          {isCosmic
            ? `v_circ ≈ ${gal?.vCirc?.toFixed(1) ?? '220.4'} km/s · v_esc ≈ ${gal?.vEsc?.toFixed(1) ?? '548.2'} km/s`
            : `${body?.meta?.name ?? 'Earth'}: r = ${body?.rAU?.toFixed(3) ?? '1.000'} AU · v_orb = ${body?.vOrbKms?.toFixed(2) ?? '29.78'} km/s · v_esc = ${body?.vEscKms?.toFixed(2) ?? '42.13'} km/s`}
        </p>
      </aside>
    </div>
  );
}
