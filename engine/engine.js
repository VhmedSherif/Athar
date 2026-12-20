// Clipping engine: turns timeline.json (window.TIMELINE) into a deterministic animation.
// window.seek(t) paints the exact frame for time t; nothing depends on the wall clock.
(function () {
  const { POSES, MAN_POSES, lerpPose, rgba, mix, clamp, lerp, easeOut, easeInOut, samplePath, pointAt, types } = window.ART;
  const TL = window.TIMELINE, W = 1080, H = 1920;
  const EASE = { out: easeOut, inOut: easeInOut, lin: k => clamp(k), in: k => Math.pow(clamp(k), 3),
                 back: k => { k = clamp(k); const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); } };

  const PALETTES = {
    sand:     { bg1: '#F4EEE3', bg2: '#E5DAC6', ink: '#1F2A30', soft: '#8E928C', accent: '#1E7A78', accent2: '#E0624A', light: '#F6C76A', line: '#BDB09A', disc: '#FFFFFF', hill: '#E2D6BF', glow: false, ambient: 'dust' },
    night:    { bg1: '#17414C', bg2: '#06171D', ink: '#F4ECDD', soft: '#7FA2A6', accent: '#F2C14E', accent2: '#E86A5A', light: '#FFD98A', line: '#3E6670', disc: '#1E4E5A', hill: '#0B2229', glow: true, ambient: 'stars' },
    ink:      { bg1: '#27241F', bg2: '#12100E', ink: '#EFE6D5', soft: '#8D8373', accent: '#D9B26F', accent2: '#C8553D', light: '#F3CF8A', line: '#4A443C', disc: '#2F2A24', hill: '#1B1916', glow: true, ambient: 'motes' },
    midnight: { bg1: '#1F2E40', bg2: '#0B141E', ink: '#EEF2F5', soft: '#7D8DA0', accent: '#F2B57A', accent2: '#E2685C', light: '#FFE3B0', line: '#33465C', disc: '#2A3B50', hill: '#101B27', glow: true, ambient: 'stars' },
    dawn:     { bg1: '#22325A', bg2: '#B97C5E', ink: '#FFF3E6', soft: '#C2B2BC', accent: '#FFD27A', accent2: '#FF9E7A', light: '#FFE6A8', line: '#7F7A8C', disc: '#34406A', hill: '#2A2840', glow: true, ambient: 'motes' },
    olive:    { bg1: '#4A5632', bg2: '#313A1F', ink: '#F3E6C6', soft: '#A8A67B', accent: '#EDB54C', accent2: '#D2693D', light: '#FFE29A', line: '#6C7449', disc: '#5A6640', hill: '#3C4627', glow: false, ambient: 'dust' },
    maroon:   { bg1: '#7A3322', bg2: '#57200F', ink: '#F7E8CB', soft: '#C99A7C', accent: '#F5C452', accent2: '#F7E8CB', light: '#FFE1A0', line: '#9A5540', disc: '#8C4330', hill: '#64281A', glow: false, ambient: 'dust' },
    paper:    { bg1: '#F1EADA', bg2: '#E4D9C2', ink: '#2B2622', soft: '#9A8F80', accent: '#C8553D', accent2: '#1E6F7A', light: '#F2B880', line: '#B7AA94', disc: '#FFFFFF', hill: '#E3D7BF', glow: false, ambient: 'dust' },
    // the "3D doll" sets (look: 'doll' draws every figure as a wooden mannequin with a cast shadow; sun = light side)
    dune:     { bg1: '#F3E9D6', bg2: '#E6D3B0', ink: '#2A2420', soft: '#9C8B74', accent: '#E8952A', accent2: '#C2412D', light: '#FFE2A6', line: '#CDB590', disc: '#FFFFFF', hill: '#E9D4AE', floor: '#E7D0A6', wall: '#F3E9D6', glow: false, ambient: 'dust', look: 'doll', doll: '#F1E8DA', shadow: '#6A4A2A', shadowA: .24, sun: -1 },
    room:     { bg1: '#C9B89D', bg2: '#A8957A', ink: '#2A2420', soft: '#7F705D', accent: '#E8952A', accent2: '#C2412D', light: '#FFF1D2', line: '#9C8A70', disc: '#FFFFFF', hill: '#BCA888', floor: '#CDBB9E', wall: '#BFAE93', glow: false, ambient: 'dust', look: 'doll', doll: '#F1E8DA', shadow: '#3E2C1C', shadowA: .26, sun: -1 },
    dusk:     { bg1: '#6A5A7C', bg2: '#4A3F5C', ink: '#FBF4EA', soft: '#C2B4CC', accent: '#F4B740', accent2: '#E4573D', light: '#FFD98A', line: '#85769A', disc: '#5D4F70', hill: '#A9705A', floor: '#B07A5E', wall: '#6A5A7C', glow: false, ambient: 'dust', look: 'doll', doll: '#E9D3B4', shadow: '#2A1A20', shadowA: .3, sun: 1 },
    studio:   { bg1: '#2B2D34', bg2: '#16171B', ink: '#F4F0E8', soft: '#80838D', accent: '#F4B740', accent2: '#E05A47', light: '#FFE9BE', line: '#3B3E46', disc: '#2F3239', hill: '#1E2025', floor: '#24262C', wall: '#2B2D34', glow: true, ambient: 'motes', look: 'doll', doll: '#ECE5DA', shadow: '#000000', shadowA: .45, sun: -1 },
    // journey sets for the doll look (floor style 'land'): varied daylight and night colours
    meadow:   { bg1: '#9CCBE0', bg2: '#E9F1E4', ink: '#1E2A22', soft: '#6F8775', accent: '#C9671E', accent2: '#B23A3A', light: '#FFF0C2', line: '#A9C29A', disc: '#FFFFFF', hill: '#86AE6A', floor: '#9CC27C', leaf: '#5E8F4A', water: '#4E9BB5', wall: '#E9F1E4', glow: false, ambient: 'dust', look: 'doll', doll: '#F3EBDD', shadow: '#2E4A28', shadowA: .24, sun: -1 },
    sea:      { bg1: '#7DB4C8', bg2: '#F1E6D0', ink: '#14303A', soft: '#6C8C94', accent: '#C2611E', accent2: '#A8323C', light: '#FFF0C8', line: '#B9C7C2', disc: '#FFFFFF', hill: '#8FB0A8', floor: '#E6D4AC', leaf: '#4E8A6A', water: '#3C8DA8', wall: '#F1E6D0', glow: false, ambient: 'dust', look: 'doll', doll: '#F3EBDD', shadow: '#4A3A22', shadowA: .22, sun: 1 },
    blossom:  { bg1: '#F2B9A8', bg2: '#FCEADB', ink: '#2E1E22', soft: '#A07C78', accent: '#B9502A', accent2: '#962E3E', light: '#FFE2B6', line: '#E3BFAE', disc: '#FFFFFF', hill: '#D9A48C', floor: '#E8C6A2', leaf: '#C9707A', water: '#7FA8C0', wall: '#FCEADB', glow: false, ambient: 'dust', look: 'doll', doll: '#F5EDE3', shadow: '#5A2E2A', shadowA: .22, sun: 1 },
    forest:   { bg1: '#1C3029', bg2: '#4E6A4C', ink: '#F2EEDF', soft: '#9DB09A', accent: '#F2C14E', accent2: '#E5704F', light: '#FFE4A0', line: '#3B5440', disc: '#2A4236', hill: '#2E4A34', floor: '#3E5C3C', leaf: '#2F5A36', water: '#3E6F7A', wall: '#2A4236', glow: true, ambient: 'motes', look: 'doll', doll: '#ECE4D6', shadow: '#000000', shadowA: .34, sun: -1 },
    moonlit:  { bg1: '#0D1830', bg2: '#2D426B', ink: '#EEF2FA', soft: '#8C9CB8', accent: '#F4C25B', accent2: '#E8735E', light: '#FFE7B0', line: '#33456A', disc: '#1C2A48', hill: '#1E2B48', floor: '#2A3A5C', leaf: '#1F3350', water: '#24406A', wall: '#1C2A48', glow: true, ambient: 'stars', look: 'doll', doll: '#E6E0D4', shadow: '#000000', shadowA: .4, sun: 1 },
    // the storyteller sets (one `man` in a `city` at dusk, gold `medal`s): crimson = rose dusk, crimsonNight, amber = warm hope
    crimson:      { bg1: '#2B1219', bg2: '#A65F57', ink: '#F7EAD8', soft: '#CBA79C', accent: '#EBBA4E', accent2: '#E8694F', light: '#FFD9A0', line: '#7A4B4E', disc: '#3A1820', hill: '#6A3A34',
                    city: '#7C4C3E', cityFar: '#5E2F37', win: '#F6C66A', palm: '#3C3424', gold: '#E9B949', medal: '#3A1820', glass: '#22111A', mark: '#F5C53B', glow: true, ambient: 'stars' },
    crimsonNight: { bg1: '#160911', bg2: '#4A1C27', ink: '#F7EAD8', soft: '#B4918F', accent: '#EBBA4E', accent2: '#E8694F', light: '#FFD39A', line: '#5E3540', disc: '#2E1219', hill: '#3A1E22',
                    city: '#4F2C2A', cityFar: '#3A1822', win: '#F2B85A', palm: '#2A2219', gold: '#E9B949', medal: '#2E1219', glass: '#12080D', mark: '#F5C53B', glow: true, ambient: 'stars' },
    amber:        { bg1: '#3A1E2E', bg2: '#E39B6A', ink: '#FFF3E2', soft: '#E3BFA6', accent: '#FFD06A', accent2: '#E8694F', light: '#FFE3A8', line: '#9A6A5E', disc: '#4A2632', hill: '#8A5040',
                    city: '#93593F', cityFar: '#74404A', win: '#FFD983', palm: '#4A3A24', gold: '#F2C75A', medal: '#43202C', glass: '#2C1620', mark: '#FFD23F', glow: true, ambient: 'motes' },
    rose:     { bg1: '#F8E8DD', bg2: '#EFCCB9', ink: '#2A1F1C', soft: '#A2877C', accent: '#E06C4C', accent2: '#B23A3A', light: '#FFC98A', line: '#D9B3A0', disc: '#FFFFFF', hill: '#EBC9B6', glow: false, ambient: 'dust' },
  };
  function palette(name, over) {
    const base = PALETTES[name] || PALETTES.sand;
    const P = Object.assign({ wall: base.bg1, floor: base.hill, shadow: '#000000', paper: '#F3EBDA', paperInk: '#2A2622', stain: '#2B2420', water: '#7FC4D6', gold: '#E9B949', mark: '#F5C53B', good: '#2E9E6A' }, base, over || {});
    return P;
  }

  // ---------------- grain (static, generated once, seeded) ----------------
  const grain = document.createElement('canvas'); grain.width = 360; grain.height = 640;
  { const g = grain.getContext('2d'), img = g.createImageData(360, 640), R = window.ART.rng('grain');
    for (let i = 0; i < img.data.length; i += 4) { const v = R() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); }

  const stage = document.getElementById('stage'), flash = document.getElementById('flash');

  // ---------------- layouts (mix / podcast styles) ----------------
  // The speaker's video is composited UNDER these frames by render.js; the page is transparent wherever the
  // motion does not cover it. motion: full motion · speaker: video only (the motion opens / closes over it as an
  // iris, r) · duo: render.js lays duo.mp4 (host on top, guest below) over the video · split: motion on top (0..860).
  const VIDEO = !!TL.meta.video;
  const LAY = { motion: { hM: 1920, k: 0, cap: 1480, r: 1, duo: 0 }, split: { hM: 860, k: 1, cap: 1480, r: 1, duo: 0 },
                speaker: { hM: 1920, k: 0, cap: 1400, r: 0, duo: 0 }, duo: { hM: 1920, k: 0, cap: 1610, r: 0, duo: 1 } };
  const LKEYS = ['hM', 'k', 'cap', 'r', 'duo'];
  const layoutTrack = (TL.layout || []).slice().sort((a, b) => a.t - b.t);
  function layoutAt(t) {
    const first = LAY[(layoutTrack[0] || {}).mode || 'motion'];
    let cur = { ...first }, mode = (layoutTrack[0] || {}).mode || 'motion';
    for (const e of layoutTrack) {
      if (t < e.t) break;
      const to = LAY[e.mode] || LAY.motion, q = easeInOut((t - e.t) / (e.dur || .6)), nx = {};
      for (const k of LKEYS) nx[k] = lerp(cur[k], to[k], q);
      cur = nx; mode = q > .5 ? e.mode : mode;
    }
    cur.mode = mode; return cur;
  }
  // the layout a caption page belongs to: the one in force when the page starts (it keeps that place and colour)
  function modeAt(t) {
    let m = (layoutTrack[0] || {}).mode || 'motion';
    for (const e of layoutTrack) if (e.t <= t + 1e-3) m = e.mode;
    return m;
  }
  if (VIDEO) {
    document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent';
    stage.style.setProperty('--cap-accent', TL.meta.capAccent || '#F2C14E'); stage.style.setProperty('--cap-accent2', TL.meta.capAccent2 || '#FF7A66');
  }
  const env = TL.env || [], envFps = TL.envFps || 30;
  const envAt = t => { if (!env.length) return 0; const i = t * envFps, a = Math.floor(i), k = i - a; return lerp(env[Math.min(env.length - 1, Math.max(0, a))] || 0, env[Math.min(env.length - 1, a + 1)] || 0, k); };

  // ---------------- build scenes ----------------
  const scenes = TL.scenes.map((sc, si) => {
    const P = palette(sc.palette || TL.meta.palette, sc.colors);
    const root = document.createElement('div'); root.className = 'scene'; stage.insertBefore(root, flash);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; root.appendChild(cv);
    const layer = document.createElement('div'); layer.className = 'layer'; root.appendChild(layer);
    const corner = TL.meta.header === 'corner', safe = !!TL.meta.safe;   // meta.safe: keep text clear of the Instagram UI (top 250, bottom 420)
    if (corner) {
      const kt = sc.kicker ?? TL.meta.kicker;
      if (kt) { const k = document.createElement('div'); k.className = 'kicker corner'; k.textContent = kt; k.style.color = P.accent; if (safe) k.style.top = '250px'; layer.appendChild(k); }
      if (TL.meta.speaker && sc.speaker !== false) { const sp = document.createElement('div'); sp.className = 'speaker corner'; sp.textContent = TL.meta.speaker; sp.style.color = rgba(P.ink, .7); if (safe) sp.style.top = '264px'; layer.appendChild(sp); }
    } else if (sc.kicker) {
      const k = document.createElement('div'); k.className = 'kicker';
      k.innerHTML = `<span class="ln l"></span><span class="kt"></span><span class="ln r"></span>`;
      k.querySelector('.kt').textContent = sc.kicker; k.querySelector('.kt').style.color = P.accent;
      k.querySelectorAll('.ln').forEach(l => { l.style.background = P.line; l.style.setProperty('--dot', P.accent); });
      const st = document.createElement('style'); st.textContent = `.s${si} .kicker .ln::before{background:${P.accent}}`; root.appendChild(st); root.classList.add('s' + si);
      layer.appendChild(k);
    }
    const hasSpeaker = !corner && TL.meta.speaker && sc.speaker !== false;
    if (hasSpeaker) {
      const sp = document.createElement('div'); sp.className = 'speaker'; sp.style.top = sc.kicker ? '226px' : '176px';
      const span = document.createElement('span'); span.textContent = '🎙 ' + TL.meta.speaker;
      span.style.cssText = `color:${P.ink};background:${rgba(P.accent, .16)};border:1.5px solid ${rgba(P.accent, .55)};`;
      sp.appendChild(span); layer.appendChild(sp);
    }
    if (TL.meta.handle) { const h = document.createElement('div'); h.className = 'handle'; h.textContent = TL.meta.handle; h.style.color = rgba(P.soft, .75); layer.appendChild(h); }

    const topBase = (corner ? 250 : hasSpeaker ? 300 : (sc.kicker ? 262 : 210)) + (safe ? 120 : 0);
    const pages = (sc.pages || []).map(pg => {
      const div = document.createElement('div'); div.className = 'beat'; layer.appendChild(div);
      const ty = TL.meta.textY, pos = ty && (pg.pos || 'top') === 'top' && pg.y == null ? 'center' : (pg.pos || 'top');   // meta.textY: every default page centred on that line
      if (pos === 'top') div.style.top = (pg.y ?? topBase) + 'px';
      else if (pos === 'low') div.style.top = (pg.y ?? (safe ? 1280 : 1470)) + 'px';
      else { div.style.top = (pg.y ?? ty ?? 860) + 'px'; div.style.transformOrigin = 'center'; div.dataset.center = '1'; }
      const blocks = pg.blocks.map(b => {
        const bd = document.createElement('div'); div.appendChild(bd);
        if (b.gap) bd.style.marginTop = b.gap + 'px';
        const words = [];
        for (const line of b.lines) {
          const ld = document.createElement('div'); ld.className = 'line st-' + (b.style || 'speech'); bd.appendChild(ld);
          if (b.size) ld.style.fontSize = b.size + 'px';
          for (const tok of line) {
            const sp = document.createElement('span'); sp.className = tok.accent === 2 ? 'w acc acc2' : tok.accent ? 'w acc' : 'w'; sp.textContent = tok.text; ld.appendChild(sp);
            const base = b.style === 'small' ? P.soft : (b.color ? (P[b.color] || b.color) : P.ink);
            sp.style.color = tok.accent ? (tok.accent === 2 ? P.accent2 : P.accent) : base;
            if (tok.accent && P.glow) sp.style.textShadow = `0 0 26px ${rgba(tok.accent === 2 ? P.accent2 : P.accent, .55)}`;
            words.push({ el: sp, t: tok.t, accent: !!tok.accent });
          }
        }
        let cite = null;
        if (b.cite) { cite = document.createElement('div'); cite.className = 'cite'; cite.textContent = b.cite; cite.style.color = P.soft; bd.appendChild(cite); }
        return { el: bd, words, start: b.start, dimAt: b.dimAt, dim: b.dim, cite, citeAt: b.citeAt ?? (b.words_end ?? b.start + .6) };
      });
      return { el: div, start: pg.start, end: pg.end, blocks, center: pos === 'center', top0: div.style.top };
    });

    // art: normalise elements once
    const art = (sc.art || []).map((e, i) => {
      const el = JSON.parse(JSON.stringify(e)); el._seed = i * 1.37 + si; el.do = (el.do || []).slice();
      if (el.enter === 'walk') {
        const toX = el.x; el.x = el.from ?? (toX < 540 ? -140 : 1220);
        el.do.unshift({ at: el.at, dur: el.enterDur || 1.8, x: toX, ease: 'inOut' });
      }
      el.do.sort((a, b) => a.at - b.at);
      if (el.path) el._poly = samplePath(el.path);
      return el;
    });
    return { sc, P, root, cv, ctx: cv.getContext('2d'), layer, pages, art, start: sc.start, end: sc.end, tr: sc.transition || { type: 'fade', dur: .5 } };
  });

  // ---------------- element state at time t ----------------
  function numAt(el, key, t) {
    let v = el[key] ?? 0;
    for (const a of el.do) { if (t < a.at) break; if (typeof a[key] === 'number') v = lerp(v, a[key], (EASE[a.ease] || easeInOut)((t - a.at) / (a.dur ?? .6))); }
    return v;
  }
  function stateAt(el, t) {
    const LIB = el.type === 'man' ? MAN_POSES : POSES;
    const s = Object.assign({}, el); s._pose = LIB[el.pose || 'stand'] || LIB.stand;
    for (const a of el.do) {
      if (t < a.at) break;
      const k = (EASE[a.ease] || easeInOut)((t - a.at) / (a.dur ?? .6));
      for (const key in a) {
        if (key === 'at' || key === 'dur' || key === 'ease') continue;
        const val = a[key];
        if (key === 'pose') s._pose = lerpPose(s._pose, LIB[val] || LIB.stand, k);
        else if (typeof val === 'number') s[key] = lerp(s[key] ?? (key === 'o' || key === 's' ? 1 : 0), val, k);
        else if (key === 'color' && /^#/.test(val) && /^#/.test(s.color || '')) s.color = mix(s.color, val, k);
        else if (k >= .5) s[key] = val;
      }
    }
    if (el.type === 'figure') {
      const v = (numAt(el, 'x', t + .04) - numAt(el, 'x', t - .04)) / .08;
      s._walk = el.walk === false ? 0 : clamp(Math.abs(v) / 110);
      if (Math.abs(v) > 15 && el.autoDir !== false) s.dir = Math.sign(v);
    }
    if (el._poly && s.p != null) { const [x, y] = pointAt(el._poly, s.p); s.x = x; s.y = y; }
    if (el.react) s.glow = (s.glow || 0) + envAt(t) * el.react;
    return s;
  }
  const ENTER_DUR = { draw: .9, fade: .5, pop: .45, rise: .55, grow: .7, none: 0, walk: 0, blur: .6 };

  function drawArt(S, t, over) {
    const { ctx, P, sc } = S;
    for (const el of S.art) {
      if (!!el.over !== !!over) continue;   // "over": true elements float above the video, unclipped
      const at = el.at ?? S.start;
      if (t < at) continue;
      const exitDur = el.exitDur ?? .45;
      if (el.out != null && t > el.out + exitDur) continue;
      const s = stateAt(el, t), enter = el.enter || (['figure', 'door', 'heart', 'hands', 'stairs', 'trail', 'arrow', 'house', 'mosque', 'ground', 'eye', 'sun'].includes(el.type) ? 'draw' : 'fade');
      const ed = el.enterDur ?? ENTER_DUR[enter] ?? .5;
      const k = ed > 0 ? clamp((t - at) / ed) : 1;
      let d = 1, alpha = s.o ?? 1, scl = 1, dy = 0, blur = 0;
      if (enter === 'draw') d = easeInOut(k);
      else if (enter === 'fade') alpha *= easeOut(k);
      else if (enter === 'pop') { alpha *= easeOut(k); scl = EASE.back(k) * .4 + .6; }
      else if (enter === 'rise') { alpha *= easeOut(k); dy = (1 - easeOut(k)) * 60; }
      else if (enter === 'grow') { scl = EASE.back(k); }
      else if (enter === 'blur') { alpha *= easeOut(k); blur = (1 - easeOut(k)) * 16; }
      if (el.out != null && t > el.out) {
        const q = easeInOut((t - el.out) / exitDur);
        if (el.exit === 'undraw') d *= 1 - q; else if (el.exit === 'shrink') scl *= 1 - q; else alpha *= 1 - q;
      }
      if (alpha <= .002 || scl <= .002) continue;
      ctx.save(); ctx.globalAlpha = alpha;
      if (blur > .05) ctx.filter = `blur(${blur.toFixed(2)}px)`;
      const ax = s.x ?? 540, ay = s.y ?? 960;
      if (scl !== 1 || s.rot || dy) { ctx.translate(ax, ay + dy); ctx.rotate((s.rot || 0) * Math.PI / 180); ctx.scale(scl, scl); ctx.translate(-ax, -ay); }
      const fn = types[el.type];
      if (fn) fn(ctx, s, d, t, P); else console.warn('unknown art type', el.type);
      ctx.restore();
    }
  }

  function drawScene(S, t) {
    const { ctx, P, sc } = S;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none';
    const L = VIDEO ? layoutAt(t) : LAY.motion;
    ctx.clearRect(0, 0, W, H);
    const IR = [540, 900, 1160];   // iris centre and the radius that covers the frame
    if (L.hM > 1 && L.r > .001) {
      ctx.save();
      if (L.hM < H) { ctx.beginPath(); ctx.rect(0, 0, W, L.hM); ctx.clip(); }
      if (L.r < .999) { ctx.beginPath(); ctx.arc(IR[0], IR[1], L.r * IR[2], 0, Math.PI * 2); ctx.clip(); }
      drawMotion(S, t, L);
      ctx.restore();
      if (L.r < .999) {   // a lit rim on the opening circle
        ctx.save(); ctx.strokeStyle = rgba(P.accent, .85 * Math.sin(Math.PI * L.r)); ctx.lineWidth = 5;
        ctx.shadowColor = P.accent; ctx.shadowBlur = 28;
        ctx.beginPath(); ctx.arc(IR[0], IR[1], L.r * IR[2], 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    }
    const vis = VIDEO ? (L.hM < H - 1 ? 1 : 1 - L.r) : 0;   // how much of the video shows
    if (vis > .001) {
      // caption shade over the video, and a thin lit seam under the motion area
      const top = L.cap - 160, gr = ctx.createLinearGradient(0, top, 0, H);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.35, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,.7)');
      ctx.globalAlpha = vis; ctx.fillStyle = gr; ctx.fillRect(0, Math.max(top, L.hM < H - 1 ? L.hM : 0), W, H); ctx.globalAlpha = 1;
      if (L.duo * (1 - L.r) > .001) drawDuo(ctx, P, L.duo * (1 - L.r));
      if (L.hM > 2 && L.hM < H - 1) {
        const sg = ctx.createLinearGradient(0, L.hM - 26, 0, L.hM + 26);
        sg.addColorStop(0, rgba(P.accent, 0)); sg.addColorStop(.5, rgba(P.accent, .55)); sg.addColorStop(1, rgba(P.accent, 0));
        ctx.fillStyle = sg; ctx.fillRect(0, L.hM - 26, W, 52);
        ctx.fillStyle = P.accent; ctx.fillRect(0, L.hM - 1.5, W, 3);
      }
    }
    ctx.save(); drawArt(S, t, true); ctx.restore();
  }

  // duo layout: a lit seam between the host (top) and the guest (bottom) and a name on each side of it
  function drawDuo(ctx, P, k) {
    const y = 960, acc = TL.meta.capAccent || '#F2C14E', half = W / 2 * easeOut(k);
    ctx.save();
    const sg = ctx.createLinearGradient(0, y - 46, 0, y + 46);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(.5, `rgba(0,0,0,${(.5 * k).toFixed(3)})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, y - 46, W, 92);
    ctx.fillStyle = acc; ctx.shadowColor = acc; ctx.shadowBlur = 18; ctx.fillRect(540 - half, y - 2, half * 2, 4); ctx.shadowBlur = 0;
    const chip = (text, cy) => {
      ctx.font = '700 32px Cairo'; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 52, h = 56, x = W - 44 - w;
      ctx.globalAlpha = k; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect(x, cy - h / 2, w, h, h / 2); ctx.fill();
      ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(x + w - 22, cy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(text, x + w / 2 - 8, cy + 1);
    };
    chip(TL.meta.host || 'المحاور', y - 62);
    chip(TL.meta.speaker || 'الضيف', y + 62);
    ctx.restore();
  }

  function drawMotion(S, t, L) {
    const { ctx, P, sc } = S;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.bg1); g.addColorStop(1, P.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(540, 820, 200, 540, 900, 1250); v.addColorStop(0, 'rgba(255,255,255,' + (P.glow ? .05 : .16) + ')'); v.addColorStop(1, 'rgba(0,0,0,' + (P.glow ? .32 : .07) + ')');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (L.k > 0) {   // split: squeeze the picture zone (y 760..1600) into the top panel (y 105..845)
      const s = lerp(1, .88, L.k); ctx.translate(540, lerp(760, 105, L.k)); ctx.scale(s, s); ctx.translate(-540, -760);
    }
    // camera: slow push toward the focus point over the scene
    const cam = sc.camera || {}, zoom = cam.zoom ?? .035, [fx, fy] = cam.focus || [540, 1150];
    const prog = easeInOut((t - S.start) / Math.max(.1, S.end - S.start));
    const z = 1 + zoom * prog, panY = (cam.pan || 0) * prog, panX = (cam.panX || 0) * prog;
    ctx.save(); ctx.translate(fx - panX, fy + panY); ctx.scale(z, z); ctx.translate(-fx, -fy);
    const amb = sc.ambient ?? P.ambient;
    if (amb === 'stars') types.stars(ctx, { seed: 'amb' + S.sc.id, count: 80, area: [0, 0, 1080, 1250], o: .8 }, 1, t, P);
    if (amb === 'motes' || amb === 'stars') types.particles(ctx, { seed: 'mote' + S.sc.id, count: 26, area: [0, 380, 1080, 1300], color: 'light', speed: 16, size: 3, o: .55 }, 1, t, P);
    if (amb === 'dust') types.particles(ctx, { seed: 'dust' + S.sc.id, count: 18, area: [0, 300, 1080, 1400], color: 'soft', speed: 10, size: 2.5, o: .35, dir: 'float' }, 1, t, P);
    drawArt(S, t, false);
    ctx.restore(); ctx.restore();
    const glassY = sc.reflect ?? TL.meta.reflect;
    if (glassY) drawGlassFloor(S, glassY);
    if (TL.meta.frame) drawFrame(ctx, P);
    ctx.globalAlpha = P.glow ? .05 : .04; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(grain, 0, 0, W, H);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // a dark glossy floor from y = fy down that mirrors the picture above it (the storyteller look)
  function drawGlassFloor(S, fy) {
    const { ctx, cv, P } = S, h = H - fy, glass = P.glass || P.bg2;
    ctx.save();
    ctx.fillStyle = glass; ctx.fillRect(0, fy, W, h);
    ctx.save(); ctx.globalAlpha = .3; ctx.filter = 'blur(3px)'; ctx.translate(0, 2 * fy); ctx.scale(1, -1);
    ctx.drawImage(cv, 0, fy - h, W, h, 0, fy - h, W, h); ctx.restore();
    const g = ctx.createLinearGradient(0, fy, 0, H); g.addColorStop(0, rgba(glass, .15)); g.addColorStop(.55, rgba(glass, .85)); g.addColorStop(1, rgba(glass, .97));
    ctx.fillStyle = g; ctx.fillRect(0, fy, W, h);
    const l = ctx.createLinearGradient(0, 0, W, 0); l.addColorStop(0, rgba(P.gold || P.accent, 0)); l.addColorStop(.5, rgba(P.gold || P.accent, .45)); l.addColorStop(1, rgba(P.gold || P.accent, 0));
    ctx.fillStyle = l; ctx.fillRect(0, fy + 34, W, 2);
    ctx.restore();
  }
  // a thin gold frame inset from the edges with small diamonds on each side
  function drawFrame(ctx, P) {
    const m = 30, c = P.gold || P.accent;
    ctx.save(); ctx.strokeStyle = rgba(c, .5); ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(m, m, W - 2 * m, H - 2 * m, 38); ctx.stroke();
    ctx.fillStyle = rgba(c, .85);
    for (const [x, y] of [[W / 2, m], [W / 2, H - m], [m, H / 2], [W - m, H / 2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore(); }
    ctx.restore();
  }

  // ---------------- text ----------------
  const REVEAL = .3, LEAD = .05;
  function paintText(S, t) {
    const L = VIDEO ? layoutAt(t) : null, ov = !!L && (L.hM < 1500 || L.r < .5);
    if (VIDEO) {
      stage.classList.toggle('ov', ov);
      const splitness = Math.max(clamp(Math.min(L.hM, 1920 - L.hM) / 300), L.duo);   // kicker + chip collide with the squeezed picture / the duo names
      S.layer.querySelectorAll('.kicker, .speaker').forEach(e => { e.style.opacity = (1 - splitness).toFixed(3); });
    }
    for (const pg of S.pages) {
      const on = t >= pg.start - .001 && t < pg.end;
      pg.el.style.display = on ? 'block' : 'none';
      if (!on) continue;
      const out = clamp((t - (pg.end - .24)) / .24), e = easeInOut(out);
      const PL = VIDEO ? LAY[modeAt(pg.start)] || LAY.motion : null, pov = !!PL && (PL.hM < 1500 || PL.r < .5);
      // a page fades with the layout it belongs to (motion captions go as the iris closes, captions on video as it opens)
      const lk = !PL || PL.hM < 1500 ? 1 : clamp((PL.r > .5 ? L.r : 1 - L.r) * 1.6);
      pg.el.style.opacity = ((1 - e) * lk).toFixed(3);
      pg.el.style.filter = e > .01 ? `blur(${(e * 7).toFixed(2)}px)` : 'none';
      pg.el.classList.toggle('pov', pov);
      const centred = pg.center && !pov;
      pg.el.style.top = pov ? `${PL.cap}px` : pg.top0;
      pg.el.style.transform = (centred ? 'translateY(-50%) ' : '') + `translateY(${(-14 * e).toFixed(2)}px)`;
      for (const b of pg.blocks) {
        b.el.style.visibility = t >= b.start - LEAD - .001 ? 'visible' : 'hidden';
        const dimK = b.dimAt != null && b.dim !== false ? easeInOut((t - b.dimAt) / .35) : 0;
        b.el.style.opacity = (1 - .62 * dimK).toFixed(3);
        for (const w of b.words) {
          const k = clamp((t - (w.t - LEAD)) / REVEAL), q = easeOut(k);
          w.el.style.opacity = q.toFixed(3);
          const pop = w.accent ? 1 + .1 * Math.sin(Math.PI * clamp(k * 1.15)) : 1;
          w.el.style.transform = `translateY(${(18 * (1 - q)).toFixed(2)}px) scale(${pop.toFixed(3)})`;
          w.el.style.filter = q < .999 ? `blur(${(7 * (1 - q)).toFixed(2)}px)` : 'none';
        }
        if (b.cite) { const k = easeOut((t - b.citeAt) / .5); b.cite.style.opacity = k.toFixed(3); b.cite.style.transform = `translateY(${(10 * (1 - k)).toFixed(1)}px)`; }
      }
    }
  }

  // ---------------- transitions ----------------
  function applyTransition(S, p, t) {
    const r = S.root, tr = S.tr; r.style.opacity = 1; r.style.clipPath = 'none'; r.style.transform = 'none'; r.style.filter = 'none';
    if (p >= 1) return;
    const k = easeInOut(p);
    switch (tr.type) {
      case 'cut': break;
      case 'iris': { const [cx, cy] = tr.at || [540, 1000]; r.style.clipPath = `circle(${(k * 2300).toFixed(1)}px at ${cx}px ${cy}px)`; break; }
      case 'wipe': { const x = 1080 + 400 - k * 1880; r.style.clipPath = `polygon(${x}px 0, 1480px 0, 1480px 1920px, ${x - 400}px 1920px)`; break; }
      case 'rise': { const rr = k * 2400; r.style.clipPath = `ellipse(${(rr * .75).toFixed(1)}px ${rr.toFixed(1)}px at 540px 1920px)`; break; }
      case 'slide': r.style.transform = `translateY(${((1 - k) * 1920).toFixed(1)}px)`; break;
      case 'zoom': r.style.opacity = k.toFixed(3); r.style.transform = `scale(${(1.12 - .12 * k).toFixed(4)})`; break;
      case 'blur': r.style.opacity = k.toFixed(3); r.style.filter = `blur(${((1 - k) * 18).toFixed(1)}px)`; break;
      case 'flash': r.style.opacity = p >= .5 ? 1 : 0; break;
      default: r.style.opacity = k.toFixed(3);
    }
  }

  function seek(t) {
    let flashA = 0;
    scenes.forEach((S, i) => {
      const d = S.tr.type === 'cut' || i === 0 ? 0 : (S.tr.dur ?? .5);
      const nxt = scenes[i + 1], dn = nxt ? (nxt.tr.type === 'cut' ? 0 : (nxt.tr.dur ?? .5)) : 0;
      const a = S.start - d / 2, b = S.end + dn / 2;
      const on = t >= a && t < b + (i === scenes.length - 1 ? 99 : 0);
      if (!on) { S.root.style.display = 'none'; return; }
      // hide the outgoing scene once the incoming one fully covers it
      if (nxt && t >= nxt.start + dn / 2) { S.root.style.display = 'none'; return; }
      S.root.style.display = 'block';
      const p = d > 0 ? clamp((t - a) / d) : 1;
      applyTransition(S, p, t);
      if (S.tr.type === 'flash' && d > 0) flashA = Math.max(flashA, 1 - Math.abs(p - .5) * 2);
      drawScene(S, t); paintText(S, t);
    });
    flash.style.opacity = (flashA * .9).toFixed(3);
  }

  // layout check: every page with all its words shown; reports boxes so render.js can warn about overflow
  function layoutReport() {
    const rows = [];
    for (const S of scenes) {
      S.root.style.display = 'block';
      for (const pg of S.pages) {
        pg.el.style.display = 'block'; pg.el.style.opacity = 1; pg.el.style.transform = pg.center ? 'translateY(-50%)' : 'none'; pg.el.style.filter = 'none';
        for (const b of pg.blocks) { b.el.style.visibility = 'visible'; for (const w of b.words) { w.el.style.transform = 'none'; } }
        const r = pg.el.getBoundingClientRect(), lines = pg.el.querySelectorAll('.line');
        let rowsN = 0; lines.forEach(l => { const tops = new Set([...l.children].map(c => Math.round(c.getBoundingClientRect().top))); rowsN += tops.size; });
        rows.push({ scene: S.sc.id, pageStart: +pg.start.toFixed(2), top: Math.round(r.top), bottom: Math.round(r.bottom), rows: rowsN,
                    text: pg.el.textContent.slice(0, 60) });
        pg.el.style.display = 'none';
      }
      S.root.style.display = 'none';
    }
    return rows;
  }

  async function loadFonts() {
    const specs = ['300 40px Alexandria', '500 40px Alexandria', '700 40px Alexandria', '800 40px Alexandria', '700 40px Naskh', '400 40px Naskh', '700 40px Cairo', '800 40px Cairo', '700 40px Ruqaa'];
    await Promise.all(specs.map(s => document.fonts.load(s, 'بسم الله').catch(() => null)));
    await document.fonts.ready;
  }
  window.ready = loadFonts().then(() => { seek(0); return true; });
  window.seek = seek;
  window.layoutReport = layoutReport;
  window.sceneCount = scenes.length;
})();
