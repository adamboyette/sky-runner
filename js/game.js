// Game loop: runner physics, cloud field generation, collectibles, critters, the storm meter, camera, HUD and screens.
(function () {
  const T = THREE, SR = window.SR, A = SR.Audio, MD = SR.Models;
  const $ = id => document.getElementById(id);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  // ---------- Renderer & world ----------
  const canvas = $('gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xffffff, 0.006);
  const camera = new T.PerspectiveCamera(62, 1, 0.1, 3200);
  const world = SR.World.create(scene);
  const U = world.U;
  MD.init();
  const thumbs = MD.thumbs();

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // ---------- State ----------
  const G = {
    mode: 'title', t: 0, score: 0, hops: 0, lives: 3, storm: 0, stormV: 0, stage: 0,
    best: +(localStorage.getItem('skyrunner-best') || 0), haul: {},
    lastSafe: null, safeY: 0, seaY: -55, wind: new T.Vector3(), windTarget: new T.Vector3(), windT: 0,
    shake: 0, nextBolt: 4, flashT: 99, flashAmp: 1, hintT: 0, fallT: 0, critterGrace: 0,
  };
  const P = { pos: new T.Vector3(), vel: new T.Vector3(), on: null, coyote: 0, jumpBuf: 0, airJumps: 1, face: 0, stun: 0, invuln: 0, flip: 0, phase: 0, squash: 0, jumpHeld: false };
  const cam = { yaw: 0, pitch: 0.36, dist: 9.5, pos: new T.Vector3(0, 6, 12), look: new T.Vector3(), lastInput: 0 };

  const runner = MD.runner();
  scene.add(runner.root);
  const shadow = world.makeShadow(); scene.add(shadow);

  const clouds = [], items = [], critters = [];

  // ---------- Clouds ----------
  function addCloud(x, y, z, R, move) {
    const grp = new T.Group(); grp.position.set(x, y, z); grp.scale.setScalar(0.01);
    grp.add(new T.Mesh(world.cloudGeometry(R), world.cloudMat));
    scene.add(grp);
    const c = { grp, bx: x, by: y, bz: z, x, y, z, R, r: R * 0.93, ph: rnd(0, 6.28), move, spawn: 0, dying: false, visited: false, dx: 0, dy: 0, dz: 0 };
    clouds.push(c);
    return c;
  }
  function removeCloud(c) {
    scene.remove(c.grp); c.grp.children[0].geometry.dispose();
    clouds.splice(clouds.indexOf(c), 1);
    for (let i = items.length - 1; i >= 0; i--) if (items[i].cloud === c) items.splice(i, 1);
  }
  function reach(c) { return c.r + (c.move ? c.move.amp : 0); }

  function pickProduct() {
    let w = 0; for (const p of MD.PRODUCTS) w += p.w + (p.effect === 'calm' ? G.storm * 25 : 0);
    let r = Math.random() * w;
    for (const p of MD.PRODUCTS) { r -= p.w + (p.effect === 'calm' ? G.storm * 25 : 0); if (r <= 0) return p; }
    return MD.PRODUCTS[0];
  }
  function addItem(prod, parent, x, y, z) {
    const g = new T.Group(), obj = MD.make(prod.id);
    g.add(world.makeHalo()); g.add(obj);
    g.position.set(x, y, z);
    (parent ? parent.grp : scene).add(g);
    items.push({ g, obj, prod, cloud: parent, ph: rnd(0, 6.28) });
  }

  function spawnClouds(force) {
    const diff = Math.min(1, G.hops / 90);
    const near = clouds.filter(c => !c.dying && d2(c.bx, c.bz, P.pos.x, P.pos.z) < 72);
    let tries = 0;
    while (near.length < 34 && tries++ < (force ? 400 : 30)) {
      let tot = 0;
      const ws = near.map(c => { const w = 1 + d2(c.bx, c.bz, P.pos.x, P.pos.z) ** 2; tot += w; return w; });
      let r = Math.random() * tot, par = near[0];
      for (let i = 0; i < near.length; i++) { r -= ws[i]; if (r <= 0) { par = near[i]; break; } }
      const R = rnd(2.5, 4.6) * (1 - diff * 0.25);
      const ang = rnd(0, Math.PI * 2);
      const gap = rnd(2.0, 4.2) + diff * 2.0;
      const dist = reach(par) + R + gap;
      const x = par.bx + Math.cos(ang) * dist, z = par.bz + Math.sin(ang) * dist;
      const y = clamp(par.by + rnd(-2.4, 2.6), G.safeY - 9, G.safeY + 12);
      if (d2(x, z, P.pos.x, P.pos.z) > 74) continue;
      const move = Math.random() < 0.12 + diff * 0.2 && clouds.length > 4 ? { ax: Math.cos(ang + 1.57), az: Math.sin(ang + 1.57), amp: rnd(1.5, 3.2), sp: rnd(0.5, 0.9), ph: rnd(0, 6.28) } : null;
      const myReach = R + (move ? move.amp : 0);
      if (clouds.some(c => d2(c.bx, c.bz, x, z) < reach(c) + myReach + 1.4 && Math.abs(c.by - y) < 7)) continue;
      const c = addCloud(x, y, z, R, move);
      near.push(c);
      if (Math.random() < 0.55) addItem(pickProduct(), c, rnd(-0.3, 0.3) * R, 1.35, rnd(-0.3, 0.3) * R);
      else if (Math.random() < 0.35) {
        const mx = (par.bx + x) / 2, mz = (par.bz + z) / 2, my = Math.max(par.by, y) + 3.2;
        addItem(pickProduct(), null, mx, my, mz);
      }
    }
  }

  function updateClouds(dt) {
    const sv = G.stormV;
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      let x = c.bx, z = c.bz;
      if (c.move) { const s = Math.sin(G.t * c.move.sp + c.move.ph) * c.move.amp; x += c.move.ax * s; z += c.move.az * s; }
      x += Math.sin(G.t * 0.9 + c.ph) * sv * 0.7; z += Math.cos(G.t * 0.7 + c.ph * 1.3) * sv * 0.7;
      const y = c.by + Math.sin(G.t * (0.8 + sv * 1.6) + c.ph) * (0.12 + sv * 0.6);
      c.dx = x - c.x; c.dy = y - c.y; c.dz = z - c.z; c.x = x; c.y = y; c.z = z;
      c.grp.position.set(x, y, z);
      c.grp.rotation.set(Math.cos(G.t * 1.1 + c.ph) * sv * 0.06, 0, Math.sin(G.t * 1.3 + c.ph) * sv * 0.06);
      const far = d2(c.bx, c.bz, P.pos.x, P.pos.z) > 92 && c !== P.on && c !== G.lastSafe;
      if (far) c.dying = true;
      c.spawn = clamp(c.spawn + (c.dying ? -2 : 1.5) * dt, 0, 1);
      const k = c.spawn, eb = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      c.grp.scale.setScalar(Math.max(0.01, c.dying ? k : eb));
      if (c.dying && c.spawn <= 0) removeCloud(c);
    }
  }

  // ---------- Critters ----------
  function spawnCritter() {
    const shark = Math.random() < 0.55;
    if (shark) {
      const m = MD.blahaj(); m.root.scale.setScalar(1.6); scene.add(m.root);
      const a = rnd(0, 6.28);
      const pos = new T.Vector3(P.pos.x + Math.cos(a) * 38, G.safeY + rnd(0.5, 4), P.pos.z + Math.sin(a) * 38);
      critters.push({ type: 'shark', m, pos, vel: new T.Vector3(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(4), state: 'roam', t: 0, cd: rnd(1, 3), heading: a + Math.PI, r: 0.9 });
    } else {
      const cand = clouds.filter(c => !c.dying && c !== P.on && d2(c.x, c.z, P.pos.x, P.pos.z) > 12 && d2(c.x, c.z, P.pos.x, P.pos.z) < 45);
      if (!cand.length) return;
      const home = cand[(Math.random() * cand.length) | 0];
      const m = MD.puffin(); m.root.scale.setScalar(1.25); scene.add(m.root);
      critters.push({ type: 'puffin', m, home, pos: new T.Vector3(home.x, home.y + 1.5, home.z), vel: new T.Vector3(), state: 'orbit', t: 0, cd: rnd(1, 3), ang: rnd(0, 6.28), r: 0.65 });
    }
  }
  function removeCritter(cr) { scene.remove(cr.m.root); critters.splice(critters.indexOf(cr), 1); }

  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), vPc = new T.Vector3(), vToP = new T.Vector3();
  function updateCritters(dt) {
    const want = G.hops < 3 ? 0 : Math.min(8, 1 + Math.floor(G.hops / 12) + Math.round(G.stormV * 3));
    G.critterGrace -= dt;
    if (critters.length < want && G.critterGrace <= 0 && G.mode === 'play') { spawnCritter(); G.critterGrace = rnd(1.5, 4); }
    const pc = vPc.copy(P.pos); pc.y += 0.9;
    const speedK = 1 + G.stormV * 0.5;
    for (let i = critters.length - 1; i >= 0; i--) {
      const cr = critters[i], m = cr.m;
      cr.t += dt; cr.cd -= dt;
      const toP = vToP.copy(pc).sub(cr.pos), dist = toP.length();
      const canHunt = G.mode === 'play' && P.invuln <= 0;
      if (cr.type === 'shark') {
        if (cr.state === 'roam') {
          cr.heading += Math.sin(G.t * 0.5 + i) * dt * 0.8;
          if (dist > 40) cr.heading = Math.atan2(toP.z, toP.x);
          cr.vel.lerp(tmp.set(Math.cos(cr.heading), clamp((G.safeY + 2 - cr.pos.y) * 0.3, -1, 1), Math.sin(cr.heading)).multiplyScalar(4 * speedK), 1 - Math.exp(-dt * 2));
          if (canHunt && dist < 18 && cr.cd <= 0) { cr.state = 'notice'; cr.t = 0; A.eep(); }
        } else if (cr.state === 'notice') {
          cr.vel.multiplyScalar(Math.exp(-dt * 6));
          cr.vel.addScaledVector(tmp.copy(toP).normalize(), dt * 0.5);
          if (cr.t > 0.7) {
            cr.state = 'dash'; cr.t = 0;
            cr.vel.copy(pc).addScaledVector(P.vel, 0.3).sub(cr.pos).normalize().multiplyScalar(17 * speedK);
          }
        } else if (cr.state === 'dash') {
          if (cr.t > 1.2) { cr.state = 'roam'; cr.cd = rnd(3, 5) / speedK; cr.heading = Math.atan2(cr.vel.z, cr.vel.x); }
        }
        cr.pos.addScaledVector(cr.vel, dt);
        if (cr.vel.lengthSq() > 0.01) {
          const look = cr.state === 'notice' ? tmp.copy(pc) : tmp.copy(cr.pos).add(cr.vel);
          m.root.lookAt(look);
        }
        const wag = cr.state === 'dash' ? 16 : cr.state === 'notice' ? 24 : 6;
        m.tail.rotation.y = Math.sin(G.t * wag) * 0.45;
        m.body.rotation.z = cr.state === 'notice' ? Math.sin(G.t * 30) * 0.12 : Math.sin(G.t * 2 + i) * 0.08;
        m.body.position.y = Math.sin(G.t * 2.2 + i) * 0.08;
      } else {
        const h = cr.home;
        if (!clouds.includes(h) || h.dying) { cr.state = 'leave'; }
        if (cr.state === 'orbit') {
          cr.ang += dt * 0.9 * speedK;
          const R = h.r + 1.2;
          tmp.set(h.x + Math.cos(cr.ang) * R, h.y + 1.4 + Math.sin(G.t * 2 + i) * 0.35, h.z + Math.sin(cr.ang) * R);
          cr.pos.lerp(tmp, 1 - Math.exp(-dt * 4));
          m.root.lookAt(tmp2.set(h.x + Math.cos(cr.ang + 0.3) * R, cr.pos.y, h.z + Math.sin(cr.ang + 0.3) * R));
          if (canHunt && dist < 9 && Math.abs(pc.y - cr.pos.y) < 3.5 && cr.cd <= 0) { cr.state = 'swoop'; cr.t = 0; A.eep(); cr.vel.copy(toP).normalize().multiplyScalar(11 * speedK); }
        } else if (cr.state === 'swoop') {
          cr.pos.addScaledVector(cr.vel, dt);
          m.root.lookAt(tmp.copy(cr.pos).add(cr.vel));
          if (cr.t > 0.9) { cr.state = 'orbit'; cr.cd = rnd(2.5, 4); }
        } else {
          cr.pos.y += dt * 6; cr.pos.x += dt * 4;
          if (cr.t > 4) { removeCritter(cr); continue; }
        }
        const flap = Math.sin(G.t * (cr.state === 'swoop' ? 30 : 18) + i);
        m.wings[0].rotation.z = -0.3 - flap * 0.7; m.wings[1].rotation.z = 0.3 + flap * 0.7;
      }
      m.root.position.copy(cr.pos);
      if (d2(cr.pos.x, cr.pos.z, P.pos.x, P.pos.z) > 95) { removeCritter(cr); continue; }
      // Bump!
      if (G.mode === 'play' && P.invuln <= 0 && cr.pos.distanceTo(pc) < cr.r + 0.75) {
        const dir = tmp.copy(pc).sub(cr.pos); dir.y = 0;
        if (dir.lengthSq() < 0.01) dir.set(cr.vel.x, 0, cr.vel.z);
        dir.normalize();
        const k = cr.type === 'shark' ? 15 : 11;
        P.vel.x = dir.x * k; P.vel.z = dir.z * k; P.vel.y = 7;
        P.on = null; P.stun = 0.55; P.invuln = 1.1; P.airJumps = 1;
        G.shake = 0.6; A.hit();
        world.emitPuff(pc, 8);
        cr.vel.multiplyScalar(-0.4);
        if (cr.type === 'shark') { cr.state = 'roam'; cr.cd = 3; } else { cr.state = 'orbit'; cr.cd = 3; }
        banner(cr.type === 'shark' ? 'Bonk! BLÅHAJ says hej 🦈' : 'Bump! A puffin wanted a cuddle');
      }
    }
  }

  // ---------- Input ----------
  const keys = {};
  let padJumpPrev = false, padStartPrev = false;
  addEventListener('keydown', e => {
    A.init();
    if (G.mode === 'trivia' && SR.Trivia.key(e)) { e.preventDefault(); return; }
    keys[e.code] = true;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if ((e.code === 'Space' || e.code === 'KeyK') && G.mode === 'play') { P.jumpBuf = 0.14; }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (G.mode === 'play' || G.mode === 'falling') pause(); else if (G.mode === 'paused') resume(); }
    if (e.code === 'KeyM') banner(A.toggleMute() ? 'Sound off' : 'Sound on');
    if ((e.code === 'Enter' || e.code === 'Space') && (G.mode === 'title' || G.mode === 'over')) { e.preventDefault(); startGame(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.mode === 'play') pause(); });

  let drag = null;
  canvas.addEventListener('pointerdown', e => { A.init(); drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    cam.yaw -= (e.clientX - drag.x) * 0.006; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, 0.05, 1.15);
    drag.x = e.clientX; drag.y = e.clientY; cam.lastInput = G.t;
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', e => { cam.dist = clamp(cam.dist + e.deltaY * 0.01, 6, 18); e.preventDefault(); }, { passive: false });

  function readInput(dt) {
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let jumpHeld = !!(keys.Space || keys.KeyK);
    if (keys.KeyQ) { cam.yaw += 2 * dt; cam.lastInput = G.t; }
    if (keys.KeyE) { cam.yaw -= 2 * dt; cam.lastInput = G.t; }
    const pad = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p) : null;
    if (pad) {
      const dz = v => Math.abs(v) < 0.15 ? 0 : v;
      ix += dz(pad.axes[0]); iz -= dz(pad.axes[1]);
      if (pad.buttons[14] && pad.buttons[14].pressed) ix -= 1; if (pad.buttons[15] && pad.buttons[15].pressed) ix += 1;
      if (pad.buttons[12] && pad.buttons[12].pressed) iz += 1; if (pad.buttons[13] && pad.buttons[13].pressed) iz -= 1;
      if (Math.abs(dz(pad.axes[2])) + Math.abs(dz(pad.axes[3]))) { cam.yaw -= dz(pad.axes[2]) * 2.4 * dt; cam.pitch = clamp(cam.pitch + dz(pad.axes[3]) * 1.5 * dt, 0.05, 1.15); cam.lastInput = G.t; }
      const j = pad.buttons[0].pressed;
      if (j && !padJumpPrev) {
        A.init();
        if (G.mode === 'play') P.jumpBuf = 0.14; else if (G.mode === 'title' || G.mode === 'over') startGame();
      }
      padJumpPrev = j; jumpHeld = jumpHeld || j;
      const st = pad.buttons[9] && pad.buttons[9].pressed;
      if (st && !padStartPrev) { if (G.mode === 'play') pause(); else if (G.mode === 'paused') resume(); }
      padStartPrev = st;
    }
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    return { x: rx * ix + fx * iz, z: rz * ix + fz * iz, mag: Math.min(1, len), jumpHeld };
  }

  // ---------- Player ----------
  const GRAV = 30, RUN = 9;
  function updatePlayer(dt, inp) {
    P.jumpBuf -= dt; P.coyote -= dt; P.stun -= dt; P.invuln -= dt;
    const ctrl = P.stun > 0 ? 0.15 : 1;
    const grounded = !!P.on;
    const accel = (grounded ? 14 : 7) * ctrl;
    P.vel.x += (inp.x * RUN - P.vel.x) * (1 - Math.exp(-accel * dt));
    P.vel.z += (inp.z * RUN - P.vel.z) * (1 - Math.exp(-accel * dt));
    P.vel.addScaledVector(G.wind, dt * (grounded ? 0.3 : 1));

    if (P.jumpBuf > 0 && (grounded || P.coyote > 0)) {
      P.vel.y = 13; P.on = null; P.coyote = 0; P.jumpBuf = 0; P.airJumps = 1; P.squash = -0.25;
      A.jump(); world.emitPuff(P.pos, 6);
    } else if (P.jumpBuf > 0 && !grounded && P.airJumps > 0 && P.stun <= 0.3) {
      P.vel.y = 11.5; P.airJumps--; P.jumpBuf = 0; P.flip = 1;
      if (inp.mag > 0.1) { P.vel.x = inp.x * RUN * 1.15; P.vel.z = inp.z * RUN * 1.15; }
      A.djump(); world.emitSpark(P.pos, 10);
    }

    const prevY = P.pos.y;
    if (P.on) {
      const c = P.on;
      P.pos.x += c.dx; P.pos.z += c.dz;
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
      P.vel.y = 0;
      if (d2(P.pos.x, P.pos.z, c.x, c.z) > c.r || !clouds.includes(c)) { P.on = null; P.coyote = 0.12; }
      else P.pos.y = c.y;
    } else {
      const g = P.vel.y > 0 && inp.jumpHeld ? GRAV * 0.72 : GRAV;
      P.vel.y = Math.max(-45, P.vel.y - g * dt);
      P.pos.addScaledVector(P.vel, dt);
      if (P.vel.y <= 0) {
        for (const c of clouds) {
          if (c.spawn < 0.5) continue;
          const top = c.y, prevTop = c.y - c.dy;
          if (prevY >= prevTop - 0.05 && P.pos.y <= top && d2(P.pos.x, P.pos.z, c.x, c.z) <= c.r) { land(c); break; }
        }
      }
    }

    const hs = Math.hypot(P.vel.x, P.vel.z);
    if (hs > 0.5) {
      const target = Math.atan2(P.vel.x, P.vel.z);
      let d = target - P.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      P.face += d * (1 - Math.exp(-dt * 12));
    }

    // You've missed when you're well below every cloud around you.
    let floor = G.safeY;
    for (const c of clouds) if (c.y < floor && d2(c.x, c.z, P.pos.x, P.pos.z) < 40) floor = c.y;
    G.floorY = floor;
    if (G.mode === 'play' && P.pos.y < floor - 7) startFall();
  }

  function land(c) {
    const impact = -P.vel.y;
    P.on = c; P.pos.y = c.y; P.vel.y = 0; P.airJumps = 1; P.flip = 0;
    P.squash = Math.min(0.35, impact * 0.012);
    G.lastSafe = c; G.safeY = c.by;
    if (impact > 4) { A.land(); world.emitPuff(P.pos, 8); }
    if (!c.visited) {
      c.visited = true; G.hops++;
      addScore(10);
      G.storm = Math.max(0, G.storm - 0.012);
    }
  }

  function animateRunner(dt) {
    const r = runner, hs = Math.hypot(P.vel.x, P.vel.z);
    r.root.position.copy(P.pos);
    r.root.rotation.y = P.face;
    P.squash += (0 - P.squash) * (1 - Math.exp(-dt * 10));
    r.rig.scale.set(1 + P.squash * 0.5, 1 - P.squash, 1 + P.squash * 0.5);
    if (P.on) {
      P.phase += dt * hs * 1.5;
      const sw = Math.sin(P.phase) * Math.min(1, hs / 6);
      r.legL.rotation.x = sw * 0.9; r.legR.rotation.x = -sw * 0.9;
      r.armL.rotation.x = -sw * 0.8; r.armR.rotation.x = sw * 0.8;
      r.armL.rotation.z = -0.1; r.armR.rotation.z = 0.1;
      r.rig.position.y = 0.9 + Math.abs(Math.cos(P.phase)) * 0.06 * Math.min(1, hs / 6);
      r.rig.rotation.x = 0;
    } else {
      const up = P.vel.y > 0;
      r.legL.rotation.x = up ? -0.9 : 0.3; r.legR.rotation.x = up ? 0.4 : -0.5;
      r.armL.rotation.z = -2.4 + Math.sin(G.t * 10) * 0.2; r.armR.rotation.z = 2.4 - Math.sin(G.t * 10) * 0.2;
      r.armL.rotation.x = r.armR.rotation.x = 0;
      r.rig.position.y = 0.9;
      if (P.flip > 0) { P.flip = Math.max(0, P.flip - dt * 2.3); r.rig.rotation.x = (1 - P.flip) * Math.PI * 2; }
      else r.rig.rotation.x = 0;
      if (P.stun > 0) r.rig.rotation.z = Math.sin(G.t * 25) * 0.3; else r.rig.rotation.z = 0;
    }
    r.root.visible = !(P.invuln > 0 && G.mode === 'play' && Math.sin(G.t * 40) > 0.3);

    // blob shadow on the cloud below
    let best = null;
    for (const c of clouds) {
      if (c.y > P.pos.y + 0.1 || d2(P.pos.x, P.pos.z, c.x, c.z) > c.r) continue;
      if (!best || c.y > best.y) best = c;
    }
    shadow.visible = !!best;
    if (best) {
      const h = P.pos.y - best.y;
      shadow.position.set(P.pos.x, best.y + 0.24, P.pos.z);
      shadow.scale.setScalar(clamp(1 - h * 0.05, 0.45, 1));
      shadow.material.opacity = clamp(1 - h * 0.06, 0.25, 1);
    }
  }

  // ---------- Items ----------
  function updateItems(dt) {
    const pc = tmp.copy(P.pos); pc.y += 0.9;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.obj.rotation.y += dt * 1.3;
      it.obj.position.y = Math.sin(G.t * 2 + it.ph) * 0.15;
      it.g.getWorldPosition(tmp2);
      it.g.visible = tmp2.distanceTo(camera.position) > 3.5;
      if (!it.cloud && d2(it.g.position.x, it.g.position.z, P.pos.x, P.pos.z) > 100) { scene.remove(it.g); items.splice(i, 1); continue; }
      if (G.mode !== 'play') continue;
      if (tmp2.distanceTo(pc) < 1.4) {
        (it.cloud ? it.cloud.grp : scene).remove(it.g);
        items.splice(i, 1);
        collect(it.prod, tmp2);
      }
    }
  }
  function collect(prod, at) {
    addScore(prod.pts);
    G.haul[prod.id] = (G.haul[prod.id] || 0) + 1;
    world.emitSpark(at, 22);
    let extra = '';
    if (prod.effect === 'life' && G.lives < 5) { G.lives++; renderLives(); A.life(); extra = '+1 life'; }
    else if (prod.effect === 'calm') { G.storm = Math.max(0, G.storm - 0.25); A.calm(); extra = 'Fika break! The storm calms'; }
    else A.collect();
    toast(prod, extra);
  }

  // ---------- Storm ----------
  const STAGES = [
    { at: 0, icon: '☀️', label: 'Sunny skies' },
    { at: 0.15, icon: '⛅', label: 'Getting cloudy' },
    { at: 0.4, icon: '🌥️', label: 'Turbulence!' },
    { at: 0.7, icon: '⛈️', label: 'Thunderstorm!' },
  ];
  function updateStorm(dt) {
    if (G.mode === 'play') G.storm = Math.max(0, G.storm - dt * 0.004);
    G.stormV += (G.storm - G.stormV) * (1 - Math.exp(-dt * 0.9));
    const s = G.stormV;

    G.windT -= dt;
    if (G.windT <= 0) {
      const a = rnd(0, 6.28), k = s * rnd(2, 7);
      G.windTarget.set(Math.cos(a) * k, 0, Math.sin(a) * k);
      G.windT = rnd(1.5, 4);
    }
    G.wind.lerp(G.windTarget, 1 - Math.exp(-dt * 1.5));

    // lightning: in-cloud flickers when turbulent, full bolts in a storm
    if (s > 0.25) {
      G.nextBolt -= dt;
      if (G.nextBolt <= 0) {
        const fwd = tmp.set(-Math.sin(cam.yaw + rnd(-1, 1)), 0, -Math.cos(cam.yaw + rnd(-1, 1)));
        const dist = rnd(25, 90);
        const p = tmp2.copy(P.pos).addScaledVector(fwd, dist);
        if (s > 0.5 && Math.random() < 0.7) {
          world.strike(new T.Vector3(p.x, P.pos.y + 70, p.z), new T.Vector3(p.x + rnd(-10, 10), G.seaY, p.z + rnd(-10, 10)));
          G.flashAmp = 1; G.shake = Math.max(G.shake, 0.25 * (1 - dist / 120));
        } else G.flashAmp = 0.55;
        p.y = P.pos.y + rnd(-6, 8);
        U.uFlashPos.value.copy(p);
        G.flashT = 0;
        A.thunder(dist);
        G.nextBolt = rnd(1.5, 6) * (1.4 - s);
      }
    }
    G.flashT += dt;
    const f = G.flashT, fl = f < 0.06 ? 1 : f < 0.12 ? 0.3 : f < 0.18 ? 0.85 : 0.85 * Math.exp(-(f - 0.18) * 6);
    U.uFlash.value = fl * G.flashAmp;
    $('flash').style.opacity = (U.uFlash.value * 0.22).toFixed(3);
    world.setWeather(s);
    A.tick(s);

    // HUD
    let st = 0; for (let i = 0; i < STAGES.length; i++) if (G.storm >= STAGES[i].at) st = i;
    if (st !== G.stage && G.mode === 'play') {
      banner(st > G.stage ? (st === 3 ? 'Thunderstorm! Hold on tight ⚡' : st === 2 ? 'Turbulence ahead!' : 'It’s getting cloudy…') : 'The skies are clearing ☀️');
    }
    G.stage = st;
    $('wxIcon').textContent = STAGES[st].icon; $('wxLabel').textContent = STAGES[st].label;
    $('wxFill').style.width = (G.storm * 100).toFixed(1) + '%';
  }

  // ---------- Falling & trivia ----------
  function startFall() {
    G.mode = 'falling'; G.fallT = 0;
    A.fall();
    G.storm = Math.min(1, G.storm + 0.28);
  }
  function updateFall(dt) {
    G.fallT += dt;
    $('fade').style.opacity = clamp((G.fallT - 0.6) / 0.6, 0, 0.85);
    if (G.fallT > 1.5) openTrivia();
  }
  function openTrivia() {
    G.mode = 'trivia';
    $('hud').classList.add('hidden');
    show('scr-trivia');
    SR.Trivia.ask({
      thumbs, lives: G.lives,
      onAnswer(ok) {
        if (ok) A.correct(); else { A.wrong(); G.lives--; renderLives(); }
        return G.lives;
      },
      onContinue(ok) {
        A.click();
        if (ok) respawn();
        else if (G.lives > 0) SR.Trivia.ask({ thumbs, lives: G.lives, onAnswer: this.onAnswer, onContinue: this.onContinue });
        else gameOver();
      },
    });
  }
  function respawn() {
    hide('scr-trivia'); $('hud').classList.remove('hidden');
    $('fade').style.opacity = 0;
    let c = G.lastSafe && clouds.includes(G.lastSafe) ? G.lastSafe : null;
    if (!c) { let bd = 1e9; for (const k of clouds) { const d = d2(k.x, k.z, P.pos.x, P.pos.z) + Math.abs(k.y - G.safeY) * 3; if (d < bd && !k.dying) { bd = d; c = k; } } }
    c.dying = false;
    P.pos.set(c.x, c.y + 4, c.z); P.vel.set(0, 0, 0); P.on = null; P.invuln = 2.5; P.stun = 0; P.flip = 0;
    G.safeY = c.by; G.lastSafe = c;
    for (let i = critters.length - 1; i >= 0; i--) if (critters[i].pos.distanceTo(P.pos) < 14) removeCritter(critters[i]);
    G.critterGrace = 3;
    cam.look.copy(P.pos);
    G.mode = 'play';
    banner('Back in the sky!');
  }

  // ---------- HUD helpers ----------
  function addScore(n) { G.score += n; $('score').textContent = G.score; $('hops').textContent = G.hops; }
  function renderLives() {
    const el = $('lives'); el.innerHTML = '';
    for (let i = 0; i < Math.max(3, G.lives); i++) {
      const d = document.createElement('div'); d.className = 'life' + (i < G.lives ? '' : ' lost'); d.textContent = '♥'; el.appendChild(d);
    }
  }
  function toast(prod, extra) {
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `<img src="${thumbs[prod.id]}" alt=""><div><div><span class="pts">+${prod.pts}</span> <span class="nm"></span></div><div class="ds"></div></div>`;
    el.querySelector('.nm').textContent = prod.name;
    el.querySelector('.ds').textContent = extra || prod.desc;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 2700);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  }
  function banner(text) {
    const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  const show = id => $(id).classList.add('show');
  const hide = id => $(id).classList.remove('show');

  // ---------- Game flow ----------
  function resetWorld() {
    while (clouds.length) removeCloud(clouds[0]);
    for (const it of items) (it.cloud ? it.cloud.grp : scene).remove(it.g);
    items.length = 0;
    while (critters.length) removeCritter(critters[0]);
    Object.assign(G, { score: 0, hops: 0, lives: 3, storm: 0, stormV: 0, stage: 0, haul: {}, safeY: 0, critterGrace: 0, nextBolt: 4 });
    Object.assign(P, { on: null, coyote: 0, jumpBuf: 0, airJumps: 1, face: Math.PI, stun: 0, invuln: 0, flip: 0, squash: 0 });
    P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
    const start = addCloud(0, 0, 0, 5.5, null); start.visited = true; start.spawn = 1;
    G.lastSafe = start; P.on = start;
    spawnClouds(true);
    for (const c of clouds) c.spawn = 1;
  }
  function startGame() {
    A.init(); A.click();
    ['scr-title', 'scr-over', 'scr-pause', 'scr-trivia'].forEach(hide);
    resetWorld();
    cam.yaw = 0; cam.pitch = 0.36;
    $('hud').classList.remove('hidden'); $('fade').style.opacity = 0;
    addScore(0); renderLives();
    $('hint').style.opacity = 1; G.hintT = 9;
    G.mode = 'play';
  }
  function pause() { G.mode = 'paused'; show('scr-pause'); }
  function resume() { hide('scr-pause'); G.mode = P.pos.y < (G.floorY ?? G.safeY) - 7 ? 'falling' : 'play'; }
  function gameOver() {
    G.mode = 'over';
    hide('scr-trivia'); $('hud').classList.add('hidden'); $('fade').style.opacity = 0;
    const isBest = G.score > G.best;
    if (isBest) { G.best = G.score; localStorage.setItem('skyrunner-best', G.best); }
    $('finalScore').textContent = G.score;
    $('finalBest').innerHTML = isBest ? '🎉 New best score!' : `Best score <b>${G.best}</b>`;
    const h = $('haul'); h.innerHTML = '';
    for (const p of MD.PRODUCTS) if (G.haul[p.id]) {
      const d = document.createElement('div'); d.className = 'it'; d.title = p.name;
      d.innerHTML = `<img src="${thumbs[p.id]}" alt=""><span>×${G.haul[p.id]}</span>`; h.appendChild(d);
    }
    if (!h.children.length) h.innerHTML = '<span class="muted">No furnishings collected this time.</span>';
    show('scr-over');
    // calm the sky behind the results screen
    G.storm = 0;
  }
  function toTitle() {
    ['scr-over', 'scr-pause', 'scr-trivia'].forEach(hide);
    $('hud').classList.add('hidden'); $('fade').style.opacity = 0;
    $('bestTitle').textContent = G.best;
    resetWorld();
    G.mode = 'title'; show('scr-title');
  }
  $('btnPlay').onclick = startGame;
  $('btnAgain').onclick = startGame;
  $('btnResume').onclick = resume;
  $('btnQuit').onclick = toTitle;

  // ---------- Camera ----------
  function updateCamera(dt) {
    const target = tmp.copy(P.pos); target.y += 1.3;
    if (G.mode === 'title' || G.mode === 'over') {
      cam.yaw += dt * 0.08;
      target.set(0, 1.5, 0);
    }
    if (G.mode === 'falling' || G.mode === 'trivia') target.y = Math.max(target.y, G.safeY - 3);
    cam.look.lerp(target, 1 - Math.exp(-dt * 10));
    const want = tmp2.set(
      cam.look.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
      cam.look.y + Math.sin(cam.pitch) * cam.dist,
      cam.look.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
    cam.pos.lerp(want, 1 - Math.exp(-dt * 8));
    camera.position.copy(cam.pos);
    G.shake = Math.max(0, G.shake - dt * 1.5);
    const sh = G.shake * G.shake * 0.6 + G.stormV * 0.03;
    camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh;
    camera.lookAt(cam.look);
  }

  // ---------- Main loop ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
    if (G.mode !== 'paused') {
      G.t += dt;
      const inp = readInput(dt);
      if (G.mode === 'play' || G.mode === 'falling') updatePlayer(dt, inp);
      if (G.mode === 'falling') updateFall(dt);
      if (G.mode === 'play') spawnClouds(false);
      updateClouds(dt);
      updateItems(dt);
      updateCritters(dt);
      updateStorm(dt);
      animateRunner(dt);
      G.seaY += ((G.safeY - 55) - G.seaY) * (1 - Math.exp(-dt * 0.5));
      if (G.hintT > 0) { G.hintT -= dt; if (G.hintT <= 0) $('hint').style.opacity = 0; }
    } else readInput(0);
    updateCamera(G.mode === 'paused' ? 0 : dt);
    world.update(G.mode === 'paused' ? 0 : dt, G.t, camera.position, G.seaY, G.wind);
    renderer.render(scene, camera);
  }

  // expose for debugging in the console
  SR.debug = { G, P, clouds, critters, items, setStorm(s) { G.storm = s; } };

  toTitle();
  requestAnimationFrame(frame);
})();
