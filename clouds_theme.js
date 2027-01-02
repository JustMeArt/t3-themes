// Builds the cloud themes into theme/: <id>.json + <id>.png (an animated PNG, day in the top half, night below).
// node clouds_theme.js        everything (needs chromium, about a minute per theme)
// node clouds_theme.js <id>   the JSON files and the picture of one theme; node clouds_theme.js css: only the JSON files
const fs = require('fs'), http = require('http'), zlib = require('zlib'), { spawn } = require('child_process');
const { roles, base, AREA, TEXT, ME, ROW, NOW, MORE, PICS, PAGE, HOVER, SHELL, CARD, SEND, HERO, HERO2 } = require('./chat_boxes.js');
const OUT = __dirname + '/theme/', W = 760, H = 447 * 2, FPS = 6, N = 48 * FPS;

// Runs in the page: picks 255 colours from a few frames (the person's, all of the day's, then the most used), then sends every frame as colour numbers.
async function shoot(who, N, FPS, n) {
  const post = (to, body) => fetch(to, { method: 'POST', body }), px = new Uint32Array(n), count = new Map(), id = new Map();
  const shot = f => ['day', 'night'].forEach((t, i) => px.set(CLOUDS.frame(who, t, f / FPS), i * n / 2));
  const day = new Set();   // kept exactly; at night the glow of the fireflies has ten times more shades than fit
  for (let f = 0; f < N; f += 13) { shot(f); px.forEach((c, i) => { if (i < n / 2) day.add(c); count.set(c, (count.get(c) || 0) + 1); }); }
  for (const c of CLOUDS.KEEP) day.add(c);
  const top = [...new Set([...day, ...[...count].sort((a, b) => b[1] - a[1]).map(e => e[0])])].slice(0, 255);
  await post('/log', day.size + ' colours kept, ' + count.size + ' in all'); top.forEach((c, i) => id.set(c, i + 1));
  const near = c => { let best = 1e9, m; top.forEach((t, i) => { const d = [0, 8, 16].reduce((s, b) => s + ((t >> b & 255) - (c >> b & 255)) ** 2, 0); if (d < best) { best = d; m = i + 1; } }); id.set(c, m); return m; };
  await post('/palette', new Uint32Array(top));
  for (let f = 0; f < N; f++) { shot(f); await post('/frame', Uint8Array.from(px, c => id.get(c) || near(c))); }
  await post('/end');
}

// The drawing needs a browser canvas, so a headless Chromium draws the frames and posts them here.
function picture(file, who) {
  return new Promise((done, fail) => {
    const out = [Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')]; let seq = 0, prev;
    const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeUInt32BE(x, 4 * i)); return b; };
    const chunk = (type, ...data) => { const d = Buffer.concat([Buffer.from(type), ...data]); out.push(u32(d.length - 4), d, u32(zlib.crc32(d))); };
    const on = {
      palette(b) {
        chunk('IHDR', u32(W, H), Buffer.from([8, 3, 0, 0, 0])); chunk('acTL', u32(N, 0));
        chunk('PLTE', Buffer.from([0, 0, 0, ...b.filter((_, i) => i % 4 < 3)])); chunk('tRNS', Buffer.from([0]));
      },
      frame(b) {   // number 0 is see-through: a dot that did not change
        const rows = Buffer.alloc((W + 1) * H); for (let i = 0; i < b.length; i++) if (!prev || prev[i] !== b[i]) rows[i + 1 + (i / W | 0)] = b[i];
        chunk('fcTL', u32(seq++, W, H, 0, 0), Buffer.from([0, 1, 0, FPS, 0, 1]));
        const z = zlib.deflateSync(rows, { level: 9 }); prev ? chunk('fdAT', u32(seq++), z) : chunk('IDAT', z); prev = b;
      },
      end() { chunk('IEND'); fs.writeFileSync(file, Buffer.concat(out)); stop(); },
      log(b) { console.log(who + ': ' + b); },
      fail(b) { stop(Error(who + ': ' + b)); },
    };
    const page = `<script>onerror=onunhandledrejection=e=>fetch('/fail',{method:'POST',body:String(e.reason?.stack||e)})</script>
<script>${fs.readFileSync(__dirname + '/clouds_bg.js')}</script><script>(${shoot})('${who}',${N},${FPS},${W * H})</script>`;
    const dir = fs.mkdtempSync(require('os').tmpdir() + '/clouds-'); let chrome;
    const srv = http.createServer(async (q, a) => {
      if (q.method === 'GET') return a.end(q.url === '/' ? page : '');
      const b = Buffer.concat(await q.toArray()); a.end(); on[q.url.slice(1)](b);
    }).listen(0, '127.0.0.1', () => { chrome = spawn('chromium', ['--headless', '--disable-gpu', '--user-data-dir=' + dir, `http://127.0.0.1:${srv.address().port}/`], { stdio: 'ignore' }); });
    const stop = e => { chrome.on('close', () => { fs.rmSync(dir, { recursive: true, force: true }); e ? fail(e) : done(); }); chrome.kill(); srv.close(); srv.closeAllConnections(); };
  });
}

const day = roles({ side: '#f6eedc', paper: '#fffaee', raised: '#fffdf6', hover: '#efe3c8', active: '#ffd9c9', code: '#f1e6cf', ink: '#22302f', mute: '#56656a', label: '#4a5a5c', line: '#dccfb3', edge: '#c9b893',
  accent: '#1f6478', accent2: '#174e5e', onAccent: '#ffffff', me: '#ff8273', meInk: '#2b0f0c', error: '#b3302a', errorBg: '#fbdccf', warn: '#945000' });
