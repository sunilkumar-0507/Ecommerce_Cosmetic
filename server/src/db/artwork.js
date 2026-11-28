/**
 * Original placeholder artwork for seed data: simple, brand-coloured SVG packaging
 * illustrations. Replace with real product photography via the admin dashboard.
 */
const PALETTES = {
  skincare: { bg1: '#EEF0E6', bg2: '#DCE3D2', body: '#F8F5EE', accent: '#6E8B6B', cap: '#2F4A3A', ink: '#1F3A2E' },
  haircare: { bg1: '#F3E9E1', bg2: '#E8D4C5', body: '#FBF7F2', accent: '#B5643C', cap: '#5A3A2A', ink: '#3A2A20' },
  bodycare: { bg1: '#F1ECE0', bg2: '#E4DAC4', body: '#FCFAF4', accent: '#A68A4F', cap: '#4B4433', ink: '#2E2A20' },
  bundle: { bg1: '#E9EDE7', bg2: '#D3DDD2', body: '#F8F5EE', accent: '#B5643C', cap: '#1F3A2E', ink: '#1F3A2E' },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function label(x, y, w, lines, p) {
  const [l1, l2] = lines;
  return `
    <rect x="${x}" y="${y}" width="${w}" height="150" rx="6" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".35"/>
    <text x="${x + w / 2}" y="${y + 36}" text-anchor="middle" font-family="Georgia, serif" font-size="15" letter-spacing="5" fill="${p.ink}">QIREVANE</text>
    <line x1="${x + w / 2 - 22}" x2="${x + w / 2 + 22}" y1="${y + 50}" y2="${y + 50}" stroke="${p.accent}" stroke-width="1.5"/>
    <text x="${x + w / 2}" y="${y + 84}" text-anchor="middle" font-family="Georgia, serif" font-size="19" fill="${p.ink}">${esc(l1)}</text>
    ${l2 ? `<text x="${x + w / 2}" y="${y + 110}" text-anchor="middle" font-family="Georgia, serif" font-size="19" fill="${p.ink}">${esc(l2)}</text>` : ''}
    <text x="${x + w / 2}" y="${y + 136}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="10" letter-spacing="2" fill="${p.accent}">${esc((lines[2] || '').toUpperCase())}</text>`;
}

const SHAPES = {
  pump: (p, l) => `
    <rect x="285" y="120" width="30" height="60" fill="${p.cap}"/><rect x="250" y="105" width="85" height="18" rx="4" fill="${p.cap}"/>
    <rect x="270" y="178" width="60" height="34" rx="4" fill="${p.cap}"/>
    <rect x="215" y="208" width="170" height="380" rx="28" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".25"/>
    ${label(230, 320, 140, l, p)}`,
  dropper: (p, l) => `
    <ellipse cx="300" cy="150" rx="24" ry="34" fill="${p.cap}"/><rect x="278" y="178" width="44" height="60" rx="6" fill="${p.cap}"/>
    <rect x="225" y="236" width="150" height="350" rx="24" fill="${p.accent}" fill-opacity=".85"/>
    <rect x="232" y="244" width="136" height="334" rx="20" fill="${p.body}" fill-opacity=".18"/>
    ${label(235, 330, 130, l, p)}`,
  tube: (p, l) => `
    <path d="M220 130 h160 l-20 400 h-120 z" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <rect x="215" y="112" width="170" height="22" rx="3" fill="${p.accent}" fill-opacity=".4"/>
    <rect x="262" y="528" width="76" height="62" rx="8" fill="${p.cap}"/>
    ${label(240, 250, 120, l, p)}`,
  jar: (p, l) => `
    <rect x="175" y="250" width="250" height="70" rx="12" fill="${p.cap}"/>
    <rect x="165" y="315" width="270" height="265" rx="34" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    ${label(205, 365, 190, l, p)}`,
  bottle: (p, l) => `
    <rect x="272" y="110" width="56" height="70" rx="8" fill="${p.cap}"/>
    <path d="M255 180 h90 q0 40 40 60 v330 q0 18 -18 18 h-134 q-18 0 -18 -18 v-330 q40 -20 40 -60z" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    ${label(232, 330, 136, l, p)}`,
  set: (p, l) => `
    <rect x="120" y="230" width="140" height="330" rx="22" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <rect x="160" y="190" width="60" height="44" rx="6" fill="${p.cap}"/>
    <rect x="340" y="300" width="150" height="260" rx="28" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <rect x="350" y="262" width="130" height="44" rx="10" fill="${p.cap}"/>
    <rect x="245" y="170" width="110" height="390" rx="18" fill="${p.accent}" fill-opacity=".85"/>
    ${label(230, 330, 140, l, p)}`,
};

function frame(p, inner, { leaf = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 700" width="600" height="700">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient></defs>
  <rect width="600" height="700" fill="url(#g)"/>
  <circle cx="470" cy="150" r="120" fill="${p.accent}" fill-opacity=".08"/>
  ${leaf ? `<path d="M80 620 C 120 520, 200 500, 240 470 C 200 540, 150 590, 80 620 Z" fill="${p.accent}" fill-opacity=".25"/>
  <path d="M520 610 C 500 540, 450 500, 420 480 C 450 540, 470 580, 520 610 Z" fill="${p.accent}" fill-opacity=".18"/>` : ''}
  <ellipse cx="300" cy="600" rx="190" ry="18" fill="#000" fill-opacity=".06"/>
  ${inner}
</svg>`;
}

export function productArtwork({ name, care, shape, sub }) {
  const p = PALETTES[care] || PALETTES.skincare;
  const words = name.split(' ');
  const mid = Math.ceil(words.length / 2);
  const lines = words.length > 2 ? [words.slice(0, mid).join(' '), words.slice(mid).join(' '), sub] : [name, '', sub];
  return frame(p, (SHAPES[shape] || SHAPES.bottle)(p, lines));
}

/** Secondary "texture" image: an abstract swatch in the product palette. */
export function textureArtwork({ care, sub }) {
  const p = PALETTES[care] || PALETTES.skincare;
  return frame(p, `
    <path d="M140 380 C 160 250, 330 210, 420 280 C 510 350, 470 500, 340 520 C 220 540, 120 500, 140 380 Z" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <path d="M230 360 C 280 320, 360 330, 380 380" stroke="${p.accent}" stroke-opacity=".35" stroke-width="6" fill="none" stroke-linecap="round"/>
    <text x="300" y="610" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="14" letter-spacing="4" fill="${p.ink}">${esc((sub || 'TEXTURE').toUpperCase())}</text>`, { leaf: false });
}

export function sceneArtwork({ care = 'skincare', title = '', width = 1600, height = 1000 }) {
  const p = PALETTES[care] || PALETTES.skincare;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient></defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
  <circle cx="${width * 0.72}" cy="${height * 0.38}" r="${height * 0.33}" fill="${p.accent}" fill-opacity=".1"/>
  <path d="M${width * 0.05} ${height} C ${width * 0.15} ${height * 0.7}, ${width * 0.3} ${height * 0.62}, ${width * 0.42} ${height * 0.55} C ${width * 0.33} ${height * 0.75}, ${width * 0.2} ${height * 0.9}, ${width * 0.05} ${height} Z" fill="${p.accent}" fill-opacity=".22"/>
  <path d="M${width * 0.95} ${height * 0.98} C ${width * 0.9} ${height * 0.75}, ${width * 0.82} ${height * 0.68}, ${width * 0.74} ${height * 0.62} C ${width * 0.8} ${height * 0.78}, ${width * 0.86} ${height * 0.9}, ${width * 0.95} ${height * 0.98} Z" fill="${p.accent}" fill-opacity=".16"/>
  <ellipse cx="${width * 0.66}" cy="${height * 0.86}" rx="${width * 0.22}" ry="${height * 0.03}" fill="#000" fill-opacity=".06"/>
  <g transform="translate(${width * 0.66 - 300 * (height / 1000)}, ${height * 0.16}) scale(${height / 1000})">
    <rect x="80" y="240" width="150" height="440" rx="26" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <rect x="125" y="190" width="60" height="54" rx="8" fill="${p.cap}"/>
    <rect x="370" y="360" width="200" height="320" rx="34" fill="${p.body}" stroke="${p.accent}" stroke-opacity=".3"/>
    <rect x="380" y="310" width="180" height="56" rx="12" fill="${p.cap}"/>
    <rect x="235" y="160" width="130" height="520" rx="22" fill="${p.accent}" fill-opacity=".85"/>
    <text x="300" y="440" text-anchor="middle" font-family="Georgia, serif" font-size="20" letter-spacing="6" fill="${p.body}">QIREVANE</text>
  </g>
  ${title ? `<text x="${width * 0.06}" y="${height * 0.12}" font-family="Georgia, serif" font-size="${height * 0.04}" fill="${p.ink}" fill-opacity=".0">${esc(title)}</text>` : ''}
</svg>`;
}
