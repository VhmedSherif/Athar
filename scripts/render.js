// node scripts/render.js --project <dir> [--preview] [--stills 1.2,4.5] [--sheet 0.5] [--from s --to s] [--out name] [--no-sfx] [--workers 4]
// Reads <dir>/timeline.json + <dir>/voice.wav, renders the reel frame by frame in headless Chromium (lossless PNG) and muxes the voice
// (plus soft whooshes/chimes from timeline.sfx) in Rec.709 high-bitrate 1080x1920 H.264.
const path = require('path'), fs = require('fs'), { spawn, execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = k => process.argv.includes('--' + k);

const PROJ = path.resolve(arg('project', '.'));
const TL = JSON.parse(fs.readFileSync(path.join(PROJ, 'timeline.json'), 'utf8'));
const VOICE = path.join(PROJ, 'voice.wav');
const OUT = path.join(PROJ, 'out'); fs.mkdirSync(OUT, { recursive: true });
const preview = flag('preview'), FPS = TL.meta.fps || 30, DUR = TL.meta.duration;
const T0 = +arg('from', 0), T1 = Math.min(DUR, +arg('to', DUR));

const pwPath = require.resolve('playwright', { paths: [ROOT] });
const { chromium } = require(pwPath);

function findChrome() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'), path.join(process.env.HOME || '', '.cache', 'ms-playwright'), path.join(process.env.HOME || '', 'Library', 'Caches', 'ms-playwright')].filter(Boolean);
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    for (const d of fs.readdirSync(r).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse())
      for (const sub of ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell']) {
        const exe = path.join(r, d, sub); if (fs.existsSync(exe)) return exe;
      }
  }
  for (const sysExe of ['/usr/bin/chromium', '/usr/bin/google-chrome']) {
    if (fs.existsSync(sysExe)) return sysExe;
  }
  return undefined;
}

// ---------- sound design: voice + soft synthesized effects (no music) ----------
const SFX = {
  whoosh: "anoisesrc=d=1.0:c=pink:a=0.6:r=48000,highpass=f=300,lowpass=f=2800,afade=t=in:d=0.5:curve=esin,afade=t=out:st=0.5:d=0.5:curve=esin,volume=-25dB",
  chime: "aevalsrc='0.5*sin(2*PI*660*t)*exp(-2.4*t)+0.32*sin(2*PI*990*t)*exp(-3*t)+0.18*sin(2*PI*1320*t)*exp(-4*t)':d=3:s=48000,aecho=0.8:0.6:120:0.3,volume=-21dB",
  swell: "aevalsrc='0.7*sin(2*PI*55*t)*(1-exp(-3*t))*exp(-0.9*t)+0.25*sin(2*PI*110*t)*(1-exp(-3*t))*exp(-1.1*t)':d=3.5:s=48000,volume=-17dB",
  pop: "aevalsrc='0.6*sin(2*PI*900*t)*exp(-28*t)+0.3*sin(2*PI*1500*t)*exp(-40*t)':d=0.4:s=48000,volume=-24dB",
  heartbeat: "aevalsrc='0.9*sin(2*PI*48*t)*exp(-22*t)+0.7*sin(2*PI*44*(t-0.28))*exp(-22*(t-0.28))*gte(t,0.28)':d=0.9:s=48000,lowpass=f=200,volume=-12dB",
};
function audioArgs(dur, base = 1) {
  const fx = flag('no-sfx') ? [] : (TL.sfx || []).filter(s => SFX[s.type] && s.t >= T0 && s.t < T1);
  const inputs = ['-i', VOICE];
  fx.forEach(s => inputs.push('-f', 'lavfi', '-i', SFX[s.type]));
  let fc = `[${base}:a]atrim=start=${T0},asetpts=PTS-STARTPTS,aresample=48000,apad[v0]`;
  const mixIn = ['[v0]'];
  fx.forEach((s, i) => { const ms = Math.max(0, Math.round((s.t - T0) * 1000)); fc += `;[${i + base + 1}:a]aresample=48000,adelay=${ms}|${ms},apad[f${i}]`; mixIn.push(`[f${i}]`); });
  fc += `;${mixIn.join('')}amix=inputs=${mixIn.length}:normalize=0:duration=first,alimiter=limit=0.95,atrim=0:${dur.toFixed(3)}[aout]`;
  return { inputs, fc, n: fx.length };
}

