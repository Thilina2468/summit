import { useEffect, useRef, useState } from "react";

/**
 * Orb — CSS/SVG animated voice-reactive sphere.
 *
 * Ported from /tmp/summit-design/summit/project/orb.jsx but rendered with
 * layered radial gradients + SVG pulse rings instead of Three.js (no `three`
 * dependency in this project). Visual contract: layered gradient depth, halo,
 * voice-reactive pulse rings. Layout classes (`orb3d-wrap`, `orb3d-halo`,
 * `orb3d-mount`) come from `web/src/orb.css`.
 */

interface OrbProps {
  size?: number;
  active?: boolean;
}

type OrbState = "idle" | "listening" | "speaking";

export function Orb({ size = 520, active = false }: OrbProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState(0);

  // Voice-reactive pulse envelope. When `active`, breathe faster and stronger.
  useEffect(() => {
    let raf = 0;
    const start = performance.now();

    const tick = () => {
      const t = performance.now() - start;
      const base = active ? 0.55 : 0.18;
      const speed = active ? 220 : 800;
      const jitter = active ? (Math.random() - 0.5) * 0.08 : 0;
      const v = Math.max(0, base + Math.sin(t / speed) * 0.32 + jitter);
      setPulse(v);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const state: OrbState = active ? "speaking" : "idle";

  // Pulse rings: scale and opacity respond to the volume envelope.
  const ringScaleA = 1 + pulse * 0.12;
  const ringScaleB = 1 + pulse * 0.22;
  const ringOpacityA = 0.35 + pulse * 0.4;
  const ringOpacityB = 0.15 + pulse * 0.35;

  // Core sphere "breathes" subtly with the envelope.
  const coreScale = 1 + pulse * 0.05;

  return (
    <div
      className="orb3d-wrap"
      data-state={state}
      style={{ width: size, height: size }}
    >
      <div className="orb3d-halo" />
      <div
        ref={mountRef}
        className="orb3d-mount"
        style={{ width: size, height: size, position: "relative" }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 200 200"
          style={{ display: "block" }}
          aria-hidden="true"
        >
          <defs>
            {/* Layered gradient depth — highlight, mid, shadow */}
            <radialGradient id="orb-core" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="hsl(220 100% 96%)" />
              <stop offset="18%" stopColor="hsl(234 85% 75%)" />
              <stop offset="42%" stopColor="hsl(245 78% 52%)" />
              <stop offset="72%" stopColor="hsl(265 65% 30%)" />
              <stop offset="100%" stopColor="hsl(240 50% 10%)" />
            </radialGradient>
            <radialGradient id="orb-highlight" cx="32%" cy="26%" r="28%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
              <stop offset="60%" stopColor="rgba(255,255,255,0.15)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </radialGradient>
            <radialGradient id="orb-rim" cx="50%" cy="50%" r="50%">
              <stop offset="78%" stopColor="rgba(199,210,254,0)" />
              <stop offset="92%" stopColor="rgba(199,210,254,0.45)" />
              <stop offset="100%" stopColor="rgba(165,180,252,0)" />
            </radialGradient>
          </defs>

          {/* Outer pulse rings */}
          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            stroke="hsl(234 90% 70%)"
            strokeWidth="0.6"
            opacity={ringOpacityB}
            style={{
              transformOrigin: "100px 100px",
              transform: `scale(${ringScaleB})`,
              transition: "transform 0.08s linear, opacity 0.08s linear",
            }}
          />
          <circle
            cx="100"
            cy="100"
            r="70"
            fill="none"
            stroke="hsl(245 85% 70%)"
            strokeWidth="0.8"
            opacity={ringOpacityA}
            style={{
              transformOrigin: "100px 100px",
              transform: `scale(${ringScaleA})`,
              transition: "transform 0.08s linear, opacity 0.08s linear",
            }}
          />

          {/* Sphere body */}
          <g
            style={{
              transformOrigin: "100px 100px",
              transform: `scale(${coreScale})`,
              transition: "transform 0.12s ease-out",
            }}
          >
            <circle cx="100" cy="100" r="62" fill="url(#orb-core)" />
            <circle cx="100" cy="100" r="62" fill="url(#orb-rim)" />
            <ellipse
              cx="86"
              cy="80"
              rx="22"
              ry="16"
              fill="url(#orb-highlight)"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
