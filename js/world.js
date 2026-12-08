// Sky, weather and cloud rendering: shader sky dome, a sea of clouds below, puffy cloud platforms,
// distant cumulus billboards, rain and lightning. Everything blends between "sunny" and "storm" via SR.World.setWeather().
(function (SR) {
  const T = THREE;

  const PAL = {
    skyTop: [0x4a7cb5, 0x05080f], skyHor: [0xf2b874, 0x1a2236], skyLow: [0xd8935a, 0x0d121e],
    sun: [0xffb46e, 0x56669a], lit: [0xfff1de, 0xb3bedc], shadow: [0x7a7c9c, 0x1f2640],
    hemiSky: [0xc7d6ef, 0x46537a], hemiGround: [0xf0c48e, 0x182030], bg: [0xffdcb6, 0x4a5576],
  };
  const pal = {};
  for (const k in PAL) pal[k] = [new T.Color(PAL[k][0]), new T.Color(PAL[k][1])];

  const U = {
    uTime: { value: 0 }, uStorm: { value: 0 }, uTurb: { value: 0.1 }, uTurbSpeed: { value: 0.6 },
    uFlash: { value: 0 }, uFlashPos: { value: new T.Vector3() }, uFlashColor: { value: new T.Color(0xc4d4ff) },
    uSunDir: { value: new T.Vector3(-0.32, 0.08, -1).normalize() },
    uSunColor: { value: new T.Color() }, uSkyTop: { value: new T.Color() }, uSkyHor: { value: new T.Color() },
    uSkyLow: { value: new T.Color() }, uLit: { value: new T.Color() }, uShadow: { value: new T.Color() },
    uFogDensity: { value: 0.006 },
  };

  const TONE = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
  const NOISE = `
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*vnoise(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }`;

  // ---------- Cloud platforms ----------
  const cloudMat = new T.ShaderMaterial({
    uniforms: U,
    vertexShader: `
      uniform float uTime, uTurb, uTurbSpeed;
      attribute float aH; attribute vec3 aSeed;
      varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec3 q = position * 0.85 + aSeed;
        float t = uTime * uTurbSpeed;
        float n = sin(q.x*1.9 + t) * sin(q.y*2.3 + t*1.3) * sin(q.z*2.1 - t*0.9)
                + 0.5 * sin(q.x*3.7 - t*1.6 + q.z*2.9) * sin(q.y*3.3 + t*1.9);
        vec3 p = position + normal * n * uTurb;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vH = aH;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uSunDir, uSunColor, uLit, uShadow, uSkyHor, uFlashColor, uFlashPos;
      uniform float uFogDensity, uFlash, uStorm;
      varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float h = clamp(vH, 0.0, 1.0);
        float wrap = pow(clamp(dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.2);
        float up = N.y * 0.5 + 0.5;
        vec3 amb = mix(uShadow * 0.85, mix(uShadow, uLit, 0.6), up) * mix(0.55, 1.0, h);
        vec3 col = amb + uLit * uSunColor * wrap * mix(0.45, 1.25, h);
        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
        float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 2.0);
        col += uSunColor * rim * (0.12 + 1.6 * back) * mix(0.5, 1.0, h);
        vec3 fl = uFlashPos - vW; float fd = length(fl);
        float flash = uFlash * (0.08 + 4.0 / (1.0 + fd*fd*0.004)) * (0.5 + 0.5 * clamp(dot(N, fl/fd) * 0.5 + 0.5, 0.0, 1.0));
        col += uFlashColor * flash;
        float dist = length(cameraPosition - vW);
        col = mix(col, uSkyHor, clamp(1.0 - exp(-uFogDensity*uFogDensity*dist*dist), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        ${TONE}
      }`,
  });

  const puffGeo = new T.SphereGeometry(1, 22, 16);
  // Merge a cluster of spheres into one puffy cloud. Walkable top is at local y = 0.
  function cloudGeometry(R) {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const puffs = [];
    const rc = R * 0.62; puffs.push([0, 0.2 - rc, 0, rc]);
    const n = 6 + Math.floor(R * 1.3);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rnd(-0.25, 0.25), rr = R * rnd(0.32, 0.46), dd = R - rr;
      const cy = 0.12 - rnd(0, 0.35) - rr;
      puffs.push([Math.cos(a) * dd, cy, Math.sin(a) * dd, rr]);
      // smaller billows on the outer shoulder of each puff
      for (let j = 0; j < 2; j++) {
        const b = a + rnd(-0.35, 0.35), el = rnd(-0.2, 0.6), sr = rr * rnd(0.38, 0.55), k = rr * 0.92;
        puffs.push([Math.cos(b) * (dd + Math.cos(el) * k), cy + Math.sin(el) * k, Math.sin(b) * (dd + Math.cos(el) * k), sr]);
      }
    }
    for (let i = 0; i < 4; i++) puffs.push([rnd(-0.45, 0.45) * R, -R * rnd(0.55, 0.8), rnd(-0.45, 0.45) * R, R * rnd(0.35, 0.5)]);
    for (let i = 0; i < 3; i++) { const a = rnd(0, 6.28), d = rnd(0.2, 0.55) * R, r = R * rnd(0.16, 0.24); puffs.push([Math.cos(a) * d, 0.22 - r, Math.sin(a) * d, r]); }

    const src = puffGeo.attributes.position, idx = puffGeo.index.array, vc = src.count;
    const pos = new Float32Array(puffs.length * vc * 3), nor = new Float32Array(pos.length), seed = new Float32Array(pos.length);
    const hh = new Float32Array(puffs.length * vc), index = [];
    const bottom = -R * 1.25;
    puffs.forEach(([px, py, pz, r], k) => {
      const sx = px * 0.37 + k * 1.3, sy = py * 0.37, sz = pz * 0.37;
      for (let i = 0; i < vc; i++) {
        const o = (k * vc + i) * 3, nx = src.getX(i), ny = src.getY(i), nz = src.getZ(i);
        pos[o] = px + nx * r; pos[o + 1] = py + ny * r; pos[o + 2] = pz + nz * r;
        // blend each puff's normal with the cloud's overall shape so the cluster shades as one soft mass
        let gx = pos[o], gy = pos[o + 1] + R * 0.35, gz = pos[o + 2];
        const gl = Math.hypot(gx, gy * 1.4, gz) || 1;
        gx = nx * 0.5 + gx / gl * 0.5; gy = ny * 0.5 + gy * 1.4 / gl * 0.5; gz = nz * 0.5 + gz / gl * 0.5;
        const nl = Math.hypot(gx, gy, gz) || 1;
        nor[o] = gx / nl; nor[o + 1] = gy / nl; nor[o + 2] = gz / nl;
        seed[o] = sx; seed[o + 1] = sy; seed[o + 2] = sz;
        hh[k * vc + i] = Math.min(1, Math.max(0, (pos[o + 1] - bottom) / (0.25 - bottom)));
      }
      for (let i = 0; i < idx.length; i++) index.push(idx[i] + k * vc);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
    g.setAttribute('aH', new T.BufferAttribute(hh, 1));
    g.setIndex(index);
    g.computeBoundingSphere(); g.boundingSphere.radius += 1;
    return g;
  }

  // ---------- Textures ----------
  function softCloudTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    for (let i = 0; i < 70; i++) {
      const x = 256 + (Math.random() + Math.random() - 1) * 170, base = 175 - Math.random() * 30;
      const y = base - Math.random() * 90 * (1 - Math.abs(x - 256) / 300), r = 26 + Math.random() * 46;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    const lg = g.createLinearGradient(0, 40, 0, 220);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(90,100,135,.6)');
    g.fillStyle = lg; g.fillRect(0, 0, 512, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function radialTexture(stops) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }

  // Straight-segment curve so the lightning tube stays jagged.
  class Poly extends T.Curve {
    constructor(pts) { super(); this.pts = pts; }
    getPoint(t, target = new T.Vector3()) {
      const n = this.pts.length - 1, f = Math.min(n - 1e-6, t * n), i = Math.floor(f);
      return target.lerpVectors(this.pts[i], this.pts[i + 1], f - i);
    }
  }

  function create(scene) {
    // Sky dome
    const sky = new T.Mesh(new T.SphereGeometry(1400, 48, 24), new T.ShaderMaterial({
      uniforms: U, side: T.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform vec3 uSkyTop, uSkyHor, uSkyLow, uSunDir, uSunColor, uFlashColor, uFlashPos;
        uniform float uStorm, uFlash, uTime;
        varying vec3 vW;
        ${NOISE}
        void main(){
          vec3 d = normalize(vW - cameraPosition);
          float y = d.y;
          vec3 col = mix(uSkyHor, uSkyTop, pow(clamp(y, 0.0, 1.0), 0.5));
          col = mix(col, uSkyLow, smoothstep(0.0, -0.25, y) * 0.6);
          float s = max(dot(d, uSunDir), 0.0);
          float clear = 1.0 - uStorm * 0.9;
          col += uSunColor * (pow(s, 5.0) * 0.45 + pow(s, 48.0) * 0.9 + pow(s, 600.0) * 2.5) * clear;
          col += vec3(6.0, 4.6, 2.6) * smoothstep(0.9986, 0.9993, s) * clear;
          // high streaky clouds that thicken with the storm
          vec2 uv = d.xz / max(y + 0.15, 0.05);
          float c = fbm(uv * 1.2 + vec2(uTime * 0.01, 0.0));
          float m = smoothstep(0.55 - uStorm * 0.25, 0.85, c) * smoothstep(0.02, 0.25, y);
          vec3 cc = mix(uSkyHor * 1.05 + uSunColor * 0.15 * pow(s, 2.0), uSkyTop * 1.3, uStorm * 0.7);
          col = mix(col, cc, m * (0.55 + uStorm * 0.4));
          vec3 fd = normalize(uFlashPos - cameraPosition);
          col += uFlashColor * uFlash * (0.1 + 0.9 * pow(max(dot(d, fd), 0.0), 6.0));
          gl_FragColor = vec4(col, 1.0);
          ${TONE}
        }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false;
    scene.add(sky);

    // Sea of clouds far below
    const sea = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.ShaderMaterial({
      uniforms: U,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform vec3 uSunDir, uSunColor, uLit, uShadow, uSkyHor, uSkyLow, uFlashColor;
        uniform float uTime, uStorm, uFlash, uFogDensity;
        varying vec3 vW;
        ${NOISE}
        void main(){
          vec2 p = vW.xz * 0.011 + vec2(uTime * 0.012, uTime * 0.005) * (1.0 + uStorm * 4.0);
          float n = fbm(p), n2 = fbm(p + uSunDir.xz * 0.05);
          float cov = mix(0.36, 0.22, uStorm);
          float m = smoothstep(cov, cov + 0.22, n);
          float lit = clamp(0.55 + (n - n2) * 6.0, 0.0, 1.0);
          vec3 cloud = mix(uShadow, uLit, lit) + uSunColor * pow(lit, 3.0) * 0.3;
          vec3 col = mix(uSkyLow * 0.5, cloud, m);
          col += uFlashColor * uFlash * 0.22 * m;
          float d = length(vW.xz - cameraPosition.xz);
          col = mix(col, uSkyHor, clamp(1.0 - exp(-d * (0.0012 + uFogDensity * 0.15)), 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          ${TONE}
        }`,
    }));
    sea.rotation.x = -Math.PI / 2; sea.frustumCulled = false;
    scene.add(sea);

    // Distant cumulus billboards
    const bgTex = softCloudTexture(), bg = new T.Group(), bgList = [];
    for (let i = 0; i < 70; i++) {
      const m = new T.SpriteMaterial({ map: bgTex, transparent: true, depthWrite: false, fog: false });
      const s = new T.Sprite(m);
      const a = Math.random() * Math.PI * 2, d = 320 + Math.random() * 650;
      const w = 160 + Math.random() * 260;
      s.position.set(Math.cos(a) * d, -20 + Math.random() * 110 * (d / 900), Math.sin(a) * d);
      s.userData = { w, h: w * (0.45 + Math.random() * 0.25), d, by: s.position.y };
      bg.add(s); bgList.push(s);
    }
    scene.add(bg);

    // Sun glow drawn over the distant billboards so it shines through the haze
    const sunTex = radialTexture([[0, 'rgba(255,250,235,1)'], [0.08, 'rgba(255,236,190,1)'], [0.2, 'rgba(255,190,110,.45)'], [0.5, 'rgba(255,160,80,.12)'], [1, 'rgba(255,150,70,0)']]);
    const sunGlow = new T.Sprite(new T.SpriteMaterial({ map: sunTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    sunGlow.renderOrder = 5; sunGlow.scale.setScalar(520); scene.add(sunGlow);

    // Lights for the standard-material props, runner and critters
    const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1.3); scene.add(hemi);
    const sun = new T.DirectionalLight(0xffffff, 2.6); scene.add(sun); scene.add(sun.target);

    // Rain
    const RN = 1600, rainPos = new Float32Array(RN * 6), rainOff = new Float32Array(RN * 3);
    for (let i = 0; i < RN; i++) { rainOff[i * 3] = Math.random() * 70 - 35; rainOff[i * 3 + 1] = Math.random() * 50; rainOff[i * 3 + 2] = Math.random() * 70 - 35; }
    const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
    const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: 0xb4c3e6, transparent: true, opacity: 0, depthWrite: false }));
    rain.frustumCulled = false; scene.add(rain);

    // Lightning bolt
    const boltMat = new T.MeshBasicMaterial({ color: 0xe8eeff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const glowTex = radialTexture([[0, 'rgba(220,230,255,1)'], [0.3, 'rgba(160,180,255,.5)'], [1, 'rgba(120,140,255,0)']]);
    const boltGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    boltGlow.visible = false; scene.add(boltGlow);
    let bolt = null, boltLife = 0;
    function disposeBolt() {
      if (!bolt) return;
      scene.remove(bolt); bolt.children.forEach(c => c.geometry.dispose()); bolt = null;
    }

    // Little puff / sparkle particles
    const puffTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]);
    const sparkTex = radialTexture([[0, 'rgba(255,250,210,1)'], [0.25, 'rgba(255,219,0,.8)'], [1, 'rgba(255,219,0,0)']]);
    const parts = [];
    for (let i = 0; i < 80; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false }));
      s.visible = false; scene.add(s);
      parts.push({ s, life: 0, max: 1, v: new T.Vector3(), size: 1, grow: 1 });
    }
    let pi = 0;
    function emit(pos, n, opts) {
      for (let k = 0; k < n; k++) {
        const p = parts[pi++ % parts.length];
        p.s.visible = true; p.s.position.copy(pos);
        p.s.material.map = opts.spark ? sparkTex : puffTex;
        p.s.material.blending = opts.spark ? T.AdditiveBlending : T.NormalBlending;
        p.s.material.color.set(opts.color || 0xffffff);
        const a = Math.random() * Math.PI * 2, sp = opts.speed * (0.5 + Math.random() * 0.7);
        p.v.set(Math.cos(a) * sp, (opts.up || 0) + Math.random() * (opts.upRand || 1), Math.sin(a) * sp);
        p.life = p.max = opts.life * (0.7 + Math.random() * 0.5);
        p.size = opts.size; p.grow = opts.grow || 1;
      }
    }

    const halo = radialTexture([[0, 'rgba(255,236,120,.9)'], [0.35, 'rgba(255,219,0,.35)'], [1, 'rgba(255,219,0,0)']]);
    const shadowTex = radialTexture([[0, 'rgba(20,25,50,.55)'], [0.6, 'rgba(20,25,50,.25)'], [1, 'rgba(20,25,50,0)']]);

    const tmpC = new T.Color();
    const api = {
      U, cloudMat, cloudGeometry, hemi, sun, sea, sky,
      makeHalo() {
        const s = new T.Sprite(new T.SpriteMaterial({ map: halo, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        s.scale.setScalar(2.6); return s;
      },
      makeShadow() {
        const m = new T.Mesh(new T.PlaneGeometry(1.4, 1.4), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; return m;
      },
      emitPuff(pos, n = 10) { emit(pos, n, { speed: 3, up: 0.3, upRand: 0.8, life: 0.7, size: 0.9, grow: 2.2 }); },
      emitSpark(pos, n = 18) { emit(pos, n, { spark: true, speed: 5, up: 2, upRand: 4, life: 0.8, size: 0.5, grow: 0.2 }); },
      setWeather(s) {
        const L = (k, out) => out.lerpColors(pal[k][0], pal[k][1], s);
        L('skyTop', U.uSkyTop.value); L('skyHor', U.uSkyHor.value); L('skyLow', U.uSkyLow.value);
        L('sun', U.uSunColor.value); L('lit', U.uLit.value); L('shadow', U.uShadow.value);
        U.uStorm.value = s;
        U.uTurb.value = 0.08 + s * 0.26;
        U.uTurbSpeed.value = 0.6 + s * 1.8;
        U.uFogDensity.value = 0.0065 + s * 0.0095;
        scene.fog.color.copy(U.uSkyHor.value); scene.fog.density = U.uFogDensity.value;
        L('hemiSky', hemi.color); L('hemiGround', hemi.groundColor);
        hemi.intensity = 1.35 - s * 0.45 + U.uFlash.value * 1.6;
        sun.color.copy(U.uSunColor.value); sun.intensity = 2.6 - s * 2.0;
      },
      strike(from, to) {
        disposeBolt();
        const pts = [from.clone()], segs = 14;
        for (let i = 1; i < segs; i++) {
          const p = new T.Vector3().lerpVectors(from, to, i / segs);
          p.x += (Math.random() - 0.5) * 7; p.z += (Math.random() - 0.5) * 7;
          pts.push(p);
        }
        pts.push(to.clone());
        const geos = [new T.TubeGeometry(new Poly(pts), 60, 0.28, 5, false)];
        bolt = new T.Group();
        bolt.add(new T.Mesh(geos[0], boltMat));
        for (let b = 0; b < 2; b++) {
          const k = 3 + ((Math.random() * 7) | 0), bp = [pts[k].clone()];
          for (let i = 1; i < 5; i++) bp.push(bp[i - 1].clone().add(new T.Vector3((Math.random() - 0.5) * 9, -4 - Math.random() * 4, (Math.random() - 0.5) * 9)));
          bolt.add(new T.Mesh(new T.TubeGeometry(new Poly(bp), 20, 0.14, 4, false), boltMat));
        }
        scene.add(bolt); boltLife = 0.35;
        boltGlow.visible = true; boltGlow.position.copy(from).lerp(to, 0.45); boltGlow.scale.setScalar(60);
      },
      update(dt, t, camPos, seaY, wind) {
        U.uTime.value = t;
        const s = U.uStorm.value;
        sky.position.copy(camPos);
        sunGlow.position.copy(camPos).addScaledVector(U.uSunDir.value, 1100);
        sunGlow.material.opacity = Math.max(0, 1 - s * 1.3);
        sunGlow.visible = sunGlow.material.opacity > 0.01;
        sea.position.set(camPos.x, seaY, camPos.z);
        bg.position.set(camPos.x, seaY + 25, camPos.z);
        sun.position.copy(camPos).addScaledVector(U.uSunDir.value, 80); sun.target.position.copy(camPos);
        for (const sp of bgList) {
          const u = sp.userData;
          sp.scale.set(u.w * (1 + s * 0.3), u.h * (1 + s * 0.9), 1);
          sp.position.y = u.by + u.h * s * 0.3;
          tmpC.lerpColors(pal.bg[0], pal.bg[1], s).lerp(U.uSkyHor.value, 0.15 + (u.d / 970) * 0.45);
          tmpC.r += U.uFlash.value * 0.5; tmpC.g += U.uFlash.value * 0.55; tmpC.b += U.uFlash.value * 0.7;
          sp.material.color.copy(tmpC);
          sp.material.opacity = 0.9;
        }
        // rain
        const ro = Math.max(0, (s - 0.35) / 0.45);
        rain.material.opacity = Math.min(0.55, ro * 0.55); rain.visible = ro > 0.01;
        if (rain.visible) {
          const sx = wind.x * 0.035, sz = wind.z * 0.035;
          for (let i = 0; i < RN; i++) {
            let y = rainOff[i * 3 + 1] - dt * 38; if (y < 0) y += 50; rainOff[i * 3 + 1] = y;
            const x = camPos.x + rainOff[i * 3] + (y - 25) * -sx, z = camPos.z + rainOff[i * 3 + 2] + (y - 25) * -sz, yy = camPos.y - 25 + y;
            const o = i * 6;
            rainPos[o] = x; rainPos[o + 1] = yy; rainPos[o + 2] = z;
            rainPos[o + 3] = x - sx * 1.2; rainPos[o + 4] = yy - 1.2; rainPos[o + 5] = z - sz * 1.2;
          }
          rainGeo.attributes.position.needsUpdate = true;
        }
        // lightning bolt fade
        if (bolt) {
          boltLife -= dt;
          const vis = boltLife > 0 && (boltLife > 0.2 || Math.sin(boltLife * 120) > -0.3);
          bolt.visible = vis; boltGlow.visible = vis;
          boltMat.opacity = Math.min(1, boltLife * 5);
          if (boltLife <= 0) { disposeBolt(); boltGlow.visible = false; }
        }
        // particles
        for (const p of parts) {
          if (p.life <= 0) continue;
          p.life -= dt;
          if (p.life <= 0) { p.s.visible = false; continue; }
          const k = 1 - p.life / p.max;
          p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 3));
          p.s.scale.setScalar(p.size * (1 + k * p.grow));
          p.s.material.opacity = (1 - k) * 0.9;
        }
      },
    };
    return api;
  }

  SR.World = { create, U };
})(window.SR = window.SR || {});