const night = roles({ side: '#0a1824', paper: '#0f2230', raised: '#122838', hover: '#152c3c', active: '#3a2529', code: '#081723', ink: '#e6ece6', mute: '#9db0b3', label: '#aebfc0', line: '#1d3343', edge: '#34505f',
  accent: '#ff9c8a', accent2: '#ffb3a3', onAccent: '#2b0f0c', me: '#8f3f3a', meInk: '#ffeade', error: '#ff8f80', errorBg: '#3a1a18', warn: '#f2bd6b' });

// The print card: paper with a dark edge, notched corners and a shadow made of woven dots. All of it is inside the box, because T3 cuts off what sticks out of a row.
const card = (paper = 'var(--ny-paper)', dots = '') => `border:3px solid transparent!important;border-width:3px 12px 12px 3px!important;backdrop-filter:none!important;background:${dots}linear-gradient(${paper} 0 0) padding-box,linear-gradient(var(--ny-line) 0 0) 3px 0/calc(100% - 15px) calc(100% - 9px) no-repeat border-box,linear-gradient(var(--ny-line) 0 0) 0 3px/calc(100% - 9px) calc(100% - 15px) no-repeat border-box,conic-gradient(var(--ny-dots) 25%,#0000 0 50%,var(--ny-dots) 0 75%,#0000 0) 0 0/6px 6px border-box!important;clip-path:polygon(0 0,calc(100% - 9px) 0,calc(100% - 9px) 9px,100% 9px,100% 100%,9px 100%,9px calc(100% - 9px),0 calc(100% - 9px))`;
const grain = 'radial-gradient(var(--ny-grain) 1px,#0000 1.3px) 0 0/6px 6px padding-box,';
const edge = 'box-shadow:0 -3px var(--ny-line),0 3px var(--ny-line),-3px 0 var(--ny-line),3px 0 var(--ny-line)!important';   // the plain edge, for popups and small things
// --n is the smallest width that fills the chat; whole dots only when that costs under 6 %, or small windows lose the farm. left: cut both sides, but never the cowboy.
const css = `
:root{--ny-paper:#fffaee;--ny-line:#1d2b30;--ny-me:#ff8273;--ny-meink:#2b0f0c;--ny-sky:#3b8095;--ny-dots:rgba(29,43,48,.6);--ny-grain:rgba(120,90,40,.11)}
.dark{--ny-paper:#0f2230;--ny-line:#4f7180;--ny-me:#8f3f3a;--ny-meink:#ffeade;--ny-sky:#122338;--ny-dots:rgba(2,7,12,.8);--ny-grain:rgba(160,200,210,.05)}
${base(W, H / 2, '.8', 85)}
${AREA}::before{--n:max(100%,(100vh - var(--chat-header-height,0px))*${W / H * 2});--w:max(var(--n),round(down,var(--n)*1.06,${W}px));left:round(min((100% - var(--w))*.6,100% - var(--w)*.92),1px)}
${AREA}{--ny-in:0px}
${TEXT}{margin-block:2px 8px;padding:14px 20px 16px;${card(undefined, grain)}}
${ME}{margin:2px 0 8px;padding:9px 18px 11px!important;${card('var(--ny-me)')}}
${ROW}{margin-block:2px 6px;padding:3px 14px 4px 8px!important;${card()}}
${PAGE}{padding:12px!important}
${HOVER}{margin-block:2px;padding:0 8px!important;${card()}}
[data-slot="composer-shell"]{padding:0 12px 0 4px}
${SHELL}{inset:-3px 0 -12px!important;${card(undefined, grain)}}
${NOW},${MORE}{margin-block:2px 8px!important;padding:3px 10px!important;${card()}}
${PICS}{gap:16px!important}
${PICS}>*{border:0!important;margin:3px;${edge}}
${HERO}{padding:8px 26px 12px;${card(undefined, grain)}}
${HERO2}{margin-top:12px!important;padding:2px 14px;height:auto!important;${card()}}
${CARD}{border:0!important;background:var(--ny-paper)!important;backdrop-filter:none!important;${edge}}
[data-slot$="-popup"]{border-color:transparent!important;${edge}}
*,::before,::after{border-radius:0!important}
:root{--glass-opacity:100%!important;--glass-blur:0px!important}
[data-slot="alert"]{--background:var(--ny-paper)}
${SEND}{border:3px solid var(--ny-line);background:var(--ny-me)!important;color:var(--ny-meink)!important}
`.replaceAll('--ny-', '--sky-');
const ABOUT = 'Animated dot print of a giant cloud over farmland: day in light mode, fireflies in dark mode. ';
const THEMES = [
  ['clouds-cowboy', 'Clouds · sleeping cowboy', 'cowboy', 'Animated cloud over farmland, day and night, with a cowboy asleep under a tree. More options on GitHub, like one without the cowboy: github.com/JustMeArt/t3-themes'],
  ['clouds-open', 'Clouds · open field', 'nobody', ABOUT + 'Just the tree, with a lantern at night.'],
];
(async () => {
  for (const [id, name, who, description] of THEMES) {
    if (description.length > 200) throw Error(id + ': the gallery allows 200 characters');
    if (!process.argv[2] || process.argv[2] === id) await picture(OUT + id + '.png', who);
    fs.writeFileSync(OUT + id + '.json', JSON.stringify({ version: 1, id, name, appearance: 'light', author: 'JustMeArt', description, canvas: day.canvas, accent: day.accent, colors: day, variants: { dark: night }, css: css.trim() }, null, 1));
  }
})();
