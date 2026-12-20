const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const pwPath = require.resolve('playwright', { paths: [ROOT] });
const { chromium } = require(pwPath);
const fontsJs = fs.readFileSync(path.join(ROOT, 'engine/fonts.js'), 'utf8');

function findChrome() {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright'),
    path.join(process.env.HOME || '', '.cache', 'ms-playwright'),
    path.join(process.env.HOME || '', 'Library', 'Caches', 'ms-playwright'),
  ].filter(Boolean);
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    for (const d of fs.readdirSync(r).filter(x => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of [
        'chrome-headless-shell-linux64/chrome-headless-shell',
        'chrome-headless-shell-mac-arm64/chrome-headless-shell',
        'chrome-headless-shell-win64/chrome-headless-shell.exe',
      ]) {
        const exe = path.join(r, d, sub);
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  for (const sysExe of ['/usr/bin/chromium', '/usr/bin/google-chrome']) {
    if (fs.existsSync(sysExe)) return sysExe;
  }
  return undefined;
}

const cfgPath = process.argv[2];
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

const coverHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><script>${fontsJs}</script>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 1080px; height: 1920px; overflow: hidden;
  background:
    radial-gradient(ellipse 680px 440px at 50% 80%, rgba(244, 196, 90, 0.22) 0%, rgba(244, 196, 90, 0) 75%),
    radial-gradient(circle 520px at 50% 45%, rgba(22, 68, 56, 0.70) 0%, rgba(8, 24, 20, 0) 75%),
    linear-gradient(180deg, #071815 0%, #103229 56%, #1C273A 100%);
  color: #F7F1E5; font-family: 'Alexandria', 'Cairo', sans-serif;
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
}
.gold-frame { position: absolute; inset: 30px; border: 2px solid rgba(244, 196, 90, 0.5); border-radius: 38px; }
.diamond { position: absolute; width: 12px; height: 12px; background: rgba(244, 196, 90, 0.88); transform: rotate(45deg); }
.d-top { top: 24px; left: 534px; } .d-bot { bottom: 24px; left: 534px; }
.d-left { left: 24px; top: 954px; } .d-right { right: 24px; top: 954px; }
.hills-svg { position: absolute; bottom: 0; left: 0; width: 1080px; height: 420px; pointer-events: none; }
.safe-square {
  width: 920px; height: 940px; position: relative; z-index: 2;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; gap: 28px;
}
.pill {
  border: 1.5px solid rgba(244,196,90,0.55); background: rgba(244,196,90,0.12);
  color: #F4C45A; padding: 12px 38px; border-radius: 999px; font-size: 28px; font-weight: 600;
}
.headline {
  font-family: 'Amiri', serif; font-weight: 700; font-size: 80px; line-height: 1.48;
  color: #FFFFFF; text-shadow: 0 8px 30px rgba(0,0,0,0.55);
}
.headline .gold {
  color: #F4C45A; display: block; margin-top: 8px; font-size: 84px;
  text-shadow: 0 0 28px rgba(244,196,90,0.35), 0 8px 24px rgba(0,0,0,0.5);
}
.divider { width: 170px; height: 3px; border-radius: 3px; background: linear-gradient(90deg, rgba(244,196,90,0), #F4C45A, rgba(244,196,90,0)); }
.sub { font-family: 'Cairo', sans-serif; font-size: 34px; font-weight: 700; color: #DCECE6; }
.handle { font-family: 'Cairo', sans-serif; font-size: 27px; color: rgba(244,196,90,0.86); direction: ltr; }
</style></head>
<body>
  <svg class="hills-svg" viewBox="0 0 1080 420" fill="none">
    <path d="M0 195 Q280 115 540 175 T1080 150 L1080 420 L0 420 Z" fill="#0E2922" opacity="0.88"/>
    <path d="M0 260 Q320 190 620 245 T1080 220 L1080 420 L0 420 Z" fill="#081A16"/>
  </svg>
  <div class="gold-frame"></div>
  <div class="diamond d-top"></div><div class="diamond d-bot"></div><div class="diamond d-left"></div><div class="diamond d-right"></div>
  <div class="safe-square">
    <div class="pill">${cfg.kicker}</div>
    <svg width="230" height="175" viewBox="0 0 230 175" fill="none">
      <defs>
        <radialGradient id="g" cx="50%" cy="54%" r="54%">
          <stop offset="0%" stop-color="#FFEBB8" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#F4C45A" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="archFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFF5D6"/><stop offset="100%" stop-color="#F4C45A"/>
        </linearGradient>
      </defs>
      <circle cx="115" cy="96" r="84" fill="url(#g)"/>
      <path d="M80 160 L80 98 A35 35 0 0 1 150 98 L150 160 Z" fill="url(#archFill)" stroke="#FFF6E0" stroke-width="3"/>
      <path d="M115 26 C115 26 99 12 91 21 C83 30 95 43 115 56 C135 43 147 30 139 21 C131 12 115 26 115 26 Z" fill="#FFD478" stroke="#FFF8E8" stroke-width="2"/>
    </svg>
    <div class="headline">${cfg.cover_top}<span class="gold">${cfg.cover_gold}</span></div>
    <div class="divider"></div>
    <div class="sub">${cfg.subtitle}</div>
    <div class="handle">@athar.yaqeen</div>
  </div>
</body></html>`;

const storyHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><script>${fontsJs}</script>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 1080px; height: 1920px; overflow: hidden;
  background:
    radial-gradient(ellipse 680px 460px at 50% 42%, rgba(24,72,58,0.72) 0%, rgba(8,26,22,0) 75%),
    linear-gradient(180deg, #071916 0%, #0F3027 54%, #132530 100%);
  color: #F7F1E5; font-family: 'Cairo', 'Alexandria', sans-serif;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 295px 86px 315px 86px; text-align: center; position: relative;
}
.gold-frame { position: absolute; inset: 34px; border: 2px solid rgba(244, 196, 90, 0.42); border-radius: 38px; }
.top-group { display: flex; flex-direction: column; align-items: center; gap: 24px; z-index: 2; }
.arch {
  width: 122px; height: 146px; border: 3px solid #F4C45A; border-radius: 61px 61px 16px 16px;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 36px rgba(244, 196, 90, 0.24); background: rgba(244, 196, 90, 0.07);
}
.pill {
  border: 1.5px solid rgba(244, 196, 90, 0.5); background: rgba(244, 196, 90, 0.11);
  padding: 12px 42px; border-radius: 999px; color: #F4C45A; font-size: 30px; font-weight: 700;
}
.quote { font-family: 'Amiri', serif; font-size: 68px; font-weight: 700; line-height: 1.62; color: #FFFFFF; z-index: 2; }
.quote .gold { color: #F4C45A; }
.rule { width: 160px; height: 2.5px; background: linear-gradient(90deg, rgba(244,196,90,0), #F4C45A, rgba(244,196,90,0)); z-index: 2; }
.insight { font-family: 'Cairo', sans-serif; font-size: 37px; font-weight: 600; line-height: 1.74; color: #DCECE6; max-width: 870px; z-index: 2; }
.footer { font-family: 'Cairo', sans-serif; font-size: 27px; font-weight: 600; color: #F4C45A; opacity: 0.94; z-index: 2; }
</style></head>
<body>
  <div class="gold-frame"></div>
  <div class="top-group">
    <div class="arch">
      <svg width="64" height="74" viewBox="0 0 64 74" fill="none">
        <path d="M16 64 L16 34 A16 16 0 0 1 48 34 L48 64 Z" fill="rgba(244,196,90,0.32)" stroke="#F4C45A" stroke-width="3.5"/>
        <circle cx="32" cy="36" r="5" fill="#FFF6E0"/>
      </svg>
    </div>
    <div class="pill">سَكِينَةُ المَسَاءِ • أَثَر</div>
  </div>
  <div class="quote">${cfg.cover_top}<br><span class="gold">${cfg.cover_gold}</span></div>
  <div class="rule"></div>
  <div class="insight">${cfg.story_insight}</div>
  <div class="footer">${cfg.subtitle} • @athar.yaqeen</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.setContent(coverHtml, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: cfg.cover_out, type: 'jpeg', quality: 95 });
  await page.setContent(storyHtml, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: cfg.story_out, type: 'jpeg', quality: 94 });
  await browser.close();
})();