const VSHIFT = { motion: 0, split: 380, speaker: 0, duo: 0 };
function videoY() {
  const L = TL.layout || [];
  if (!L.length) return '0';
  let v = VSHIFT[L[0].mode] ?? 0, E = String(v);
  for (const e of L.slice(1)) {
    const a = (e.t - T0).toFixed(3), d = Math.max(e.dur || 0.001, 0.001), v1 = VSHIFT[e.mode] ?? 0, x = `((t-${a})/${d})`;
    E = `if(lt(t,${a}),${E},if(lt(t,${a}+${d}),${v}+(${v1 - v})*${x}*${x}*(3-2*${x}),${v1}))`;
    v = v1;
  }
  return E;
}
function duoWindows(dur) {
  const L = TL.layout || [], out = [];
  L.forEach((e, k) => {
    const nx = L[k + 1];
    if (e.mode === 'duo') out.push([Math.max(0, e.t - T0), Math.min(dur, (nx ? nx.t + (nx.mode === 'motion' ? nx.dur || .6 : 0) : 1e9) - T0)]);
  });
  return out.filter(w => w[1] > w[0] + 0.05);
}

(async () => {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--disable-gpu-vsync'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: preview ? 0.5 : 1 });
  page.on('pageerror', e => { console.error('[page error]', e.message); process.exit(1); });
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log('[page]', m.text()); });
  await page.addInitScript(tl => { window.TIMELINE = tl; }, TL);
  await page.goto(pathToFileURL(path.join(ROOT, 'engine', 'stage.html')).href);
  await page.evaluate(() => window.ready);

  const lay = await page.evaluate(() => window.layoutReport());
  let warn = 0;
  for (const r of lay) {
    const pg = TL.scenes.find(s => s.id === r.scene);
    const tooLow = r.bottom > 790 && r.top < 700, tooMany = r.rows > 4;
    if (tooLow || tooMany) { warn++; console.log(`  LAYOUT ${r.scene} @${r.pageStart}s: ${r.rows} rows, bottom ${r.bottom}px${tooLow ? ' (runs into the picture)' : ''} — "${r.text}"`); }
    void pg;
  }
  console.log(`layout: ${lay.length} pages checked, ${warn} warnings`);

  const stills = arg('stills', null);
  if (stills) {
    for (const s of stills.split(',').map(Number)) {
      await page.evaluate(t => window.seek(t), s);
      const f = path.join(OUT, `still_${s.toFixed(2)}.png`); await page.screenshot({ path: f }); console.log(f);
    }
    await browser.close(); return;
  }
  const sheet = arg('sheet', null);
  if (sheet) {
    const step = +sheet || 1, dir = path.join(OUT, 'sheet'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    let k = 0;
    for (let t = T0 + step / 2; t < T1; t += step, k++) { await page.evaluate(t => window.seek(t), t); await page.screenshot({ path: path.join(dir, `${String(k).padStart(3, '0')}.png`) }); }
    await browser.close();
    const cols = 6, rows = Math.ceil(k / cols), out = path.join(OUT, 'sheet.jpg');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '1', '-i', path.join(dir, '%03d.png'), '-vf',
      `scale=270:480,drawtext=text='%{eif\\:n*${step}+${T0 + step / 2}\\:d\\:1}s':x=8:y=8:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=${cols}x${rows}:padding=4:color=0x222222`,
      '-frames:v', '1', out]);
    console.log(out); return;
  }

  const name = arg('out', preview ? 'preview' : 'reel'), video = path.join(OUT, name + '.mp4');
  const VID = !!TL.meta.video && fs.existsSync(path.join(PROJ, 'speaker.mp4'));
  // Always capture lossless PNG frames in production so sharp vector text & dark gradients have zero JPEG ringing or BT.601 color drift
  const dur = T1 - T0, N = Math.round(dur * FPS), A = audioArgs(dur, 0), EXT = VID ? 'png' : 'jpg';
  const W = Math.max(1, +arg('workers', Math.min(6, Math.max(2, require('os').cpus().length >> 2)))), FR = path.join(OUT, '_frames');
  fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
  await browser.close();
  const t0 = Date.now(); let done = 0;
  const worker = async w => {
    const b = await chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'] });
    const pg = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: preview && !VID ? 0.5 : 1 });
    pg.on('pageerror', e => { console.error('[page error]', e.message); process.exit(1); });
    await pg.addInitScript(tl => { window.TIMELINE = tl; }, TL);
    await pg.goto(pathToFileURL(path.join(ROOT, 'engine', 'stage.html')).href);
    await pg.evaluate(() => window.ready);
    const a = Math.floor(N * w / W), z = Math.floor(N * (w + 1) / W);
    for (let f = a; f < z; f++) {
      await pg.evaluate(t => window.seek(t), T0 + f / FPS);
      const fp = path.join(FR, String(f).padStart(5, '0') + '.' + EXT);
      if (VID) await pg.screenshot({ path: fp, type: 'png', omitBackground: true });
      else await pg.screenshot({ path: fp, type: 'jpeg', quality: preview ? 88 : 100 });
      if (++done % 200 === 0) console.log(`  ${done}/${N} frames  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    await b.close();
  };
  await Promise.all(Array.from({ length: W }, (_, w) => worker(w)));
  console.log(`  frames done in ${((Date.now() - t0) / 1000).toFixed(0)} s with ${W} workers, encoding ...`);
  const MIX = path.join(FR, '_mix.wav');
  const ra = require('child_process').spawnSync('ffmpeg', ['-y', '-v', 'error', ...A.inputs, '-filter_complex', A.fc, '-map', '[aout]',
    '-t', dur.toFixed(3), '-c:a', 'pcm_s16le', MIX], { stdio: 'inherit' });
  if (ra.status !== 0) { console.error('audio mix failed'); process.exit(1); }
  let vin = [], vfc = '', vmap = '0:v';
  if (VID) {
    vin = ['-i', path.join(PROJ, 'speaker.mp4')];
    vfc = `color=c=black:s=1080x1920:r=${FPS}:d=${dur.toFixed(3)}[bg];[1:v]trim=start=${T0},setpts=PTS-STARTPTS,fps=${FPS}[spk];` +
          `[bg][spk]overlay=x=0:y='${videoY()}':eval=frame:eof_action=repeat[base];`;
    const DW = fs.existsSync(path.join(PROJ, 'duo.mp4')) ? duoWindows(dur) : [];
    if (DW.length) {
      vin.push('-i', path.join(PROJ, 'duo.mp4'));
      vfc += `[2:v]trim=start=${T0},setpts=PTS-STARTPTS,fps=${FPS},format=yuva420p,split=${DW.length}` + DW.map((_, i) => `[dw${i}]`).join('') + ';';
      DW.forEach(([a, b], i) => {
        const f = Math.min(0.3, (b - a) / 3);
        vfc += `[dw${i}]fade=t=in:st=${a.toFixed(3)}:d=${f.toFixed(3)}:alpha=1,fade=t=out:st=${(b - f).toFixed(3)}:d=${f.toFixed(3)}:alpha=1[dz${i}];` +
               `[${i ? 'db' + (i - 1) : 'base'}][dz${i}]overlay=0:0:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'[db${i}];`;
      });
      vfc += `[db${DW.length - 1}]null[base2];`;
    } else vfc += `[base]null[base2];`;
    vfc += `[0:v]format=rgba[fr];[base2][fr]overlay=0:0:format=auto,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[vout];`;
    vmap = '[vout]';
    if (preview) vfc = vfc.replace('scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[vout]', 'scale=540:960:out_color_matrix=bt709:out_range=tv,format=yuv420p[vout]');
  }
  const vargs = vfc ? ['-filter_complex', vfc.replace(/;$/, '')] : ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'];
  if (flag('print-graph')) console.log(vfc);
  const encOpts = preview
    ? ['-preset', 'veryfast', '-crf', '23']
    : ['-preset', 'medium', '-crf', '13', '-x264-params', 'aq-mode=3:aq-strength=1.10:deblock=-1,-1:keyint=60:min-keyint=30', '-maxrate', '11M', '-bufsize', '22M'];
  const r = require('child_process').spawnSync('ffmpeg', ['-y', '-v', 'error', ...(VID ? ['-reinit_filter', '0'] : []), '-framerate', String(FPS), '-i', path.join(FR, '%05d.' + EXT), ...vin, '-i', MIX,
    ...vargs, '-map', vmap, '-map', `${1 + vin.filter(x => x === '-i').length}:a`,
    '-c:v', 'libx264', ...encOpts, '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-t', dur.toFixed(3), '-movflags', '+faststart', video], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }
  if (!flag('keep-frames')) fs.rmSync(FR, { recursive: true, force: true });
  console.log(`done ${video}  ${N} frames, ${dur.toFixed(1)} s, ${A.n} sfx, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
