// IKEA furnishings, the runner and the cute sky critters, built from three.js primitives.
(function (SR) {
  const T = THREE;
  const COL = { white: 0xf4f2ed, bb: 0x3b2c24, blue: 0x0058a3, yellow: 0xffdb00, beige: 0xe4d8c2 };

  const std = (color, rough = 0.6, opts = {}) => new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: 0 }, opts));
  const plush = (opts) => new T.MeshPhysicalMaterial(Object.assign({ roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: new T.Color(0xffffff) }, opts));

  function canvasTex(draw, size = 256) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function woodTex(base, line) {
    return canvasTex((g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 110; i++) {
        const y = Math.random() * s;
        g.strokeStyle = line; g.globalAlpha = 0.03 + Math.random() * 0.08; g.lineWidth = 0.5 + Math.random() * 1.6;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
        g.stroke();
      }
    });
  }
  const weaveTex = () => canvasTex((g, s) => {
    g.fillStyle = '#0a5cb0'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2;
    for (let i = 0; i < s; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  });

  let M = null;
  function mats() {
    if (M) return M;
    const birch = woodTex('#e3c79c', '#8a6a3f');
    M = {
      birch: std(0xffffff, 0.5, { map: birch }),
      white: std(COL.white, 0.45),
      bb: std(0xffffff, 0.45, { map: woodTex('#3e2e25', '#120a06') }),
      blue: std(COL.blue, 0.5),
      yellow: std(COL.yellow, 0.5),
      beige: std(COL.beige, 0.95),
      back: std(0xece2cf, 0.8),
      books: [0x0058a3, 0xffdb00, 0xc8102e, 0x2e7d4f, 0xe8e1d0, 0x26324a, 0xf08a24].map(c => std(c, 0.7)),
      dark: std(0x111111, 0.25),
      skin: std(0xf0c39e, 0.65),
      weave: std(0xffffff, 0.4, { map: weaveTex() }),
    };
    return M;
  }

  function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); return o; }
  const box = (w, h, d, m, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z);
  const sph = (r, m, x, y, z, ws = 20, hs = 14) => mesh(new T.SphereGeometry(r, ws, hs), m, x, y, z);

  // Center the object and scale its biggest dimension to `size`.
  function fit(g, size) {
    const b = new T.Box3().setFromObject(g), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
    g.position.sub(c);
    const w = new T.Group(); w.add(g); w.scale.setScalar(size / Math.max(s.x, s.y, s.z));
    return w;
  }

  // ---------- Furnishings ----------
  function billy() {
    const m = mats(), g = new T.Group();
    const W = 0.8, H = 2.02, D = 0.28, t = 0.025;
    g.add(box(t, H, D, m.birch, -W / 2 + t / 2, H / 2, 0), box(t, H, D, m.birch, W / 2 - t / 2, H / 2, 0));
    const shelves = [0.07, 0.46, 0.85, 1.24, 1.63, H - t / 2];
    shelves.forEach(y => g.add(box(W - 2 * t, t, D - 0.01, m.birch, 0, y, 0)));
    g.add(box(W - 2 * t, 0.07, t, m.birch, 0, 0.035, D / 2 - t / 2));
    g.add(box(W - 0.02, H - 0.02, 0.008, m.back, 0, H / 2, -D / 2 + 0.004));
    for (let s = 0; s < 4; s++) {
      let x = -W / 2 + t + 0.02;
      const y0 = shelves[s] + t / 2, lim = W / 2 - t - 0.02 - (s % 2 ? 0.26 : 0.04);
      while (true) {
        const bw = 0.03 + Math.random() * 0.04, bh = 0.22 + Math.random() * 0.1;
        if (x + bw > lim) break;
        g.add(box(bw, bh, 0.2, m.books[(Math.random() * m.books.length) | 0], x + bw / 2, y0 + bh / 2, 0.02));
        x += bw + 0.004;
      }
    }
    g.add(mesh(new T.CylinderGeometry(0.06, 0.045, 0.12, 20), m.white, 0.24, shelves[3] + 0.07, 0));
    g.add(sph(0.08, std(0x3f8f4a, 0.8), 0.24, shelves[3] + 0.19, 0));
    return fit(g, 1.75);
  }

  function tube(pts, x, r, m) {
    const curve = new T.CatmullRomCurve3(pts.map(([z, y]) => new T.Vector3(x, y, z)));
    return new T.Mesh(new T.TubeGeometry(curve, 48, r, 10, false), m);
  }
  function poang() {
    const m = mats(), g = new T.Group();
    const side = [[-0.36, 0.02], [0.28, 0.02], [0.40, 0.10], [0.36, 0.36], [0.25, 0.52], [0.04, 0.56], [-0.16, 0.54]];
    const seat = [[0.30, 0.50], [0.18, 0.41], [-0.06, 0.32], [-0.26, 0.36], [-0.38, 0.62], [-0.45, 0.98]];
    for (const x of [-0.31, 0.31]) { g.add(tube(side, x, 0.028, m.birch)); g.add(tube(seat, x * 0.93, 0.024, m.birch)); }
    for (const [z, y] of [[-0.36, 0.02], [0.4, 0.1], [0.3, 0.5], [-0.45, 0.98]]) {
      const c = mesh(new T.CylinderGeometry(0.018, 0.018, 0.62, 10), m.birch, 0, y, z); c.rotation.z = Math.PI / 2; g.add(c);
    }
    const curve = new T.CatmullRomCurve3(seat.map(([z, y]) => new T.Vector3(0, y, z)));
    const X = new T.Vector3(1, 0, 0), N = 14;
    for (let i = 0; i < N; i++) {
      const p0 = curve.getPoint(i / N), p1 = curve.getPoint((i + 1) / N);
      const tan = p1.clone().sub(p0), len = tan.length(); tan.normalize();
      const n = new T.Vector3().crossVectors(X, tan);
      const b = box(0.56, 0.09, len * 1.15, m.beige, 0, 0, 0);
      b.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X, n, tan.clone().negate()));
      b.position.copy(p0).add(p1).multiplyScalar(0.5).addScaledVector(n, 0.05);
      g.add(b);
    }
    return fit(g, 1.5);
  }

  function lack() {
    const m = mats(), g = new T.Group();
    g.add(box(0.55, 0.05, 0.55, m.bb, 0, 0.425, 0));
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) g.add(box(0.05, 0.4, 0.05, m.bb, x, 0.2, z));
    g.add(box(0.08, 0.1, 0.08, m.white, 0.08, 0.5, 0.02));
    g.add(sph(0.06, std(0xe5533b, 0.5), 0.08, 0.59, 0.02));
    return fit(g, 1.1);
  }

  function kallax() {
    const m = mats(), g = new T.Group(), W = 0.77, t = 0.04, D = 0.39;
    g.add(box(t, W, D, m.white, -W / 2 + t / 2, W / 2, 0), box(t, W, D, m.white, W / 2 - t / 2, W / 2, 0));
    g.add(box(W - 2 * t, t, D, m.white, 0, t / 2, 0), box(W - 2 * t, t, D, m.white, 0, W - t / 2, 0));
    g.add(box(t, W - 2 * t, D, m.white, 0, W / 2, 0), box(W - 2 * t, t, D, m.white, 0, W / 2, 0));
    const cell = (W - 3 * t) / 2, c1 = -W / 2 + t + cell / 2, c2 = W / 2 - t - cell / 2, r1 = t + cell / 2, r2 = W - t - cell / 2;
    g.add(box(cell - 0.01, cell - 0.01, D - 0.04, m.blue, c1, r1, 0.01));
    g.add(box(0.1, 0.03, 0.005, m.dark, c1, r1 + 0.1, D / 2 - 0.008));
    g.add(box(cell - 0.01, cell - 0.01, D - 0.04, m.yellow, c2, r2, 0.01));
    g.add(box(0.1, 0.03, 0.005, m.dark, c2, r2 + 0.1, D / 2 - 0.008));
    for (let i = 0; i < 6; i++) g.add(box(0.035, 0.24 + (i % 3) * 0.02, 0.22, m.books[i], c1 - 0.1 + i * 0.04, t * 1.5 + W / 2 + 0.12, 0));
    g.add(mesh(new T.CylinderGeometry(0.07, 0.06, 0.12, 20), m.white, c2, t + 0.06, 0));
    g.add(sph(0.1, std(0x3f8f4a, 0.8), c2, t + 0.2, 0));
    return fit(g, 1.3);
  }

  function frakta() {
    const m = mats(), g = new T.Group(), strap = std(0x00498a, 0.5);
    const body = box(0.55, 0.35, 0.37, m.weave, 0, 0.175, 0); g.add(body);
    g.add(box(0.53, 0.01, 0.35, std(0x003b70, 0.8), 0, 0.33, 0));
    for (const z of [-0.186, 0.186]) {
      for (const x of [-0.14, 0.14]) g.add(box(0.035, 0.36, 0.006, strap, x, 0.18, z));
      const h = mesh(new T.TorusGeometry(0.14, 0.014, 8, 28, Math.PI), strap, 0, 0.35, z); g.add(h);
    }
    return fit(g, 1.1);
  }

  function malm() {
    const m = mats(), g = new T.Group(), W = 0.8, H = 0.78, D = 0.48;
    g.add(box(W, H, D, m.white, 0, H / 2, 0));
    g.add(box(W + 0.01, 0.025, D + 0.01, m.birch, 0, H + 0.012, 0));
    for (let i = 0; i < 3; i++) {
      g.add(box(W - 0.04, H / 3 - 0.03, 0.02, m.white, 0, 0.03 + (i + 0.5) * (H - 0.04) / 3, D / 2 + 0.01));
      g.add(box(W - 0.2, 0.012, 0.01, std(0xbdb7ac, 0.6), 0, 0.03 + (i + 1) * (H - 0.04) / 3 - 0.03, D / 2 + 0.021));
    }
    return fit(g, 1.2);
  }

  function fado() {
    const m = mats(), g = new T.Group();
    g.add(mesh(new T.CylinderGeometry(0.075, 0.09, 0.05, 28), m.white, 0, 0.025, 0));
    g.add(mesh(new T.CylinderGeometry(0.035, 0.035, 0.04, 20), m.white, 0, 0.07, 0));
    g.add(sph(0.2, std(0xfff4de, 0.15, { emissive: 0xffc777, emissiveIntensity: 1.1 }), 0, 0.27, 0, 40, 28));
    return fit(g, 0.95);
  }

  function meatballs() {
    const m = mats(), g = new T.Group();
    const plate = new T.LatheGeometry([[0, 0], [0.26, 0], [0.3, 0.02], [0.38, 0.05], [0.37, 0.055], [0.29, 0.03], [0, 0.02]].map(([x, y]) => new T.Vector2(x, y)), 48);
    g.add(mesh(plate, std(0xffffff, 0.2)));
    g.add(mesh(new T.CylinderGeometry(0.2, 0.2, 0.01, 32), std(0xb98c58, 0.5), 0.02, 0.03, 0.02));
    const ball = std(0x6e3e1f, 0.75);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(sph(0.055, ball, 0.02 + Math.cos(a) * 0.12, 0.075, 0.02 + Math.sin(a) * 0.12)); }
    const mash = sph(0.11, std(0xf3e3b5, 0.9), -0.17, 0.06, -0.13); mash.scale.y = 0.6; g.add(mash);
    const lingon = std(0xb3122b, 0.3);
    for (let i = 0; i < 9; i++) g.add(sph(0.022, lingon, 0.2 + Math.random() * 0.06 - 0.03, 0.05 + Math.random() * 0.02, -0.12 + Math.random() * 0.06 - 0.03, 10, 8));
    return fit(g, 1.0);
  }

  // ---------- Critters ----------
  function twoTone(geo, top, bottom, fn) {
    const pos = geo.attributes.position, cols = [], a = new T.Color(top), b = new T.Color(bottom), c = new T.Color();
    for (let i = 0; i < pos.count; i++) { c.lerpColors(b, a, fn(pos.getX(i), pos.getY(i), pos.getZ(i))); cols.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    return geo;
  }
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  function blahaj() {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const geo = new T.SphereGeometry(0.5, 40, 24); geo.scale(0.75, 0.72, 1.6);
    twoTone(geo, 0x4f86b8, 0xf6f4ef, (x, y) => smooth(-0.2, 0.02, y / 0.36));
    body.add(new T.Mesh(geo, plush({ vertexColors: true })));
    const fin = plush({ color: 0x4f86b8 });
    const dorsal = mesh(new T.ConeGeometry(0.2, 0.42, 20), fin, 0, 0.43, -0.08); dorsal.scale.x = 0.35; dorsal.rotation.x = -0.45; body.add(dorsal);
    for (const s of [-1, 1]) {
      const p = mesh(new T.ConeGeometry(0.13, 0.4, 16), fin, s * 0.33, -0.12, 0.18); p.scale.z = 0.3; p.rotation.set(-0.5, 0, s * 2.0); body.add(p);
    }
    const tail = new T.Group(); tail.position.z = -0.72; body.add(tail);
    const up = mesh(new T.ConeGeometry(0.13, 0.5, 16), fin); up.scale.x = 0.3; up.rotation.x = -0.93; up.position.set(0, 0.15, -0.2); tail.add(up);
    const lo = mesh(new T.ConeGeometry(0.1, 0.34, 16), fin); lo.scale.x = 0.3; lo.rotation.x = -2.21; lo.position.set(0, -0.1, -0.14); tail.add(lo);
    const eye = std(0x0d0d0d, 0.15), shine = new T.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [-1, 1]) {
      body.add(sph(0.05, eye, s * 0.2, 0.08, 0.63, 16, 12));
      body.add(sph(0.016, shine, s * 0.21, 0.11, 0.675, 8, 6));
      const blush = sph(0.06, std(0xf2a3a8, 0.9), s * 0.26, -0.06, 0.54, 12, 8); blush.scale.set(1, 0.5, 0.4); body.add(blush);
    }
    const mouth = mesh(new T.TorusGeometry(0.08, 0.012, 6, 18, Math.PI), std(0x2a2a2a, 0.6), 0, -0.1, 0.7);
    mouth.rotation.set(0.6, 0, Math.PI); body.add(mouth);
    return { root, body, tail };
  }

  function puffin() {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const geo = new T.SphereGeometry(0.45, 36, 24); geo.scale(1, 1.08, 1);
    twoTone(geo, 0x1c1d22, 0xfbf8f2, (x, y, z) => Math.max(1 - smooth(-0.05, 0.12, z), smooth(0.3, 0.38, y)));
    body.add(new T.Mesh(geo, plush({ vertexColors: true })));
    const beak = mesh(new T.ConeGeometry(0.13, 0.28, 4), std(0xff6a1a, 0.35), 0, 0.08, 0.5);
    beak.rotation.set(Math.PI / 2, Math.PI / 4, 0); beak.scale.set(0.55, 1, 1.25); body.add(beak);
    const band = mesh(new T.CylinderGeometry(0.1, 0.1, 0.04, 16), std(0x8d8f96, 0.5), 0, 0.08, 0.42); band.rotation.x = Math.PI / 2; band.scale.x = 0.7; body.add(band);
    for (const s of [-1, 1]) {
      body.add(sph(0.075, std(0xffffff, 0.3), s * 0.17, 0.2, 0.36, 16, 12));
      body.add(sph(0.045, std(0x0d0d0d, 0.15), s * 0.18, 0.2, 0.42, 12, 10));
      body.add(sph(0.013, new T.MeshBasicMaterial({ color: 0xffffff }), s * 0.19, 0.22, 0.46, 6, 5));
      const blush = sph(0.05, std(0xff9aa6, 0.9), s * 0.25, 0.06, 0.34, 10, 8); blush.scale.set(1, 0.5, 0.5); body.add(blush);
      const foot = sph(0.09, std(0xff7a1a, 0.5), s * 0.14, -0.47, 0.08, 12, 8); foot.scale.set(1, 0.35, 1.4); body.add(foot);
    }
    const wings = [-1, 1].map(s => {
      const pivot = new T.Group(); pivot.position.set(s * 0.4, 0.12, -0.02);
      const w = sph(0.3, plush({ color: 0x1c1d22 }), s * 0.05, -0.18, 0); w.scale.set(0.22, 1, 0.7); pivot.add(w);
      body.add(pivot); return pivot;
    });
    return { root, body, wings };
  }

  // ---------- Runner ----------
  function runner() {
    const m = mats();
    const root = new T.Group(), rig = new T.Group(); rig.position.y = 0.9; root.add(rig);
    const shirt = std(COL.yellow, 0.6), pants = std(COL.blue, 0.7), shoe = std(0xffffff, 0.45), hair = std(0x4a3222, 0.8);
    rig.add(mesh(new T.CapsuleGeometry(0.22, 0.3, 8, 20), shirt, 0, 0.34, 0));
    rig.add(sph(0.21, m.skin, 0, 0.82, 0, 28, 20));
    const h = mesh(new T.SphereGeometry(0.225, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.84, -0.02); h.rotation.x = -0.35; rig.add(h);
    for (const s of [-1, 1]) {
      rig.add(sph(0.025, m.dark, s * 0.075, 0.84, 0.19, 10, 8));
      const blush = sph(0.035, std(0xf59a8f, 0.9), s * 0.12, 0.77, 0.17, 10, 8); blush.scale.z = 0.4; rig.add(blush);
    }
    rig.add(box(0.34, 0.38, 0.16, m.weave, 0, 0.38, -0.27));
    for (const s of [-1, 1]) rig.add(box(0.04, 0.44, 0.02, std(0x00498a, 0.5), s * 0.12, 0.42, 0.21));
    const limb = (x, y, len, r, mat, endMat, endR) => {
      const p = new T.Group(); p.position.set(x, y, 0);
      p.add(mesh(new T.CapsuleGeometry(r, len, 6, 14), mat, 0, -len / 2 - r * 0.5, 0));
      const e = sph(endR, endMat, 0, -len - r, 0.0, 14, 10); p.add(e);
      rig.add(p); return { p, e };
    };
    const armL = limb(-0.29, 0.56, 0.36, 0.07, shirt, m.skin, 0.07).p;
    const armR = limb(0.29, 0.56, 0.36, 0.07, shirt, m.skin, 0.07).p;
    const legs = [-0.11, 0.11].map(x => {
      const l = limb(x, 0, 0.5, 0.095, pants, shoe, 0.1);
      l.e.scale.set(0.9, 0.7, 1.5); l.e.position.set(0, -0.81, 0.05);
      return l.p;
    });
    return { root, rig, armL, armR, legL: legs[0], legR: legs[1] };
  }

  // ---------- Catalogue ----------
  const PRODUCTS = [
    { id: 'lack', name: 'LACK', desc: 'Side table', pts: 50, w: 20, build: lack },
    { id: 'fado', name: 'FADO', desc: 'Table lamp', pts: 80, w: 16, build: fado },
    { id: 'kallax', name: 'KALLAX', desc: 'Shelving unit', pts: 120, w: 14, build: kallax },
    { id: 'malm', name: 'MALM', desc: 'Chest of 3 drawers', pts: 120, w: 12, build: malm },
    { id: 'billy', name: 'BILLY', desc: 'Bookcase', pts: 150, w: 10, build: billy },
    { id: 'poang', name: 'POÄNG', desc: 'Armchair', pts: 200, w: 7, build: poang },
    { id: 'frakta', name: 'FRAKTA', desc: 'Carrier bag · +1 life', pts: 75, w: 7, build: frakta, effect: 'life' },
    { id: 'meatballs', name: 'KÖTTBULLAR', desc: 'Meatballs · calms the storm', pts: 100, w: 9, build: meatballs, effect: 'calm' },
  ];
  const BY_ID = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  const protos = {};

  function logoTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0058a3'; g.fillRect(28, 78, 200, 100);
    g.fillStyle = '#ffdb00'; g.beginPath(); g.ellipse(128, 128, 92, 40, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0058a3'; g.font = '800 46px "Noto Sans", Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('IKEA', 128, 131);
    return c.toDataURL();
  }

  SR.Models = {
    PRODUCTS, BY_ID,
    init() { for (const p of PRODUCTS) protos[p.id] = p.build(); },
    make(id) { return protos[id].clone(); },
    blahaj, puffin, runner,
    // Render each product once to a PNG for the HUD and trivia cards.
    thumbs() {
      const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(256, 256, false); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping;
      const sc = new T.Scene();
      sc.add(new T.HemisphereLight(0xffffff, 0xcdbfa8, 2.2));
      const d = new T.DirectionalLight(0xffffff, 2.4); d.position.set(2, 3, 4); sc.add(d);
      const cam = new T.PerspectiveCamera(28, 1, 0.05, 50);
      const out = { ikea: logoTex() };
      const entries = PRODUCTS.map(p => [p.id, protos[p.id]]).concat([['blahaj', blahaj().root]]);
      for (const [id, obj] of entries) {
        const o = obj.clone(); sc.add(o);
        if (id === 'blahaj') o.rotation.y = 0.9;
        const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), R = b.getSize(new T.Vector3()).length() * 0.5;
        cam.position.copy(c).add(new T.Vector3(0.85, 0.5, 1.3).normalize().multiplyScalar(R / Math.sin(0.24)));
        cam.lookAt(c);
        r.render(sc, cam); out[id] = r.domElement.toDataURL();
        sc.remove(o);
      }
      r.dispose(); r.forceContextLoss();
      return out;
    },
  };
})(window.SR = window.SR || {});
