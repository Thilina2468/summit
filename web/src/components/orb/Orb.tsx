import { useEffect, useRef } from "react";
import {
  AmbientLight,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
  Vector3,
  WebGLRenderer,
} from "three";

/**
 * Orb — Three.js wireframe sphere with simplex-noise displacement.
 *
 * Ported from `/tmp/summit-design/summit/project/orb.jsx`. Renders an
 * `IcosahedronGeometry` as a wireframe and animates per-vertex displacement
 * driven by a smoothed volume envelope. Theme-aware: re-reads the
 * `--foreground` CSS variable when the document `data-theme` attribute flips.
 *
 * Wrapping divs use the existing `orb3d-wrap` / `orb3d-halo` / `orb3d-mount`
 * classes from `web/src/orb.css`.
 */

interface OrbProps {
  size?: number;
  active?: boolean;
  volume?: number;
}

type OrbState = "idle" | "speaking";

/* ---------- Compact 3D simplex noise (inline) ---------- */
type Noise3D = (x: number, y: number, z: number) => number;

function createNoise3D(random: () => number = Math.random): Noise3D {
  const perm = new Uint8Array(512);
  const grad3 = new Float32Array([
    1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0,
    -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
  ]);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 0; i < 256; i++) {
    const r = (Math.floor(random() * (256 - i)) + i) | 0;
    const t = perm[i]!;
    perm[i] = perm[r]!;
    perm[r] = t;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i]!;

  const F3 = 1 / 3;
  const G3 = 1 / 6;
  return function noise(x: number, y: number, z: number): number {
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;
    let n3 = 0;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const X0 = i - t;
    const Y0 = j - t;
    const Z0 = k - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    const z0 = z - Z0;
    let i1: number;
    let j1: number;
    let k1: number;
    let i2: number;
    let j2: number;
    let k2: number;
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j2 = 1;
        k2 = 0;
      } else if (x0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j2 = 0;
        k2 = 1;
      } else {
        i1 = 0;
        j1 = 0;
        k1 = 1;
        i2 = 1;
        j2 = 0;
        k2 = 1;
      }
    } else {
      if (y0 < z0) {
        i1 = 0;
        j1 = 0;
        k1 = 1;
        i2 = 0;
        j2 = 1;
        k2 = 1;
      } else if (x0 < z0) {
        i1 = 0;
        j1 = 1;
        k1 = 0;
        i2 = 0;
        j2 = 1;
        k2 = 1;
      } else {
        i1 = 0;
        j1 = 1;
        k1 = 0;
        i2 = 1;
        j2 = 1;
        k2 = 0;
      }
    }
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j2 + 2 * G3;
    const z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    const p = (a: number, b: number, c: number): number =>
      perm[a + perm[b + perm[c]!]!]! % 12;
    const grad = (gi: number, gx: number, gy: number, gz: number): number =>
      grad3[gi * 3]! * gx + grad3[gi * 3 + 1]! * gy + grad3[gi * 3 + 2]! * gz;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 >= 0) {
      t0 *= t0;
      n0 = t0 * t0 * grad(p(ii, jj, kk), x0, y0, z0);
    }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 >= 0) {
      t1 *= t1;
      n1 = t1 * t1 * grad(p(ii + i1, jj + j1, kk + k1), x1, y1, z1);
    }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 >= 0) {
      t2 *= t2;
      n2 = t2 * t2 * grad(p(ii + i2, jj + j2, kk + k2), x2, y2, z2);
    }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 >= 0) {
      t3 *= t3;
      n3 = t3 * t3 * grad(p(ii + 1, jj + 1, kk + 1), x3, y3, z3);
    }
    return 32 * (n0 + n1 + n2 + n3);
  };
}

/* ---------- Theme color resolution ---------- */
function resolveOrbColor(host: HTMLElement): number {
  const raw = getComputedStyle(host).getPropertyValue("--foreground").trim();
  if (!raw) return 0xa5b4fc;
  try {
    return new Color(raw).getHex();
  } catch {
    return 0xa5b4fc;
  }
}

export function Orb({ size = 320, active = false, volume }: OrbProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  // Live config consumed inside the rAF loop. Updated on every render so the
  // scene survives across prop changes without being torn down.
  const configRef = useRef<{ active: boolean; volume: number }>({
    active,
    volume: volume ?? (active ? 0.6 : 0.05),
  });

  // Keep configRef in sync with the latest props on every render.
  configRef.current = {
    active,
    volume: volume ?? (active ? 0.6 : 0.05),
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const noise = createNoise3D();

    const scene = new Scene();
    const camera = new PerspectiveCamera(20, 1, 1, 200);
    camera.position.set(0, 0, 160);
    camera.lookAt(scene.position);
    scene.add(camera);

    const renderer = new WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const geometry = new IcosahedronGeometry(10, 8);
    const initialColor = resolveOrbColor(mount);
    const material = new MeshBasicMaterial({
      color: initialColor,
      wireframe: true,
    });
    const ball = new Mesh(geometry, material);
    const positionAttr = ball.geometry.attributes.position!;
    const origPos = (positionAttr.array as Float32Array).slice();

    const group = new Group();
    group.add(ball);
    scene.add(group);

    scene.add(new AmbientLight(0xffffff, 0.55));
    const spot = new SpotLight(0xffffff);
    spot.intensity = 0.95;
    spot.position.set(-10, 40, 20);
    spot.lookAt(ball.position);
    scene.add(spot);

    // Watch for theme flips on the document root and re-color the wireframe.
    const themeObserver = new MutationObserver(() => {
      material.color.setHex(resolveOrbColor(mount));
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });

    const intensity = 3;
    let raf = 0;
    let smoothVol = 0;
    const tmp = new Vector3();

    const tick = () => {
      const cfg = configRef.current;
      const targetVol = cfg.active ? cfg.volume : cfg.volume * 0.4;
      smoothVol += (targetVol - smoothVol) * 0.12;

      const pos = positionAttr;
      const tMs = performance.now();
      const offset = 10;
      const amp = 2.2;
      const rf = 0.00001;
      const cappedVol = Math.min(smoothVol, 0.75);

      for (let i = 0; i < pos.count; i++) {
        tmp
          .set(origPos[i * 3]!, origPos[i * 3 + 1]!, origPos[i * 3 + 2]!)
          .normalize();
        const d =
          offset +
          cappedVol * 3.5 * intensity +
          noise(
            tmp.x + tMs * rf * 7,
            tmp.y + tMs * rf * 8,
            tmp.z + tMs * rf * 9,
          ) *
            amp *
            cappedVol *
            intensity;
        pos.setXYZ(i, tmp.x * d, tmp.y * d, tmp.z * d);
      }
      pos.needsUpdate = true;
      ball.geometry.computeVertexNormals();

      group.rotation.y += 0.004 + smoothVol * 0.01;
      group.rotation.x += 0.0008;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      themeObserver.disconnect();
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
    // Scene is built once. Prop updates flow through configRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  const state: OrbState = active ? "speaking" : "idle";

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
        style={{ width: size, height: size }}
      />
    </div>
  );
}
