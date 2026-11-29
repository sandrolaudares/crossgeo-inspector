function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function syntheticFrameSvg(opts: {
  moduleId: string;
  campaign: string;
  seq: number;
  lat: number;
  lng: number;
  when: string;
  variant: number;
}) {
  const sky = opts.variant % 2 === 0 ? "#9eb8c9" : "#c4b48a";
  const ground =
    opts.moduleId === "rural"
      ? opts.variant % 2 === 0
        ? "#6f8f4e"
        : "#8c7a45"
      : opts.moduleId === "infraestrutura"
        ? "#6d7370"
        : opts.variant % 2 === 0
          ? "#8d7760"
          : "#7d8a78";
  const subject = scene(opts.moduleId, opts.seq, opts.variant);
  const coord = `${opts.lat.toFixed(5)}, ${opts.lng.toFixed(5)}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky}"/>
      <stop offset="1" stop-color="#e7e1d4"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#sky)"/>
  <rect y="360" width="1280" height="360" fill="${ground}"/>
  <path d="M0 360 H1280" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
  ${subject}
  <g opacity="0.9">
    <circle cx="640" cy="340" r="46" fill="none" stroke="#ffffff" stroke-width="2"/>
    <path d="M640 286 V318 M640 362 V394 M586 340 H618 M662 340 H694" stroke="#ffffff" stroke-width="2"/>
  </g>
  <g transform="rotate(-18 640 360)" opacity="0.18">
    <text x="180" y="390" fill="#14241c" font-family="sans-serif" font-size="64" font-weight="700">DEMONSTRAÇÃO</text>
  </g>
  <rect x="0" y="0" width="1280" height="64" fill="#0B5D3B"/>
  <text x="28" y="42" fill="#ffffff" font-family="sans-serif" font-size="22" font-weight="700">IMAGEM SINTÉTICA · DEMONSTRAÇÃO</text>
  <text x="1252" y="42" fill="#ffffff" text-anchor="end" font-family="sans-serif" font-size="20">Quadro ${opts.seq}</text>
  <rect x="0" y="640" width="1280" height="80" fill="#14241c"/>
  <text x="28" y="674" fill="#ffffff" font-family="sans-serif" font-size="22">${esc(opts.campaign)}</text>
  <text x="28" y="702" fill="#d5e6dc" font-family="sans-serif" font-size="18">${esc(opts.when)} · ${esc(coord)}</text>
  <text x="1252" y="688" fill="#ffffff" text-anchor="end" font-family="sans-serif" font-size="18">CrossGeo Inspector</text>
</svg>`;
}

function scene(moduleId: string, seq: number, variant: number) {
  if (moduleId === "rural") {
    const rows = Array.from({ length: 7 }, (_, i) => {
      const y = 400 + i * 36;
      return `<path d="M180 ${y} Q640 ${y - 30} 1100 ${y}" fill="none" stroke="#3f5a2c" stroke-width="8" opacity="0.45"/>`;
    }).join("");
    const water = seq % 5 === 0 ? `<path d="M860 430 C980 470 1040 520 980 600" fill="none" stroke="#7eb0c8" stroke-width="18"/>` : "";
    const barn = seq % 4 === 1 ? `<rect x="240" y="430" width="120" height="80" fill="#8c4a32"/><polygon points="230,430 300,380 370,430" fill="#6e3424"/>` : "";
    return `${rows}${water}${barn}<circle cx="${220 + (seq % 6) * 90}" cy="300" r="28" fill="#f4e7b0"/>`;
  }
  if (moduleId === "infraestrutura") {
    const crack = seq % 3 === 0
      ? `<path d="M700 500 l40 30 l-20 40 l50 20" fill="none" stroke="#2b2e2c" stroke-width="6"/>`
      : "";
    const hole = seq % 4 === 2 ? `<ellipse cx="520" cy="540" rx="54" ry="22" fill="#3a3d3b"/>` : "";
    const sign = seq % 5 === 1 ? `<rect x="900" y="250" width="16" height="150" fill="#d9d9d9"/><rect x="860" y="230" width="96" height="64" rx="6" fill="#c2410c"/>` : "";
    return `
      <path d="M160 430 L1120 430 L1240 700 L40 700 Z" fill="${variant % 2 ? "#5c6160" : "#4e5553"}"/>
      <path d="M620 440 L660 690" stroke="#f3f0e4" stroke-width="8" stroke-dasharray="22 18"/>
      ${crack}${hole}${sign}
      <rect x="180" y="250" width="14" height="180" fill="#6b542c"/>
      <circle cx="187" cy="236" r="34" fill="#2f6b3a"/>
    `;
  }
  const structure = variant % 2 === 0
    ? `<rect x="430" y="250" width="420" height="220" fill="none" stroke="#5c4632" stroke-width="10"/>
       <path d="M430 300 H850 M430 360 H850 M500 250 V470 M640 250 V470 M760 250 V470" stroke="#5c4632" stroke-width="6"/>`
    : `<rect x="430" y="280" width="420" height="190" fill="#b7b1a6" stroke="#5c4632" stroke-width="6"/>
       <rect x="470" y="310" width="70" height="90" fill="#8aa0ad"/>
       <rect x="580" y="310" width="70" height="90" fill="#8aa0ad"/>
       <rect x="690" y="310" width="70" height="90" fill="#8aa0ad"/>`;
  const people = seq % 2 === 0
    ? `<circle cx="280" cy="500" r="16" fill="#f2d3b3"/><rect x="268" y="518" width="24" height="46" fill="#1d4e89"/>`
    : `<circle cx="280" cy="500" r="16" fill="#f2d3b3"/><rect x="268" y="518" width="24" height="46" fill="#9b2c2c"/>`;
  return `
    <path d="M200 470 L1080 470 L1200 700 L80 700 Z" fill="#c4b39a" opacity="0.85"/>
    ${structure}
    ${people}
  `;
}
