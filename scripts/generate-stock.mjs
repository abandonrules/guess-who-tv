// Generates the original 31-card starter deck as flat cartoon SVGs.
// No external service or image API is needed. Run: node scripts/generate-stock.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'stock');
fs.mkdirSync(out, { recursive: true });

const SKIN = ['#f2c7a3', '#d9a077', '#b8784f', '#8d5636', '#f6d6bd'];
const HAIR = ['#2a1c16', '#5b3a21', '#b5651d', '#151515', '#7a3f12', '#d8c3a5'];
const SHIRT = ['#2f6f8f', '#8e3b46', '#3b7a57', '#6b4c9a', '#c27a2b', '#35506e'];
const INK = '#102c2c';
const TEAL = '#1a6664';

const bg = `
<rect width="300" height="400" fill="#0f4d4d"/>
<rect x="8" y="8" width="284" height="384" rx="10" fill="${TEAL}" stroke="#0b3737" stroke-width="4"/>
<circle cx="150" cy="190" r="128" fill="#237a77" opacity=".45"/>`;

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">${bg}${body}</svg>\n`;

function face({ skin, hair, shirt, hairStyle = 'short', accessory = '', mouth = 'smile' }) {
  const hairBits = {
    bald: '',
    short: `<path d="M66 166 Q68 66 150 64 Q232 66 234 166 Q196 116 150 116 Q104 116 66 166 Z" fill="${hair}" stroke="${INK}" stroke-width="3"/>`,
    long: `<path d="M62 170 Q66 62 150 60 Q234 62 238 170 L228 300 Q210 240 210 150 Q180 116 150 116 Q120 116 90 150 Q90 240 72 300 Z" fill="${hair}" stroke="${INK}" stroke-width="3"/>`,
    curly: `<g fill="${hair}" stroke="${INK}" stroke-width="2">${[70, 100, 130, 160, 190, 220]
      .map((x) => `<circle cx="${x}" cy="${x > 110 && x < 190 ? 72 : 92}" r="28"/>`)
      .join('')}</g>`,
    spiky: `<polygon points="66,150 82,70 108,112 130,48 156,108 184,52 202,112 232,76 234,160 150,118" fill="${hair}" stroke="${INK}" stroke-width="3"/>`,
    buns: `<g fill="${hair}" stroke="${INK}" stroke-width="3"><circle cx="68" cy="96" r="34"/><circle cx="232" cy="96" r="34"/><path d="M70 150 Q74 66 150 64 Q226 66 230 150 Q190 112 150 112 Q110 112 70 150 Z"/></g>`,
  };
  const mouthPath =
    mouth === 'smile'
      ? `<path d="M120 232 Q150 258 180 232" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
      : mouth === 'frown'
        ? `<path d="M120 245 Q150 220 180 245" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
        : `<path d="M128 240 h44" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
  return `
<path d="M26 400 Q42 302 150 292 Q258 302 274 400 Z" fill="${shirt}" stroke="${INK}" stroke-width="4"/>
<rect x="128" y="250" width="44" height="52" rx="14" fill="${skin}" stroke="${INK}" stroke-width="3"/>
<ellipse cx="150" cy="176" rx="82" ry="95" fill="${skin}" stroke="${INK}" stroke-width="4"/>
<circle cx="68" cy="180" r="15" fill="${skin}" stroke="${INK}" stroke-width="3"/>
<circle cx="232" cy="180" r="15" fill="${skin}" stroke="${INK}" stroke-width="3"/>
${hairBits[hairStyle] ?? hairBits.short}
<g fill="#fff" stroke="${INK}" stroke-width="3"><ellipse cx="120" cy="180" rx="11" ry="13"/><ellipse cx="182" cy="180" rx="11" ry="13"/></g>
<g fill="${INK}"><circle cx="122" cy="183" r="5"/><circle cx="184" cy="183" r="5"/></g>
<path d="M104 156 Q120 148 136 156 M166 156 Q182 148 198 156" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M150 190 q-9 22 6 26" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
${mouthPath}
${accessory}`;
}

const glasses = `<g fill="none" stroke="${INK}" stroke-width="5"><rect x="90" y="164" width="52" height="38" rx="9"/><rect x="158" y="164" width="52" height="38" rx="9"/><path d="M142 180 h16"/><path d="M90 178 l-22 -6 M210 178 l22 -6"/></g>`;
const roundGlasses = `<g fill="none" stroke="${INK}" stroke-width="5"><circle cx="120" cy="182" r="26"/><circle cx="182" cy="182" r="26"/><path d="M146 182 h8 M94 178 l-24 -8 M206 178 l24 -8"/></g>`;
const beard = (hair) => `<path d="M78 214 Q86 292 150 302 Q214 292 222 214 Q206 262 150 268 Q94 262 78 214 Z" fill="${hair}" stroke="${INK}" stroke-width="3"/>`;
const mustache = (hair) => `<path d="M150 224 Q124 206 110 222 Q126 240 150 226 Q174 240 190 222 Q176 206 150 224 Z" fill="${hair}"/>`;
const topHat = `<g><rect x="96" y="22" width="108" height="82" rx="6" fill="#1d2b38" stroke="${INK}" stroke-width="4"/><rect x="70" y="98" width="160" height="18" rx="8" fill="#1d2b38" stroke="${INK}" stroke-width="4"/><rect x="96" y="76" width="108" height="13" fill="#c0392b"/></g>`;
const wizardHat = `<g><polygon points="150,12 218,118 82,118" fill="#5b3a8a" stroke="${INK}" stroke-width="4"/><rect x="78" y="112" width="144" height="16" rx="7" fill="#452a6b" stroke="${INK}" stroke-width="3"/><circle cx="150" cy="70" r="7" fill="#f2c94c"/></g>`;
const cowboyHat = `<g><ellipse cx="150" cy="108" rx="108" ry="20" fill="#a9743b" stroke="${INK}" stroke-width="4"/><path d="M104 106 Q110 38 150 38 Q190 38 196 106 Z" fill="#b98248" stroke="${INK}" stroke-width="4"/><rect x="104" y="86" width="92" height="12" fill="#7d4a26"/></g>`;
const strawHat = `<g><ellipse cx="150" cy="112" rx="104" ry="19" fill="#e5c36a" stroke="${INK}" stroke-width="4"/><path d="M108 108 Q112 52 150 52 Q188 52 192 108 Z" fill="#efd485" stroke="${INK}" stroke-width="4"/><rect x="108" y="88" width="84" height="11" fill="#b0453c"/></g>`;
const chefHat = `<g fill="#f5f6f7" stroke="${INK}" stroke-width="3"><circle cx="112" cy="68" r="30"/><circle cx="150" cy="50" r="34"/><circle cx="188" cy="68" r="30"/><rect x="104" y="76" width="92" height="44" rx="8"/></g>`;
const nurseCap = `<g><rect x="112" y="48" width="76" height="38" rx="6" fill="#f5f6f7" stroke="${INK}" stroke-width="3"/><path d="M146 58 h12 M152 52 v12" stroke="#c0392b" stroke-width="5"/></g>`;
const knightHelmet = `<path d="M68 176 Q68 62 150 56 Q232 62 232 176 L214 176 Q210 92 150 92 Q90 92 86 176 Z" fill="#b9c3cc" stroke="${INK}" stroke-width="4"/><rect x="132" y="160" width="36" height="7" fill="${INK}"/>`;
const spaceHelmet = `<g><circle cx="150" cy="180" r="116" fill="#dbe6ec" stroke="#8fa2b0" stroke-width="8"/><ellipse cx="150" cy="188" rx="82" ry="72" fill="#22495b" stroke="${INK}" stroke-width="5"/><path d="M100 150 Q150 126 200 150" fill="none" stroke="#8fc4d8" stroke-width="7" opacity=".7"/></g>`;
const sunglasses = `<g fill="#1b2a35" stroke="${INK}" stroke-width="4"><rect x="88" y="162" width="56" height="40" rx="10"/><rect x="156" y="162" width="56" height="40" rx="10"/><path d="M144 178 h12"/></g>`;
const superheroMask = `<g><path d="M84 154 Q150 138 216 154 L210 198 Q150 184 90 198 Z" fill="#2b5fa8" stroke="${INK}" stroke-width="4"/><circle cx="120" cy="178" r="10" fill="#fff"/><circle cx="182" cy="178" r="10" fill="#fff"/></g>`;
const pirate = `<g><path d="M64 126 Q150 52 236 126 L232 146 Q150 84 68 146 Z" fill="#b02a3a" stroke="${INK}" stroke-width="4"/><path d="M96 158 L146 150 L146 196 L98 190 Z" fill="#16202a" stroke="${INK}" stroke-width="3"/><path d="M88 154 L214 168" stroke="${INK}" stroke-width="4"/></g>`;
const bandana = `<path d="M66 128 Q150 60 234 128 L230 148 Q150 90 70 148 Z" fill="#c43b3b" stroke="${INK}" stroke-width="4"/>`;
const sailorCap = `<g><path d="M92 110 Q100 52 150 52 Q200 52 208 110 Z" fill="#f5f6f7" stroke="${INK}" stroke-width="4"/><rect x="88" y="104" width="124" height="16" rx="6" fill="#e6ebef" stroke="${INK}" stroke-width="3"/><path d="M150 60 v28" stroke="#2f6f8f" stroke-width="5"/></g>`;
const whistle = `<g><path d="M96 296 h108" stroke="#e9c46a" stroke-width="10"/><rect x="190" y="284" width="30" height="22" rx="6" fill="#e9c46a" stroke="${INK}" stroke-width="3"/></g>`;
const flower = `<g><circle cx="212" cy="94" r="9" fill="#f2c94c"/>${[0, 72, 144, 216, 288]
  .map((a) => `<ellipse cx="${212 + 15 * Math.cos((a * Math.PI) / 180)}" cy="${94 + 15 * Math.sin((a * Math.PI) / 180)}" rx="9" ry="6" fill="#e76f7f"/>`)
  .join('')}</g>`;
const flowerShirt = `<g fill="#e76f7f">${[[70, 330], [110, 360], [190, 350], [230, 330]]
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11"/>`)
  .join('')}</g>`;
const camera = `<g><rect x="98" y="300" width="104" height="66" rx="10" fill="#2c3540" stroke="${INK}" stroke-width="4"/><circle cx="150" cy="332" r="20" fill="#8fa2b0" stroke="${INK}" stroke-width="4"/><rect x="112" y="290" width="30" height="14" rx="4" fill="#2c3540"/></g>`;
const cup = `<g><path d="M112 318 h60 l-8 56 h-44 Z" fill="#f5f6f7" stroke="${INK}" stroke-width="4"/><path d="M172 328 q24 6 12 28" fill="none" stroke="${INK}" stroke-width="5"/><path d="M126 310 q8 -12 16 0 M146 310 q8 -12 16 0" fill="none" stroke="#fff" stroke-width="4"/></g>`;
const apron = `<path d="M92 300 h116 l-12 100 h-92 Z" fill="#f0f2f4" stroke="${INK}" stroke-width="4"/>`;

function animal(kind) {
  if (kind === 'cat') {
    return `<path d="M26 400 Q42 302 150 292 Q258 302 274 400 Z" fill="#b98a5e" stroke="${INK}" stroke-width="4"/>
<polygon points="78,128 74,52 132,102" fill="#b98a5e" stroke="${INK}" stroke-width="4"/>
<polygon points="222,128 226,52 168,102" fill="#b98a5e" stroke="${INK}" stroke-width="4"/>
<ellipse cx="150" cy="186" rx="88" ry="94" fill="#d8a97a" stroke="${INK}" stroke-width="4"/>
<g fill="#fff" stroke="${INK}" stroke-width="3"><ellipse cx="118" cy="180" rx="12" ry="14"/><ellipse cx="182" cy="180" rx="12" ry="14"/></g>
<g fill="${INK}"><circle cx="120" cy="183" r="5"/><circle cx="184" cy="183" r="5"/></g>
<path d="M140 210 h20 l-10 10 Z" fill="#d3647a" stroke="${INK}" stroke-width="2"/>
<path d="M150 220 q-12 14 -24 4 M150 220 q12 14 24 4" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
<path d="M70 216 l48 8 M70 236 l46 -2 M230 216 l-48 8 M230 236 l-46 -2" stroke="${INK}" stroke-width="3"/>
<path d="M124 138 q10 -10 22 0 q10 -10 22 0" fill="none" stroke="${INK}" stroke-width="4"/>`;
  }
  if (kind === 'owl') {
    return `<path d="M26 400 Q42 306 150 296 Q258 306 274 400 Z" fill="#9b6b43" stroke="${INK}" stroke-width="4"/>
<polygon points="78,110 92,58 124,100" fill="#8a5c38" stroke="${INK}" stroke-width="4"/>
<polygon points="222,110 208,58 176,100" fill="#8a5c38" stroke="${INK}" stroke-width="4"/>
<ellipse cx="150" cy="190" rx="92" ry="104" fill="#b98352" stroke="${INK}" stroke-width="4"/>
<circle cx="116" cy="180" r="34" fill="#f6ead6" stroke="${INK}" stroke-width="4"/>
<circle cx="186" cy="180" r="34" fill="#f6ead6" stroke="${INK}" stroke-width="4"/>
<circle cx="116" cy="182" r="13" fill="${INK}"/><circle cx="186" cy="182" r="13" fill="${INK}"/>
<polygon points="150,202 134,226 166,226" fill="#e9a23b" stroke="${INK}" stroke-width="3"/>
<path d="M110 264 q40 26 80 0" fill="none" stroke="${INK}" stroke-width="4"/>`;
  }
  return `<path d="M26 400 Q42 302 150 292 Q258 302 274 400 Z" fill="#6b8f6a" stroke="${INK}" stroke-width="4"/>
<path d="M70 150 Q56 250 92 292" fill="none" stroke="#5c3b26" stroke-width="30" stroke-linecap="round"/>
<path d="M230 150 Q244 250 208 292" fill="none" stroke="#5c3b26" stroke-width="30" stroke-linecap="round"/>
<ellipse cx="150" cy="180" rx="84" ry="94" fill="#e0b07f" stroke="${INK}" stroke-width="4"/>
<path d="M68 148 Q62 66 150 64 Q238 66 232 148 Q190 112 150 112 Q110 112 68 148 Z" fill="#5c3b26" stroke="${INK}" stroke-width="3"/>
<g fill="#fff" stroke="${INK}" stroke-width="3"><ellipse cx="120" cy="180" rx="11" ry="13"/><ellipse cx="182" cy="180" rx="11" ry="13"/></g>
<g fill="${INK}"><circle cx="122" cy="183" r="5"/><circle cx="184" cy="183" r="5"/></g>
<ellipse cx="150" cy="220" rx="26" ry="20" fill="#f2d5b8" stroke="${INK}" stroke-width="3"/>
<ellipse cx="150" cy="212" rx="11" ry="8" fill="${INK}"/>
<path d="M150 224 q-14 16 -26 2 M150 224 q14 16 26 2" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
}

