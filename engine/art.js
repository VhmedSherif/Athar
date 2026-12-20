// Illustration library. Every drawer is pure: (ctx, s, d, t, P) -> pixels, where
// s = the element's state at time t (numbers already tweened), d = draw-in progress 0..1,
// t = clip time (for idle motion), P = palette. Nothing here reads the clock or Math.random.
(function () {
  const TAU = Math.PI * 2, rad = a => a * Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = k => 1 - Math.pow(1 - clamp(k), 3);
  const easeInOut = k => { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };

  function rng(seed) {   // mulberry32, seeded from a string or number
    let h = 1779033703;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = h << 13 | h >>> 19;
    return () => { h = h + 0x6D2B79F5 | 0; let x = Math.imul(h ^ h >>> 15, 1 | h); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  }
  function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  const rgba = (h, a = 1) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
  const mix = (h1, h2, k) => { const a = hexRgb(h1), b = hexRgb(h2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], k)).toString(16).padStart(2, '0')).join(''); };
  const col = (P, c, fb = 'ink') => (c && P[c]) || c || P[fb];

  function glowDot(ctx, x, y, r, color, a) {
    if (a <= 0.001 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(.35, rgba(color, a * .45)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // stroke the current path with a draw-on reveal; L is an over-estimate of the path length
  function drawOn(ctx, d, L) { if (d < 1) ctx.setLineDash([Math.max(0.01, L * d), L * 2]); ctx.stroke(); ctx.setLineDash([]); }
  function strokeStyle(ctx, color, w, glow, P) {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (glow && P.glow) { ctx.shadowColor = color; ctx.shadowBlur = 18 * glow; } else ctx.shadowBlur = 0;
  }

  // ---------------- stick figure ----------------
  // angles in degrees. torso: spine lean from vertical (+ = toward facing). arms are relative to the torso,
  // fa relative to the upper arm. legs: th from straight down (+ = forward), sh relative to the thigh.
  const POSES = {
    stand:   { torso: 2,   neck: 0,   a1: [10, 8],    a2: [-8, 6],    l1: [5, -3],    l2: [-4, -2] },
    sad:     { torso: 14,  neck: 30,  a1: [3, 4],     a2: [-3, 3],    l1: [4, -3],    l2: [-3, -2] },
    bow:     { torso: 10,  neck: 38,  a1: [8, 25],    a2: [4, 28],    l1: [3, -2],    l2: [-3, -2] },
    proud:   { torso: -7,  neck: -20, a1: [-28, 70],  a2: [-34, 72],  l1: [9, -2],    l2: [-9, -2] },
    lookup:  { torso: -3,  neck: -28, a1: [8, 6],     a2: [-6, 6],    l1: [5, -3],    l2: [-4, -2] },
    dua:     { torso: 0,   neck: -12, a1: [38, 108],  a2: [30, 112],  l1: [4, -3],    l2: [-4, -2] },
    pray:    { torso: 0,   neck: 6,   a1: [14, 112],  a2: [10, 110],  l1: [4, -2],    l2: [-4, -2] },
    armsup:  { torso: -4,  neck: -16, a1: [165, 6],   a2: [150, 10],  l1: [6, -3],    l2: [-6, -2] },
    point:   { torso: 4,   neck: 0,   a1: [86, 0],    a2: [-6, 8],    l1: [6, -3],    l2: [-5, -2] },
    reach:   { torso: 10,  neck: 0,   a1: [66, 18],   a2: [56, 24],   l1: [7, -3],    l2: [-6, -2] },
    give:    { torso: 6,   neck: 6,   a1: [55, 40],   a2: [45, 45],   l1: [6, -3],    l2: [-5, -2] },
    think:   { torso: 3,   neck: 10,  a1: [22, 150],  a2: [-8, 20],   l1: [4, -2],    l2: [-4, -2] },
    trip:    { torso: 42,  neck: 8,   a1: [84, 10],   a2: [62, 22],   l1: [32, -42],  l2: [-38, -28] },
    fallen:  { torso: 98,  neck: 20,  a1: [-70, 10],  a2: [-80, 10],  l1: [70, -60],  l2: [55, -40] },
    kneel:   { torso: 3,   neck: 8,   a1: [22, 58],   a2: [16, 60],   l1: [88, -168], l2: [84, -166] },
    kneeldua:{ torso: 0,   neck: -8,  a1: [40, 104],  a2: [32, 110],  l1: [88, -168], l2: [84, -166] },
    sujood:  { torso: 112, neck: 12,  a1: [-96, -8],  a2: [-100, -6], l1: [8, -98],   l2: [4, -96] },
    ruku:    { torso: 88,  neck: 4,   a1: [-80, 2],   a2: [-84, 2],   l1: [2, 0],     l2: [-2, 0] },
    sit:     { torso: 2,   neck: 6,   a1: [24, 50],   a2: [18, 54],   l1: [82, -150], l2: [74, -140] },
    open:    { torso: 0,   neck: 0,   a1: [42, 12],   a2: [-42, -12], l1: [11, -2],   l2: [-11, 2] },
    walk:    { torso: 5,   neck: 0,   a1: [10, 8],    a2: [-8, 6],    l1: [5, -3],    l2: [-4, -2] },
    carry:   { torso: 2,   neck: 4,   a1: [152, -44], a2: [-6, 6],    l1: [5, -3],    l2: [-4, -2] },   // one hand up holding a bier on the shoulder
    read:    { torso: 8,   neck: 22,  a1: [30, 70],   a2: [24, 74],   l1: [88, -168], l2: [84, -166] }, // kneeling, hands at a book, head bowed
  };
  const poseKeys = ['torso', 'neck'], limbKeys = ['a1', 'a2', 'l1', 'l2'];
  function lerpPose(a, b, k) {
    const o = {};
    for (const key of poseKeys) o[key] = lerp(a[key], b[key], k);
    for (const key of limbKeys) o[key] = [lerp(a[key][0], b[key][0], k), lerp(a[key][1], b[key][1], k)];
    return o;
  }
  const v = (a, dir) => [Math.sin(rad(a)) * dir, Math.cos(rad(a))];

  function figureJoints(pose, s, dir, walkPhase, walkAmt, breath) {
    const TH = 70 * s, SH = 68 * s, T = 108 * s * (1 + breath), UA = 56 * s, FA = 52 * s, R = 25 * s;
    const p = JSON.parse(JSON.stringify(pose));
    if (walkAmt > 0) {   // procedural walk cycle blended on top of the pose
      const sw = Math.sin(walkPhase), sw2 = Math.sin(walkPhase + Math.PI);
      p.l1[0] = lerp(p.l1[0], 26 * sw, walkAmt);  p.l1[1] = lerp(p.l1[1], -18 - 22 * Math.max(0, -Math.cos(walkPhase)), walkAmt);
      p.l2[0] = lerp(p.l2[0], 26 * sw2, walkAmt); p.l2[1] = lerp(p.l2[1], -18 - 22 * Math.max(0, Math.cos(walkPhase)), walkAmt);
      p.a1[0] = lerp(p.a1[0], -20 * sw, walkAmt); p.a2[0] = lerp(p.a2[0], -20 * sw2, walkAmt);
      p.torso = lerp(p.torso, 6, walkAmt);
    }
    const H = [0, 0];
    const up = [Math.sin(rad(p.torso)) * dir, -Math.cos(rad(p.torso))];
    const N = [H[0] + up[0] * T, H[1] + up[1] * T], S = [H[0] + up[0] * T * .86, H[1] + up[1] * T * .86];
    const hd = [Math.sin(rad(p.torso + p.neck)) * dir, -Math.cos(rad(p.torso + p.neck))];
    const C = [N[0] + hd[0] * (R + 3 * s), N[1] + hd[1] * (R + 3 * s)];
    const arm = a => { const e = v(p.torso + a[0], dir), E = [S[0] + e[0] * UA, S[1] + e[1] * UA]; const f = v(p.torso + a[0] + a[1], dir); return [E, [E[0] + f[0] * FA, E[1] + f[1] * FA]]; };
    const leg = l => { const k = v(l[0], dir), K = [H[0] + k[0] * TH, H[1] + k[1] * TH]; const f = v(l[0] + l[1], dir); return [K, [K[0] + f[0] * SH, K[1] + f[1] * SH]]; };
    const A1 = arm(p.a1), A2 = arm(p.a2), L1 = leg(p.l1), L2 = leg(p.l2);
    const low = Math.max(L1[0][1], L1[1][1], L2[0][1], L2[1][1], A1[1][1], A2[1][1], C[1] + R) + 4 * s;
    return { H, N, S, C, R, A1, A2, L1, L2, low, hd };
  }

  function figure(ctx, s, d, t, P) {
    if ((s.look || P.look) === 'doll') return doll(ctx, s, d, t, P);
    const pose = s._pose || POSES.stand;
    const sc = s.s || 1, dir = s.dir || 1, w = (s.w || 8) * sc;
    const breath = 0.012 * Math.sin(t * 2.1 + (s._seed || 0));
    const J = figureJoints(pose, sc, dir, (s.x || 0) / (34 * sc), s._walk || 0, breath);
    const ox = s.x, oy = s.y - J.low - (s.lift || 0);
    const P2 = (p) => [ox + p[0], oy + p[1]];
    const color = col(P, s.color);
    // soft ground shadow
    if ((s.shadow ?? 1) > 0 && !(s.lift > 40)) {
      ctx.save(); ctx.fillStyle = rgba(P.shadow || '#000000', .13 * d * (s.shadow ?? 1)); ctx.beginPath();
      ctx.ellipse(s.x, s.y + 2, 46 * sc, 7 * sc, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (s.glow > 0) glowDot(ctx, ox + J.C[0], oy + (J.C[1] + J.H[1]) / 2 + 40 * sc, 230 * sc, col(P, s.glowColor || 'accent'), .5 * s.glow * d);
    ctx.save();
    strokeStyle(ctx, color, w, s.glow, P);
    const seg = (pts) => { ctx.beginPath(); ctx.moveTo(...P2(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(...P2(pts[i])); };
    const L = 140 * sc;
    seg([J.H, J.L1[0], J.L1[1]]); drawOn(ctx, d, L);
    seg([J.H, J.L2[0], J.L2[1]]); drawOn(ctx, d, L);
    seg([J.H, J.N]); drawOn(ctx, d, 115 * sc);
    seg([J.S, J.A1[0], J.A1[1]]); drawOn(ctx, d, 115 * sc);
    seg([J.S, J.A2[0], J.A2[1]]); drawOn(ctx, d, 115 * sc);
    const [cx, cy] = P2(J.C);
    const ring = s.head === 'ring' || (s.head == null && P.glow);
    ctx.beginPath(); ctx.arc(cx, cy, J.R, -Math.PI / 2, -Math.PI / 2 + TAU * d);
    if (ring) { ctx.fillStyle = P.bg2 || '#000'; if (d >= 1) ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = color; if (d >= 1) ctx.fill(); else ctx.stroke(); }
    // face: small eyes + mouth on the facing side
    if (s.face && d > .8) {
      ctx.shadowBlur = 0;
      const fc = ring ? color : (P.bg1 || '#fff'), hx = J.hd[0], hy = J.hd[1];
      const fx = cx + (s.dir || 1) * J.R * .28, fy = cy + J.R * .02;
      ctx.fillStyle = fc; ctx.strokeStyle = fc; ctx.lineWidth = Math.max(2, 2.6 * sc);
      if (s.face === 'closed' || s.face === 'peace') {
        for (const e of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + e * J.R * .26, fy - J.R * .12, J.R * .12, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
      } else for (const e of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + e * J.R * .26, fy - J.R * .14, J.R * .085, 0, TAU); ctx.fill(); }
      ctx.beginPath();
      if (s.face === 'smile' || s.face === 'peace') ctx.arc(fx, fy + J.R * .12, J.R * .3, Math.PI * .2, Math.PI * .8);
      else if (s.face === 'sad') ctx.arc(fx, fy + J.R * .48, J.R * .26, Math.PI * 1.2, Math.PI * 1.8);
      else { ctx.moveTo(fx - J.R * .18, fy + J.R * .32); ctx.lineTo(fx + J.R * .18, fy + J.R * .32); }
      ctx.stroke(); void hx; void hy;
    }
    ctx.restore();
  }


  // ---------------- wooden mannequin (the "3D doll" look) ----------------
  // Same skeleton and poses as the stick figure, drawn as shaded capsules with ball joints and a cast shadow
  // that falls away from the light (P.sun: -1 light from the left … 1 from the right).
  function doll(ctx, s, d, t, P) {
    const pose = s._pose || POSES.stand;
    const sc = s.s || 1, dir = s.dir || 1;
    const breath = 0.012 * Math.sin(t * 2.1 + (s._seed || 0));
    const J = figureJoints(pose, sc, dir, (s.x || 0) / (34 * sc), s._walk || 0, breath);
    const ox = s.x, oy = s.y - J.low - (s.lift || 0);
    const base = s.color ? col(P, s.color) : (P.doll || '#EFE6D6');
    const dark = mix(base, P.dollShade || '#6B5440', .42), lite = mix(base, '#FFFFFF', .45);
    const lw = 17 * sc * (s.thick || 1), tw = 30 * sc * (s.thick || 1), sun = P.sun ?? -1;
    const P2 = p => [ox + p[0], oy + p[1]];
    const bones = [[J.H, J.L2[0], J.L2[1]], [J.S, J.A2[0], J.A2[1]], [J.H, J.L1[0], J.L1[1]], [J.H, J.N], [J.S, J.A1[0], J.A1[1]]];
    const path = pts => { ctx.beginPath(); ctx.moveTo(...P2(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(...P2(pts[i])); };
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    // cast shadow: the skeleton squashed onto the ground and sheared away from the light
    if ((s.shadow ?? 1) > 0) {
      const gy = s.y, lift = s.lift || 0;
      ctx.save(); ctx.translate(s.x, gy); ctx.transform(1, 0, -sun * .95, .32, 0, 0); ctx.translate(-s.x, -gy);
      ctx.strokeStyle = ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2) * (s.shadow ?? 1) * clamp(1 - lift / 300));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.filter = 'blur(5px)';
      for (const b of bones) { ctx.lineWidth = b.length === 2 ? tw : lw; path(b); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(...P2(J.C), J.R * 1.05, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = rgba(P.shadow || '#000', .16 * (s.shadow ?? 1) * clamp(1 - lift / 120)); ctx.filter = 'blur(4px)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y + 2, 40 * sc, 8 * sc, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    }
    if (s.glow > 0) glowDot(ctx, ox + J.C[0], oy + (J.C[1] + J.H[1]) / 2 + 40 * sc, 240 * sc, col(P, s.glowColor || 'light'), .55 * s.glow);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const capsule = (pts, w, far) => {   // rim, body colour, then a lit stripe on the light side
      ctx.strokeStyle = far ? mix(dark, base, .35) : dark; ctx.lineWidth = w; path(pts); ctx.stroke();
      ctx.strokeStyle = far ? mix(base, dark, .25) : base; ctx.lineWidth = w * .78; path(pts); ctx.stroke();
      ctx.save(); ctx.translate(sun * w * .14, -w * .1); ctx.strokeStyle = rgba(lite, far ? .35 : .7); ctx.lineWidth = w * .3; path(pts); ctx.stroke(); ctx.restore();
    };
    const ball = (p, r, far) => {
      const [x, y] = P2(p), g = ctx.createRadialGradient(x + sun * r * .35, y - r * .4, r * .1, x, y, r);
      g.addColorStop(0, far ? base : lite); g.addColorStop(.55, far ? mix(base, dark, .3) : base); g.addColorStop(1, dark);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    };
    // far limbs, torso, near limbs (so the near arm crosses in front of the body)
    capsule([J.H, J.L2[0], J.L2[1]], lw, 1); ball(J.L2[0], lw * .62, 1); ball(J.L2[1], lw * .55, 1);
    capsule([J.S, J.A2[0], J.A2[1]], lw * .9, 1); ball(J.A2[0], lw * .55, 1); ball(J.A2[1], lw * .62, 1);
    const mid = [(J.H[0] + J.N[0]) / 2, (J.H[1] + J.N[1]) / 2];
    capsule([J.H, mid], tw * 1.05); capsule([mid, J.S], tw * 1.22); ball(J.H, tw * .62); ball(J.S, tw * .66);
    const C2 = [J.N[0] + (J.C[0] - J.N[0]) * .25, J.N[1] + (J.C[1] - J.N[1]) * .25]; capsule([J.S, C2], lw * .7);
    capsule([J.H, J.L1[0], J.L1[1]], lw); ball(J.L1[0], lw * .62); ball(J.L1[1], lw * .55);
    if (s.robe) {   // a long dress over the body and legs (a mother, an elder): shoulders to the lowest joint, lit on the sun side
      const rc = col(P, s.robe), L = [J.L1[0], J.L1[1], J.L2[0], J.L2[1]].map(P2), [sx, sy] = P2(J.S), [hx, hy] = P2(J.H);
      const bottom = Math.max(hy, ...L.map(p => p[1])) + 8 * sc, minX = Math.min(hx, ...L.map(p => p[0])) - 44 * sc, maxX = Math.max(hx, ...L.map(p => p[0])) + 44 * sc;
      const g = ctx.createLinearGradient(minX, 0, maxX, 0);
      g.addColorStop(0, sun < 0 ? mix(rc, '#FFFFFF', .2) : mix(rc, '#000000', .3)); g.addColorStop(.5, rc); g.addColorStop(1, sun < 0 ? mix(rc, '#000000', .3) : mix(rc, '#FFFFFF', .2));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx - tw * .85, sy - 6 * sc); ctx.lineTo(sx + tw * .85, sy - 6 * sc);
      ctx.quadraticCurveTo(hx + tw * 1.05, hy, maxX, bottom); ctx.quadraticCurveTo((minX + maxX) / 2, bottom + 12 * sc, minX, bottom);
      ctx.quadraticCurveTo(hx - tw * 1.05, hy, sx - tw * .85, sy - 6 * sc); ctx.fill();
      ctx.strokeStyle = rgba(mix(rc, '#000000', .45), .35); ctx.lineWidth = 3 * sc;
      for (const f of [-.3, .25]) { ctx.beginPath(); ctx.moveTo(hx + f * tw, hy); ctx.quadraticCurveTo(hx + f * tw * 1.6, (hy + bottom) / 2, lerp(minX, maxX, .5 + f * .8), bottom - 6 * sc); ctx.stroke(); }
    }
    capsule([J.S, J.A1[0], J.A1[1]], lw * .9); ball(J.A1[0], lw * .55); ball(J.A1[1], lw * .62);
    // head: a lit sphere, slightly egg-shaped (with `scarf`: a hijab around a smaller face, draped onto the shoulders)
    { const [x, y] = P2(J.C), r = J.R * 1.08, g = ctx.createRadialGradient(x + sun * r * .4, y - r * .45, r * .08, x, y, r * 1.1);
      g.addColorStop(0, '#FFFFFF'); g.addColorStop(.25, lite); g.addColorStop(.7, base); g.addColorStop(1, dark);
      if (s.scarf) {
        const kc = col(P, s.scarf), hg = ctx.createRadialGradient(x + sun * r * .5, y - r * .5, r * .1, x, y, r * 1.5);
        hg.addColorStop(0, mix(kc, '#FFFFFF', .3)); hg.addColorStop(.6, kc); hg.addColorStop(1, mix(kc, '#000000', .35));
        ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * .3); ctx.quadraticCurveTo(x - r * 1.5, y + r * 1.7, x - r * .2, y + r * 2.0);
        ctx.lineTo(x + r * .2, y + r * 2.0); ctx.quadraticCurveTo(x + r * 1.5, y + r * 1.7, x + r * 1.05, y + r * .3); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y + r * .05, r * 1.16, r * 1.24, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + sun * -r * .04, y + r * .18, r * .66, r * .76, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = mix(kc, '#000000', .2); ctx.lineWidth = r * .12; ctx.beginPath(); ctx.ellipse(x + sun * -r * .04, y + r * .18, r * .7, r * .8, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      } else { ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * .94, r, 0, 0, TAU); ctx.fill(); } }
    ctx.restore();
  }

  // ---------------- 3D-ish sets: a room, dunes, a plaza, a spotlight ----------------
  // room: a back wall and a floor meeting at y, a skirting line, an optional window (win [x, y]) and its light patch.
  // dunes: soft sand hills with pebbles. plaza: a tiled floor in perspective with flat houses. spot: a pool of light.
  function floor(ctx, s, d, t, P) {
    const y = s.y ?? 1180, st = s.style || 'room', R = rng('floor' + (s.seed || 1)), sun = P.sun ?? -1;
    const wall = col(P, s.wall, 'wall'), fl = col(P, s.floor, 'floor');
    ctx.save(); ctx.globalAlpha *= d;
    if (st === 'spot') {
      const x = s.x ?? 540, r = s.r ?? 520, g = ctx.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, rgba(P.light, .5)); g.addColorStop(.45, rgba(P.light, .17)); g.addColorStop(1, rgba(P.light, 0));
      ctx.save(); ctx.translate(x, y); ctx.scale(1, .3); ctx.translate(-x, -y);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
      const b = ctx.createLinearGradient(0, y - 1000, 0, y + 100); b.addColorStop(0, rgba(P.light, 0)); b.addColorStop(1, rgba(P.light, .08 * (s.beam ?? 1)));
      ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(x - 70, y - 1100); ctx.lineTo(x + 70, y - 1100); ctx.lineTo(x + r * .8, y + 40); ctx.lineTo(x - r * .8, y + 40); ctx.fill();
      ctx.restore(); return;
    }
    if (st === 'land') {   // open country, drawn wide (-320..1400) so camera.panX can travel across it
      const X0 = -320, X1 = 1400, hz = y;
      const far = mix(P.bg2 || P.bg1, P.hill || fl, .45), near = mix(P.bg2 || P.bg1, P.hill || fl, .75);
      for (const [c, amp, per, off] of [[far, s.mtn ?? 170, 380, 0], [near, (s.mtn ?? 170) * .55, 240, 2.1]]) {   // two far ridges
        const ph = R() * 6 + off; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(X0, hz + 2);
        for (let x = X0; x <= X1; x += 16) ctx.lineTo(x, hz - amp * (.45 + .35 * Math.sin(x / per + ph) + .2 * Math.sin(x / (per * .37) + ph * 2)));
        ctx.lineTo(X1, hz + 2); ctx.closePath(); ctx.fill();
      }
      if (s.water) {   // a calm sea to the horizon, sun glitter, then the shore
        const sea = col(P, s.waterColor, 'water'), sh = hz + (s.sea ?? 230);
        const gs = ctx.createLinearGradient(0, hz, 0, sh); gs.addColorStop(0, mix(sea, '#FFFFFF', .3)); gs.addColorStop(1, mix(sea, '#000000', .12));
        ctx.fillStyle = gs; ctx.fillRect(X0, hz, X1 - X0, sh - hz + 4);
        ctx.strokeStyle = rgba('#FFFFFF', .35); ctx.lineWidth = 3;
        for (let i = 0; i < 26; i++) { const yy = hz + 10 + Math.pow(R(), 1.6) * (sh - hz - 16), xx = X0 + R() * (X1 - X0) + Math.sin(t * .8 + i) * 14, w = 20 + (yy - hz) * .35;
          ctx.globalAlpha = .4 + .4 * Math.sin(t * 1.3 + i * 1.7); ctx.beginPath(); ctx.moveTo(xx - w / 2, yy); ctx.lineTo(xx + w / 2, yy); ctx.stroke(); }
        ctx.globalAlpha = d;
        const gb = ctx.createLinearGradient(0, sh, 0, 1920); gb.addColorStop(0, mix(fl, '#FFFFFF', .12)); gb.addColorStop(1, mix(fl, '#000000', .06));
        ctx.fillStyle = gb; ctx.beginPath(); ctx.moveTo(X0, 1940);
        for (let x = X0; x <= X1; x += 20) ctx.lineTo(x, sh + 10 * Math.sin(x / 170 + t * .9));
        ctx.lineTo(X1, 1940); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba('#FFFFFF', .55); ctx.lineWidth = 4; ctx.beginPath();
        for (let x = X0; x <= X1; x += 20) ctx[x === X0 ? 'moveTo' : 'lineTo'](x, sh + 10 * Math.sin(x / 170 + t * .9) - 2);
        ctx.stroke();
      } else {   // rolling ground in three bands, lighter toward the viewer
        for (let i = 0; i < 3; i++) {
          const k = i / 2, hy = hz + k * (1920 - hz) * .5, amp = 46 - k * 18, ph = R() * 6;
          const ridge = x => hy - amp * (.5 + .5 * Math.sin(x / (300 + i * 90) + ph));
          const g = ctx.createLinearGradient(0, hy - amp, 0, hy + 300); g.addColorStop(0, mix(fl, '#000000', .12 - k * .1)); g.addColorStop(1, mix(fl, '#FFFFFF', .04 + k * .1));
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X0, 1940);
          for (let x = X0; x <= X1; x += 20) ctx.lineTo(x, ridge(x));
          ctx.lineTo(X1, 1940); ctx.closePath(); ctx.fill();
        }
      }
      if (s.path) {   // a road from the viewer to a point on the horizon, gently curving
        const vx = s.vx ?? 540, bx = s.px ?? 540, bw = (s.pw ?? 560) / 2, top = hz + (s.water ? (s.sea ?? 230) : 6), bend = s.bend ?? 120;
        const pc = col(P, s.pathColor, null) || mix(fl, '#FFFFFF', .32), cx = k => lerp(vx, bx, k) + Math.sin(k * Math.PI) * bend, yk = k => lerp(top, 1960, Math.pow(k, 1.35));
        ctx.fillStyle = pc; ctx.beginPath();
        for (let i = 0; i <= 30; i++) { const k = i / 30; ctx[i ? 'lineTo' : 'moveTo'](cx(k) - (8 + bw * k), yk(k)); }
        for (let i = 30; i >= 0; i--) { const k = i / 30; ctx.lineTo(cx(k) + (8 + bw * k), yk(k)); }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(mix(pc, '#000000', .35), .35); ctx.lineWidth = 3;
        for (const side of [-1, 1]) { ctx.beginPath(); for (let i = 0; i <= 30; i++) { const k = i / 30; ctx[i ? 'lineTo' : 'moveTo'](cx(k) + side * (8 + bw * k), yk(k)); } ctx.stroke(); }
        ctx.fillStyle = rgba(mix(pc, '#000000', .3), .25);   // dashes down the middle
        for (let i = 0; i < 9; i++) { const k0 = (i + (t * .15 * (s.flow || 0)) % 1) / 9, k1 = k0 + .04; ctx.beginPath();
          ctx.moveTo(cx(k0) - 3 - 4 * k0, yk(k0)); ctx.lineTo(cx(k0) + 3 + 4 * k0, yk(k0)); ctx.lineTo(cx(k1) + 3 + 4 * k1, yk(k1)); ctx.lineTo(cx(k1) - 3 - 4 * k1, yk(k1)); ctx.fill(); }
      }
      const nt = s.trees ?? 0, leaf = col(P, s.leaf, 'leaf') || mix(P.hill || fl, '#000000', .15);
      const trees = [];
      for (let i = 0; i < nt; i++) { const k = .08 + R() * .8; let tx = X0 + 200 + R() * (X1 - X0 - 400); const ty = hz + 30 + Math.pow(k, 1.5) * (1920 - hz - 300);
        if (s.path && Math.abs(tx - (s.vx ?? 540) - (tx > 540 ? 0 : 0)) < 120 + k * 380) tx += (tx > 540 ? 1 : -1) * (220 + k * 380);
        trees.push([tx, ty, .35 + k * 1.1]); }
      trees.sort((p, q) => p[1] - q[1]);
      for (const [tx, ty, k] of trees) {   // a lollipop tree: trunk, lit canopy, cast shadow
        const r = 70 * k, h = 120 * k;
        ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2) * .8); ctx.beginPath(); ctx.ellipse(tx - sun * r * .9, ty + 4, r * 1.3, r * .3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = mix(leaf, '#3A2A1A', .65); ctx.fillRect(tx - 7 * k, ty - h, 14 * k, h);
        const sway = Math.sin(t * .9 + tx) * 3 * k, cy = ty - h - r * .6;
        const g = ctx.createRadialGradient(tx + sway + sun * r * .4, cy - r * .45, r * .1, tx + sway, cy, r * 1.15);
        g.addColorStop(0, mix(leaf, '#FFFFFF', .35)); g.addColorStop(.6, leaf); g.addColorStop(1, mix(leaf, '#000000', .35));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(tx + sway, cy, r, r * 1.08, 0, 0, TAU); ctx.fill();
      }
    } else if (st === 'room' || st === 'plaza') {
      const gw = ctx.createLinearGradient(0, 0, 0, y); gw.addColorStop(0, mix(wall, '#000000', .12)); gw.addColorStop(1, wall);
      ctx.fillStyle = gw; ctx.fillRect(-20, -20, 1120, y + 20);
      if (st === 'plaza') {   // flat houses along the back
        for (let i = 0; i < 5; i++) { const bx = -40 + i * 240 + R() * 40, bh = 220 + R() * 240, bw = 200 + R() * 40;
          ctx.fillStyle = mix(wall, '#000000', .1 + R() * .12); ctx.fillRect(bx, y - bh, bw, bh);
          ctx.fillStyle = mix(wall, '#000000', .2); ctx.fillRect(bx, y - bh, bw, 10);
          for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) if (R() > .35 && y - bh + 60 + r * 80 < y - 70) {
            ctx.fillStyle = R() > .5 ? rgba(P.light, .7) : rgba('#000000', .25); ctx.fillRect(bx + 40 + c * 90, y - bh + 60 + r * 80, 34, 44); } }
      }
      const gf = ctx.createLinearGradient(0, y, 0, 1920); gf.addColorStop(0, mix(fl, '#000000', .14)); gf.addColorStop(1, mix(fl, '#FFFFFF', .08));
      ctx.fillStyle = gf; ctx.fillRect(-20, y, 1120, 1940 - y);
      const gc = ctx.createLinearGradient(0, y, 0, y + 60); gc.addColorStop(0, rgba(P.shadow || '#000', .22)); gc.addColorStop(1, rgba(P.shadow || '#000', 0));
      ctx.fillStyle = gc; ctx.fillRect(-20, y, 1120, 60);
      if (st === 'room') { ctx.fillStyle = mix(wall, '#000000', .2); ctx.fillRect(-20, y - 16, 1120, 16); }
      if (st === 'plaza') {   // tiles converging on a vanishing point above the picture
        ctx.strokeStyle = rgba(mix(fl, '#000000', .35), .3); ctx.lineWidth = 2; const vy = y - 700;
        for (let i = -12; i <= 12; i++) { const bx = 540 + i * 150; ctx.beginPath(); ctx.moveTo(lerp(540, bx, (y - vy) / (1960 - vy)), y); ctx.lineTo(bx, 1960); ctx.stroke(); }
        for (let k = 1; k < 9; k++) { const yy = y + Math.pow(k / 8, 1.8) * (1940 - y); ctx.beginPath(); ctx.moveTo(-20, yy); ctx.lineTo(1100, yy); ctx.stroke(); }
      }
      if (s.win) {   // a window on the wall and the slanted patch of light it throws on the floor
        const [wx, wy] = s.win, ww = s.ww || 260, wh = s.wh || 220;
        ctx.fillStyle = mix(wall, '#000000', .25); ctx.fillRect(wx - ww / 2 - 12, wy - 12, ww + 24, wh + 24);
        const gl = ctx.createLinearGradient(wx, wy, wx, wy + wh); gl.addColorStop(0, mix(P.light, '#FFFFFF', .5)); gl.addColorStop(1, P.light);
        ctx.fillStyle = gl; ctx.fillRect(wx - ww / 2, wy, ww, wh);
        ctx.fillStyle = mix(wall, '#000000', .25); ctx.fillRect(wx - 6, wy, 12, wh); ctx.fillRect(wx - ww / 2, wy + wh / 2 - 6, ww, 12);
        const k = .55 + .05 * Math.sin(t * .7), fy = y + 90, sh = -sun * 260;
        ctx.fillStyle = rgba(mix(P.light, '#FFFFFF', .3), .38 * k);
        ctx.beginPath(); ctx.moveTo(wx - ww / 2 + sh * .3, fy); ctx.lineTo(wx + ww / 2 + sh * .3, fy); ctx.lineTo(wx + ww / 2 + 40 + sh, fy + 260); ctx.lineTo(wx - ww / 2 - 40 + sh, fy + 260); ctx.closePath(); ctx.fill();
      }
    } else if (st !== 'land') {   // dunes
      const hills = s.hills || 4;
      for (let i = 0; i < hills; i++) {
        const k = i / (hills - 1 || 1), hy = y + k * (1920 - y) * .62, amp = 70 - k * 30, ph = R() * 6, drift = Math.sin(t * .1 + i) * 6;
        const ridge = x => hy - amp * (.5 + .5 * Math.sin(x / (260 + i * 70) + ph)) + drift;
        const g = ctx.createLinearGradient(0, hy - amp, 0, hy + 260); g.addColorStop(0, mix(fl, '#FFFFFF', .18 - k * .14)); g.addColorStop(1, mix(fl, '#000000', .04 + k * .1));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-20, 1940);
        for (let x = -20; x <= 1100; x += 20) ctx.lineTo(x, ridge(x));
        ctx.lineTo(1100, 1940); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(P.shadow || '#000', .05); ctx.beginPath(); ctx.moveTo(-20, 1940);   // the shaded face of each ridge
        for (let x = -20; x <= 1100; x += 20) ctx.lineTo(x, ridge(x) + 30 + 20 * Math.cos(x / 200 + ph));
        ctx.lineTo(1100, 1940); ctx.closePath(); ctx.fill();
      }
    }
    // pebbles: small lit stones with their own shadow, bigger toward the viewer
    const n = s.stones ?? (st === 'dunes' ? 14 : 0);
    for (let i = 0; i < n; i++) {
      const sx = R() * 1080, sy = y + 60 + R() * (1920 - y - 140), r = (10 + R() * 20) * (.6 + (sy - y) / (1920 - y) * .7);
      ctx.fillStyle = rgba(P.shadow || '#000', .14); ctx.beginPath(); ctx.ellipse(sx - sun * r * .7, sy + r * .35, r * 1.2, r * .42, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(sx + sun * r * .4, sy - r * .4, 1, sx, sy, r * 1.2); g.addColorStop(0, mix(fl, '#FFFFFF', .45)); g.addColorStop(1, mix(fl, '#000000', .18));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.15, r * .62, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }


  // a solid box seen slightly from above: front face, lit top, shaded side, soft contact shadow (steps, a pedestal,
  // a crate, a bed). x, y = bottom centre of the front face; w, h, dz = depth. Animate h to raise it.
  function block(ctx, s, d, t, P) {
    const sc = s.s || 1, w = (s.w || 200) * sc, h = (s.h || 120) * sc, dz = (s.dz ?? 70) * sc, sun = P.sun ?? -1;
    const c = col(P, s.color, 'accent'), x = s.x - w / 2, y = s.y, sk = (s.skew ?? -.35) * dz;
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2) * .9); ctx.filter = 'blur(8px)';
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + w + 6, y); ctx.lineTo(x + w + 6 - sun * h * .9, y + h * .28); ctx.lineTo(x - 6 - sun * h * .9, y + h * .28); ctx.closePath(); ctx.fill(); ctx.filter = 'none';
    const top = [[x, y - h], [x + w, y - h], [x + w - sk, y - h - dz * .55], [x - sk, y - h - dz * .55]];
    const sideX = sk < 0 ? x + w : x;   // the visible side face
    ctx.fillStyle = mix(c, '#000000', .28); ctx.beginPath(); ctx.moveTo(sideX, y); ctx.lineTo(sideX, y - h); ctx.lineTo(sideX - sk, y - h - dz * .55); ctx.lineTo(sideX - sk, y - dz * .55); ctx.closePath(); ctx.fill();
    const gf = ctx.createLinearGradient(0, y - h, 0, y); gf.addColorStop(0, mix(c, '#FFFFFF', .06)); gf.addColorStop(1, mix(c, '#000000', .12));
    ctx.fillStyle = gf; ctx.fillRect(x, y - h, w, h);
    ctx.fillStyle = mix(c, '#FFFFFF', .28); ctx.beginPath(); top.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#FFFFFF', .35); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y - h); ctx.stroke();
    if (s.glow > 0) glowDot(ctx, s.x, y - h, w * 1.1, col(P, 'light'), .4 * s.glow);
    ctx.restore();
  }


  // ---------------- journey props (doll look) ----------------
  // car: a small saloon seen from the side; x, y = ground under its middle; dir 1 faces right; `driver` shows a head in
  // the window; wheels turn whenever x moves (or with `spin`); `lights` 0-1 headlights.
  function car(ctx, s, d, t, P) {
    const sc = s.s || 1, dir = s.dir || 1, x = s.x, y = s.y, sun = P.sun ?? -1, body = col(P, s.color, 'accent2');
    const L = 440 * sc, wr = 40 * sc, glass = mix(P.bg1 || '#9CCBE0', '#FFFFFF', .35);
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .22)); ctx.filter = 'blur(7px)';
    ctx.beginPath(); ctx.ellipse(x - sun * 30 * sc, y + 4 * sc, L * .55, 22 * sc, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    ctx.translate(x, y); ctx.scale(dir, 1);
    const g = ctx.createLinearGradient(0, -170 * sc, 0, -20 * sc); g.addColorStop(0, mix(body, '#FFFFFF', .25)); g.addColorStop(.6, body); g.addColorStop(1, mix(body, '#000000', .3));
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(-L / 2, -34 * sc); ctx.lineTo(-L / 2, -92 * sc); ctx.quadraticCurveTo(-L / 2 + 6 * sc, -110 * sc, -L / 2 + 40 * sc, -112 * sc);
    ctx.lineTo(-L * .2, -116 * sc); ctx.quadraticCurveTo(-L * .12, -176 * sc, -L * .02, -178 * sc); ctx.lineTo(L * .16, -178 * sc);
    ctx.quadraticCurveTo(L * .24, -176 * sc, L * .3, -118 * sc); ctx.lineTo(L / 2 - 20 * sc, -108 * sc); ctx.quadraticCurveTo(L / 2, -100 * sc, L / 2, -70 * sc);
    ctx.lineTo(L / 2, -34 * sc); ctx.closePath(); ctx.fill();
    ctx.fillStyle = glass;   // two side windows
    ctx.beginPath(); ctx.moveTo(-L * .17, -120 * sc); ctx.quadraticCurveTo(-L * .1, -166 * sc, -L * .02, -166 * sc); ctx.lineTo(L * .05, -166 * sc); ctx.lineTo(L * .05, -120 * sc); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(L * .085, -120 * sc); ctx.lineTo(L * .085, -166 * sc); ctx.lineTo(L * .155, -166 * sc); ctx.quadraticCurveTo(L * .22, -162 * sc, L * .265, -120 * sc); ctx.closePath(); ctx.fill();
    if (s.driver) { const hx = L * .15, hy = -140 * sc, r = 17 * sc, hg = ctx.createRadialGradient(hx - 5 * sc, hy - 6 * sc, 2, hx, hy, r);
      hg.addColorStop(0, '#FFFFFF'); hg.addColorStop(.6, P.doll || '#EFE6D6'); hg.addColorStop(1, mix(P.doll || '#EFE6D6', '#6B5440', .4));
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = rgba('#000000', .18); ctx.lineWidth = 3 * sc; ctx.beginPath(); ctx.moveTo(L * .07, -116 * sc); ctx.lineTo(L * .07, -40 * sc); ctx.stroke();
    ctx.strokeStyle = rgba('#FFFFFF', .35); ctx.beginPath(); ctx.moveTo(-L / 2 + 20 * sc, -96 * sc); ctx.lineTo(L / 2 - 30 * sc, -96 * sc); ctx.stroke();
    ctx.fillStyle = '#FFE9B0'; ctx.beginPath(); ctx.ellipse(L / 2 - 8 * sc, -80 * sc, 9 * sc, 13 * sc, 0, 0, TAU); ctx.fill();
    if ((s.lights || 0) > 0) glowDot(ctx, L / 2 + 30 * sc, -80 * sc, 160 * sc, '#FFE9B0', .5 * s.lights);
    ctx.fillStyle = '#C0392B'; ctx.fillRect(-L / 2 - 2 * sc, -86 * sc, 8 * sc, 18 * sc);
    const spin = (s.spin ?? 0) * t + (s.x || 0) / wr * dir;
    for (const wx of [-L * .3, L * .3]) {
      ctx.fillStyle = '#23221F'; ctx.beginPath(); ctx.arc(wx, -wr, wr, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9A9790'; ctx.beginPath(); ctx.arc(wx, -wr, wr * .48, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5E5C57'; ctx.lineWidth = 4 * sc;
      for (let k = 0; k < 3; k++) { const an = spin + k * TAU / 3; ctx.beginPath(); ctx.moveTo(wx, -wr); ctx.lineTo(wx + Math.cos(an) * wr * .45, -wr + Math.sin(an) * wr * .45); ctx.stroke(); }
    }
    ctx.restore();
  }
  // signal: a traffic light on a pole; `state` red | amber | green (switches half-way inside a `do`).
  function signal(ctx, s, d, t, P) {
    const sc = s.s || 1, x = s.x, y = s.y, H = (s.h || 420) * sc, sun = P.sun ?? -1;
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2) * .8); ctx.beginPath(); ctx.ellipse(x - sun * 20 * sc, y + 2, 26 * sc, 7 * sc, 0, 0, TAU); ctx.fill();
    const pg = ctx.createLinearGradient(x - 8 * sc, 0, x + 8 * sc, 0); pg.addColorStop(0, '#6E7174'); pg.addColorStop(1, '#2E3033');
    ctx.fillStyle = pg; ctx.fillRect(x - 8 * sc, y - H, 16 * sc, H);
    const bw = 66 * sc, bh = 180 * sc, bx = x - bw / 2, by = y - H - bh + 10 * sc;
    ctx.fillStyle = '#26282B'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 14 * sc); ctx.fill();
    const cols = { red: '#FF4A3D', amber: '#FFB23D', green: '#38D27A' }, st = s.state || 'red';
    ['red', 'amber', 'green'].forEach((k, i) => { const cy = by + 32 * sc + i * 56 * sc, on = k === st;
      ctx.fillStyle = on ? cols[k] : mix(cols[k], '#111111', .75); ctx.beginPath(); ctx.arc(x, cy, 20 * sc, 0, TAU); ctx.fill();
      if (on) glowDot(ctx, x, cy, 90 * sc, cols[k], .45); });
    ctx.restore();
  }
  // well: a round stone well seen slightly from above; `water` 0-1 lights the water inside (found / sweet water),
  // `frame` true adds the wooden frame and a bucket.
  function well(ctx, s, d, t, P) {
    const sc = s.s || 1, x = s.x, y = s.y, r = 120 * sc, h = 110 * sc, sun = P.sun ?? -1, stone = s.color ? col(P, s.color) : '#BFB2A0';
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .22)); ctx.filter = 'blur(8px)'; ctx.beginPath(); ctx.ellipse(x - sun * 40 * sc, y + 4, r * 1.25, r * .3, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    const g = ctx.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, sun < 0 ? mix(stone, '#FFFFFF', .2) : mix(stone, '#000000', .3)); g.addColorStop(.5, stone); g.addColorStop(1, sun < 0 ? mix(stone, '#000000', .3) : mix(stone, '#FFFFFF', .2));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r, y - h); ctx.lineTo(x - r, y); ctx.ellipse(x, y, r, r * .28, 0, Math.PI, 0, true); ctx.lineTo(x + r, y - h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#000000', .12); ctx.lineWidth = 2 * sc;   // stone courses
    for (let i = 1; i < 4; i++) { const yy = y - h + i * h / 4; ctx.beginPath(); ctx.ellipse(x, yy, r, r * .28, 0, 0, Math.PI); ctx.stroke();
      for (let j = 0; j < 6; j++) { const a = (j + (i % 2) * .5) / 6 * Math.PI, xx = x + Math.cos(Math.PI - a) * r; ctx.beginPath(); ctx.moveTo(xx, yy - h / 4 + Math.sin(a) * r * .28); ctx.lineTo(xx, yy + Math.sin(a) * r * .28); ctx.stroke(); } }
    ctx.fillStyle = mix(stone, '#FFFFFF', .25); ctx.beginPath(); ctx.ellipse(x, y - h, r, r * .28, 0, 0, TAU); ctx.fill();
    const wv = clamp(s.water ?? 0), wc = mix('#1B2A30', P.water || '#4E9BB5', wv);
    ctx.fillStyle = wc; ctx.beginPath(); ctx.ellipse(x, y - h + 4 * sc, r * .8, r * .2, 0, 0, TAU); ctx.fill();
    if (wv > 0) { ctx.strokeStyle = rgba('#FFFFFF', .5 * wv); ctx.lineWidth = 3 * sc; ctx.beginPath(); ctx.ellipse(x + 10 * Math.sin(t), y - h + 4 * sc, r * .35, r * .07, 0, 0, TAU); ctx.stroke();
      if (s.glow > 0) glowDot(ctx, x, y - h, r * 2.2, col(P, 'light'), .45 * s.glow * wv); }
    if (s.frame) { const wood = '#7A5636';
      ctx.fillStyle = wood; ctx.fillRect(x - r * .95, y - h - 190 * sc, 14 * sc, 190 * sc); ctx.fillRect(x + r * .95 - 14 * sc, y - h - 190 * sc, 14 * sc, 190 * sc);
      ctx.fillRect(x - r, y - h - 196 * sc, r * 2, 14 * sc);
      ctx.strokeStyle = '#3B2A1C'; ctx.lineWidth = 2 * sc; const by = y - h - 182 * sc + (s.rope ?? 80) * sc; ctx.beginPath(); ctx.moveTo(x, y - h - 182 * sc); ctx.lineTo(x, by); ctx.stroke();
      ctx.fillStyle = '#5E6A70'; ctx.beginPath(); ctx.moveTo(x - 22 * sc, by); ctx.lineTo(x + 22 * sc, by); ctx.lineTo(x + 16 * sc, by + 34 * sc); ctx.lineTo(x - 16 * sc, by + 34 * sc); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // building: a solid box with windows, a door and a sign over the door (a gold shop, a school, a house).
  // x, y = bottom centre of the front; w, h, dz; `sign` text, `signColor`; `win` [cols, rows]; `lit` 0-1 window light;
  // `gold` 0-1 a glittering shop window; `shut` 0-1 lowers a shutter over the shop window; `flag` true.
  function building(ctx, s, d, t, P) {
    const sc = s.s || 1, w = (s.w || 420) * sc, h = (s.h || 340) * sc, x = s.x, y = s.y, c = col(P, s.color, 'wall');
    block(ctx, Object.assign({}, s, { w: s.w || 420, h: s.h || 340, dz: s.dz ?? 110, color: c, glow: 0 }), d, t, P);
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    const x0 = x - w / 2, lit = clamp(s.lit ?? 0);
    const [nc, nr] = s.win || [3, 2], dw = 90 * sc, dh = 150 * sc;
    if (s.gold != null) {   // a shop window full of gold, with a roller shutter
      const sw = w * .62, sh = h * .42, sx = x - sw / 2 - w * .08, sy = y - sh - 40 * sc;
      ctx.fillStyle = '#2A2118'; ctx.fillRect(sx, sy, sw, sh);
      const gk = clamp(s.gold); for (let i = 0; i < 14; i++) { const R = rng('gold' + i), gx = sx + 20 * sc + R() * (sw - 40 * sc), gy = sy + sh * .35 + R() * sh * .55;
        ctx.fillStyle = rgba('#F2C14E', gk); ctx.beginPath(); ctx.arc(gx, gy, (8 + R() * 10) * sc, 0, TAU); ctx.fill();
        if (Math.sin(t * 3 + i * 2.3) > .7) glowDot(ctx, gx, gy, 30 * sc, '#FFF2B0', .6 * gk); }
      if (gk > 0) glowDot(ctx, sx + sw / 2, sy + sh / 2, sw * .7, '#F2C14E', .18 * gk);
      const shut = clamp(s.shut ?? 0);
      if (shut > 0) { ctx.fillStyle = '#8E9196'; ctx.fillRect(sx, sy, sw, sh * shut); ctx.strokeStyle = rgba('#000000', .2); ctx.lineWidth = 2;
        for (let yy = sy + 10; yy < sy + sh * shut; yy += 12 * sc) { ctx.beginPath(); ctx.moveTo(sx, yy); ctx.lineTo(sx + sw, yy); ctx.stroke(); } }
    } else {
      const gx = (w - dw - 60 * sc) / nc, top = y - h + 50 * sc, gy = Math.min(110 * sc, (h - dh - 90 * sc) / Math.max(1, nr));
      for (let r = 0; r < nr; r++) for (let q = 0; q < nc; q++) {
        const wx = x0 + 30 * sc + q * gx + (q >= nc / 2 ? dw + 20 * sc : 0), wy = top + r * gy, ww = gx * .62, wh = gy * .62;
        ctx.fillStyle = lit > 0 ? mix('#3A3F48', '#FFD98A', lit * (.6 + .4 * rng('w' + r + q + (s.seed || ''))())) : '#3A3F48';
        ctx.fillRect(wx, wy, ww, wh); ctx.fillStyle = rgba('#FFFFFF', .18); ctx.fillRect(wx, wy, ww, 4 * sc); }
    }
    ctx.fillStyle = mix(c, '#000000', .45); ctx.fillRect(x - dw / 2 + (s.gold != null ? w * .38 : 0), y - dh, dw, dh);   // the door
    if (s.sign) {
      const fs = (s.signSize || 44) * sc, sy = y - h + (s.gold != null ? 40 * sc : 0) - 6 * sc;
      ctx.font = `800 ${fs}px Alexandria`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(s.sign).width + 50 * sc, pc = col(P, s.signColor, 'accent');
      ctx.fillStyle = pc; ctx.beginPath(); ctx.roundRect(x - tw / 2, sy - fs * .55 - 12 * sc + (s.gold != null ? 0 : -30 * sc), tw, fs * 1.1 + 24 * sc, 10 * sc); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(s.sign, x, sy + (s.gold != null ? 0 : -30 * sc) + 2 * sc);
    }
    if (s.flag) { const fx = x + w / 2 - 30 * sc, fy = y - h - 40 * sc; ctx.fillStyle = '#5E5C57'; ctx.fillRect(fx, fy - 160 * sc, 6 * sc, 160 * sc);
      ctx.fillStyle = col(P, s.flagColor, 'accent2'); ctx.beginPath(); ctx.moveTo(fx + 6 * sc, fy - 160 * sc);
      for (let i = 0; i <= 10; i++) ctx.lineTo(fx + 6 * sc + i * 9 * sc, fy - 160 * sc + Math.sin(t * 3 + i * .6) * 5 * sc);
      for (let i = 10; i >= 0; i--) ctx.lineTo(fx + 6 * sc + i * 9 * sc, fy - 110 * sc + Math.sin(t * 3 + i * .6) * 5 * sc); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }


  // ptree: the round 3D tree of the `land` sets as its own element; `grow` 0-1 raises it from the ground (a seed that
  // becomes a tree: tasbih planting trees in Jannah); `leaf` colour, `fruit` true adds small lit fruits.
  function ptree(ctx, s, d, t, P) {
    const g = clamp(s.grow ?? 1) * easeOut(clamp(d * 1.2)), k = (s.s || 1) * g, tx = s.x, ty = s.y, sun = P.sun ?? -1;
    if (k <= 0.01) return;
    const leaf = col(P, s.leaf, 'leaf') || mix(P.hill || '#7FA765', '#000000', .15), r = 90 * k, h = 150 * k;
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.5);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2) * .8); ctx.beginPath(); ctx.ellipse(tx - sun * r * .9, ty + 4, r * 1.3, r * .3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = mix(leaf, '#3A2A1A', .65); ctx.fillRect(tx - 8 * k, ty - h, 16 * k, h);
    const sway = Math.sin(t * .9 + tx) * 3 * k, cy = ty - h - r * .6;
    if (s.glow > 0) glowDot(ctx, tx, cy, r * 2.6, col(P, 'light'), .45 * s.glow);
    const gr = ctx.createRadialGradient(tx + sway + sun * r * .4, cy - r * .45, r * .1, tx + sway, cy, r * 1.15);
    gr.addColorStop(0, mix(leaf, '#FFFFFF', .35)); gr.addColorStop(.6, leaf); gr.addColorStop(1, mix(leaf, '#000000', .35));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(tx + sway, cy, r, r * 1.08, 0, 0, TAU); ctx.fill();
    if (s.fruit) { const R = rng('fr' + tx); ctx.fillStyle = col(P, s.fruitColor, 'accent');
      for (let i = 0; i < 7; i++) { const a = R() * TAU, rr = R() * r * .7; ctx.beginPath(); ctx.arc(tx + sway + Math.cos(a) * rr, cy + Math.sin(a) * rr * 1.05, 7 * k, 0, TAU); ctx.fill(); } }
    ctx.restore();
  }

  // ---------------- scenery ----------------
  function ground(ctx, s, d, t, P) {
    const y = s.y ?? 1420, x1 = s.x1 ?? -20, x2 = s.x2 ?? 1100, mid = (x1 + x2) / 2, half = (x2 - x1) / 2 * d;
    ctx.save(); strokeStyle(ctx, col(P, s.color, 'line'), s.w || 3, 0, P);
    ctx.beginPath();
    if (s.style === 'hill') {
      const h = s.h ?? 90; ctx.moveTo(x1, y + h * .3); ctx.quadraticCurveTo(mid, y - h, x2, y + h * .3);
      ctx.fillStyle = rgba(col(P, s.fill, 'hill'), (s.fillA ?? .9) * d); ctx.lineTo(x2, 1940); ctx.lineTo(x1, 1940); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x1, y + h * .3); ctx.quadraticCurveTo(mid, y - h, x2, y + h * .3); drawOn(ctx, d, (x2 - x1) * 1.3);
    } else {
      ctx.moveTo(mid - half, y); ctx.lineTo(mid + half, y); ctx.stroke();
      if (s.fill) { ctx.fillStyle = rgba(col(P, s.fill), s.fillA ?? .35 * d); ctx.fillRect(x1, y, x2 - x1, 1920 - y); }
      if (s.style !== 'plain') {
        ctx.setLineDash([22, 16]); ctx.globalAlpha = .35; ctx.beginPath(); ctx.moveTo(mid - half, y + 34); ctx.lineTo(mid + half, y + 34); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  function door(ctx, s, d, t, P) {
    const w = (s.w || 150) * (s.s || 1), h = (s.h || 260) * (s.s || 1), x = s.x, y = s.y;
    const light = col(P, s.light, 'light'), glow = (s.glow ?? 1), flick = 1 + .04 * Math.sin(t * 3.1) + .02 * Math.sin(t * 7.3);
    const arch = () => { ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - h + w / 2); ctx.arc(x, y - h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w / 2, y); };
    ctx.save();
    if (glow > 0) glowDot(ctx, x, y - h * .5, w * 2.4, light, .55 * glow * d * flick);
    if (s.open > 0) {   // a beam of light falling out of the doorway onto the floor
      const k = s.open * d, spread = w * (1.2 + 1.6 * k);
      const g = ctx.createLinearGradient(0, y, 0, y + 320); g.addColorStop(0, rgba(light, .42 * k)); g.addColorStop(1, rgba(light, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + spread, y + 320); ctx.lineTo(x - spread, y + 320); ctx.closePath(); ctx.fill();
      if (s.beam) {   // diagonal beam toward the viewer side (like a lit doorway at night)
        const bd = s.beam; const g2 = ctx.createLinearGradient(x, y - h / 2, x + bd * 520, y + 260); g2.addColorStop(0, rgba(light, .32 * k)); g2.addColorStop(1, rgba(light, 0));
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(x, y - h + w / 2); ctx.lineTo(x + bd * w / 2, y); ctx.lineTo(x + bd * 640, y + 300); ctx.lineTo(x + bd * 420, y - h * .2); ctx.closePath(); ctx.fill();
      }
    }
    arch();
    const fillA = (s.fillA ?? 1) * glow * d * flick;
    const g = ctx.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, rgba(mix(light, '#ffffff', .35), fillA)); g.addColorStop(1, rgba(light, fillA));
    ctx.fillStyle = g; ctx.closePath(); ctx.fill();
    arch(); strokeStyle(ctx, col(P, s.color, 'ink'), (s.lw || 5), 0, P); drawOn(ctx, d, 2 * h + w * 2);
    ctx.restore();
  }

  function moon(ctx, s, d, t, P) {
    const r = (s.r || 70) * (s.s || 1), x = s.x, y = s.y, c = col(P, s.color, 'light');
    glowDot(ctx, x, y, r * 3.6, c, .38 * (s.glow ?? 1) * d);
    ctx.save(); ctx.globalAlpha *= d;
    if (s.full) {   // a full moon with faint maria
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#000000', .07); for (const [mx, my, mr] of [[-.3, -.2, .28], [.25, .1, .22], [-.05, .38, .16], [.35, -.35, .12]]) { ctx.beginPath(); ctx.arc(x + mx * r, y + my * r, mr * r, 0, TAU); ctx.fill(); }
      ctx.restore(); return;
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.beginPath(); ctx.rect(x - r * 2, y - r * 2, r * 4, r * 4); ctx.arc(x + r * .5, y - r * .26, r * .86, 0, TAU, true);
    ctx.fillStyle = c; ctx.fill('evenodd'); ctx.restore();
  }

  function sun(ctx, s, d, t, P) {
    const r = (s.r || 64) * (s.s || 1), x = s.x, y = s.y, c = col(P, s.color, 'accent'), n = s.rays ?? 12;
    glowDot(ctx, x, y, r * 4, c, .35 * d * (s.glow ?? 1));
    ctx.save(); strokeStyle(ctx, c, 4, 0, P);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU * d); ctx.stroke();
    if (s.fill !== false) { ctx.fillStyle = rgba(c, .25 * d); ctx.fill(); }
    const rot = t * (s.spin ?? .15);
    for (let i = 0; i < n; i++) {
      const a = rot + i / n * TAU, k = clamp(d * 1.4 - i / n * .4);
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); ctx.lineTo(x + Math.cos(a) * r * (1.3 + .45 * k), y + Math.sin(a) * r * (1.3 + .45 * k)); ctx.stroke();
    }
    ctx.restore();
  }

  function stars(ctx, s, d, t, P) {
    const R = rng(s.seed || 'stars'), [ax, ay, aw, ah] = s.area || [0, 0, 1080, 1100], n = s.count || 70, c = col(P, s.color, 'light');
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = ax + R() * aw, y = ay + R() * ah, sz = .8 + R() * R() * 3.2, ph = R() * TAU, sp = .6 + R() * 1.8, lag = R() * .5;
      const a = clamp((d - lag) / .5) * (.35 + .65 * (.5 + .5 * Math.sin(t * sp + ph))) * (s.o ?? 1);
      ctx.fillStyle = rgba(c, a); ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
      if (sz > 3) glowDot(ctx, x, y, sz * 5, c, a * .25);
    }
    ctx.restore();
  }

  function rays(ctx, s, d, t, P) {
    const x = s.x, y = s.y, n = s.count || 11, spread = rad(s.spread || 46), len = s.len || 1000, c = col(P, s.color, 'accent'), I = (s.intensity ?? 1);
    const base = rad(s.angle ?? 90);
    ctx.save();
    if (s.soft !== false) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, len); g.addColorStop(0, rgba(c, .22 * I * d)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, len, base - spread / 2, base + spread / 2); ctx.closePath(); ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = base - spread / 2 + spread * (n === 1 ? .5 : i / (n - 1));
      const sh = .55 + .45 * Math.sin(t * 1.3 + i * 1.7);
      const k = easeOut(clamp(d * 1.3 - Math.abs(i - (n - 1) / 2) / n * .5));
      ctx.strokeStyle = rgba(c, .75 * sh * I); ctx.lineWidth = s.w || 2.5;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); ctx.lineTo(x + Math.cos(a) * len * k, y + Math.sin(a) * len * k); ctx.stroke();
    }
    glowDot(ctx, x, y, 120, c, .6 * I * d);
    ctx.restore();
  }

  function heartPath(ctx, x, y, size) {
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * TAU, hx = 16 * Math.pow(Math.sin(a), 3), hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      const px = x + hx * size / 32, py = y - hy * size / 32;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  function heart(ctx, s, d, t, P) {
    const beatK = s.beat || 0, ph = (t % .95) / .95;
    const pulse = 1 + beatK * (.07 * Math.exp(-Math.pow((ph - .1) / .05, 2)) + .045 * Math.exp(-Math.pow((ph - .3) / .05, 2)));
    const size = (s.size || 200) * (s.s || 1) * pulse, x = s.x, y = s.y, c = col(P, s.color, 'accent'), ink = col(P, s.line, 'ink');
    ctx.save();
    if (s.glow > 0) glowDot(ctx, x, y, size * 1.9, c, .55 * s.glow * d);
    heartPath(ctx, x, y, size);
    if (s.fill > 0) {   // liquid fill from the bottom
      ctx.save(); ctx.clip();
      const lvl = y + size * .55 - size * 1.15 * clamp(s.fill);
      ctx.fillStyle = rgba(c, .92 * d); ctx.beginPath(); ctx.moveTo(x - size, 1920);
      for (let i = 0; i <= 40; i++) { const px = x - size + i / 40 * size * 2; ctx.lineTo(px, lvl + Math.sin(i * .6 + t * 3) * 5); }
      ctx.lineTo(x + size, 1920); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (s.stains > 0) {   // dark spots on the heart (sins / diseases of the heart) that wash away with "clean"
      heartPath(ctx, x, y, size); ctx.save(); ctx.clip();
      const R = rng(s.seed || 'stain'), n = 9, k = clamp(s.stains) * (1 - clamp(s.clean || 0));
      for (let i = 0; i < n; i++) {
        const sx = x + (R() - .5) * size * 1.1, sy = y + (R() - .6) * size * .9, rr = size * (.07 + R() * .1) * k;
        if (rr > .5) { ctx.fillStyle = rgba(col(P, s.stainColor, 'stain'), .85); ctx.beginPath(); ctx.ellipse(sx, sy, rr * 1.2, rr, R() * 3, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    }
    heartPath(ctx, x, y, size); strokeStyle(ctx, s.outline === 'accent' ? c : ink, (s.lw || 6) * (s.s || 1), s.glow, P); drawOn(ctx, d, size * 4.2);
    if (s.crack > 0) {
      const R = rng('crack'), pts = [[x, y - size * .42]]; for (let i = 1; i <= 6; i++) pts.push([x + (i % 2 ? 1 : -1) * size * (.08 + R() * .1), y - size * .42 + i * size * .17]);
      ctx.beginPath(); ctx.moveTo(...pts[0]); const m = Math.max(1, Math.round(6 * clamp(s.crack))); for (let i = 1; i <= m; i++) ctx.lineTo(...pts[i]);
      ctx.strokeStyle = ink; ctx.lineWidth = 5 * (s.s || 1); ctx.stroke();
    }
    ctx.restore();
  }

  function handsDua(ctx, s, d, t, P) {
    const x = s.x, y = s.y, sc = (s.s || 1), c = col(P, s.color, 'ink'), gap = 34 * sc;
    if (s.glow > 0) {
      glowDot(ctx, x, y - 70 * sc, 260 * sc, col(P, 'light'), .55 * s.glow * d * (1 + .05 * Math.sin(t * 2)));
    }
    ctx.save(); strokeStyle(ctx, c, 5 * sc, 0, P);
    for (const m of [-1, 1]) {   // one open palm facing up, mirrored
      const bx = x + m * (gap + 70 * sc);
      ctx.beginPath();
      ctx.moveTo(bx - m * 70 * sc, y + 140 * sc);                          // wrist inner
      ctx.quadraticCurveTo(bx - m * 78 * sc, y + 20 * sc, bx - m * 62 * sc, y - 40 * sc); // inner palm edge up to the little finger
      for (let f = 0; f < 4; f++) {                                       // four fingertips
        const fx = bx - m * (62 - f * 30) * sc, fy = y - (40 + [10, 22, 20, 8][f]) * sc;
        ctx.quadraticCurveTo(fx, fy - 34 * sc, fx + m * 15 * sc, fy - 2 * sc);
        if (f < 3) ctx.quadraticCurveTo(fx + m * 15 * sc, fy + 18 * sc, fx + m * 30 * sc, fy + 6 * sc);
      }
      ctx.quadraticCurveTo(bx + m * 50 * sc, y + 10 * sc, bx + m * 70 * sc, y - 4 * sc);   // thumb
      ctx.quadraticCurveTo(bx + m * 78 * sc, y + 40 * sc, bx + m * 40 * sc, y + 70 * sc);
      ctx.lineTo(bx + m * 30 * sc, y + 140 * sc);
      drawOn(ctx, d, 900 * sc);
    }
    ctx.restore();
  }

  function mat(ctx, s, d, t, P) {
    const w = (s.w || 380) * (s.s || 1) * easeOut(d), h = (s.h || 22) * (s.s || 1), x = s.x, y = s.y;
    ctx.save();
    ctx.fillStyle = col(P, s.color, 'accent2'); ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = rgba(col(P, 'accent'), .9); ctx.fillRect(x - w / 2 + 10, y - h + 6, Math.max(0, w - 20), 3); ctx.fillRect(x - w / 2 + 10, y - 9, Math.max(0, w - 20), 3);
    ctx.strokeStyle = col(P, s.color, 'accent2'); ctx.lineWidth = 2;
    for (const m of [-1, 1]) for (let i = 0; i < 5; i++) { const fx = x + m * w / 2, fy = y - h + 3 + i * (h - 6) / 4; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + m * 10, fy); ctx.stroke(); }
    ctx.restore();
  }

  function stairs(ctx, s, d, t, P) {
    const n = s.steps || 6, sw = s.sw || 92, sh = s.sh || 56, dir = s.dir || 1;
    ctx.save(); strokeStyle(ctx, col(P, s.color, 'ink'), s.lw || 4, 0, P);
    ctx.beginPath(); ctx.moveTo(s.x, s.y);
    for (let i = 0; i < n; i++) { ctx.lineTo(s.x + dir * i * sw, s.y - (i + 1) * sh); ctx.lineTo(s.x + dir * (i + 1) * sw, s.y - (i + 1) * sh); }
    if (s.top) ctx.lineTo(s.x + dir * (n * sw + s.top), s.y - n * sh);
    drawOn(ctx, d, n * (sw + sh) + (s.top || 0) + 50);
    if (s.fill) { ctx.lineTo(s.x + dir * (n * sw + (s.top || 0)), s.y); ctx.closePath(); ctx.fillStyle = rgba(col(P, s.fill), .9 * d); ctx.fill(); }
    ctx.restore();
  }

  function pillar(ctx, s, d, t, P) {
    const w = s.w || 120, h = (s.h || 220) * easeOut(d), x = s.x, y = s.y, c = col(P, s.color, 'accent2');
    ctx.save();
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, mix(c, '#ffffff', .12)); g.addColorStop(1, mix(c, '#000000', .18));
    ctx.fillStyle = g; ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = mix(c, '#ffffff', .2); ctx.beginPath(); ctx.ellipse(x, y - h, w / 2, w * .13, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function cloud(ctx, s, d, t, P) {
    const sc = (s.s || 1), x = s.x + Math.sin(t * .35 + (s._seed || 0)) * 10, y = s.y, c = col(P, s.color, 'soft');
    ctx.save(); ctx.globalAlpha *= d; ctx.fillStyle = c;
    for (const [cx, cy, r] of [[-70, 10, 46], [-20, -18, 62], [42, -6, 54], [88, 16, 38], [10, 22, 50]]) { ctx.beginPath(); ctx.arc(x + cx * sc, y + cy * sc, r * sc, 0, TAU); ctx.fill(); }
    ctx.fillRect(x - 100 * sc, y + 10 * sc, 220 * sc, 52 * sc);
    ctx.restore();
  }

  function rain(ctx, s, d, t, P) {
    const R = rng(s.seed || 'rain'), [ax, ay, aw, ah] = s.area || [300, 900, 480, 500], n = s.count || 40, sp = s.speed || 700;
    ctx.save(); ctx.strokeStyle = rgba(col(P, s.color, 'soft'), .7 * d); ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) { const x = ax + R() * aw, off = R() * ah, y = ay + ((off + t * sp) % ah); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 22); ctx.stroke(); }
    ctx.restore();
  }

  function drops(ctx, s, d, t, P) {   // falling water drops (purification, tears, mercy)
    const R = rng(s.seed || 'drops'), [ax, ay, aw, ah] = s.area || [380, 700, 320, 400], n = s.count || 12, sp = s.speed || 380, c = col(P, s.color, 'water');
    ctx.save(); ctx.fillStyle = rgba(c, .85 * d);
    for (let i = 0; i < n; i++) {
      const x = ax + R() * aw, off = R() * ah, y = ay + ((off + t * sp) % ah), r = 6 + R() * 5;
      ctx.beginPath(); ctx.moveTo(x, y - r * 2.2); ctx.quadraticCurveTo(x + r, y - r * .2, x, y + r); ctx.quadraticCurveTo(x - r, y - r * .2, x, y - r * 2.2); ctx.fill();
    }
    ctx.restore();
  }

  function bird(ctx, s, d, t, P) {
    const sc = (s.s || 1) * 1.2, x = s.x, y = s.y, f = Math.sin(t * (s.flapSpeed || 11)) * (s.flap ?? 1), c = col(P, s.color, 'ink');
    ctx.save(); ctx.globalAlpha *= d; strokeStyle(ctx, c, 5 * sc, 0, P);
    ctx.beginPath(); ctx.moveTo(x - 42 * sc, y - 18 * sc * f); ctx.quadraticCurveTo(x - 18 * sc, y - 24 * sc * f - 6 * sc, x, y);
    ctx.quadraticCurveTo(x + 18 * sc, y - 24 * sc * f - 6 * sc, x + 42 * sc, y - 18 * sc * f); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + 2 * sc, 9 * sc, 6 * sc, 0, 0, TAU); ctx.fill();
    if (s.carry) { ctx.fillStyle = col(P, 'accent'); ctx.beginPath(); ctx.arc(x, y + 16 * sc, 7 * sc, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // sample a smooth curve through pts (quadratic through midpoints) into a dense polyline
  function samplePath(pts) {
    if (pts.length === 2) return Array.from({ length: 41 }, (_, i) => [lerp(pts[0][0], pts[1][0], i / 40), lerp(pts[0][1], pts[1][1], i / 40)]);
    const out = []; let p0 = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const c = pts[i], end = i === pts.length - 2 ? pts[i + 1] : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      for (let k = 0; k < 30; k++) { const u = k / 30; out.push([(1 - u) * (1 - u) * p0[0] + 2 * (1 - u) * u * c[0] + u * u * end[0], (1 - u) * (1 - u) * p0[1] + 2 * (1 - u) * u * c[1] + u * u * end[1]]); }
      p0 = end;
    }
    out.push(p0); return out;
  }
  function pointAt(poly, k) {   // point at fraction k of the polyline's length
    const L = [0]; for (let i = 1; i < poly.length; i++) L.push(L[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const target = clamp(k) * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < target) i++;
    const u = (target - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    return [lerp(poly[i - 1][0], poly[i][0], u), lerp(poly[i - 1][1], poly[i][1], u), Math.atan2(poly[i][1] - poly[i - 1][1], poly[i][0] - poly[i - 1][0]), L[L.length - 1]];
  }
  function trail(ctx, s, d, t, P) {   // a smooth path through points, drawn on (dots, dash or line)
    const poly = samplePath(s.pts || [[200, 1300], [540, 900], [880, 1300]]), c = col(P, s.color, 'soft'), total = pointAt(poly, 1)[3];
    ctx.save(); strokeStyle(ctx, c, s.lw || 4, s.glow, P); ctx.fillStyle = c;
    const style = s.style || 'dots';
    if (style === 'dots') {
      const gap = s.gap || 22;
      for (let L = 0; L <= total * d; L += gap) { const [x, y] = pointAt(poly, L / total); ctx.beginPath(); ctx.arc(x, y, (s.lw || 4) * .7, 0, TAU); ctx.fill(); }
    } else {
      ctx.beginPath(); ctx.moveTo(...poly[0]); for (const p of poly) ctx.lineTo(...p);
      if (style === 'dash') { const n = Math.max(1, Math.floor(total * d / 34)); ctx.setLineDash(Array.from({ length: n * 2 }, (_, i) => i % 2 ? 14 : 20).concat([total * 3])); ctx.stroke(); ctx.setLineDash([]); }
      else drawOn(ctx, d, total);
    }
    if (s.arrow && d > .9) {
      const [ax, ay, ang] = pointAt(poly, d);
      ctx.beginPath(); ctx.moveTo(ax - Math.cos(ang - .5) * 26, ay - Math.sin(ang - .5) * 26); ctx.lineTo(ax, ay); ctx.lineTo(ax - Math.cos(ang + .5) * 26, ay - Math.sin(ang + .5) * 26); ctx.stroke();
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function card(ctx, s, d, t, P) {   // a paper tag with a word on it (names, attributes, worries...)
    const fs = s.size || 52, font = `700 ${fs}px ${s.font === 'sans' ? 'Alexandria' : "'Naskh', Alexandria"}`;
    ctx.save(); ctx.font = font; ctx.direction = 'rtl';
    const tw = ctx.measureText(s.text || '').width, w = tw + fs * 1.1, h = fs * 1.75;
    const k = easeOut(d), sc = .6 + .4 * k + .06 * Math.sin(Math.PI * k);
    ctx.translate(s.x, s.y + (1 - k) * 30); ctx.rotate(rad(s.rot ?? -4) + Math.sin(t * .8 + (s._seed || 0)) * .015); ctx.scale(sc, sc); ctx.globalAlpha *= k;
    ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
    ctx.fillStyle = col(P, s.bgColor, 'paper'); ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = col(P, s.color, 'paperInk'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.text || '', 0, fs * .06);
    ctx.restore();
  }

  function chip(ctx, s, d, t, P) {   // small pill caption: «رواه مسلم», «باب التوبة مفتوح»
    const fs = s.size || 30; ctx.save(); ctx.font = `500 ${fs}px Alexandria`; ctx.direction = 'rtl';
    const w = ctx.measureText(s.text || '').width + fs * 1.6, h = fs * 1.7, k = easeOut(d), c = col(P, s.color, 'accent');
    ctx.globalAlpha *= k; ctx.translate(s.x, s.y + (1 - k) * 14);
    roundRect(ctx, -w / 2, -h / 2, w, h, h / 2);
    if (s.solid) { ctx.fillStyle = c; ctx.fill(); ctx.fillStyle = col(P, 'bg2'); }
    else { ctx.fillStyle = rgba(c, .12); ctx.fill(); ctx.strokeStyle = rgba(c, .9); ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = c; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.text || '', 0, fs * .05);
    ctx.restore();
  }

  function bigword(ctx, s, d, t, P) {   // the climax word, huge, glowing, inside a soft disc
    const fs = (s.size || 170), c = col(P, s.color, 'accent'), k = easeOut(d);
    ctx.save();
    if (s.disc !== false) { ctx.fillStyle = rgba(col(P, s.discColor, 'disc'), .9 * k); ctx.beginPath(); ctx.arc(s.x, s.y, fs * (s.discR || 1.05) * (.85 + .15 * k), 0, TAU); ctx.fill(); }
    glowDot(ctx, s.x, s.y, fs * 1.9, c, (P.glow ? .45 : .18) * k * (1 + .06 * Math.sin(t * 2.2)));
    ctx.font = `800 ${fs}px ${s.font === 'naskh' ? "'Naskh'" : 'Alexandria'}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.filter = `blur(${((1 - k) * 14).toFixed(2)}px)`; ctx.globalAlpha *= k;
    const sc = .86 + .14 * k; ctx.translate(s.x, s.y); ctx.scale(sc, sc);
    if (P.glow) { ctx.shadowColor = c; ctx.shadowBlur = 30; }
    ctx.fillStyle = c; ctx.fillText(s.text || '', 0, fs * .06);
    ctx.restore();
  }

  function label(ctx, s, d, t, P) {   // plain text placed in the picture
    const fs = s.size || 44, k = easeOut(d);
    ctx.save(); ctx.font = `${s.weight || 700} ${fs}px ${s.font === 'naskh' ? "'Naskh'" : 'Alexandria'}`; ctx.direction = 'rtl';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha *= k; ctx.filter = `blur(${((1 - k) * 6).toFixed(2)}px)`;
    if (s.glow && P.glow) { ctx.shadowColor = col(P, s.color, 'accent'); ctx.shadowBlur = 24; }
    ctx.fillStyle = col(P, s.color, 'ink'); ctx.fillText(s.text || '', s.x, s.y + (1 - k) * 12);
    ctx.restore();
  }

  function ring(ctx, s, d, t, P) {   // ripples spreading from a point (a call, a heartbeat, an impact)
    const n = s.count || 3, r0 = s.r || 50, per = s.period || 2.2, c = col(P, s.color, 'accent');
    ctx.save(); ctx.lineWidth = s.lw || 3;
    for (let i = 0; i < n; i++) {
      const ph = ((t / per) + i / n) % 1, r = r0 + ph * r0 * 2.2;
      ctx.strokeStyle = rgba(c, (1 - ph) * .7 * d); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.stroke();
    }
    if (s.dot !== false) { glowDot(ctx, s.x, s.y, r0 * 1.4, c, .5 * d); ctx.fillStyle = rgba(c, d); ctx.beginPath(); ctx.arc(s.x, s.y, r0 * .35, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function particles(ctx, s, d, t, P) {   // floating light motes / dust / embers
    const R = rng(s.seed || 'p'), [ax, ay, aw, ah] = s.area || [0, 300, 1080, 1300], n = s.count || 40, c = col(P, s.color, 'accent'), sp = s.speed ?? 40;
    const dirY = s.dir === 'down' ? 1 : s.dir === 'float' ? 0 : -1;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x0 = ax + R() * aw, y0 = R() * ah, sz = 1.5 + R() * (s.size || 4), ph = R() * TAU, v = sp * (.5 + R());
      let y = ay + (((y0 + dirY * t * v) % ah) + ah) % ah; const x = x0 + Math.sin(t * .7 + ph) * 18;
      if (dirY === 0) y = ay + y0 + Math.sin(t * .5 + ph) * 26;
      const edge = Math.min(1, (y - ay) / 120, (ay + ah - y) / 120);
      const a = clamp(edge) * d * (.35 + .65 * (.5 + .5 * Math.sin(t * 2 + ph))) * (s.o ?? 1);
      if (sz > 3.5) glowDot(ctx, x, y, sz * 4, c, a * .35);
      ctx.fillStyle = rgba(c, a); ctx.beginPath(); ctx.arc(x, y, sz * .6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function tree(ctx, s, d, t, P) {   // a tree that grows from a seed (good deeds, sincerity, patience)
    const g = clamp(s.grow ?? 1) * d, R = rng(s.seed || 'tree'), c = col(P, s.color, 'ink'), lc = col(P, s.leafColor, 'accent');
    const H = (s.h || 320) * (s.s || 1); const tips = [];
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = c;
    const branch = (x, y, a, len, w, depth, start) => {
      const local = clamp((g - start) / .28); if (local <= 0) return;
      const ex = x + Math.cos(a) * len * local, ey = y + Math.sin(a) * len * local;
      ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      if (depth <= 0) { if (local >= 1) tips.push([ex, ey]); return; }
      const n = 2 + (R() > .6 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(ex, ey, a + (i - (n - 1) / 2) * (.42 + R() * .25) + (R() - .5) * .2 + Math.sin(t * .8 + depth) * .015, len * (.68 + R() * .12), w * .66, depth - 1, start + .16);
    };
    branch(s.x, s.y, -Math.PI / 2, H * .36, (s.trunk || 14) * (s.s || 1), 4, 0);
    const lv = clamp(s.leaves ?? g), LR = rng((s.seed || 'tree') + 'L');
    for (const [x, y] of tips) for (let k = 0; k < 3; k++) {
      const r = (10 + LR() * 12) * lv * (s.s || 1); if (r < .5) continue;
      ctx.fillStyle = rgba(lc, .9); ctx.beginPath(); ctx.arc(x + (LR() - .5) * 30, y + (LR() - .5) * 30, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function balance(ctx, s, d, t, P) {   // the scale (الميزان); tilt -1..1 (+ = right pan down)
    const x = s.x, y = s.y, w = (s.w || 320), c = col(P, s.color, 'ink'), tilt = rad(14 * clamp(s.tilt || 0, -1, 1) + Math.sin(t * 1.4) * .6);
    ctx.save(); strokeStyle(ctx, c, 5, 0, P); ctx.globalAlpha *= d;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 300); ctx.moveTo(x - 70, y); ctx.lineTo(x + 70, y); ctx.stroke();
    const ax = Math.cos(tilt) * w / 2, ay = Math.sin(tilt) * w / 2, top = y - 300;
    ctx.beginPath(); ctx.moveTo(x - ax, top - ay); ctx.lineTo(x + ax, top + ay); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, top, 9, 0, TAU); ctx.fill();
    for (const [m, lab] of [[-1, s.left], [1, s.right]]) {
      const px = x + m * ax, py = top + m * ay, by = py + 130;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 55, by); ctx.moveTo(px, py); ctx.lineTo(px + 55, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 70, by); ctx.quadraticCurveTo(px, by + 50, px + 70, by); ctx.closePath(); ctx.stroke();
      if (lab) { ctx.font = `700 34px 'Naskh', Alexandria`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.fillText(lab, px, by - 18); }
    }
    ctx.restore();
  }

  function lantern(ctx, s, d, t, P) {
    const sw = Math.sin(t * 1.1 + (s._seed || 0)) * rad(4) * (s.sway ?? 1), len = s.len || 140, c = col(P, s.color, 'ink'), L = col(P, 'light');
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(sw); ctx.globalAlpha *= d;
    const fl = 1 + .08 * Math.sin(t * 6.3) + .05 * Math.sin(t * 11.7);
    glowDot(ctx, 0, len + 60, 220, L, .55 * (s.glow ?? 1) * fl);
    strokeStyle(ctx, c, 3, 0, P); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-26, len + 14); ctx.lineTo(26, len + 14); ctx.lineTo(40, len + 60); ctx.lineTo(26, len + 108); ctx.lineTo(-26, len + 108); ctx.lineTo(-40, len + 60); ctx.closePath();
    ctx.fillStyle = rgba(L, .85 * (s.glow ?? 1) * fl); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, len + 14); ctx.lineTo(0, len - 8); ctx.lineTo(18, len + 14); ctx.stroke();
    ctx.restore();
  }

  function mosque(ctx, s, d, t, P) {
    const x = s.x, y = s.y, sc = (s.s || 1), c = col(P, s.color, 'ink'), L = col(P, 'light');
    ctx.save(); strokeStyle(ctx, c, 4 * sc, 0, P);
    const p = new Path2D();
    p.moveTo(x - 210 * sc, y); p.lineTo(x - 210 * sc, y - 150 * sc); p.lineTo(x - 120 * sc, y - 150 * sc);
    p.quadraticCurveTo(x - 125 * sc, y - 300 * sc, x, y - 330 * sc); p.quadraticCurveTo(x + 125 * sc, y - 300 * sc, x + 120 * sc, y - 150 * sc);
    p.lineTo(x + 210 * sc, y - 150 * sc); p.lineTo(x + 210 * sc, y);
    p.moveTo(x, y - 330 * sc); p.lineTo(x, y - 375 * sc);
    for (const m of [-1, 1]) { const mx = x + m * 280 * sc; p.moveTo(mx - 20 * sc, y); p.lineTo(mx - 20 * sc, y - 380 * sc); p.lineTo(mx, y - 430 * sc); p.lineTo(mx + 20 * sc, y - 380 * sc); p.lineTo(mx + 20 * sc, y); p.moveTo(mx - 28 * sc, y - 300 * sc); p.lineTo(mx + 28 * sc, y - 300 * sc); }
    ctx.setLineDash(d < 1 ? [3200 * sc * d, 6400] : []); ctx.stroke(p); ctx.setLineDash([]);
    if (d > .98) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y - 386 * sc, 9 * sc, 0, TAU); ctx.fill(); }
    if ((s.glow || 0) > 0) for (const wx of [-150, -75, 75, 150]) { ctx.fillStyle = rgba(L, .9 * s.glow); roundRect(ctx, x + wx * sc - 14 * sc, y - 110 * sc, 28 * sc, 52 * sc, 14 * sc); ctx.fill(); glowDot(ctx, x + wx * sc, y - 84 * sc, 60 * sc, L, .3 * s.glow); }
    ctx.restore();
  }

  function book(ctx, s, d, t, P) {   // an open mushaf / book with light rising from it
    const x = s.x, y = s.y, w = (s.w || 280) * (s.s || 1), c = col(P, s.color, 'ink'), o = clamp(s.open ?? 1) * easeOut(d);
    ctx.save();
    if (s.glow > 0) glowDot(ctx, x, y - 60, w * 1.3, col(P, 'light'), .5 * s.glow * d);
    strokeStyle(ctx, c, 4, 0, P); ctx.fillStyle = col(P, 'paper');
    for (const m of [-1, 1]) {
      const lift = 40 * o;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + m * w * .25, y - 20 - lift, x + m * w / 2, y - 10 - lift * .6); ctx.lineTo(x + m * w / 2, y + 26 - lift * .4);
      ctx.quadraticCurveTo(x + m * w * .25, y + 16 - lift * .8, x, y + 34); ctx.closePath(); ctx.globalAlpha = d; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2; ctx.globalAlpha = .55 * d * o;
      for (let i = 0; i < 4; i++) { const yy = y + 2 + i * 8 - lift * .7; ctx.beginPath(); ctx.moveTo(x + m * 26, yy); ctx.quadraticCurveTo(x + m * w * .25, yy - 14, x + m * (w / 2 - 22), yy - 6); ctx.stroke(); }
      ctx.lineWidth = 4; ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function chain(ctx, s, d, t, P) {   // chain of attachment; broken 0..1 splits and drops the middle links
    const n = s.links || 9, len = s.len || 520, x0 = s.x - len / 2, y = s.y, c = col(P, s.color, 'ink'), b = clamp(s.broken || 0), step = len / n;
    ctx.save(); strokeStyle(ctx, c, 6, 0, P); ctx.globalAlpha *= d;
    for (let i = 0; i < n; i++) {
      const mid = Math.abs(i - (n - 1) / 2) < 1;
      const side = i < (n - 1) / 2 ? -1 : 1;
      const dx = mid ? 0 : side * b * 40, dy = mid ? b * b * 700 : b * 20 * Math.abs(i - (n - 1) / 2) / n, rot = mid ? b * 2.5 : 0;
      ctx.save(); ctx.translate(x0 + step * (i + .5) + dx, y + dy); ctx.rotate(rot); ctx.globalAlpha *= mid ? 1 - b : 1;
      ctx.beginPath(); if (i % 2) ctx.ellipse(0, 0, step * .62, 9, 0, 0, TAU); else ctx.ellipse(0, 0, step * .62, step * .32, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  function hourglass(ctx, s, d, t, P) {
    const x = s.x, y = s.y, h = (s.h || 220), w = h * .55, c = col(P, s.color, 'ink'), sand = col(P, 'accent'), p = clamp(s.p ?? ((t % 8) / 8));
    ctx.save(); ctx.globalAlpha *= d; strokeStyle(ctx, c, 5, 0, P);
    ctx.beginPath(); ctx.moveTo(x - w / 2 - 14, y - h / 2); ctx.lineTo(x + w / 2 + 14, y - h / 2); ctx.moveTo(x - w / 2 - 14, y + h / 2); ctx.lineTo(x + w / 2 + 14, y + h / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x - 8, y); ctx.lineTo(x - w / 2, y + h / 2); ctx.moveTo(x + w / 2, y - h / 2); ctx.lineTo(x + 8, y); ctx.lineTo(x + w / 2, y + h / 2); ctx.stroke();
    ctx.fillStyle = sand; const top = (1 - p) * (h / 2 - 16), bot = p * (h / 2 - 16);
    if (top > 1) { const yy = y - top, ww = (w / 2 - 8) * top / (h / 2) + 8; ctx.beginPath(); ctx.moveTo(x - ww, yy); ctx.lineTo(x + ww, yy); ctx.lineTo(x, y - 4); ctx.closePath(); ctx.fill(); }
    if (bot > 1) { ctx.beginPath(); ctx.moveTo(x - w / 2 + 6, y + h / 2 - 4); ctx.lineTo(x + w / 2 - 6, y + h / 2 - 4); ctx.lineTo(x, y + h / 2 - 4 - bot); ctx.closePath(); ctx.fill(); }
    if (p < 1) { ctx.fillRect(x - 2, y, 4, h / 2 - 6); }
    ctx.restore();
  }

  function house(ctx, s, d, t, P) {
    const x = s.x, y = s.y, w = (s.w || 170), c = col(P, s.color, 'ink');
    ctx.save(); strokeStyle(ctx, c, 4, 0, P);
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - w * .62); ctx.lineTo(x, y - w * 1.05); ctx.lineTo(x + w / 2, y - w * .62); ctx.lineTo(x + w / 2, y); ctx.closePath(); drawOn(ctx, d, w * 4);
    if (s.glow > 0) for (const m of [-1, 1]) { ctx.fillStyle = rgba(col(P, 'light'), s.glow); ctx.fillRect(x + m * w * .22 - 14, y - w * .5, 28, 28); }
    ctx.strokeRect(x - 16, y - 52, 32, 52);
    ctx.restore();
  }

  function crowd(ctx, s, d, t, P) {   // a row of small figures
    const n = s.n || 5, gap = s.gap || 110, sc = s.s || .62, R = rng(s.seed || 'crowd');
    for (let i = 0; i < n; i++) {
      const fx = s.x - (n - 1) * gap / 2 + i * gap, lag = i / n * .4;
      figure(ctx, { x: fx, y: s.y, s: sc * (.92 + R() * .16), dir: (s.dir || (R() > .5 ? 1 : -1)), color: s.color || 'soft', _pose: POSES[s.pose || 'stand'], _seed: i * 1.7, head: s.head, face: s.face },
        clamp((d - lag) / .6), t, P);
    }
  }

  function badge(ctx, s, d, t, P) {   // a check or a cross in a circle
    const r = s.r || 44, k = easeOut(d), c = col(P, s.color, s.kind === 'cross' ? 'accent2' : 'good');
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(.7 + .3 * k + .12 * Math.sin(Math.PI * k), .7 + .3 * k + .12 * Math.sin(Math.PI * k)); ctx.globalAlpha *= k;
    if (s.kind === 'cross' && s.big) { strokeStyle(ctx, c, 10, 0, P); ctx.beginPath(); ctx.moveTo(-r * 2.6, -r * 2.6); ctx.lineTo(r * 2.6, r * 2.6); ctx.moveTo(r * 2.6, -r * 2.6); ctx.lineTo(-r * 2.6, r * 2.6); drawOn(ctx, d, r * 16); ctx.restore(); return; }
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    strokeStyle(ctx, '#ffffff', r * .16, 0, P); ctx.beginPath();
    if (s.kind === 'cross') { ctx.moveTo(-r * .35, -r * .35); ctx.lineTo(r * .35, r * .35); ctx.moveTo(r * .35, -r * .35); ctx.lineTo(-r * .35, r * .35); }
    else { ctx.moveTo(-r * .42, 0); ctx.lineTo(-r * .1, r * .3); ctx.lineTo(r * .45, -r * .3); }
    drawOn(ctx, clamp(d * 1.5 - .3), r * 3); ctx.restore();
  }

  function bubble(ctx, s, d, t, P) {   // a speech bubble with coloured "words" (talk, gossip, dhikr)
    const w = s.w || 220, h = s.h || 96, k = easeOut(d), c = col(P, s.color, 'ink');
    ctx.save(); ctx.translate(s.x, s.y); ctx.scale(.6 + .4 * k, .6 + .4 * k); ctx.globalAlpha *= k;
    roundRect(ctx, -w / 2, -h / 2, w, h, 18); ctx.fillStyle = col(P, 'bg1'); ctx.fill(); strokeStyle(ctx, c, 4, 0, P); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, h / 2); ctx.lineTo(0, h / 2 + 22); ctx.lineTo(14, h / 2); ctx.fillStyle = col(P, 'bg1'); ctx.fill(); ctx.stroke();
    const cols = [col(P, 'accent'), col(P, 'accent2'), col(P, 'soft')], R = rng(s.seed || 'b');
    for (let r = 0; r < (s.lines ?? 2); r++) { let xx = w / 2 - 26; const yy = -h / 2 + 30 + r * 28; while (xx > -w / 2 + 40) { const ww = 30 + R() * 50; ctx.fillStyle = cols[Math.floor(R() * 3)]; roundRect(ctx, xx - ww, yy - 6, ww, 12, 6); ctx.fill(); xx -= ww + 10; } }
    ctx.restore();
  }

  function orb(ctx, s, d, t, P) {
    const r = (s.r || 22) * (s.s || 1) * (1 + .06 * Math.sin(t * 3)), c = col(P, s.color, 'accent');
    glowDot(ctx, s.x, s.y, r * 5, c, .5 * d * (s.glow ?? 1));
    ctx.save(); ctx.fillStyle = rgba(c, d); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill(); ctx.restore();
  }

  function arrow(ctx, s, d, t, P) { trail(ctx, { ...s, pts: s.pts || [s.from, s.to], style: s.style || 'line', arrow: true }, d, t, P); }

  function eye(ctx, s, d, t, P) {   // a watching eye (Allah sees / muraqabah) — drawn as a calm almond with a glowing iris
    const w = (s.w || 260), h = w * .42, c = col(P, s.color, 'ink'), blink = Math.max(0, 1 - Math.abs(((t + (s._seed || 0)) % 5) - 4.85) * 12);
    ctx.save(); strokeStyle(ctx, c, 5, 0, P);
    ctx.beginPath(); ctx.moveTo(s.x - w / 2, s.y); ctx.quadraticCurveTo(s.x, s.y - h * (1 - blink), s.x + w / 2, s.y); ctx.quadraticCurveTo(s.x, s.y + h * (1 - blink), s.x - w / 2, s.y); drawOn(ctx, d, w * 2.6);
    if (d > .7 && blink < .6) { glowDot(ctx, s.x, s.y, h * 1.2, col(P, 'accent'), .4); ctx.fillStyle = col(P, 'accent'); ctx.beginPath(); ctx.arc(s.x, s.y, h * .34 * (1 - blink), 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function crown(ctx, s, d, t, P) {   // a small crown (the heart is the king)
    const w = (s.w || 150) * (s.s || 1), h = w * .62, x = s.x, y = s.y + Math.sin(t * 1.6) * 4, c = col(P, s.color, 'accent'), k = easeOut(d);
    ctx.save(); ctx.translate(x, y + (1 - k) * -40); ctx.scale(.7 + .3 * k, .7 + .3 * k); ctx.globalAlpha *= k;
    glowDot(ctx, 0, -h * .3, w * 1.3, c, P.glow ? .35 : .15);
    ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -h * .55); ctx.lineTo(-w / 4, -h * .2); ctx.lineTo(0, -h); ctx.lineTo(w / 4, -h * .2); ctx.lineTo(w / 2, -h * .55); ctx.lineTo(w / 2, 0); ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.fillRect(-w / 2, 4, w, h * .16);
    for (const [px, py] of [[-w / 2, -h * .55], [0, -h], [w / 2, -h * .55]]) { ctx.beginPath(); ctx.arc(px, py - 6, w * .06, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function mirror(ctx, s, d, t, P) {   // a standing oval mirror: stains (a dirty glass), warp (concave: it enlarges), reflect (the self inside)
    const sc = s.s || 1, w = (s.w || 230) * sc, h = (s.h || 340) * sc, x = s.x, y = s.y, cy = y - h / 2 - 70 * sc, k = easeOut(d);
    const ink = col(P, s.color, 'ink'), light = col(P, s.light, 'light'), glass = () => { ctx.beginPath(); ctx.ellipse(x, cy, w / 2, h / 2, 0, 0, TAU); };
    ctx.save(); ctx.globalAlpha *= k;
    if ((s.glow || 0) > 0) glowDot(ctx, x, cy, w * 1.5, light, .4 * s.glow);
    strokeStyle(ctx, ink, 6 * sc, 0, P);   // stand
    ctx.beginPath(); ctx.moveTo(x, cy + h / 2); ctx.lineTo(x, y); ctx.moveTo(x - 70 * sc, y); ctx.lineTo(x + 70 * sc, y); ctx.stroke();
    glass(); const g = ctx.createLinearGradient(x - w / 2, cy - h / 2, x + w / 2, cy + h / 2);
    g.addColorStop(0, rgba(mix(light, '#ffffff', .6), .55)); g.addColorStop(1, rgba(col(P, 'soft'), .35)); ctx.fillStyle = g; ctx.fill();
    ctx.save(); glass(); ctx.clip();
    const warp = clamp(s.warp || 0);
    if ((s.reflect || 0) > 0) {   // the self in the glass, enlarged by a concave mirror
      const rs = sc * (1 + warp * .75), rc = col(P, s.reflectColor, 'accent'), by = cy + h * .42, ra = clamp(s.reflect);
      ctx.save(); ctx.globalAlpha *= ra; strokeStyle(ctx, rc, 6 * rs, 0, P);
      ctx.beginPath(); ctx.arc(x, by - 205 * rs, 30 * rs, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, by - 175 * rs); ctx.lineTo(x, by - 70 * rs); ctx.moveTo(x - 46 * rs, by - 110 * rs); ctx.lineTo(x, by - 150 * rs); ctx.lineTo(x + 46 * rs, by - 110 * rs); ctx.stroke();
      ctx.restore();
    }
    if (warp > 0) { ctx.strokeStyle = rgba(ink, .25 * warp); ctx.lineWidth = 3; for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(x, cy, w / 2 * i / 4, h / 2 * i / 4, 0, 0, TAU); ctx.stroke(); } }
    if (s.stains > 0) {
      const R = rng(s.seed || 'mirror'), n = 11, sk = clamp(s.stains) * (1 - clamp(s.clean || 0));
      for (let i = 0; i < n; i++) { const sx = x + (R() - .5) * w * .8, sy = cy + (R() - .5) * h * .8, rr = w * (.05 + R() * .08) * sk;
        if (rr > .5) { ctx.fillStyle = rgba(col(P, s.stainColor, 'stain'), .7); ctx.beginPath(); ctx.ellipse(sx, sy, rr * 1.3, rr, R() * 3, 0, TAU); ctx.fill(); } }
    }
    const gp = ((t * .35 + (s._seed || 0)) % 1.6) / 1.6;   // a glint sweeping across the glass
    ctx.save(); ctx.translate(x - w + gp * w * 2.2, cy); ctx.rotate(rad(24)); const gg = ctx.createLinearGradient(-24, 0, 24, 0);
    gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(.5, 'rgba(255,255,255,.55)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gg; ctx.fillRect(-24, -h, 48, h * 2); ctx.restore();
    ctx.restore();
    glass(); strokeStyle(ctx, ink, 9 * sc, s.glow, P); drawOn(ctx, d, Math.PI * (w + h));
    ctx.restore();
  }

  function jar(ctx, s, d, t, P) {   // a preserving jar with a lid and a label; something kept inside (a dark knot that never changes)
    const sc = s.s || 1, w = (s.w || 200) * sc, h = (s.h || 260) * sc, x = s.x, y = s.y, k = easeOut(d), ink = col(P, s.color, 'ink');
    const body = () => roundRect(ctx, x - w / 2, y - h, w, h, w * .18);
    ctx.save(); ctx.globalAlpha *= k;
    body(); ctx.fillStyle = rgba(col(P, 'light'), .16); ctx.fill();
    if ((s.inside ?? 1) > 0) {   // the kept thing: a scribbled dark knot, it breathes but stays the same
      const R = rng(s.seed || 'jar'), kc = col(P, s.insideColor, 'accent2'), br = 1 + .03 * Math.sin(t * 2);
      ctx.save(); body(); ctx.clip(); ctx.strokeStyle = rgba(kc, .9 * (s.inside ?? 1)); ctx.lineWidth = 6 * sc; ctx.beginPath();
      for (let i = 0; i <= 26; i++) { const a = i * 1.9, r = w * (.12 + R() * .16) * br; const px = x + Math.cos(a) * r, py = y - h * .58 + Math.sin(a) * r * .9; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke(); ctx.restore();
    }
    const lid = clamp(s.lid ?? 1);   // 0 = lid lifted off, 1 = closed
    ctx.fillStyle = col(P, s.lidColor, 'accent'); roundRect(ctx, x - w * .42, y - h - 34 * sc - (1 - lid) * 120 * sc, w * .84, 38 * sc, 10 * sc); ctx.fill();
    if (s.text) { ctx.fillStyle = col(P, 'paper'); roundRect(ctx, x - w * .38, y - h * .3, w * .76, h * .22, 8 * sc); ctx.fill();
      ctx.font = `700 ${s.size || 34 * sc}px Alexandria`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col(P, 'paperInk'); ctx.fillText(s.text, x, y - h * .19); }
    body(); strokeStyle(ctx, ink, 6 * sc, s.glow, P); drawOn(ctx, d, 2 * (w + h));
    ctx.fillStyle = 'rgba(255,255,255,.35)'; roundRect(ctx, x - w * .36, y - h * .9, 12 * sc, h * .5, 6 * sc); ctx.fill();
    ctx.restore();
  }

  function mask(ctx, s, d, t, P) {   // a smiling face mask (held over a figure's head; animate y / rot / o to pull it off)
    const sc = s.s || 1, r = (s.r || 48) * sc, x = s.x, y = s.y, k = easeOut(d), c = col(P, s.color, 'paper'), ink = col(P, s.ink, 'paperInk');
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(x, y); ctx.rotate(rad(s.rot || 0));
    ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.15, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = ink; for (const ex of [-.38, .38]) { ctx.beginPath(); ctx.ellipse(ex * r, -.22 * r, .15 * r, .1 * r, 0, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = ink; ctx.lineWidth = 4 * sc; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, .12 * r, .45 * r, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
    ctx.strokeStyle = rgba(ink, .5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r * 1.35, -r * .1); ctx.stroke();   // the string
    ctx.restore();
  }

  // ---------------- the storyteller look: one flat faceless man in an old city at dusk ----------------
  // MAN_POSES use the figure keys: neck = head tilt (deg, + = down), torso = lean, a1 = the screen-left arm,
  // a2 = the screen-right arm: [upper arm from straight down, + = outward; elbow bend, + = further out/up,
  // - = inward across the body]. legs are not drawn (the thobe covers them).
  const MAN_POSES = {
    stand:   { torso: 0, neck: 0,   a1: [9, 5],     a2: [9, 5],     l1: [0, 0], l2: [0, 0] },
    point:   { torso: -2, neck: -3, a1: [86, 2],    a2: [9, 5],     l1: [0, 0], l2: [0, 0] },   // points to the screen left
    pointR:  { torso: 2, neck: -3,  a1: [9, 5],     a2: [86, 2],    l1: [0, 0], l2: [0, 0] },
    explain: { torso: 0, neck: 0,   a1: [18, 62],   a2: [18, 62],   l1: [0, 0], l2: [0, 0] },   // both palms out: "what...?"
    think:   { torso: 0, neck: 7,   a1: [12, -96],  a2: [150, -217], l1: [0, 0], l2: [0, 0] },  // screen-right hand at the chin
    armsup:  { torso: 0, neck: -8,  a1: [122, 36],  a2: [122, 36],  l1: [0, 0], l2: [0, 0] },   // "!" both hands up by the head
    one:     { torso: 0, neck: -4,  a1: [9, 5],     a2: [150, 18],  l1: [0, 0], l2: [0, 0] },   // one hand raised (first, second...)
    dua:     { torso: 0, neck: -12, a1: [14, -164], a2: [14, -164], l1: [0, 0], l2: [0, 0] },
    chest:   { torso: 0, neck: 6,   a1: [12, -118], a2: [12, -118], l1: [0, 0], l2: [0, 0] },   // hands on the heart
    give:    { torso: 3, neck: 4,   a1: [9, 5],     a2: [44, 40],   l1: [0, 0], l2: [0, 0] },
    sad:     { torso: 0, neck: 16,  a1: [3, 2],     a2: [3, 2],     l1: [0, 0], l2: [0, 0] },
    walk:    { torso: 0, neck: 0,   a1: [9, 5],     a2: [9, 5],     l1: [0, 0], l2: [0, 0] },
  };
  function man(ctx, s, d, t, P) {
    const sc = s.s || 1, x = s.x, y = s.y, k = easeOut(d), p = s._pose || MAN_POSES.stand;
    const skin = s.skin || '#F1C9A3', hair = s.hair || '#2E211C', vest = s.vest || '#1E2B4A', trim = s.trim || '#D9B45A';
    const thobe = s.thobe || '#F7F3EA', line = s.line || '#1B1218', ph = (s._seed || 0) * 1.3;
    const breath = Math.sin(t * 1.7 + ph) * 3 * sc, sway = Math.sin(t * 1.1 + ph) * 1.6;
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(x, y); ctx.scale(sc * (s.dir || 1), sc); ctx.rotate(rad(p.torso || 0) * .3);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.fillStyle = rgba('#000000', .28 * (s.shadow ?? 1)); ctx.beginPath(); ctx.ellipse(0, 4, 128, 16, 0, 0, TAU); ctx.fill();
    for (const fx of [-36, 36]) { ctx.fillStyle = '#231A1E'; ctx.beginPath(); ctx.ellipse(fx, -6, 30, 13, 0, 0, TAU); ctx.fill(); }   // shoes
    const sh = -300 + breath, hw = 104;   // shoulder line and half width
    // the thobe: a soft trapezoid from the shoulders to the ankles
    ctx.beginPath(); ctx.moveTo(-hw + 6, sh + 12); ctx.quadraticCurveTo(-hw - 6, sh - 4, -hw + 22, sh - 12); ctx.lineTo(hw - 22, sh - 12);
    ctx.quadraticCurveTo(hw + 6, sh - 4, hw - 6, sh + 12); ctx.lineTo(hw + 6, -16); ctx.quadraticCurveTo(0, -6, -hw - 6, -16); ctx.closePath();
    ctx.fillStyle = thobe; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = rgba(line, .18); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, sh + 40); ctx.lineTo(0, -40); ctx.stroke();
    // the vest: two panels open at the front, gold trim along the edges and the hem
    for (const sd of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sd * 22, sh - 10); ctx.lineTo(sd * (hw - 20), sh - 12); ctx.quadraticCurveTo(sd * (hw + 6), sh - 2, sd * (hw - 2), sh + 16);
      ctx.lineTo(sd * (hw + 2), -150 + breath * .5); ctx.quadraticCurveTo(sd * 60, -138, sd * 26, -146 + breath * .5); ctx.closePath();
      ctx.fillStyle = vest; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.setLineDash([2, 7]);
      ctx.beginPath(); ctx.moveTo(sd * 30, sh + 4); ctx.lineTo(sd * 33, -156 + breath * .5); ctx.quadraticCurveTo(sd * 62, -150, sd * (hw - 8), -162 + breath * .5); ctx.stroke(); ctx.setLineDash([]);
    }
    // the collar band
    ctx.fillStyle = thobe; ctx.strokeStyle = line; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(-30, sh - 30, 60, 26, 10); ctx.fill(); ctx.stroke();
    // the head: a skin disc with a cap of hair, no face
    const hx = Math.sin(rad(p.neck || 0)) * 6, hy = sh - 128 + Math.max(0, p.neck || 0) * .8, hr = 100, tilt = rad((p.neck || 0) * .25 + sway * .3);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(tilt);
    for (const ex of [-1, 1]) { ctx.fillStyle = skin; ctx.strokeStyle = line; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(ex * 96, 12, 15, 22, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, hr, 0, TAU); ctx.fillStyle = skin; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-hr - 4, 10); ctx.lineTo(-hr - 4, -hr - 4); ctx.lineTo(hr + 4, -hr - 4); ctx.lineTo(hr + 4, 10);
    ctx.quadraticCurveTo(hr * .78, -30, hr * .55, -40); ctx.quadraticCurveTo(0, -60, -hr * .55, -40); ctx.quadraticCurveTo(-hr * .78, -30, -hr - 4, 10); ctx.fill();
    ctx.fillStyle = rgba('#E58A78', .32); for (const cx of [-46, 46]) { ctx.beginPath(); ctx.ellipse(cx, 34, 20, 12, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, hr, 0, TAU); ctx.strokeStyle = line; ctx.lineWidth = 5; ctx.stroke();
    ctx.restore();
    // arms: sleeves in the vest colour, round hands
    const U = 112, F = 104;
    for (const [sd, key] of [[-1, 'a1'], [1, 'a2']]) {
      const [a, b] = p[key] || [9, 5], aa = a + (key === 'a1' ? sway : -sway) * .6, ex = sd * hw * .86, ey = sh + 14;
      const ux = ex + sd * Math.sin(rad(aa)) * U, uy = ey + Math.cos(rad(aa)) * U;
      const hx2 = ux + sd * Math.sin(rad(aa + b)) * F, hy2 = uy + Math.cos(rad(aa + b)) * F;
      ctx.strokeStyle = line; ctx.lineWidth = 50; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ux, uy); ctx.lineTo(hx2, hy2); ctx.stroke();
      ctx.strokeStyle = vest; ctx.lineWidth = 40; ctx.stroke();
      ctx.strokeStyle = trim; ctx.lineWidth = 4; const cx2 = lerp(ux, hx2, .78), cy2 = lerp(uy, hy2, .78), nx = -(hy2 - uy), ny = hx2 - ux, nl = Math.hypot(nx, ny) || 1;
      ctx.beginPath(); ctx.moveTo(cx2 + nx / nl * 19, cy2 + ny / nl * 19); ctx.lineTo(cx2 - nx / nl * 19, cy2 - ny / nl * 19); ctx.stroke();
      ctx.fillStyle = skin; ctx.strokeStyle = line; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(hx2, hy2, 23, 0, TAU); ctx.fill(); ctx.stroke();
      if (Math.abs(a - 86) < 8 && Math.abs(b) < 10) {   // a pointing finger
        ctx.lineWidth = 12; ctx.strokeStyle = line; ctx.beginPath(); ctx.moveTo(hx2 + sd * 14, hy2 - 4); ctx.lineTo(hx2 + sd * 40, hy2 - 6); ctx.stroke();
        ctx.lineWidth = 6; ctx.strokeStyle = skin; ctx.stroke();
      }
    }
    if ((s.glow || 0) > 0) glowDot(ctx, 0, -260, 360, col(P, 'light'), .25 * s.glow);
    ctx.restore();
  }

  // an old desert city at dusk: far domes and minarets in haze, near mud houses with lit windows, palms
  function city(ctx, s, d, t, P) {
    const y = s.y ?? 1480, R = rng('city' + (s.seed || 1)), k = easeOut(d);
    const far = col(P, s.far, 'cityFar'), near = col(P, s.near, 'city'), win = col(P, s.win, 'win'), palmC = col(P, s.palm, 'palm');
    ctx.save(); ctx.globalAlpha *= k;
    const hz = ctx.createLinearGradient(0, y - 620, 0, y); hz.addColorStop(0, rgba(col(P, 'light'), 0)); hz.addColorStop(1, rgba(col(P, 'light'), .16 * (s.haze ?? 1)));
    ctx.fillStyle = hz; ctx.fillRect(-40, y - 620, 1160, 620);
    // far layer: blocks, domes and minarets
    ctx.fillStyle = far;
    for (let x = -80; x < 1160;) {
      const w = 120 + R() * 170, h = 190 + R() * 210, r = R(); ctx.fillRect(x, y - h, w, h);
      if (r < .32) { ctx.beginPath(); ctx.ellipse(x + w / 2, y - h, w * .34, w * .38, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x + w / 2 - 3, y - h - w * .38 - 26, 6, 26); }
      else if (r < .5) { const mx = x + w * (.2 + R() * .6), mh = h + 170 + R() * 120; ctx.fillRect(mx - 15, y - mh, 30, mh); ctx.fillRect(mx - 24, y - mh + 40, 48, 12);
        ctx.beginPath(); ctx.moveTo(mx - 15, y - mh); ctx.lineTo(mx, y - mh - 44); ctx.lineTo(mx + 15, y - mh); ctx.fill(); }
      x += w * (.7 + R() * .35);
    }
    // near layer: mud houses, a shaded side, parapets, lit windows, arched doors
    for (let x = -60; x < 1140;) {
      const w = 130 + R() * 150, h = 110 + R() * 190;
      ctx.fillStyle = near; ctx.fillRect(x, y - h, w, h);
      ctx.fillStyle = mix(near, '#000000', .18); ctx.fillRect(x + w * .8, y - h, w * .2, h);
      ctx.fillStyle = mix(near, '#FFFFFF', .08); ctx.fillRect(x - 4, y - h - 8, w + 8, 10);
      if (R() < .5) for (let c = x + 8; c < x + w - 14; c += 30) { ctx.fillStyle = near; ctx.fillRect(c, y - h - 26, 16, 18); }
      const cols = Math.max(1, Math.floor(w / 58)), rows = Math.max(1, Math.floor((h - 70) / 62));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const wx = x + 22 + c * (w - 44) / Math.max(1, cols - (cols > 1 ? 1 : 0)) - (cols === 1 ? -w / 2 + 30 : 0), wy = y - h + 34 + r * 62, lit = R();
        if (wy > y - 70) continue;
        const fl = .82 + .18 * Math.sin(t * (1.5 + lit * 3) + lit * 9);
        ctx.fillStyle = lit < .55 ? rgba(win, .9 * fl * (s.lights ?? 1)) : rgba('#000000', .28);
        if (lit < .55) glowDot(ctx, wx + 8, wy + 12, 34, win, .22 * fl * (s.lights ?? 1));
        ctx.fillStyle = lit < .55 ? rgba(win, .9 * fl * (s.lights ?? 1)) : rgba('#000000', .28); ctx.fillRect(wx, wy, 16, 24);
      }
      if (R() < .45) { const dx = x + w * (.25 + R() * .4); ctx.fillStyle = mix(near, '#000000', .45); ctx.beginPath(); ctx.moveTo(dx - 20, y); ctx.lineTo(dx - 20, y - 50); ctx.arc(dx, y - 50, 20, Math.PI, 0); ctx.lineTo(dx + 20, y); ctx.fill(); }
      x += w + R() * 30 - 12;
    }
    // palms
    const palms = s.palms || [90, 330, 760, 1000];
    palms.forEach((px, i) => {
      const ph = 220 + (i % 2) * 70 + R() * 50, bend = (i % 2 ? 1 : -1) * (22 + R() * 18), sw = Math.sin(t * .9 + i) * 4, tx = px + bend + sw, ty = y - ph;
      ctx.strokeStyle = palmC; ctx.lineCap = 'round';
      ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(px, y); ctx.quadraticCurveTo(px + bend * .2, y - ph * .55, tx, ty); ctx.stroke();
      for (let f = 0; f < 8; f++) {
        const ang = -Math.PI + f / 7 * Math.PI + (f % 2 ? .12 : -.08), L = 95 + (f % 3) * 18, ex = tx + Math.cos(ang) * L, ey = ty + Math.sin(ang) * L * .5 + 40;
        ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + Math.cos(ang) * L * .55, ty + Math.sin(ang) * L * .6 - 22, ex, ey + sw); ctx.stroke();
      }
    });
    ctx.restore();
  }

  // a gold ring medallion with an icon inside (or a number / a short word as `text`)
  const ICONS = {
    coin(c, k) { c.fillStyle = k.g; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.fill(); c.strokeStyle = k.dk; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 29, 0, TAU); c.stroke();
      c.fillStyle = k.dk; c.beginPath(); c.moveTo(0, -14); c.lineTo(12, 0); c.lineTo(0, 14); c.lineTo(-12, 0); c.fill(); },
    coins(c, k) { for (let i = 0; i < 4; i++) { c.fillStyle = k.g; c.strokeStyle = k.dk; c.lineWidth = 3; c.beginPath(); c.ellipse(-12, 30 - i * 13, 34, 11, 0, 0, TAU); c.fill(); c.stroke(); }
      c.fillStyle = k.g; c.beginPath(); c.arc(26, 2, 26, 0, TAU); c.fill(); c.stroke(); },
    bag(c, k) { c.fillStyle = k.c; c.strokeStyle = k.dk; c.lineWidth = 4; c.beginPath(); c.moveTo(-14, -30); c.quadraticCurveTo(-52, 10, -40, 38); c.quadraticCurveTo(0, 52, 40, 38); c.quadraticCurveTo(52, 10, 14, -30); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-20, -44); c.lineTo(0, -30); c.lineTo(20, -44); c.stroke(); c.fillStyle = k.g; c.beginPath(); c.arc(0, 12, 15, 0, TAU); c.fill(); },
    wheat(c, k) { c.strokeStyle = k.g; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 50); c.quadraticCurveTo(4, 0, 0, -50); c.stroke(); c.fillStyle = k.g;
      for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) { c.save(); c.translate(1, -38 + i * 15); c.rotate(sd * .55); c.beginPath(); c.ellipse(sd * 11, 0, 11, 6, 0, 0, TAU); c.fill(); c.restore(); } },
    scroll(c, k) { c.fillStyle = k.c; c.fillRect(-36, -40, 72, 80); c.fillStyle = k.g; c.beginPath(); c.roundRect(-44, -48, 88, 14, 7); c.fill(); c.beginPath(); c.roundRect(-44, 34, 88, 14, 7); c.fill();
      c.strokeStyle = k.dk; c.lineWidth = 4; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-24, -20 + i * 13); c.lineTo(24 - (i === 3 ? 18 : 0), -20 + i * 13); c.stroke(); } },
    shield(c, k) { c.fillStyle = k.g; c.beginPath(); c.moveTo(0, -48); c.lineTo(40, -32); c.quadraticCurveTo(40, 26, 0, 50); c.quadraticCurveTo(-40, 26, -40, -32); c.closePath(); c.fill();
      c.fillStyle = k.dk; c.fillRect(-5, -26, 10, 50); c.fillRect(-20, -8, 40, 10); },
    crescent(c, k) { c.fillStyle = k.g; c.beginPath(); c.arc(-6, 0, 40, 0, TAU); c.arc(10, -8, 34, 0, TAU, true); c.fill('evenodd'); star(c, 26, 18, 11, k.c); },
    scale(c, k) { c.strokeStyle = k.g; c.fillStyle = k.g; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -42); c.lineTo(0, 40); c.moveTo(-24, 44); c.lineTo(24, 44); c.moveTo(-40, -30); c.lineTo(40, -30); c.stroke();
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 40, -30); c.lineTo(sd * 54, 8); c.lineTo(sd * 26, 8); c.closePath(); c.lineWidth = 2; c.stroke(); c.beginPath(); c.ellipse(sd * 40, 10, 18, 7, 0, 0, Math.PI); c.fill(); } },
    hand(c, k) { c.fillStyle = k.c; c.strokeStyle = k.dk; c.lineWidth = 4; c.beginPath(); c.moveTo(-50, 14); c.quadraticCurveTo(-10, 46, 44, 18); c.quadraticCurveTo(50, 8, 40, 6); c.lineTo(-44, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = k.g; c.beginPath(); c.arc(0, -22, 18, 0, TAU); c.fill(); },
    dua(c, k) { for (const sd of [-1, 1]) { c.fillStyle = k.c; c.strokeStyle = k.dk; c.lineWidth = 4; c.beginPath(); c.moveTo(sd * 4, 40); c.quadraticCurveTo(sd * 46, 30, sd * 40, -30); c.quadraticCurveTo(sd * 30, -46, sd * 18, -30); c.lineTo(sd * 4, 10); c.closePath(); c.fill(); c.stroke(); } },
    key(c, k) { c.strokeStyle = k.g; c.lineWidth = 9; c.beginPath(); c.arc(-24, 0, 18, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(-6, 0); c.lineTo(46, 0); c.moveTo(30, 0); c.lineTo(30, 16); c.moveTo(42, 0); c.lineTo(42, 12); c.stroke(); },
    clock(c, k) { c.fillStyle = k.c; c.beginPath(); c.arc(0, 0, 42, 0, TAU); c.fill(); c.strokeStyle = k.g; c.lineWidth = 6; c.stroke(); c.strokeStyle = k.dk; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -28); c.moveTo(0, 0); c.lineTo(20, 8); c.stroke(); },
    sprout(c, k) { c.fillStyle = k.g; c.beginPath(); c.ellipse(0, 40, 44, 12, 0, 0, TAU); c.fill(); c.strokeStyle = '#9DCB6B'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 36); c.quadraticCurveTo(-4, 0, 2, -16); c.stroke();
      c.fillStyle = '#9DCB6B'; for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(sd * 20, -22, 22, 11, sd * -.5, 0, TAU); c.fill(); } },
    house(c, k) { c.fillStyle = k.c; c.fillRect(-34, -6, 68, 50); c.fillStyle = k.g; c.beginPath(); c.moveTo(-46, -4); c.lineTo(0, -44); c.lineTo(46, -4); c.fill(); c.fillStyle = k.dk; c.fillRect(-10, 16, 20, 28); },
    mosque(c, k) { c.fillStyle = k.c; c.fillRect(-34, 0, 68, 44); c.beginPath(); c.ellipse(0, 0, 30, 34, 0, Math.PI, 0); c.fill(); c.fillRect(40, -40, 12, 84); c.fillStyle = k.g; c.fillRect(-2, -50, 4, 18); c.beginPath(); c.arc(0, -52, 5, 0, TAU); c.fill(); c.fillStyle = k.dk; c.fillRect(-9, 20, 18, 24); },
    bird(c, k) { c.fillStyle = k.c; c.beginPath(); c.ellipse(0, 6, 26, 14, -.15, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-6, 2); c.quadraticCurveTo(-30, -40, -50, -30); c.quadraticCurveTo(-24, -6, -6, 8); c.fill();
      c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(26, -44, 46, -38); c.quadraticCurveTo(26, -6, 8, 8); c.fill(); c.fillStyle = k.g; c.beginPath(); c.moveTo(24, 0); c.lineTo(38, 4); c.lineTo(24, 10); c.fill(); },
    rain(c, k) { c.fillStyle = k.c; for (const [cx, cy, r] of [[-22, -6, 20], [4, -18, 26], [28, -4, 18]]) { c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); } c.fillRect(-40, -6, 80, 18);
      c.fillStyle = '#8FD0E8'; for (const dx of [-24, 0, 24]) { c.beginPath(); c.ellipse(dx, 34 + (dx === 0 ? 8 : 0), 5, 9, 0, 0, TAU); c.fill(); } },
    heart(c, k) { c.fillStyle = k.g; c.beginPath(); c.moveTo(0, 40); c.bezierCurveTo(-60, 0, -30, -46, 0, -18); c.bezierCurveTo(30, -46, 60, 0, 0, 40); c.fill(); },
    book(c, k) { c.fillStyle = k.g; c.beginPath(); c.moveTo(0, -24); c.lineTo(-50, -34); c.lineTo(-50, 34); c.lineTo(0, 42); c.lineTo(50, 34); c.lineTo(50, -34); c.closePath(); c.fill();
      c.fillStyle = k.c; c.beginPath(); c.moveTo(0, -18); c.lineTo(-42, -26); c.lineTo(-42, 28); c.lineTo(0, 34); c.lineTo(42, 28); c.lineTo(42, -26); c.closePath(); c.fill(); c.strokeStyle = k.dk; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -18); c.lineTo(0, 34); c.stroke(); },
    lock(c, k) { c.strokeStyle = k.g; c.lineWidth = 9; c.beginPath(); c.arc(0, -12, 20, Math.PI, 0); c.lineTo(20, 4); c.moveTo(-20, 4); c.lineTo(-20, -12); c.stroke(); c.fillStyle = k.g; c.beginPath(); c.roundRect(-34, 0, 68, 46, 8); c.fill(); c.fillStyle = k.dk; c.beginPath(); c.arc(0, 20, 7, 0, TAU); c.fill(); },
    sun(c, k) { c.fillStyle = k.g; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill(); c.strokeStyle = k.g; c.lineWidth = 6; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 32, Math.sin(a) * 32); c.lineTo(Math.cos(a) * 46, Math.sin(a) * 46); c.stroke(); } },
    star(c, k) { star(c, 0, 0, 44, k.g); },
    check(c, k) { c.strokeStyle = '#7CC67A'; c.lineWidth = 12; c.beginPath(); c.moveTo(-30, 2); c.lineTo(-8, 26); c.lineTo(34, -24); c.stroke(); },
    cross(c, k) { c.strokeStyle = '#E2674F'; c.lineWidth = 12; c.beginPath(); c.moveTo(-26, -26); c.lineTo(26, 26); c.moveTo(26, -26); c.lineTo(-26, 26); c.stroke(); },
    eye(c, k) { c.fillStyle = k.c; c.beginPath(); c.moveTo(-50, 0); c.quadraticCurveTo(0, -42, 50, 0); c.quadraticCurveTo(0, 42, -50, 0); c.fill(); c.fillStyle = k.g; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill(); c.fillStyle = k.dk; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); },
    door(c, k) { c.fillStyle = k.dk; c.strokeStyle = k.g; c.lineWidth = 6; c.beginPath(); c.moveTo(-26, 46); c.lineTo(-26, -14); c.arc(0, -14, 26, Math.PI, 0); c.lineTo(26, 46); c.closePath(); c.fill(); c.stroke(); c.fillStyle = k.g; c.beginPath(); c.arc(14, 14, 5, 0, TAU); c.fill(); },
    person(c, k) { c.fillStyle = k.c; c.beginPath(); c.arc(0, -16, 20, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-38, 46); c.quadraticCurveTo(-38, 8, 0, 8); c.quadraticCurveTo(38, 8, 38, 46); c.closePath(); c.fill(); },
    horse(c, k) {   // a horse head in profile with a bridle and a rein
      c.fillStyle = k.g; c.beginPath(); c.moveTo(-30, 50); c.quadraticCurveTo(-36, 6, -22, -24); c.lineTo(-14, -52); c.lineTo(-4, -36); c.quadraticCurveTo(14, -36, 24, -18);
      c.quadraticCurveTo(38, 2, 46, 14); c.quadraticCurveTo(50, 28, 36, 30); c.quadraticCurveTo(22, 30, 14, 22); c.quadraticCurveTo(4, 26, 4, 50); c.closePath(); c.fill();
      c.fillStyle = mix(k.g, '#000000', .25); c.beginPath(); c.moveTo(-22, -24); c.quadraticCurveTo(-40, 0, -34, 40); c.lineTo(-28, 40); c.quadraticCurveTo(-32, 4, -16, -26); c.fill();   // mane
      c.fillStyle = k.dk; c.beginPath(); c.arc(8, -16, 4.5, 0, TAU); c.fill(); c.beginPath(); c.arc(40, 18, 2.5, 0, TAU); c.fill();
      c.strokeStyle = k.c; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(2, -30); c.quadraticCurveTo(10, 0, 18, 24); c.moveTo(26, 4); c.lineTo(36, 30);
      c.moveTo(24, 22); c.quadraticCurveTo(-10, 56, -40, 30); c.stroke(); },
    market(c, k) { const n = 5; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? k.c : k.g; c.beginPath(); c.moveTo(-50 + i * 20, -30); c.lineTo(-30 + i * 20, -30); c.lineTo(-30 + i * 20, -12); c.arc(-40 + i * 20, -12, 10, 0, Math.PI); c.closePath(); c.fill(); }
      c.fillStyle = k.c; c.fillRect(-50, -40, 100, 10); c.fillRect(-44, -4, 6, 46); c.fillRect(38, -4, 6, 46); c.fillStyle = k.g; c.fillRect(-50, 20, 100, 10);
      c.fillStyle = k.c; for (const dx of [-26, -8, 10, 28]) { c.beginPath(); c.arc(dx, 12, 7, 0, TAU); c.fill(); } },
    hourglass(c, k) { c.fillStyle = k.g; c.fillRect(-34, -48, 68, 8); c.fillRect(-34, 40, 68, 8); c.fillStyle = k.c; c.beginPath(); c.moveTo(-26, -40); c.lineTo(26, -40); c.lineTo(4, 0); c.lineTo(26, 40); c.lineTo(-26, 40); c.lineTo(-4, 0); c.closePath(); c.fill();
      const p = (t => .5 + .5 * Math.sin(t * .8))(arguments[2] || 0); c.fillStyle = k.g; c.beginPath(); c.moveTo(-18 * (1 - p * .6), -32 + p * 26); c.lineTo(18 * (1 - p * .6), -32 + p * 26); c.lineTo(0, -2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-22, 40); c.lineTo(22, 40); c.lineTo(0, 40 - 8 - p * 22); c.closePath(); c.fill(); c.fillRect(-1.5, -2, 3, 40); },
    tree(c, k) { c.fillStyle = k.g; c.fillRect(-6, 0, 12, 46); c.fillStyle = '#9DCB6B'; for (const [cx, cy, r] of [[0, -22, 30], [-24, -4, 20], [24, -4, 20]]) { c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); } },
  };
  function star(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }
  function medal(ctx, s, d, t, P) {
    const r = (s.r || 66) * (s.s || 1), x = s.x, y = s.y + Math.sin(t * 1.6 + (s._seed || 0)) * 5, k = easeOut(d);
    const gold = col(P, s.color, 'gold'), inner = col(P, s.inner, 'medal');
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(x, y);
    glowDot(ctx, 0, 0, r * 2.1, gold, .2 * (s.glow ?? 1));
    ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, mix(gold, '#FFFFFF', .35)); g.addColorStop(1, mix(gold, '#000000', .2));
    ctx.strokeStyle = g; ctx.lineWidth = r * .13; ctx.beginPath(); ctx.arc(0, 0, r * .93, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(gold, .45); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * .74, 0, TAU); ctx.stroke();
    ctx.scale(r / 100, r / 100);
    const ic = { g: gold, c: '#F7E9CC', dk: inner };
    if (s.text) { ctx.font = `800 ${s.size || 78}px Cairo`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = gold; ctx.fillText(s.text, 0, 6); }
    else if (ICONS[s.icon]) ICONS[s.icon](ctx, ic, t);
    ctx.restore();
  }

  function coins(ctx, s, d, t, P) {   // a heap of gold coin stacks on the ground; grows with the draw-in
    const sc = s.s || 1, w = (s.w || 200) * sc, R = rng('coins' + (s.seed || s.x)), n = Math.max(2, Math.round(w / 38)), gold = col(P, s.color, 'gold');
    ctx.save();
    for (let i = 0; i < n; i++) {
      const cx = s.x - w / 2 + (i + .5) * w / n + (R() - .5) * 10, hN = Math.max(1, Math.round((1 + R() * (s.h || 5)) * easeOut(d)));
      for (let j = 0; j < hN; j++) { const cy = s.y - 6 - j * 9 * sc;
        ctx.fillStyle = mix(gold, '#000000', .25); ctx.beginPath(); ctx.ellipse(cx, cy + 3, 17 * sc, 6 * sc, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = j === hN - 1 ? mix(gold, '#FFFFFF', .25) : gold; ctx.beginPath(); ctx.ellipse(cx, cy, 17 * sc, 6 * sc, 0, 0, TAU); ctx.fill(); }
    }
    const gl = (t * .6 + (s._seed || 0)) % 1; glowDot(ctx, s.x - w / 2 + gl * w, s.y - 30 * sc, 26, '#FFFFFF', .35 * Math.sin(gl * Math.PI) * d);
    ctx.restore();
  }
  function goldhill(ctx, s, d, t, P) {   // shining mountains of gold (wealth piled up)
    const sc = s.s || 1, w = (s.w || 520) * sc, h = (s.h || 300) * sc * easeOut(d), gold = col(P, s.color, 'gold'), n = s.n || 3, R = rng('gh' + (s.seed || 1));
    ctx.save();
    for (let i = 0; i < n; i++) { const cx = s.x - w / 2 + (i + .5) * w / n + (R() - .5) * 40, hh = h * (.6 + R() * .4), bw = w / n * .75;
      ctx.fillStyle = mix(gold, '#FFFFFF', .2); ctx.beginPath(); ctx.moveTo(cx - bw, s.y); ctx.lineTo(cx, s.y - hh); ctx.lineTo(cx + bw * .1, s.y); ctx.fill();
      ctx.fillStyle = mix(gold, '#000000', .12); ctx.beginPath(); ctx.moveTo(cx, s.y - hh); ctx.lineTo(cx + bw, s.y); ctx.lineTo(cx + bw * .1, s.y); ctx.fill(); }
    ctx.restore();
  }
  function fire(ctx, s, d, t, P) {   // a row of flames along the ground (punishment, haram money)
    const sc = s.s || 1, w = (s.w || 600) * sc, h = (s.h || 70) * sc * easeOut(d), n = Math.round(w / 22);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer ? 'rgba(255,200,80,.85)' : 'rgba(232,90,40,.85)'; ctx.beginPath(); ctx.moveTo(s.x - w / 2, s.y);
      for (let i = 0; i <= n; i++) { const fx = s.x - w / 2 + i * w / n, fh = h * (layer ? .55 : 1) * (.55 + .45 * Math.abs(Math.sin(t * 7 + i * 1.7 + layer))) * (1 - Math.pow(Math.abs(i / n - .5) * 2, 3));
        ctx.quadraticCurveTo(fx - w / n / 2, s.y - fh * .4, fx, s.y - fh); }
      ctx.lineTo(s.x + w / 2, s.y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function mark(ctx, s, d, t, P) {   // a "?" "!" or "..." popping beside the head
    const k = easeOut(d), c = col(P, s.color, 'mark'), sz = (s.size || 76) * (s.s || 1);
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(s.x, s.y + Math.sin(t * 3 + (s._seed || 0)) * 4); ctx.rotate(rad(s.rot ?? 10)); ctx.scale(.7 + .3 * k, .7 + .3 * k);
    if (s.kind === '...') { for (let i = 0; i < 3; i++) { const a = .35 + .65 * clamp(Math.sin(t * 4 - i * .9) * .5 + .5); ctx.fillStyle = rgba(c, a); ctx.beginPath(); ctx.arc(i * sz * .32, -i * sz * .18, sz * .1, 0, TAU); ctx.fill(); } }
    else { ctx.font = `800 ${sz}px Cairo`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 8; ctx.strokeStyle = col(P, 'medal'); ctx.strokeText(s.kind || '?', 0, 0); ctx.fillStyle = c; ctx.fillText(s.kind || '?', 0, 0); }
    ctx.restore();
  }

  // ---------------- props for the doll look: an empty chair, a framed photo, a tea cup with steam ----------------
  function chair(ctx, s, d, t, P) {   // a wooden chair seen at three-quarters; x, y = where it stands on the floor
    const sc = s.s || 1, x = s.x, y = s.y, dir = s.dir || 1, c = s.color ? col(P, s.color) : (P.wood || '#8B5E3C'), sun = P.sun ?? -1;
    const dk = mix(c, '#000000', .35), lt = mix(c, '#FFFFFF', .22), W2 = 120 * sc, D = 46 * sc, seatY = y - 150 * sc;
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4); ctx.translate(x, 0); ctx.scale(dir, 1); ctx.translate(-x, 0);
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .2)); ctx.filter = 'blur(8px)'; ctx.beginPath(); ctx.ellipse(x - sun * 40 * sc, y + 6, W2 * .9, 18 * sc, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    const leg = (lx, ly, top, col2) => { ctx.fillStyle = col2; ctx.fillRect(lx - 6 * sc, top, 12 * sc, ly - top); };
    leg(x - W2 / 2 + D, y - D * .5, seatY - D * .5, dk); leg(x + W2 / 2 + D, y - D * .5, seatY - D * .5, dk);   // back legs
    const bx = x - W2 / 2 + D, by = seatY - D * .5;   // the backrest rises from the back edge
    ctx.fillStyle = dk; ctx.fillRect(bx - 6 * sc, by - 190 * sc, 12 * sc, 190 * sc); ctx.fillRect(bx + W2 - 6 * sc, by - 190 * sc, 12 * sc, 190 * sc);
    ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(bx - 10 * sc, by - 200 * sc, W2 + 20 * sc, 34 * sc, 8 * sc); ctx.fill();
    ctx.fillStyle = mix(c, '#000000', .15); for (let i = 1; i < 4; i++) ctx.fillRect(bx + i * W2 / 4 - 5 * sc, by - 166 * sc, 10 * sc, 150 * sc);
    ctx.fillStyle = lt; ctx.beginPath(); ctx.moveTo(x - W2 / 2, seatY); ctx.lineTo(x + W2 / 2, seatY); ctx.lineTo(x + W2 / 2 + D, seatY - D * .5); ctx.lineTo(x - W2 / 2 + D, seatY - D * .5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c; ctx.fillRect(x - W2 / 2, seatY, W2, 14 * sc); ctx.fillStyle = dk; ctx.beginPath(); ctx.moveTo(x + W2 / 2, seatY); ctx.lineTo(x + W2 / 2 + D, seatY - D * .5); ctx.lineTo(x + W2 / 2 + D, seatY - D * .5 + 14 * sc); ctx.lineTo(x + W2 / 2, seatY + 14 * sc); ctx.fill();
    leg(x - W2 / 2 + 8 * sc, y, seatY + 14 * sc, c); leg(x + W2 / 2 - 8 * sc, y, seatY + 14 * sc, c);   // front legs
    if (s.shawl) { ctx.fillStyle = col(P, s.shawl); ctx.beginPath(); ctx.moveTo(bx - 12 * sc, by - 186 * sc); ctx.quadraticCurveTo(bx + W2 / 2, by - 150 * sc, bx + W2 + 12 * sc, by - 186 * sc);
      ctx.lineTo(bx + W2 + 4 * sc, by - 60 * sc); ctx.quadraticCurveTo(bx + W2 * .55, by - 20 * sc, bx + 6 * sc, by - 70 * sc); ctx.closePath(); ctx.fill(); }
    if ((s.glow || 0) > 0) glowDot(ctx, x, seatY - 60 * sc, 260 * sc, col(P, 'light'), .35 * s.glow);
    ctx.restore();
  }
  function photo(ctx, s, d, t, P) {   // a framed portrait on the wall: a soft figure in a headscarf on a warm sepia ground
    const w = (s.w || 170) * (s.s || 1), h = (s.h || 210) * (s.s || 1), x = s.x, y = s.y, k = easeOut(d), fc = col(P, s.color, 'accent');
    ctx.save(); ctx.globalAlpha *= k;
    if ((s.glow || 0) > 0) glowDot(ctx, x, y, w * 1.6, col(P, 'light'), .4 * s.glow * (1 + .05 * Math.sin(t * 2)));
    ctx.fillStyle = rgba(P.shadow || '#000', .25); ctx.fillRect(x - w / 2 + 10, y - h / 2 + 12, w, h);
    ctx.fillStyle = mix(fc, '#000000', .25); ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = fc; ctx.fillRect(x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12);
    const ix = x - w / 2 + 18, iy = y - h / 2 + 18, iw = w - 36, ih = h - 36, g = ctx.createLinearGradient(0, iy, 0, iy + ih);
    g.addColorStop(0, '#E9D3B0'); g.addColorStop(1, '#B98E62'); ctx.fillStyle = g; ctx.fillRect(ix, iy, iw, ih);
    ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
    ctx.fillStyle = '#5C3F2E'; ctx.beginPath(); ctx.ellipse(x, iy + ih * .44, iw * .26, ih * .27, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, iy + ih * 1.02, iw * .5, ih * .38, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#E8C9A0'; ctx.beginPath(); ctx.ellipse(x, iy + ih * .47, iw * .15, ih * .16, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix + iw * .45, iy); ctx.lineTo(ix, iy + ih * .5); ctx.fill();
    if (s.ribbon) { ctx.fillStyle = '#1D1B1A'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 50, y - h / 2); ctx.lineTo(x + w / 2, y - h / 2); ctx.lineTo(x + w / 2, y - h / 2 + 50); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function cup(ctx, s, d, t, P) {   // a small tea glass on a saucer; steam 0..1 rises in soft curls
    const sc = s.s || 1, x = s.x, y = s.y, k = easeOut(d), c = col(P, s.color, 'accent');
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = mix('#FFFFFF', c, .1); ctx.beginPath(); ctx.ellipse(x, y, 40 * sc, 10 * sc, 0, 0, TAU); ctx.fill();
    const g = ctx.createLinearGradient(x - 18 * sc, 0, x + 18 * sc, 0); g.addColorStop(0, '#E7A64C'); g.addColorStop(.5, '#B5571F'); g.addColorStop(1, '#7A3412');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 20 * sc, y - 56 * sc); ctx.quadraticCurveTo(x - 12 * sc, y - 28 * sc, x - 16 * sc, y - 4 * sc); ctx.lineTo(x + 16 * sc, y - 4 * sc); ctx.quadraticCurveTo(x + 12 * sc, y - 28 * sc, x + 20 * sc, y - 56 * sc); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3 * sc; ctx.stroke();
    const st = clamp(s.steam ?? 1);
    if (st > 0) for (let i = 0; i < 3; i++) {
      const ph = (t * .45 + i / 3) % 1, a = Math.sin(ph * Math.PI) * .45 * st;
      ctx.strokeStyle = rgba('#FFFFFF', a); ctx.lineWidth = 5 * sc; ctx.beginPath();
      for (let j = 0; j <= 12; j++) { const q = j / 12, yy = y - 64 * sc - ph * 120 * sc - q * 70 * sc, xx = x + (i - 1) * 10 * sc + Math.sin(q * 5 + t * 2 + i) * 10 * sc; j ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------- more doll-look props: a prayer rug, a mosque, a janazah bier, a grave, a Qur'an stand ----------------
  function rug(ctx, s, d, t, P) {   // a prayer rug lying on the floor in perspective; x, y = middle of its front edge; the mihrab points to `dir`
    const sc = s.s || 1, w = (s.w || 300) * sc * easeOut(d), dp = (s.depth || 120) * sc, sk = dp * .35, dir = s.dir || 1, x = s.x, y = s.y;
    const c = s.color ? col(P, s.color) : '#7E1F2A', gold = s.trim ? col(P, s.trim) : '#D9A94A';
    const Q = (u, v) => { u = dir > 0 ? u : 1 - u; return [x - w / 2 + u * w + v * sk, y - v * dp]; };
    const poly = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); };
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.5);
    poly([Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)]); ctx.fillStyle = c; ctx.fill();
    ctx.fillStyle = mix(c, '#000000', .3); ctx.beginPath(); ctx.moveTo(...Q(0, 0)); ctx.lineTo(...Q(1, 0)); ctx.lineTo(Q(1, 0)[0], Q(1, 0)[1] + 6 * sc); ctx.lineTo(Q(0, 0)[0], Q(0, 0)[1] + 6 * sc); ctx.fill();
    ctx.strokeStyle = gold; ctx.lineWidth = 3 * sc; poly([Q(.05, .12), Q(.95, .12), Q(.95, .88), Q(.05, .88)]); ctx.stroke();
    ctx.fillStyle = mix(c, '#000000', .25); ctx.beginPath(); ctx.moveTo(...Q(.66, .22)); ctx.lineTo(...Q(.8, .22)); ctx.quadraticCurveTo(...Q(.93, .22), ...Q(.93, .5));
    ctx.quadraticCurveTo(...Q(.93, .78), ...Q(.8, .78)); ctx.lineTo(...Q(.66, .78)); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const u of [.25, .4]) { ctx.beginPath(); ctx.moveTo(...Q(u, .5)); ctx.lineTo(...Q(u + .06, .3)); ctx.lineTo(...Q(u + .12, .5)); ctx.lineTo(...Q(u + .06, .7)); ctx.closePath(); ctx.stroke(); }
    ctx.lineWidth = 2 * sc; for (const u of [0, 1]) for (let i = 0; i <= 8; i++) { const [fx, fy] = Q(u, i / 8); ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + (u ? 1 : -1) * dir * 9 * sc, fy); ctx.stroke(); }
    ctx.restore();
  }
  function masjid(ctx, s, d, t, P) {   // a solid mosque: shaded hall, a dome on a drum, one minaret, lit arched windows; x, y = middle of the base
    const sc = s.s || 1, x = s.x, y = s.y, w = 380 * sc, h = 190 * sc, dz = 70 * sc, sun = P.sun ?? -1, k = clamp(d * 1.3), gl = s.glow ?? .8;
    const body = s.color ? col(P, s.color) : '#E8DCC6', dome = s.dome ? col(P, s.dome) : '#3F8F80', L = col(P, 'light');
    const lit = mix(body, '#FFFFFF', .12), shade = mix(body, '#000000', .3);
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .25) * .8); ctx.filter = 'blur(10px)'; ctx.beginPath(); ctx.ellipse(x - sun * 60 * sc, y + 8 * sc, w * .62, 24 * sc, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    // minaret behind on the left
    const mx = x - w / 2 + 30 * sc, mh = 470 * sc, mg = ctx.createLinearGradient(mx - 22 * sc, 0, mx + 22 * sc, 0); mg.addColorStop(0, sun < 0 ? lit : shade); mg.addColorStop(1, sun < 0 ? shade : lit);
    ctx.fillStyle = mg; ctx.fillRect(mx - 22 * sc, y - mh, 44 * sc, mh);
    ctx.fillStyle = shade; ctx.beginPath(); ctx.ellipse(mx, y - mh + 70 * sc, 36 * sc, 10 * sc, 0, 0, TAU); ctx.fill(); ctx.fillRect(mx - 34 * sc, y - mh + 60 * sc, 68 * sc, 10 * sc);
    ctx.fillStyle = dome; ctx.beginPath(); ctx.moveTo(mx - 24 * sc, y - mh); ctx.quadraticCurveTo(mx, y - mh - 90 * sc, mx, y - mh - 96 * sc); ctx.quadraticCurveTo(mx, y - mh - 90 * sc, mx + 24 * sc, y - mh); ctx.fill();
    // hall: front face, side face, roof
    ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2 + dz, y - dz * .5); ctx.lineTo(x + w / 2 + dz, y - h - dz * .5); ctx.lineTo(x + w / 2, y - h); ctx.fill();
    ctx.fillStyle = mix(body, '#FFFFFF', .2); ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x + w / 2, y - h); ctx.lineTo(x + w / 2 + dz, y - h - dz * .5); ctx.lineTo(x - w / 2 + dz, y - h - dz * .5); ctx.fill();
    const fg = ctx.createLinearGradient(0, y - h, 0, y); fg.addColorStop(0, lit); fg.addColorStop(1, mix(body, '#000000', .08)); ctx.fillStyle = fg; ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = mix(body, '#000000', .18); for (let i = 0; i < 12; i++) ctx.fillRect(x - w / 2 + i * w / 12 + 4 * sc, y - h - 12 * sc, w / 24, 12 * sc);
    // drum and dome
    const cx = x + dz * .5, top = y - h - dz * .25;
    ctx.fillStyle = mix(body, '#000000', .05); ctx.fillRect(cx - 95 * sc, top - 46 * sc, 190 * sc, 46 * sc);
    const dg = ctx.createRadialGradient(cx + sun * 50 * sc, top - 150 * sc, 10 * sc, cx, top - 90 * sc, 150 * sc); dg.addColorStop(0, mix(dome, '#FFFFFF', .45)); dg.addColorStop(.6, dome); dg.addColorStop(1, mix(dome, '#000000', .35));
    ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(cx - 105 * sc, top - 44 * sc); ctx.bezierCurveTo(cx - 110 * sc, top - 180 * sc, cx + 110 * sc, top - 180 * sc, cx + 105 * sc, top - 44 * sc); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#D9B45A'; ctx.lineWidth = 4 * sc; ctx.beginPath(); ctx.moveTo(cx, top - 150 * sc); ctx.lineTo(cx, top - 190 * sc); ctx.stroke();
    ctx.fillStyle = '#D9B45A'; ctx.beginPath(); ctx.arc(cx, top - 204 * sc, 12 * sc, 0, TAU); ctx.arc(cx + 5 * sc, top - 207 * sc, 10 * sc, 0, TAU, true); ctx.fill('evenodd');
    // arched door and windows, lit from inside
    const arch = (ax, aw, ah) => { ctx.beginPath(); ctx.moveTo(ax - aw / 2, y - 8 * sc); ctx.lineTo(ax - aw / 2, y - ah + aw / 2); ctx.arc(ax, y - ah + aw / 2, aw / 2, Math.PI, 0); ctx.lineTo(ax + aw / 2, y - 8 * sc); ctx.closePath(); };
    for (const [ax, aw, ah] of [[x, 70 * sc, 130 * sc], [x - 120 * sc, 40 * sc, 110 * sc], [x + 120 * sc, 40 * sc, 110 * sc]]) {
      arch(ax, aw, ah); ctx.fillStyle = mix(shade, '#000000', .3); ctx.fill();
      if (gl > 0) { arch(ax, aw * .82, ah * .92); ctx.fillStyle = rgba(L, .85 * gl * (.92 + .08 * Math.sin(t * 3 + ax))); ctx.fill(); glowDot(ctx, ax, y - ah * .5, aw * 1.6, L, .25 * gl); }
    }
    ctx.restore();
  }
  function bier(ctx, s, d, t, P) {   // a janazah: a wooden bier with a green cloth over the body and gold bands; x, y = the top of the frame's middle
    const sc = s.s || 1, w = (s.w || 300) * sc, x = s.x, y = s.y + Math.sin(t * 5.2) * 2 * sc, c = s.color ? col(P, s.color) : '#1F5C45', wood = '#6B4428';
    ctx.save(); ctx.globalAlpha *= clamp(d * 1.4);
    ctx.fillStyle = wood; ctx.beginPath(); ctx.roundRect(x - w / 2 - 50 * sc, y - 4 * sc, w + 100 * sc, 12 * sc, 6 * sc); ctx.fill();   // carrying poles
    ctx.fillStyle = mix(wood, '#000000', .25); ctx.fillRect(x - w / 2, y - 26 * sc, w, 26 * sc);
    const g = ctx.createLinearGradient(0, y - 110 * sc, 0, y); g.addColorStop(0, mix(c, '#FFFFFF', .25)); g.addColorStop(1, mix(c, '#000000', .25));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w / 2 - 8 * sc, y - 14 * sc); ctx.quadraticCurveTo(x - w / 2, y - 92 * sc, x - w * .2, y - 98 * sc);
    ctx.quadraticCurveTo(x + w * .2, y - 112 * sc, x + w / 2 - 20 * sc, y - 96 * sc); ctx.quadraticCurveTo(x + w / 2 + 6 * sc, y - 80 * sc, x + w / 2 + 8 * sc, y - 14 * sc); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#D9B45A'; ctx.lineWidth = 6 * sc;
    for (const u of [-.3, .05, .35]) { ctx.beginPath(); ctx.moveTo(x + u * w, y - 100 * sc - (u > 0 ? 4 : 0) * sc); ctx.quadraticCurveTo(x + u * w + 6 * sc, y - 60 * sc, x + u * w, y - 16 * sc); ctx.stroke(); }
    ctx.strokeStyle = rgba('#D9B45A', .7); ctx.lineWidth = 3 * sc; ctx.beginPath(); ctx.moveTo(x - w / 2 - 6 * sc, y - 22 * sc); ctx.lineTo(x + w / 2 + 6 * sc, y - 22 * sc); ctx.stroke();
    ctx.restore();
  }
  function grave(ctx, s, d, t, P) {   // a simple grave: an earth mound with a plain headstone at one end; x, y = front of the mound on the ground
    const sc = s.s || 1, w = (s.w || 320) * sc, x = s.x, y = s.y, sun = P.sun ?? -1, k = clamp(d * 1.3), dir = s.dir || 1;
    const soil = s.color ? col(P, s.color) : '#7A5A42', stone = s.stone ? col(P, s.stone) : '#CFC6B6';
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = rgba(P.shadow || '#000', (P.shadowA ?? .25)); ctx.filter = 'blur(8px)'; ctx.beginPath(); ctx.ellipse(x - sun * 30 * sc, y + 4 * sc, w * .58, 30 * sc, 0, 0, TAU); ctx.fill(); ctx.filter = 'none';
    const g = ctx.createLinearGradient(0, y - 80 * sc, 0, y); g.addColorStop(0, mix(soil, '#FFFFFF', .18)); g.addColorStop(1, mix(soil, '#000000', .25));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x - w / 2 + 10 * sc, y - 70 * sc, x, y - 74 * sc); ctx.quadraticCurveTo(x + w / 2 - 10 * sc, y - 70 * sc, x + w / 2, y);
    ctx.quadraticCurveTo(x, y + 26 * sc, x - w / 2, y); ctx.fill();
    const R = rng('grave' + (s.seed || 1)); ctx.fillStyle = rgba('#000000', .18);
    for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc(x + (R() - .5) * w * .8, y - 10 * sc - R() * 50 * sc, (2 + R() * 3) * sc, 0, TAU); ctx.fill(); }
    if (s.wet) { ctx.fillStyle = rgba('#FFFFFF', .12 * s.wet); ctx.beginPath(); ctx.ellipse(x + sun * -w * .15, y - 58 * sc, w * .25, 8 * sc, 0, 0, TAU); ctx.fill(); }
    // the headstone (and a small footstone) with a lit face and a shaded side
    for (const [hx, hh, hw] of [[x + dir * (w / 2 - 34 * sc), 150 * sc, 70 * sc], [x - dir * (w / 2 - 30 * sc), 60 * sc, 46 * sc]]) {
      const by = y - 12 * sc;
      ctx.fillStyle = mix(stone, '#000000', .35); ctx.beginPath(); ctx.moveTo(hx + hw / 2, by); ctx.lineTo(hx + hw / 2 + 14 * sc, by - 8 * sc); ctx.lineTo(hx + hw / 2 + 14 * sc, by - hh + hw / 2 - 8 * sc); ctx.lineTo(hx + hw / 2, by - hh + hw / 2); ctx.fill();
      const sg = ctx.createLinearGradient(hx - hw / 2, 0, hx + hw / 2, 0); sg.addColorStop(0, sun < 0 ? mix(stone, '#FFFFFF', .3) : mix(stone, '#000000', .1)); sg.addColorStop(1, sun < 0 ? mix(stone, '#000000', .1) : mix(stone, '#FFFFFF', .3));
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(hx - hw / 2, by); ctx.lineTo(hx - hw / 2, by - hh + hw / 2); ctx.arc(hx, by - hh + hw / 2, hw / 2, Math.PI, 0); ctx.lineTo(hx + hw / 2, by); ctx.closePath(); ctx.fill();
    }
    if (s.plant) { ctx.strokeStyle = '#5E8C4A'; ctx.lineWidth = 4 * sc; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const px = x - w * .15 + i * 22 * sc, sw = Math.sin(t * 1.4 + i) * 3 * sc; ctx.beginPath(); ctx.moveTo(px, y - 66 * sc); ctx.quadraticCurveTo(px + sw, y - 96 * sc, px + 8 * sc + sw, y - 112 * sc); ctx.stroke(); } }
    if ((s.glow || 0) > 0) glowDot(ctx, x, y - 60 * sc, w * .9, col(P, 'light'), .4 * s.glow);
    ctx.restore();
  }
  function rahl(ctx, s, d, t, P) {   // a folding Qur'an stand (rahl) with an open mushaf; light rises from the pages with `glow`
    const sc = s.s || 1, x = s.x, y = s.y, k = easeOut(d), wood = s.color ? col(P, s.color) : '#7A4B2A', cover = '#1F5C45';
    ctx.save(); ctx.globalAlpha *= k;
    if ((s.glow || 0) > 0) glowDot(ctx, x, y - 120 * sc, 200 * sc, col(P, 'light'), .5 * s.glow * (1 + .06 * Math.sin(t * 2.4)));
    ctx.lineCap = 'round';
    for (const [a, b, c2] of [[-1, 1, mix(wood, '#000000', .3)], [1, -1, wood]]) { ctx.strokeStyle = c2; ctx.lineWidth = 14 * sc; ctx.beginPath(); ctx.moveTo(x + a * 46 * sc, y); ctx.lineTo(x + b * 40 * sc, y - 110 * sc); ctx.stroke(); }
    const top = y - 104 * sc;
    ctx.fillStyle = cover; for (const m of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, top + 6 * sc); ctx.lineTo(x + m * 70 * sc, top - 22 * sc); ctx.lineTo(x + m * 72 * sc, top - 12 * sc); ctx.lineTo(x, top + 16 * sc); ctx.fill(); }
    ctx.fillStyle = '#F3EAD6'; for (const m of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, top + 4 * sc); ctx.quadraticCurveTo(x + m * 30 * sc, top - 30 * sc, x + m * 64 * sc, top - 26 * sc); ctx.lineTo(x + m * 66 * sc, top - 16 * sc); ctx.quadraticCurveTo(x + m * 30 * sc, top - 20 * sc, x, top + 10 * sc); ctx.fill(); }
    ctx.strokeStyle = rgba('#5A4A3A', .45); ctx.lineWidth = 1.5 * sc; for (const m of [-1, 1]) for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + m * 12 * sc, top - 2 * sc - i * 5 * sc); ctx.lineTo(x + m * 54 * sc, top - 18 * sc - i * 3 * sc); ctx.stroke(); }
    ctx.restore();
  }

  window.ART = {
    MAN_POSES,
    POSES, lerpPose, rng, rgba, mix, glowDot, clamp, lerp, easeOut, easeInOut, samplePath, pointAt,
    types: { figure, doll, floor, block, ground, door, moon, sun, stars, rays, heart, hands: handsDua, mat, stairs, pillar, cloud, rain, drops, bird, trail, card, chip,
             bigword, label, ring, particles, tree, balance, lantern, mosque, book, chain, hourglass, house, crowd, badge, bubble, orb, arrow, eye, crown, mirror, jar, mask,
             man, city, medal, car, signal, well, building, ptree, coins, goldhill, fire, mark, chair, photo, cup, rug, masjid, bier, grave, rahl },
  };
})();
