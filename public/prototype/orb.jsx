// orb.jsx — Three.js wireframe orb adapted from cameronking4/openai-realtime-blocks
// Decoupled from useWebRTCAudioSession — driven by a ref-based volume envelope.

const { useEffect: useOrbEffect, useRef: useOrbRef } = React;

/* ---------- Compact 3D simplex noise (inline) ---------- */
function createNoise3D(random = Math.random) {
  const perm = new Uint8Array(512);
  const grad3 = new Float32Array([
    1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1,
    1, 0, 1, -1, 0, -1, -1,
  ]);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 0; i < 256; i++) {
    const r = (Math.floor(random() * (256 - i)) + i) | 0;
    const t = perm[i];
    perm[i] = perm[r];
    perm[r] = t;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const F3 = 1 / 3,
    G3 = 1 / 6;
  return function (x, y, z) {
    let n0 = 0,
      n1 = 0,
      n2 = 0,
      n3 = 0;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s),
      j = Math.floor(y + s),
      k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const X0 = i - t,
      Y0 = j - t,
      Z0 = k - t;
    const x0 = x - X0,
      y0 = y - Y0,
      z0 = z - Z0;
    let i1, j1, k1, i2, j2, k2;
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
    const x1 = x0 - i1 + G3,
      y1 = y0 - j1 + G3,
      z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3,
      y2 = y0 - j2 + 2 * G3,
      z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3,
      y3 = y0 - 1 + 3 * G3,
      z3 = z0 - 1 + 3 * G3;
    const ii = i & 255,
      jj = j & 255,
      kk = k & 255;
    const p = (a, b, c) => perm[a + perm[b + perm[c]]] % 12;
    const grad = (gi, x, y, z) => grad3[gi * 3] * x + grad3[gi * 3 + 1] * y + grad3[gi * 3 + 2] * z;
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

/* ---------- Orb3D React component ---------- */
const Orb3D = ({ config, size = 360, intensity = 3, color = 0xa5b4fc }) => {
  const mountRef = useOrbRef(null);

  useOrbEffect(() => {
    if (!mountRef.current || typeof THREE === "undefined") return;
    const mount = mountRef.current;
    const noise = createNoise3D();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(20, 1, 1, 200);
    camera.position.set(0, 0, 160);
    camera.lookAt(scene.position);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.domElement.style.display = "block";
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    const geometry = new THREE.IcosahedronGeometry(10, 8);
    const material = new THREE.MeshLambertMaterial({ color, wireframe: true });
    const ball = new THREE.Mesh(geometry, material);
    const origPos = ball.geometry.attributes.position.array.slice();

    const group = new THREE.Group();
    group.add(ball);
    scene.add(group);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const spot = new THREE.SpotLight(0xffffff);
    spot.intensity = 0.95;
    spot.position.set(-10, 40, 20);
    spot.lookAt(ball.position);
    scene.add(spot);

    let raf = 0;
    let smoothVol = 0;
    const tmp = new THREE.Vector3();

    const tick = () => {
      const cfg = config?.current || { active: false, volume: 0 };
      const targetVol = cfg.active ? cfg.volume : 0;
      smoothVol += (targetVol - smoothVol) * 0.12;

      const pos = ball.geometry.attributes.position;
      const tMs = performance.now();
      const offset = 10,
        amp = 2.2,
        rf = 0.00001;
      const cappedVol = Math.min(smoothVol, 0.75);

      for (let i = 0; i < pos.count; i++) {
        tmp.set(origPos[i * 3], origPos[i * 3 + 1], origPos[i * 3 + 2]).normalize();
        const d =
          offset +
          cappedVol * 3.5 * intensity +
          noise(tmp.x + tMs * rf * 7, tmp.y + tMs * rf * 8, tmp.z + tMs * rf * 9) *
            amp *
            cappedVol *
            intensity;
        pos.setXYZ(i, tmp.x * d, tmp.y * d, tmp.z * d);
      }
      pos.needsUpdate = true;
      ball.geometry.computeVertexNormals();

      // rotation speed scales gently with volume
      group.rotation.y += 0.004 + smoothVol * 0.01;
      group.rotation.x += 0.0008;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      if (mount && renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [size, intensity, color, config]);

  return <div ref={mountRef} className="orb3d-mount" style={{ width: size, height: size }} />;
};

window.Orb3D = Orb3D;