function object(kind) {
  const common = `<rect x="0" y="0" width="300" height="400" fill="transparent"/>`;
  const art = {
    lamp: `<ellipse cx="150" cy="350" rx="70" ry="14" fill="#c98b3b" stroke="${INK}" stroke-width="4"/><rect x="142" y="210" width="16" height="140" fill="#9a6a2e" stroke="${INK}" stroke-width="3"/><polygon points="150,120 92,218 208,218" fill="#f2c94c" stroke="${INK}" stroke-width="4"/><circle cx="150" cy="226" r="12" fill="#fff3b0"/>`,
    teapot: `<ellipse cx="146" cy="238" rx="82" ry="66" fill="#f6efe6" stroke="${INK}" stroke-width="4"/><path d="M220 210 q42 -6 30 42 q-6 22 -28 24" fill="none" stroke="${INK}" stroke-width="12"/><path d="M70 214 q-32 4 -24 34 l26 2" fill="#f6efe6" stroke="${INK}" stroke-width="4"/><ellipse cx="146" cy="172" rx="42" ry="12" fill="#e6dccf" stroke="${INK}" stroke-width="4"/><circle cx="146" cy="160" r="9" fill="#e76f7f"/><circle cx="112" cy="238" r="8" fill="#e76f7f"/><circle cx="180" cy="252" r="8" fill="#e76f7f"/>`,
    umbrella: `<path d="M40 210 Q150 50 260 210 Q210 178 150 210 Q90 178 40 210 Z" fill="#d94f5c" stroke="${INK}" stroke-width="4"/><path d="M150 210 v120 q0 26 -26 26 q-22 0 -22 -20" fill="none" stroke="#5c3b26" stroke-width="9" stroke-linecap="round"/><path d="M95 200 Q150 70 150 70 Q150 70 205 200" fill="none" stroke="#fff" stroke-width="6" opacity=".7"/>`,
    clock: `<circle cx="150" cy="210" r="86" fill="#f3ead7" stroke="${INK}" stroke-width="5"/><circle cx="150" cy="210" r="68" fill="#fffaf0" stroke="${INK}" stroke-width="3"/><circle cx="92" cy="128" r="24" fill="#c94f5c" stroke="${INK}" stroke-width="4"/><circle cx="208" cy="128" r="24" fill="#c94f5c" stroke="${INK}" stroke-width="4"/><path d="M150 210 v-42 M150 210 l32 20" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M100 290 l-18 26 M200 290 l18 26" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>`,
    cactus: `<rect x="116" y="300" width="68" height="64" rx="8" fill="#c06a45" stroke="${INK}" stroke-width="4"/><rect x="132" y="170" width="36" height="140" rx="18" fill="#4f9d69" stroke="${INK}" stroke-width="4"/><path d="M132 250 h-28 q-20 0 -20 -22 v-22" fill="none" stroke="#4f9d69" stroke-width="22" stroke-linecap="round"/><path d="M168 230 h26 q20 0 20 -24 v-14" fill="none" stroke="#4f9d69" stroke-width="22" stroke-linecap="round"/><circle cx="150" cy="166" r="11" fill="#f2a0b5"/><circle cx="82" cy="202" r="9" fill="#f2a0b5"/>`,
    bear: `<circle cx="92" cy="132" r="30" fill="#a97245" stroke="${INK}" stroke-width="4"/><circle cx="208" cy="132" r="30" fill="#a97245" stroke="${INK}" stroke-width="4"/><circle cx="150" cy="180" r="80" fill="#b98152" stroke="${INK}" stroke-width="4"/><ellipse cx="150" cy="320" rx="72" ry="64" fill="#b98152" stroke="${INK}" stroke-width="4"/><circle cx="122" cy="170" r="8" fill="${INK}"/><circle cx="178" cy="170" r="8" fill="${INK}"/><ellipse cx="150" cy="200" rx="18" ry="13" fill="#5b3a26" stroke="${INK}" stroke-width="3"/><path d="M150 212 q-14 16 -28 2 M150 212 q14 16 28 2" fill="none" stroke="${INK}" stroke-width="4"/><path d="M112 292 q38 24 76 0" fill="none" stroke="#d94f5c" stroke-width="12"/>`,
    skateboard: `<g transform="rotate(-18 150 210)"><rect x="40" y="190" width="220" height="42" rx="21" fill="#d99445" stroke="${INK}" stroke-width="4"/><circle cx="88" cy="248" r="18" fill="#e76f7f" stroke="${INK}" stroke-width="4"/><circle cx="212" cy="248" r="18" fill="#e76f7f" stroke="${INK}" stroke-width="4"/><path d="M88 232 v10 M212 232 v10" stroke="${INK}" stroke-width="6"/></g>`,
    bookshelf: `<rect x="52" y="100" width="196" height="220" rx="8" fill="#a9743b" stroke="${INK}" stroke-width="5"/><rect x="66" y="114" width="168" height="72" fill="#7d4f2a"/><rect x="66" y="194" width="168" height="60" fill="#7d4f2a"/><rect x="66" y="262" width="168" height="46" fill="#7d4f2a"/>${[
      [76, 128, 18, 58, '#d94f5c'], [98, 134, 16, 52, '#f2c94c'], [118, 126, 20, 60, '#4f9d69'], [142, 132, 16, 54, '#6b8ec7'], [162, 128, 18, 58, '#e76f7f'], [186, 136, 16, 50, '#f0e6d2'],
      [76, 206, 18, 48, '#6b8ec7'], [98, 210, 16, 44, '#e76f7f'], [118, 204, 20, 50, '#f2c94c'], [142, 208, 16, 46, '#4f9d69'], [162, 206, 18, 48, '#d94f5c'],
      [76, 274, 22, 34, '#4f9d69'], [102, 270, 16, 38, '#f2c94c'], [122, 272, 18, 36, '#d94f5c'],
    ]
      .map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/>`)
      .join('')}`,
    bicycle: `<circle cx="80" cy="278" r="56" fill="none" stroke="${INK}" stroke-width="10"/><circle cx="220" cy="278" r="56" fill="none" stroke="${INK}" stroke-width="10"/><path d="M80 278 L132 196 L188 196 L220 278 M132 196 L120 278 M188 196 L220 278" fill="none" stroke="#d94f5c" stroke-width="10" stroke-linejoin="round"/><path d="M188 196 l16 -34 h28" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><rect x="108" y="182" width="46" height="12" rx="5" fill="#2c3540"/><path d="M120 278 l-10 -12" stroke="${INK}" stroke-width="6"/>`,
  };
  return `<path d="M26 400 Q42 306 150 296 Q258 306 274 400 Z" fill="#0e4444" opacity=".35"/>${common}<g>${art[kind]}</g>`;
}

const deck = [
  // animals (3)
  { name: 'Bella', description: 'A fluffy cat with a pink bow', art: () => animal('cat') },
  { name: 'Rex', description: 'A friendly dog with floppy ears', art: () => animal('dog') },
  { name: 'Hoot', description: 'An owl with big round eyes', art: () => animal('owl') },
  // presidents (3)
  { name: 'President Ada', description: 'A president in a blue sash', art: () => face({ skin: SKIN[0], hair: HAIR[0], shirt: SHIRT[0], accessory: topHat + `<rect x="98" y="300" width="104" height="18" fill="#2f6f8f"/>` }) },
  { name: 'President Grant', description: 'A president with a grey beard', art: () => face({ skin: SKIN[1], hair: HAIR[5], shirt: SHIRT[4], hairStyle: 'bald', accessory: beard(HAIR[5]) + topHat }) },
  { name: 'President Lee', description: 'A president with glasses and a striped tie', art: () => face({ skin: SKIN[2], hair: HAIR[1], shirt: SHIRT[1], accessory: glasses + `<path d="M144 300 l12 30 -12 12 12 30" fill="none" stroke="#e9c46a" stroke-width="9"/>` + topHat }) },
  // stereotypical characters (15)
  { name: 'The pirate', description: 'A pirate with an eye patch and red bandana', art: () => face({ skin: SKIN[3], hair: HAIR[0], shirt: SHIRT[2], accessory: pirate }) },
  { name: 'The cowboy', description: 'A cowboy in a wide-brim hat', art: () => face({ skin: SKIN[1], hair: HAIR[4], shirt: SHIRT[4], accessory: cowboyHat + bandana }) },
  { name: 'The wizard', description: 'A wizard with a pointy hat and long beard', art: () => face({ skin: SKIN[4], hair: HAIR[5], shirt: SHIRT[3], accessory: wizardHat + beard(HAIR[5]) }) },
  { name: 'The knight', description: 'A knight in a shiny helmet', art: () => face({ skin: SKIN[1], hair: HAIR[0], shirt: SHIRT[5], accessory: knightHelmet }) },
  { name: 'The superhero', description: 'A superhero with a cape and mask', art: () => face({ skin: SKIN[0], hair: HAIR[2], shirt: SHIRT[0], accessory: superheroMask + `<path d="M150 296 q-90 40 -110 104 h220 q-20 -64 -110 -104 Z" fill="#c0392b" opacity=".85"/>` }) },
  { name: 'The rock star', description: 'A rock star with spiky hair and sunglasses', art: () => face({ skin: SKIN[3], hair: HAIR[3], shirt: SHIRT[3], hairStyle: 'spiky', accessory: sunglasses }) },
  { name: 'The chef', description: 'A chef with a tall white hat', art: () => face({ skin: SKIN[2], hair: HAIR[0], shirt: SHIRT[5], accessory: chefHat }) },
  { name: 'The nurse', description: 'A nurse with a white cap', art: () => face({ skin: SKIN[4], hair: HAIR[4], shirt: SHIRT[5], hairStyle: 'buns', accessory: nurseCap }) },
  { name: 'The teacher', description: 'A teacher with glasses holding chalk', art: () => face({ skin: SKIN[0], hair: HAIR[1], shirt: SHIRT[2], accessory: glasses + `<rect x="210" y="280" width="12" height="60" rx="3" fill="#f5f6f7" stroke="${INK}" stroke-width="3"/>` }) },
  { name: 'The detective', description: 'A detective in a trench coat and fedora', art: () => face({ skin: SKIN[1], hair: HAIR[0], shirt: SHIRT[5], accessory: `<path d="M84 116 Q150 62 216 116 Z" fill="#6b4b32" stroke="${INK}" stroke-width="4"/><rect x="74" y="112" width="152" height="14" rx="6" fill="#5a3e2a" stroke="${INK}" stroke-width="3"/>` + mustache(HAIR[0]) }) },
  { name: 'The astronaut', description: 'An astronaut in a white space suit', art: () => face({ skin: SKIN[1], hair: HAIR[0], shirt: '#dbe6ec', accessory: spaceHelmet }) },
  { name: 'The gardener', description: 'A gardener with a straw hat', art: () => face({ skin: SKIN[2], hair: HAIR[1], shirt: SHIRT[2], accessory: strawHat }) },
  { name: 'The hippie', description: 'A hippie with round glasses and a flower shirt', art: () => face({ skin: SKIN[0], hair: HAIR[4], shirt: '#d98b9c', hairStyle: 'long', accessory: roundGlasses + flower + flowerShirt }) },
  { name: 'The sailor', description: 'A sailor in a striped shirt', art: () => face({ skin: SKIN[1], hair: HAIR[3], shirt: '#dbe6ec', accessory: sailorCap + `<g stroke="#35506e" stroke-width="9">${[310, 330, 350, 370]
    .map((y) => `<path d="M40 ${y} h220"/>`)
    .join('')}</g>` }) },
  { name: 'The referee', description: 'A referee with a striped jersey and whistle', art: () => face({ skin: SKIN[3], hair: HAIR[0], shirt: '#f5f6f7', accessory: `<g stroke="${INK}" stroke-width="12">${[312, 344, 376]
    .map((y) => `<path d="M40 ${y} h220"/>`)
    .join('')}</g>` + whistle }) },
  // random people and household objects (10)
  { name: 'A tourist', description: 'A tourist with a camera and a bright shirt', art: () => face({ skin: SKIN[0], hair: HAIR[2], shirt: '#e9c46a', accessory: camera }) },
  { name: 'A barista', description: 'A barista in an apron holding a coffee cup', art: () => face({ skin: SKIN[2], hair: HAIR[3], shirt: SHIRT[2], accessory: apron + cup }) },
  { name: 'The lamp', description: 'A yellow desk lamp', art: () => object('lamp') },
  { name: 'The teapot', description: 'A china teapot with pink flowers', art: () => object('teapot') },
  { name: 'The umbrella', description: 'A red umbrella with a curved handle', art: () => object('umbrella') },
  { name: 'The alarm clock', description: 'A round alarm clock with two bells', art: () => object('clock') },
  { name: 'The cactus', description: 'A potted cactus with pink flowers', art: () => object('cactus') },
  { name: 'The teddy bear', description: 'A brown teddy bear with a red ribbon', art: () => object('bear') },
  { name: 'The skateboard', description: 'A wooden skateboard with pink wheels', art: () => object('skateboard') },
  { name: 'The bookshelf', description: 'A wooden shelf full of colourful books', art: () => object('bookshelf') },
];

if (deck.length !== 31) throw new Error(`Expected 31 cards, got ${deck.length}`);

// Traits are used by the phone's question list to cross off cards automatically.
const animals = new Set(['Bella', 'Rex', 'Hoot']);
const objects = new Set([
  'The lamp', 'The teapot', 'The umbrella', 'The alarm clock', 'The cactus',
  'The teddy bear', 'The skateboard', 'The bookshelf',
]);
const glassesCards = new Set([
  'President Ada', 'President Grant', 'President Lee', 'The cowboy', 'The wizard',
  'The knight', 'The chef', 'The nurse', 'The teacher', 'The detective',
  'The gardener', 'The hippie', 'The sailor', 'A tourist', 'A barista',
]);
const hatCards = new Set([
  'President Ada', 'President Grant', 'President Lee', 'The cowboy', 'The wizard',
  'The knight', 'The chef', 'The nurse', 'The detective', 'The astronaut',
  'The gardener', 'The sailor', 'The pirate',
]);
const beardCards = new Set(['President Grant', 'The wizard', 'The detective', 'The pirate']);

deck.forEach((card, index) => {
  const n = index + 1;
  const category = animals.has(card.name) ? 'animal' : objects.has(card.name) ? 'object' : 'person';
  card.category = category;
  card.traits = {
    glasses: glassesCards.has(card.name),
    hat: hatCards.has(card.name),
    beard: beardCards.has(card.name),
  };
  if (card.traits.glasses && category === 'person') {
    const originalArt = card.art;
    card.art = () => `${originalArt()}${n % 2 ? roundGlasses : glasses}`;
  }
  const file = path.join(out, `${String(n).padStart(2, '0')}.svg`);
  fs.writeFileSync(file, svg(card.art()), 'utf8');
});

fs.writeFileSync(
  path.join(root, 'api', '_stock.js'),
  `// Generated by scripts/generate-stock.mjs — do not edit by hand.\nexport const STOCK_CHARACTERS = ${JSON.stringify(
    deck.map((card, index) => ({
      id: `stock-${String(index + 1).padStart(2, '0')}`,
      name: card.name,
      description: card.description,
      photoId: `stock:${String(index + 1).padStart(2, '0')}`,
      category: card.category,
      traits: card.traits,
      active: true,
    })),
    null,
    2,
  )};\n`,
  'utf8',
);

console.log(`Wrote ${deck.length} stock cards to public/stock and api/_stock.js`);
