// Builds the New York themes into theme/: <id>.json + <id>.png (an animated PNG, day in the top half, lights off below).
// node nyc_theme.js        everything (needs ffmpeg, about a minute per theme)
// node nyc_theme.js <id>   the JSON files and the picture of one theme; node nyc_theme.js css: only the JSON files
const fs = require('fs'), { spawnSync } = require('child_process'), { W, H, N, FPS, city, open, smoke } = require('./nyc_bg.js');
const { roles, base, AREA, TEXT, ME, ROW, NOW, MORE, PICS, PAGE, HOVER, SHELL, CARD, SEND, HERO, HERO2 } = require('./chat_boxes.js');
const OUT = __dirname + '/theme/';

function picture(file, scene) {
  const draw = [scene(0), scene(1)], b = new Int32Array(W * H), raw = Buffer.alloc(W * H * 6 * N);
  for (let f = 0, j = 0; f < N; f++) for (const d of draw) { d(b, f); for (const c of b) { raw[j++] = c >> 16; raw[j++] = c >> 8; raw[j++] = c; } }
  // rgba, so that a frame only stores the pixels that changed (rgb24 makes the file ten times bigger)
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${2 * H}`, '-r', FPS, '-i', '-',
    '-pix_fmt', 'rgba', '-c:v', 'apng', '-f', 'apng', '-plays', '0', '-pred', 'none', '-compression_level', '9', file], { input: raw });
  if (r.status) throw Error(r.stderr);
}

const day = roles({ side: '#f7efdf', paper: '#fff8e8', raised: '#fffbf0', hover: '#efe2c4', active: '#f3dc9d', code: '#f3e6c9', ink: '#252a31', mute: '#59646b', label: '#4d585f', line: '#dccba5', edge: '#cbb78a',
  accent: '#17657f', accent2: '#0f4f65', onAccent: '#ffffff', me: '#f6bd35', meInk: '#2a1d05', error: '#b8322b', errorBg: '#f9ddd0', warn: '#9a5200' });
const off = roles({ side: '#071217', paper: '#0c1d23', raised: '#0e2128', hover: '#14292f', active: '#33210a', code: '#061217', ink: '#e9efe8', mute: '#94aba7', label: '#a9bdb9', line: '#1d3238', edge: '#2c464d',
  accent: '#e9a64a', accent2: '#f3b964', onAccent: '#1f1405', me: '#33210a', meInk: '#ffe3b3', error: '#ff8a7a', errorBg: '#35150f', warn: '#f0b95e' });

const ring = (line, low) => `box-shadow:0 -4px ${line},0 4px ${line},-4px 0 ${line},4px 0 ${line},0 8px rgba(8,14,20,.38)${low ? `,inset 0 -4px ${low}` : ''}!important`;
const box = `background:var(--ny-paper)!important;backdrop-filter:none!important;`;
const css = `
:root{--ny-paper:#fff8e8;--ny-low:#ecd9b4;--ny-line:#2b3037;--ny-me:#f6bd35;--ny-melow:#d4951f;--ny-meline:#2b3037;--ny-meink:#2a1d05;--ny-sky:#8fc3dc}
.dark{--ny-paper:#0c1d23;--ny-low:#071318;--ny-line:#44686a;--ny-me:#33210a;--ny-melow:#1f1405;--ny-meline:#e9a64a;--ny-meink:#ffe3b3;--ny-sky:#0a1a22}
${base(W, H, '.15', 53)}
${AREA}{--ny-in:4px}
${TEXT}{margin-block:4px 12px;padding:16px 20px 20px;${box}${ring('var(--ny-line)', 'var(--ny-low)')}}
${ME}{margin:4px 4px 12px;padding:10px 18px 14px!important;background:var(--ny-me)!important;${ring('var(--ny-meline)', 'var(--ny-melow)')}}
${ROW}{margin-block:4px 12px;padding:3px 14px 5px 8px!important;${box}${ring('var(--ny-line)')}}
${PAGE}{padding:12px 12px 16px!important}
${HOVER}{margin-block:4px;padding:0 8px!important;${box}${ring('var(--ny-line)')}}
${SHELL}{inset:0 4px!important;${box}${ring('var(--ny-line)', 'var(--ny-low)')}}
${NOW},${MORE}{margin-block:4px 12px!important;padding:3px 10px!important;${box}${ring('var(--ny-line)')}}
${PICS}{gap:16px!important}
${PICS}>*{border:0!important;${ring('var(--ny-line)')}}
${HERO}{padding:8px 26px 14px;${box}${ring('var(--ny-line)', 'var(--ny-low)')}}
${HERO2}{margin-top:18px!important;padding:2px 14px;height:auto!important;${box}${ring('var(--ny-line)')}}
${CARD}{border:0!important;${box}${ring('var(--ny-line)', 'var(--ny-low)')}}
[data-slot$="-popup"]{border-color:transparent!important;${ring('var(--ny-line)')}}
*,::before,::after{border-radius:0!important}
:root{--glass-opacity:100%!important;--glass-blur:0px!important}
[data-slot="alert"]{--background:var(--ny-paper)}
${SEND}{border:2px solid var(--ny-meline);background:var(--ny-me)!important;color:var(--ny-meink)!important}
`;
const ABOUT = 'Animated pixel-art New York: day in light mode, lights off in dark mode. ';
const THEMES = [
  ['new-york-escape', 'New York · fire escape', smoke, ABOUT + 'A smoker on the fire escape. More versions of the left side: github.com/JustMeArt/t3-themes'],
  ['new-york-open', 'New York · open skyline', open, ABOUT + 'Skyline, bridge, ferries and a bench by the river.'],
  ['new-york-game', 'New York · brick house', city, ABOUT + 'Spider-Man naps in a hammock on the roof. Fan art.'],
];
for (const [id, name, scene, description] of THEMES) {
  if (description.length > 200) throw Error(id + ': the gallery allows 200 characters');
  if (!process.argv[2] || process.argv[2] === id) picture(OUT + id + '.png', scene);
  fs.writeFileSync(OUT + id + '.json', JSON.stringify({ version: 1, id, name, appearance: 'light', author: 'JustMeArt', description, canvas: day.canvas, accent: day.accent, colors: day, variants: { dark: off }, css: css.trim() }, null, 1));
}
