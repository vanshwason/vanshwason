// Draws room.svg, a small animated pixel room, from public GitHub data and the weather. No packages.
// Usage: node room.mjs [out.svg]            live data (LAT and LON optional, for real weather)
//        SKY=night|day WEATHER=clear|cloud|rain|storm|snow|fog node room.mjs out.svg   force a look
//        node room.mjs --test
import { writeFileSync } from 'node:fs';
import assert from 'node:assert';

const USER = 'vanshwason', ORG = 'Vansh-Wason';
const { LAT, LON, GITHUB_TOKEN, SKY, WEATHER } = process.env;

const esc = s => String(s).replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const kind = c => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 51 ? 'rain' : c >= 45 ? 'fog' : c >= 2 ? 'cloud' : 'clear';

async function json(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
const gh = path => json(`https://api.github.com/${path}`, {
  'User-Agent': 'profile-room', Accept: 'application/vnd.github+json', ...(GITHUB_TOKEN && { Authorization: `Bearer ${GITHUB_TOKEN}` }) });

async function github() {
  const repos = [...await gh(`users/${USER}/repos?per_page=100&sort=pushed`), ...await gh(`orgs/${ORG}/repos?per_page=100`)]
    .filter(r => !r.fork && !r.private && !['.github', USER].includes(r.name));
  const langs = {};
  for (const r of repos) if (r.language) langs[r.language] = (langs[r.language] ?? 0) + r.size;
  const commits = (await Promise.all(repos.slice(0, 8).map(async r =>
    (await gh(`repos/${r.full_name}/commits?per_page=4`)).map(c => ({ at: c.commit.author.date, msg: c.commit.message.split('\n')[0] })))))
    .flat().sort((a, b) => b.at.localeCompare(a.at)).filter((c, i, all) => all.findIndex(d => d.msg === c.msg) === i).slice(0, 10);
  return { langs: Object.keys(langs).sort((a, b) => langs[b] - langs[a]).slice(0, 8), commits };
}

async function weather() {
  const hour = (new Date().getUTCHours() + 5.5) % 24;
  let day = hour >= 6.5 && hour < 18, sky = 'clear';
  if (LAT && LON) try {
    const c = (await json(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,is_day`)).current;
    day = !!c.is_day; sky = kind(c.weather_code);
  } catch (e) { console.warn('weather skipped:', e.message); }   // the room still draws, with a clear sky
  return { day: SKY ? SKY === 'day' : day, sky: WEATHER ?? sky };
}

// ---------- drawing: 1 unit = 1 pixel of a 320 x 140 picture ----------
const r = (x, y, w, h, f, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${a && ' ' + a}/>`;
const g = (cls, body, a = '') => `<g class="${cls}"${a && ' ' + a}>${body}</g>`;
const bits = (rows, x, y, f, s = 1) => rows.flatMap((row, j) => [...row.matchAll(/#+/g)].map(m => r(x + m.index * s, y + j * s, m[0].length * s, s, f))).join('');
const FONT = { V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'], A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'], S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'] };
const LANG = { Swift: '#f05138', TypeScript: '#3178c6', JavaScript: '#f1e05a', Shell: '#89e051', HTML: '#e34c26', Python: '#3572a5', Go: '#00add8', Kotlin: '#a97bff', CSS: '#663399', Java: '#b07219', C: '#8a8a8a', 'Monkey C': '#8d6747' };

function windowView({ day, sky }, date) {
  const wet = sky === 'rain' || sky === 'storm', grey = wet || sky === 'fog' || sky === 'snow' || sky === 'cloud';
  const top = day ? (grey ? '#8fa3b8' : '#6db7f0') : (grey ? '#1a2036' : '#0c1030'), low = day ? (grey ? '#b3c0cc' : '#bfe3fa') : (grey ? '#2a3150' : '#2a2560');
  let s = r(15, 13, 58, 40, top) + r(15, 33, 58, 20, low);
  if (!grey) s += day ? r(58, 17, 8, 8, '#ffe27a') + r(56, 19, 12, 4, '#ffe27a') : r(57, 17, 8, 8, '#f4efd2') + r(55, 17, 6, 6, top);
  if (!grey && !day) s += [[20, 17], [28, 23], [36, 16], [44, 26], [50, 18], [24, 30], [66, 30]].map(([x, y], i) => r(x, y, 1, 1, '#fff', `class="tw" style="animation-delay:-${i * .7}s"`)).join('');
  if (grey) s += [[18, 17, 17], [38, 22, 14], [54, 16, 15]].map(([x, y, w], i) => g('drift', r(x, y + 2, w, 4, day ? '#e6ecf1' : '#46506e') + r(x + 3, y, w - 7, 3, day ? '#f4f7f9' : '#535e80'), `style="animation-delay:-${i * 4}s"`)).join('');
  s += [[15, 10, 9], [24, 15, 7], [31, 8, 10], [41, 18, 6], [47, 11, 11], [58, 14, 7], [65, 7, 8]].map(([x, h, w], i) => {
    let b = r(x, 53 - h, w, h, day ? '#5d7590' : '#141733');
    for (let yy = 53 - h + 2, k = 0; yy < 51; yy += 3, k++) if (!day) b += r(x + 1 + ((i + k) * 2) % (w - 2), yy, 1, 1, '#ffd36b', (i + k) % 3 ? '' : `class="tw" style="animation-delay:-${i + k}s"`);
    return b; }).join('');
  if (wet) for (let i = 0; i < 16; i++) s += r(17 + (i * 11) % 55, 10, 1, 4, day ? '#dcebf7' : '#7f9fd0', `class="rain" style="animation-delay:-${(i * .37 % .9).toFixed(2)}s"`);
  if (sky === 'snow') for (let i = 0; i < 16; i++) s += r(17 + (i * 11) % 55, 10, 1, 1, '#fff', `class="snow" style="animation-delay:-${(i * 1.7 % 5).toFixed(1)}s"`);
  if (sky === 'storm') s += r(15, 13, 58, 40, '#fff', 'class="flash"');
  if (sky === 'fog') s += r(15, 34, 58, 5, '#d5dbe2', 'opacity=".45"') + r(15, 42, 58, 6, '#d5dbe2', 'opacity=".55"');
  if (!day && !wet && /-(12-31|01-01)$/.test(date)) s += [[27, 24, '#ff7ab8'], [46, 20, '#7be0ff'], [62, 34, '#ffd36b']].map(([x, y, c], i) =>
    g('boom', [[0, -5], [4, -4], [5, 0], [4, 4], [0, 5], [-4, 4], [-5, 0], [-4, -4]].map(([a, b]) => r(x + a, y + b, 1, 1, c) + r(x + Math.round(a / 2), y + Math.round(b / 2), 1, 1, '#fff')).join(''), `style="transform-origin:${x}px ${y}px;animation-delay:-${i * 1.1}s"`)).join('');
  return `<g clip-path="url(#win)">${s}</g>` + r(12, 10, 64, 3, '#6b4630') + r(12, 53, 64, 3, '#7d5438') + r(12, 10, 3, 45, '#6b4630') + r(73, 10, 3, 45, '#6b4630') + r(43, 13, 2, 40, '#6b4630') + r(10, 56, 68, 2, '#8d6244');
}

const cat = (x, y) => g('tail', r(x - 3, y + 6, 5, 2, '#d98a3d') + r(x - 4, y + 3, 2, 4, '#d98a3d'), `style="transform-origin:${x + 1}px ${y + 7}px"`)
  + g('breathe', r(x + 1, y + 2, 17, 7, '#eda254') + r(x + 3, y + 1, 12, 1, '#eda254') + [5, 9, 13].map(a => r(x + a, y + 1, 1, 3, '#c97a30')).join(''), `style="transform-origin:${x}px ${y + 9}px"`)
  + r(x + 16, y + 2, 9, 7, '#f0ab60') + r(x + 16, y, 2, 2, '#f0ab60') + r(x + 23, y, 2, 2, '#f0ab60') + r(x + 18, y + 5, 2, 1, '#6b3d18') + r(x + 22, y + 5, 2, 1, '#6b3d18') + r(x + 20, y + 6, 1, 1, '#e8697d')
  + [0, 1, 2].map(i => g('zzz', bits(['###', '..#', '.#.', '###'], x + 26, y - 4, '#c9d2ff'), `style="animation-delay:-${i * 1.4}s"`)).join('');

const rack = () => r(14, 73, 32, 45, '#23262f') + r(16, 75, 28, 41, '#12141a') + [0, 1, 2, 3, 4].map(i => { const y = 77 + i * 8;
  return r(17, y, 26, 6, '#2e323d') + r(19, y + 2, 10, 1, '#4a5060') + r(19, y + 4, 10, 1, '#4a5060') + [0, 1, 2].map(k => r(33 + k * 3, y + 2, 2, 2, ['#46e08a', '#4bb8ff', '#ffb84b'][k], `class="led" style="animation-delay:-${((i * 7 + k * 3) % 11) / 5}s"`)).join(''); }).join('');

const printer = () => r(52, 100, 42, 3, '#7d5438') + r(54, 103, 3, 15, '#5e3e29') + r(89, 103, 3, 15, '#5e3e29')
  + r(55, 66, 36, 34, '#3a3f4c') + r(58, 69, 30, 25, '#0f1219') + r(58, 69, 30, 25, '#ffd9a0', 'opacity=".10"') + r(57, 96, 8, 2, '#46e08a', 'class="led"')
  + `<g clip-path="url(#made)">` + g('bed', r(60, 91, 26, 2, '#59606f') + bits(['.....##.....', '.....##.....', '...######...', '...#.##.#...', '...######...', '############', '.##########.', '..########..'], 67, 83, '#ff7a45')) + '</g>'
  + r(58, 72, 30, 1, '#59606f') + g('head', r(66, 71, 6, 5, '#aab2c2') + r(68, 76, 2, 2, '#ffb84b'));

const monitor = commits => { const lines = ['$ git log --all', ...commits.map(c => c.msg)].map(l => cut(l, 36)); const H = lines.length * 6;
  const page = dy => lines.map((l, i) => `<text x="117" y="${50 + dy + i * 6}" fill="${i ? '#7dffb0' : '#e6edf7'}">${esc(l)}</text>`).join('');
  return r(111, 40, 90, 47, '#3b4150') + r(114, 43, 84, 41, '#07131f') + `<g clip-path="url(#scr)">` + g('scroll', page(0) + page(H), `style="--h:-${H}px;animation-duration:${lines.length * 2.2}s"`) + '</g>'
    + r(114, 43, 84, 41, 'url(#scan)') + r(151, 87, 10, 4, '#3b4150') + r(144, 91, 24, 2, '#4a5162'); };

const desk = () => r(102, 93, 116, 4, '#8d6244') + r(102, 97, 116, 2, '#6b4630') + r(106, 99, 4, 21, '#5e3e29') + r(210, 99, 4, 21, '#5e3e29')
  + r(124, 91, 18, 2, '#c5ccd8') + r(126, 91, 1, 1, '#7a8292') + r(130, 91, 1, 1, '#7a8292') + r(135, 91, 1, 1, '#7a8292')
  + r(104, 86, 6, 7, '#e8e4da') + r(110, 88, 2, 3, '#e8e4da') + r(105, 81, 1, 3, '#fff', 'class="steam"') + r(108, 80, 1, 3, '#fff', 'class="steam" style="animation-delay:-1.3s"')
  // phone with the ledger, watch with the radar
  + r(203, 79, 8, 14, '#11131a') + r(204, 80, 6, 11, '#f5efe2') + bits(['####', '..#.', '####', '..#.', '##..', '.#..', '..#.'], 205, 82, '#1f8a5b')
  + r(214, 80, 5, 13, '#23262f') + r(212, 83, 9, 8, '#454b59') + r(213, 84, 7, 6, '#06231a') + r(216, 86, 1, 1, '#7dffb0') + `<rect x="215" y="85" width="3" height="3" fill="none" stroke="#46e08a" stroke-width=".6" class="ping" style="transform-origin:216.5px 86.5px"/>`;

const tv = () => r(228, 38, 80, 48, '#0b0c11') + `<g clip-path="url(#tv)">` + r(230, 40, 76, 44, 'url(#aur)') + g('aur', r(222, 50, 60, 9, '#37e0b0', 'opacity=".35"') + r(250, 45, 60, 6, '#8f7bff', 'opacity=".4"')) + r(230, 72, 76, 12, '#0a1026', 'opacity=".55"') + '</g>'
  + r(234, 44, 27, 12, '#fff', 'opacity=".16"') + `<text x="237" y="50" fill="#fff" style="font-size:4.6px;font-weight:700">DisplayX</text><text x="237" y="54.4" fill="#dfe8ff" style="font-size:3px">Long day?</text>`
  + ['#ff5a5f', '#ffd36b', '#4bb8ff', '#46e08a', '#b98cff'].map((c, i) => r(236 + i * 13, 74, 10, 7, c)).join('') + `<rect x="235" y="73" width="12" height="9" fill="none" stroke="#fff" stroke-width="1" class="focus"/>`
  + r(236, 98, 64, 20, '#6b4630') + r(234, 96, 68, 3, '#8d6244') + r(267, 99, 1, 19, '#4f3322') + r(262, 107, 2, 2, '#e2b46b') + r(271, 107, 2, 2, '#e2b46b') + r(262, 86, 12, 2, '#23262f') + r(258, 93, 20, 3, '#23262f') + r(266, 88, 4, 5, '#23262f') + r(275, 94, 1, 1, '#46e08a', 'class="led"');

const shelf = langs => r(226, 31, 84, 3, '#8d6244') + r(230, 34, 2, 3, '#5e3e29') + r(304, 34, 2, 3, '#5e3e29') + langs.map((l, i) => { const h = 14 + (i * 5) % 6, x = 229 + i * 9;
  return r(x, 31 - h, 8, h, LANG[l] ?? '#8892a6') + r(x, 33 - h, 8, 1, '#00000055') + `<text transform="translate(${x + 5.4} ${30}) rotate(-90)" fill="${['JavaScript', 'Shell'].includes(l) ? '#1b1d24' : '#fff'}" textLength="${Math.min(h - 4, l.length * 2.1)}" lengthAdjust="spacingAndGlyphs" style="font-size:3.6px;font-weight:700">${esc(l)}</text>`; }).join('')
  + r(296, 25, 8, 6, '#c96a45') + r(299, 17, 2, 8, '#3f9b57') + r(296, 19, 3, 2, '#4fb86a') + r(301, 21, 4, 2, '#4fb86a') + r(298, 15, 3, 2, '#4fb86a');

export function draw({ langs, commits, day, sky, date }) {
  const wall = day ? '#4a4f7a' : '#20223f', wall2 = day ? '#444971' : '#1c1e39';
  let s = r(0, 0, 320, 118, wall); for (let x = 0; x < 320; x += 16) s += r(x, 0, 8, 118, wall2);
  s += r(0, 115, 320, 3, '#3a2519') + r(0, 118, 320, 22, '#5a3b28'); for (let y = 118, i = 0; y < 140; y += 6, i++) { s += r(0, y, 320, 1, '#472d1e'); for (let x = i % 2 * 24; x < 320; x += 48) s += r(x, y, 1, 6, '#472d1e'); }
  s += r(108, 126, 104, 9, '#7b3f61') + r(112, 128, 96, 5, '#a3557f') + r(120, 130, 80, 1, '#e7a6c5');
  s += windowView({ day, sky }, date) + r(86, 20, 18, 20, '#8d6244') + r(88, 22, 14, 16, '#e9f3ee') + bits(['.########.', '##########', '##.##.##.#', '##########', '.########.', '..##......', '.#........'], 90, 26, '#35b26f');
  const neon = g('neon', [...'VANSH'].map((c, i) => bits(FONT[c], 126 + i * 12, 14, '#ff6ad5', 2)).join(''));
  s += cat(17, 64) + shelf(langs) + desk() + rack() + printer();
  if (!day) s += r(0, 0, 320, 140, '#080a20', 'opacity=".22"') + `<ellipse cx="156" cy="70" rx="80" ry="50" fill="url(#glow)"/><ellipse cx="268" cy="66" rx="66" ry="44" fill="url(#glow2)"/><ellipse cx="156" cy="21" rx="52" ry="22" fill="url(#glow3)"/>`;
  s += neon + monitor(commits) + tv();
  const glow = (id, c, o) => `<radialGradient id="${id}"><stop stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  const label = `Pixel art of Vansh's room: a ${day ? 'day' : 'night'} window with ${sky} weather, a monitor scrolling recent commits, a TV running DisplayX, a 3D printer at work, books for ${langs.join(', ')}, and a cat asleep on the server.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 140" width="1280" height="560" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges">
<style>text{font:600 3.9px ui-monospace,Consolas,Menlo,monospace;white-space:pre}
@keyframes tw{50%{opacity:.2}}@keyframes rain{to{transform:translate(-4px,46px)}}@keyframes snow{to{transform:translate(5px,44px)}}@keyframes drift{50%{transform:translateX(7px)}}
@keyframes flash{0%,91%,94%,100%{opacity:0}92%,95%{opacity:.7}}@keyframes boom{0%{transform:scale(0);opacity:1}45%{transform:scale(1.3);opacity:1}75%,100%{transform:scale(1.6);opacity:0}}
@keyframes breathe{50%{transform:scaleY(1.1)}}@keyframes tail{50%{transform:rotate(-14deg)}}@keyframes zzz{0%{transform:translate(0,2px);opacity:0}25%{opacity:1}100%{transform:translate(7px,-12px);opacity:0}}
@keyframes led{50%{opacity:.15}}@keyframes head{50%{transform:translateX(14px)}}@keyframes bed{0%{transform:translateY(-13px)}75%{transform:translateY(-5px)}80%,100%{transform:none}}@keyframes scroll{to{transform:translateY(var(--h))}}
@keyframes steam{0%{opacity:0;transform:translateY(3px)}40%{opacity:.6}100%{opacity:0;transform:translateY(-5px)}}@keyframes ping{0%{transform:scale(.3);opacity:1}100%{transform:scale(2);opacity:0}}
@keyframes focus{0%,16%{transform:translateX(0)}20%,36%{transform:translateX(13px)}40%,56%{transform:translateX(26px)}60%,76%{transform:translateX(39px)}80%,96%{transform:translateX(52px)}}
@keyframes aur{50%{transform:translate(14px,-3px)}}@keyframes neon{0%,93%,96%,100%{opacity:1}94.5%,97%{opacity:.35}}
.tw{animation:tw 3s infinite}.rain{animation:rain .9s linear infinite}.snow{animation:snow 5s linear infinite}.drift{animation:drift 14s ease-in-out infinite}.flash{opacity:0;animation:flash 6s infinite}.boom{animation:boom 3.3s ease-out infinite}
.breathe{animation:breathe 3.6s ease-in-out infinite}.tail{animation:tail 5s ease-in-out infinite}.zzz{opacity:0;animation:zzz 4.2s linear infinite}.led{animation:led 2.2s steps(2) infinite}.head{animation:head 1.6s linear infinite}
.bed{animation:bed 24s linear infinite}.scroll{animation:scroll 20s linear infinite}.steam{animation:steam 2.6s infinite}.ping{animation:ping 2s ease-out infinite}.focus{animation:focus 10s cubic-bezier(.3,1.5,.5,1) infinite}.aur{animation:aur 9s ease-in-out infinite}.neon{animation:neon 8s infinite}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<defs><clipPath id="win"><rect x="15" y="13" width="58" height="40"/></clipPath><clipPath id="scr"><rect x="114" y="44" width="84" height="39"/></clipPath><clipPath id="tv"><rect x="230" y="40" width="76" height="44"/></clipPath><clipPath id="made"><rect x="58" y="78" width="30" height="16"/></clipPath>
<pattern id="scan" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="1" fill="#000" opacity=".16"/></pattern><linearGradient id="aur" x2="0" y2="1"><stop stop-color="#101a4a"/><stop offset="1" stop-color="#1d5a6e"/></linearGradient>${glow('glow', '#6dffc0', .16)}${glow('glow2', '#7fa8ff', .2)}${glow('glow3', '#ff6ad5', .3)}</defs>
${s}</svg>\n`;
}

if (process.argv[2] === '--test') {
  assert.equal(esc('<a> & "b"'), '&#60;a&#62; &#38; &#34;b&#34;');
  assert.deepEqual([0, 3, 45, 61, 75, 81, 86, 95].map(kind), ['clear', 'cloud', 'fog', 'rain', 'snow', 'rain', 'snow', 'storm']);
  const bad = draw({ langs: ['X<'], commits: [{ msg: '</text><script>' }], day: false, sky: 'storm', date: '2027-01-01' });
  assert(!bad.includes('<script') && !bad.includes('NaN') && !bad.includes('undefined'));
  console.log('ok');
} else {
  const [data, w] = await Promise.all([github(), weather()]);   // a GitHub failure stops here, so the old picture stays
  const date = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  writeFileSync(process.argv[2] ?? 'room.svg', draw({ ...data, ...w, date }));
  console.log(w, data.langs.join(', '), `${data.commits.length} commits`);
}
