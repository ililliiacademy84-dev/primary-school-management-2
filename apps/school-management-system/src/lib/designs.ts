// Hand-crafted certificate and ID card designs (print HTML, A4 / CR80).
const e = (s: string | null | undefined) => (s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const DESIGN_FONTS = `<link href="https://fonts.googleapis.com/css2?family=Anton&family=Cinzel:wght@600;800&family=Great+Vibes&family=Dancing+Script:wght@600&family=Lora:ital,wght@0,400;0,600;1,400&family=Montserrat:wght@500;700;900&family=Oswald:wght@500;700&family=Playfair+Display:wght@700;900&family=UnifrakturMaguntia&family=Poppins:wght@400;600;700;800&display=swap" rel="stylesheet">`;

export type CertStyle = 'crimson' | 'emerald' | 'azure' | 'royal' | 'gilded' | 'festival';
export const CERT_STYLES: { id: CertStyle; name: string; swatch: string[] }[] = [
  { id: 'crimson', name: 'Crimson Gothic — Appreciation', swatch: ['#9b1530', '#1b1d22', '#f4f4f4'] },
  { id: 'emerald', name: 'Emerald Frame — Participation', swatch: ['#0f6b3a', '#151515', '#f3eee2'] },
  { id: 'azure', name: 'Azure Ribbon — Appreciation', swatch: ['#0c2d5a', '#1aa3d9', '#ffffff'] },
  { id: 'royal', name: 'Royal Navy & Gold — Award', swatch: ['#0b2545', '#c9a227', '#7a8f1c'] },
  { id: 'gilded', name: 'Gilded Flourish — Participation', swatch: ['#d4a83a', '#2a2a2a', '#ffffff'] },
  { id: 'festival', name: 'Festival Geometry — Participation', swatch: ['#f6df6c', '#1f2d5c', '#9cc43a'] },
];

export type CertData = {
  style: CertStyle; school: string; logo: string | null; seal: string | null; title: string; subtitle: string; presented: string;
  name: string; role: string; headline: string; body: string; footnote: string; date: string; leftSign: string; rightSign: string; award: string; certNo: string;
};

const img = (u: string | null, size: number, cls = '') => (u ? `<img src="${e(u)}" class="${cls}" style="width:${size}mm;height:${size}mm;object-fit:contain;border-radius:50%">` : '');
const sigs = (d: CertData, color: string, font = "'Poppins'") => `
  <div class="sigs" style="font-family:${font};color:${color}">
    <div><div class="sl">${e(d.date)}</div><b>DATE</b></div>
    <div><div class="sl" style="font-family:'Dancing Script';font-size:16pt">${e(d.rightSign)}</div><b>${d.leftSign ? e(d.leftSign) : 'SIGNATURE'}</b></div>
  </div>`;

const BASE = `
.cert{position:relative;width:297mm;height:210mm;overflow:hidden;page-break-after:always;background:#fff}
.cert:last-child{page-break-after:auto}.abs{position:absolute}.c{text-align:center}
.sigs{position:absolute;left:0;right:0;bottom:16mm;display:flex;justify-content:center;gap:40mm;font-size:10pt;letter-spacing:1px}
.sigs>div{text-align:center;min-width:55mm}.sl{border-bottom:1.5px solid currentColor;min-height:9mm;padding-bottom:1mm;margin-bottom:2mm;font-size:11pt}
.no{position:absolute;right:8mm;bottom:5mm;font:8pt 'Poppins';color:#888}
@page{size:A4 landscape;margin:0}`;

function crimson(d: CertData) {
  const [first, ...rest] = (d.title || 'Certificate').split('');
  return `<div class="cert" style="background:repeating-linear-gradient(135deg,#fafafa 0 7px,#f1f1f1 7px 8px)">
  <div class="abs" style="right:-30mm;top:-40mm;width:120mm;height:110mm;background:#9b1530;border-radius:22mm;transform:rotate(45deg)"></div>
  <div class="abs" style="right:-55mm;top:35mm;width:90mm;height:80mm;background:#1b1d22;border-radius:20mm;transform:rotate(45deg)"></div>
  <div class="abs" style="left:-45mm;bottom:-50mm;width:120mm;height:110mm;background:#9b1530;border-radius:22mm;transform:rotate(45deg)"></div>
  <div class="abs" style="left:-60mm;bottom:20mm;width:90mm;height:90mm;background:#1b1d22;border-radius:20mm;transform:rotate(45deg)"></div>
  <div class="abs" style="left:0;right:0;top:100mm;height:110mm;background:rgba(0,0,0,.035)"></div>
  <div class="abs" style="left:14mm;top:10mm">${img(d.logo, 30)}</div>
  <div class="abs c" style="left:0;right:0;top:12mm">
    <div style="font-family:'UnifrakturMaguntia';font-size:62pt;line-height:1"><span style="background:#c8202f;color:#fff;padding:0 3mm">${e(first)}</span>${e(rest.join(''))}</div>
    <div style="display:inline-block;margin-top:3mm;position:relative;border:3px solid #1b1d22;padding:1.5mm 10mm;background:#fff;font:700 20pt 'Poppins';color:#9b1530;letter-spacing:1px">${e(d.subtitle.toUpperCase())}</div>
    <div style="margin-top:8mm;font:500 17pt 'Poppins';letter-spacing:1px;color:#222">${e(d.presented.toUpperCase())}</div>
    <div style="font-family:'Great Vibes';font-size:58pt;color:#c8202f;line-height:1.15;margin-top:2mm">${e(d.name)}</div>
    <div style="width:200mm;margin:0 auto;border-top:2px solid #1b1d22"></div>
    ${d.headline ? `<div style="font:600 15pt 'Poppins';margin-top:2mm">${e(d.headline)}</div>` : ''}
    <div style="width:195mm;margin:1mm auto 0;font:13pt/1.35 'Lora';text-align:justify;color:#111">${e(d.body)}</div>
    ${d.footnote ? `<div style="font:12pt 'Anton';margin-top:2mm;letter-spacing:.3px">${e(d.footnote)}</div>` : ''}
  </div>
  ${d.award ? `<div class="abs c" style="right:30mm;bottom:28mm;width:30mm;height:30mm;border-radius:50%;background:#1b1d22;border:3px double #fff;outline:2px solid #1b1d22;color:#fff;font:600 10pt 'Poppins';display:flex;align-items:center;justify-content:center;flex-direction:column">${e(d.award)}<span style="font-size:7pt">★ ★ ★</span></div>` : ''}
  ${sigs(d, '#1b1d22')}<div class="no">${e(d.certNo)}</div></div>`;
}

const key = (pos: string) => `<svg class="abs" style="${pos}" width="26mm" height="26mm" viewBox="0 0 40 40" fill="none" stroke="#151515" stroke-width="3.2">
  <path d="M2 38V2h36v8H10v20h20V18H18v4"/><path d="M38 18v20H18"/></svg>`;
function emerald(d: CertData) {
  return `<div class="cert" style="background:#f3eee2 repeating-linear-gradient(60deg,transparent 0 14px,rgba(0,0,0,.03) 14px 15px),#f3eee2">
  <svg class="abs" style="left:0;top:0" width="297mm" height="210mm" viewBox="0 0 297 210" preserveAspectRatio="none">
    <path d="M0 0H120C70 10 25 45 0 110Z" fill="#151515"/><path d="M0 0H90C50 15 18 50 0 95Z" fill="#0f6b3a"/>
    <path d="M297 210H170C230 200 275 160 297 95Z" fill="#151515"/><path d="M297 210H200C245 195 282 160 297 120Z" fill="#0f6b3a"/>
  </svg>
  <div class="abs" style="left:18mm;right:18mm;top:12mm;bottom:12mm;border:2.5px solid #151515"></div>
  ${key('left:14mm;bottom:10mm;transform:rotate(-90deg)')}${key('right:14mm;top:10mm;transform:rotate(90deg)')}
  <div class="abs" style="left:34mm;top:20mm">${img(d.seal, 34)}</div>
  <div class="abs c" style="right:30mm;top:20mm;width:44mm">${img(d.logo, 30)}<div style="font:700 7.5pt 'Montserrat'">${e(d.school.toUpperCase())}</div></div>
  <div class="abs c" style="left:0;right:0;top:24mm">
    <div style="font:900 60pt/1 'Montserrat';color:#4a4a4a;letter-spacing:2px">${e(d.title.toUpperCase())}</div>
    <div style="font:700 30pt 'Montserrat';color:#4a4a4a;letter-spacing:4px">${e(d.subtitle.toUpperCase())}</div>
    <div style="font:900 15pt 'Montserrat';color:#3b3b3b;margin-top:5mm;width:150mm;margin-left:auto;margin-right:auto">${e(d.presented.toUpperCase())}</div>
    <div style="font-family:'Great Vibes';font-size:40pt;color:#0f6b3a;min-height:16mm;margin-top:2mm">${e(d.name)}</div>
    <div style="width:155mm;margin:0 auto;border-top:1.5px solid #151515"></div>
    <div style="width:225mm;margin:3mm auto 0;font:italic 14pt/1.45 'Lora';text-align:left;color:#222">${e(d.body)}</div>
  </div>
  <div class="abs" style="left:40mm;bottom:22mm;width:80mm;text-align:center;font:italic 12pt 'Lora';border-top:1.5px solid #151515;padding-top:2mm">${e(d.leftSign)}</div>
  <div class="abs" style="right:45mm;bottom:22mm;width:50mm;text-align:center;font:italic 12pt 'Lora'"><div style="font:600 16pt 'Dancing Script';border-bottom:1.5px solid #151515">${e(d.date)}</div>Date</div>
  <div class="no">${e(d.certNo)}</div></div>`;
}

const stripes = (side: 'left' | 'right') => `<svg class="abs" style="${side}:0;top:0" width="34mm" height="210mm" viewBox="0 0 34 210" preserveAspectRatio="none">
  <rect width="34" height="210" fill="#0a2240"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${side === 'left' ? '0' : '34'} ${i * 32 - 10}l${side === 'left' ? '34' : '-34'} 22v14l${side === 'left' ? '-34' : '34'} -22z" fill="url(#g${side})"/>`).join('')}
  <defs><linearGradient id="g${side}" x1="0" x2="1"><stop offset="0" stop-color="#5d8fd8"/><stop offset="1" stop-color="#cfe0f7"/></linearGradient></defs></svg>`;
function azure(d: CertData) {
  return `<div class="cert" style="background:radial-gradient(circle at 70% 60%,#fff 0,#f4f6f9 70%)">
  ${stripes('left')}${stripes('right')}
  <div class="abs" style="left:20mm;top:8mm">${img(d.logo, 34)}</div>
  <div class="abs" style="right:34mm;top:14mm;background:linear-gradient(90deg,#0c2d5a,#123d78);padding:3mm 10mm 3mm 22mm;clip-path:polygon(12% 0,100% 0,100% 100%,0 100%);text-align:right">
    <div style="font:800 34pt/1 'Poppins';color:#fff;letter-spacing:1px">${e(d.title.toUpperCase())}</div>
    <div style="font:500 17pt 'Poppins';color:#5fd0f5;letter-spacing:1px">${e(d.subtitle.toUpperCase())}</div></div>
  <div class="abs c" style="left:34mm;right:34mm;top:62mm">
    <div style="font:500 17pt 'Oswald';letter-spacing:1px">${e(d.presented.toUpperCase())}</div>
    <div style="font:700 44pt/1.1 'Oswald';color:#0c2d5a">${e(d.name.toUpperCase())}</div>
    ${d.role ? `<div style="font:600 22pt 'Oswald';color:#1aa3d9">${e(d.role.toUpperCase())}</div>` : ''}
    <div style="width:140mm;margin:3mm auto;height:2px;background:#0c2d5a;position:relative">${[0, 50, 100].map(p => `<span style="position:absolute;left:${p}%;top:-5px;width:12px;height:12px;border-radius:50%;background:#1aa3d9;transform:translateX(-50%)"></span>`).join('')}</div>
    ${d.headline ? `<div style="font:600 14pt 'Poppins'">${e(d.headline)}</div>` : ''}
    <div style="width:185mm;margin:1mm auto 0;font:12.5pt/1.35 'Lora';text-align:justify">${e(d.body)}</div>
    ${d.footnote ? `<div style="font:11.5pt 'Anton';margin-top:2mm">${e(d.footnote)}</div>` : ''}
  </div>
  <div class="abs c" style="left:40mm;bottom:12mm;width:34mm">${img(d.seal || d.logo, 30)}<svg width="22mm" height="16mm" viewBox="0 0 30 20"><path d="M4 0h9l-4 20-3-4-5 2zM17 0h9l2 18-5-2-3 4z" fill="#1d3f9a"/></svg></div>
  ${sigs(d, '#0c2d5a', "'Oswald'")}<div class="no">${e(d.certNo)}</div></div>`;
}

const medal = (color: string, text: string, pos: string) => `<div class="abs c" style="${pos};width:32mm">
  <div style="width:30mm;height:30mm;border-radius:50%;background:radial-gradient(#f7d774,#c9a227 60%,#8c6d12);display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2mm #e6c45a inset">
  <div style="width:21mm;height:21mm;border-radius:50%;background:${color};color:#ffd76a;font:800 9pt/1.1 'Poppins';display:flex;align-items:center;justify-content:center;white-space:pre-line">${e(text)}</div></div>
  <svg width="24mm" height="14mm" viewBox="0 0 30 18"><path d="M5 0h8l-3 18-3-4-5 2zM17 0h8l3 16-5-2-3 4z" fill="${color}"/></svg></div>`;
function royal(d: CertData) {
  return `<div class="cert" style="background:#fbfbf8 repeating-linear-gradient(45deg,transparent 0 9px,rgba(11,37,69,.03) 9px 10px)">
  <svg class="abs" style="left:0;top:0" width="297mm" height="210mm" viewBox="0 0 297 210" preserveAspectRatio="none">
    <path d="M180 0H297V120C270 60 230 20 180 0Z" fill="#0b2545"/><path d="M160 0H190C235 15 275 55 297 115V130C270 65 220 20 160 0Z" fill="#c9a227"/>
    <path d="M0 120V210H120C70 195 25 165 0 120Z" fill="#0b2545"/><path d="M0 90C20 150 70 195 140 210H118C60 195 18 160 0 110Z" fill="#c9a227"/>
  </svg>
  <div class="abs" style="left:14mm;top:12mm;width:4mm;height:40mm;background:#0b2545"></div><div class="abs" style="left:14mm;top:12mm;width:100mm;height:3mm;background:#0b2545"></div>
  <div class="abs c" style="left:20mm;top:16mm;width:42mm">${img(d.logo, 30)}<div style="font:600 7pt 'Poppins'">${e(d.school.toUpperCase())}</div></div>
  <div class="abs" style="right:22mm;top:14mm">${img(d.seal, 34)}</div>
  <div class="abs c" style="left:0;right:0;top:16mm">
    <div style="font:24pt 'Anton';color:#7a8f1c;letter-spacing:1px">${e(d.school.toUpperCase())}</div>
    <div style="font:900 52pt/1 'Montserrat';color:#0b2545;text-shadow:2px 2px 0 #c9a227">${e(d.title.toUpperCase())}</div>
    <div style="font:700 19pt 'Montserrat';color:#a8861c;letter-spacing:7px">${e(d.subtitle.toUpperCase())}</div>
    <div style="width:120mm;margin:3mm auto;height:3px;background:linear-gradient(90deg,#0b2545 33%,#e7d595 33% 66%,#0b2545 66%)"></div>
    <div style="font:500 17pt 'Oswald';color:#0b2545;letter-spacing:1px">${e(d.presented.toUpperCase())}</div>
    <div style="font-family:'Great Vibes';font-size:40pt;color:#0b2545;min-height:15mm">${e(d.name)}</div>
    <div style="width:240mm;margin:0 auto;font:13.5pt/1.4 'Lora';text-align:center;color:#1a1a1a">${e(d.body)}</div>
    ${d.footnote ? `<div style="font:12pt 'Anton';margin-top:2mm">${e(d.footnote)}</div>` : ''}
  </div>
  ${medal('#b3121e', d.award || 'AWARD', 'left:8mm;bottom:14mm')}
  <div class="abs c" style="left:105mm;bottom:16mm;width:78mm;border-top:2px solid #0b2545;padding-top:1.5mm;font:600 11pt 'Lora'">${e(d.leftSign)}</div>
  <div class="abs c" style="right:30mm;bottom:16mm;width:55mm;font:22pt 'Great Vibes';color:#0b2545"><div style="border-top:2px solid #0b2545;font:600 12pt 'Lora'">${e(d.date)}</div>Date</div>
  <div class="no">${e(d.certNo)}</div></div>`;
}

const curl = (t: string) => `<svg class="abs" style="${t}" width="62mm" height="62mm" viewBox="0 0 100 100" fill="none" stroke="#d4a83a" stroke-width="2.2" stroke-linecap="round">
  <path d="M5 95C5 50 25 20 60 8"/><path d="M60 8c12-4 22 4 18 14-3 8-14 8-15 0-1-6 6-8 9-4"/><path d="M5 60c10-8 25-6 28 6 2 9-8 14-13 8-4-5 1-10 5-7"/>
  <path d="M25 40c-10-6-8-20 4-21 9 0 11 10 4 13"/><path d="M40 22c6 10 20 12 26 4"/><path d="M14 80c8 2 14-4 12-10"/><circle cx="80" cy="8" r="2.5" fill="#d4a83a"/></svg>`;
function gilded(d: CertData) {
  return `<div class="cert">
  <div class="abs" style="inset:9mm;border:1.6px solid #d4a83a"></div><div class="abs" style="inset:12mm;border:.6px solid #e9cf8a"></div>
  ${curl('left:3mm;top:3mm')}${curl('right:3mm;top:3mm;transform:scaleX(-1)')}${curl('left:3mm;bottom:3mm;transform:scaleY(-1)')}${curl('right:3mm;bottom:3mm;transform:scale(-1,-1)')}
  ${['left:50%;top:6mm', 'left:50%;bottom:6mm', 'left:6mm;top:50%', 'right:6mm;top:50%'].map(p => `<div class="abs" style="${p};width:6mm;height:6mm;background:#d4a83a;transform:translate(${p.includes('left:50%') ? '-50%' : '0'},${p.includes('top:50%') ? '-50%' : '0'}) rotate(45deg)"></div>`).join('')}
  <div class="abs c" style="left:42mm;top:22mm;width:44mm">${img(d.logo, 30)}<div style="font:700 7pt 'Poppins'">${e(d.school.toUpperCase())}</div></div>
  <div class="abs" style="right:44mm;top:20mm;padding:2mm;border-radius:50%;background:radial-gradient(#f7d774,#c9a227)">${img(d.seal, 32)}</div>
  <div class="abs c" style="left:0;right:0;top:20mm">
    <div style="font:900 56pt/1 'Playfair Display';color:#2a2a2a;letter-spacing:2px">${e(d.title.toUpperCase())}</div>
    <div style="font:900 26pt 'Playfair Display';color:#3b2a1a;margin-top:2mm">${e(d.subtitle.toUpperCase())}</div>
    <div style="font:600 18pt 'Poppins';color:#333;margin-top:8mm">${e(d.presented.toUpperCase())}</div>
    <div style="font-family:'Great Vibes';font-size:44pt;color:#9a7417;min-height:20mm;margin-top:3mm">${e(d.name)}</div>
    <div style="width:170mm;margin:0 auto;height:2px;background:#2a2a2a;position:relative"><span style="position:absolute;left:-2mm;top:-1.5mm;width:4mm;height:4mm;border-radius:50%;background:#2a2a2a"></span><span style="position:absolute;right:-2mm;top:-1.5mm;width:4mm;height:4mm;border-radius:50%;background:#2a2a2a"></span></div>
    ${d.headline ? `<div style="font:700 13pt 'Poppins';margin-top:4mm">${e(d.headline)}</div>` : ''}
    <div style="width:195mm;margin:2mm auto 0;font:12.5pt/1.35 'Lora';text-align:justify">${e(d.body)}</div>
  </div>
  <div class="abs c" style="left:60mm;bottom:24mm;width:75mm;border-top:2px solid #2a2a2a;padding-top:1.5mm;font:700 10.5pt 'Poppins'">${e(d.leftSign)}</div>
  <div class="abs c" style="right:62mm;bottom:24mm;width:55mm;font:700 10.5pt 'Poppins'"><div style="font:italic 17pt 'Lora';border-bottom:2px solid #2a2a2a">${e(d.date)}</div>Date</div>
  <div class="no">${e(d.certNo)}</div></div>`;
}

function festival(d: CertData) {
  return `<div class="cert" style="background:#f6df6c">
  <svg class="abs" style="left:0;top:0" width="297mm" height="210mm" viewBox="0 0 297 210" preserveAspectRatio="none">
    <path d="M0 0H45L0 40Z" fill="#9cc43a"/><path d="M297 210H240L297 160Z" fill="#9cc43a"/><path d="M0 210V150L60 210Z" fill="#1f2d5c"/><path d="M297 0V55L245 0Z" fill="#1f2d5c"/>
    ${[150, 160, 170].map((x, i) => `<rect x="${x}" y="0" width="4" height="8" fill="${['#1f2d5c', '#e8279b', '#1f2d5c'][i]}"/><rect x="${x + 60}" y="202" width="4" height="8" fill="${['#e8279b', '#1f2d5c', '#e8279b'][i]}"/>`).join('')}
  </svg>
  <div class="abs" style="left:10mm;right:10mm;top:9mm;bottom:9mm;background:#e9e9ea;box-shadow:0 2mm 4mm rgba(0,0,0,.12)"></div>
  <svg class="abs" style="left:10mm;top:9mm" width="277mm" height="192mm" viewBox="0 0 277 192" preserveAspectRatio="none"><path d="M0 60L70 0" stroke="#1f2d5c" stroke-width=".6"/><path d="M277 140L200 192" stroke="#1f2d5c" stroke-width=".6"/><path d="M262 6l10 0 0 10z" fill="#1f2d5c"/><path d="M40 170l14 14H40z" fill="#1f2d5c"/></svg>
  <div class="abs c" style="left:22mm;top:30mm;width:40mm">${img(d.seal, 32)}<svg width="22mm" height="14mm" viewBox="0 0 30 18"><path d="M5 0h8l-3 18-3-4-5 2zM17 0h8l3 16-5-2-3 4z" fill="#2349a8"/></svg></div>
  <div class="abs c" style="right:20mm;top:30mm;width:46mm">${img(d.logo, 30)}<div style="font:600 8pt 'Lora'">${e(d.school.toUpperCase())}</div></div>
  <div class="abs c" style="left:0;right:0;top:13mm">
    <div style="font:26pt 'Anton';color:#7a9a1e;letter-spacing:1px">${e(d.school.toUpperCase())}</div>
    <div style="font:900 50pt/1 'Montserrat';color:#1b1440">${e(d.title.toUpperCase())}</div>
    <div style="display:inline-block;margin-top:2mm;background:#9cc43a;color:#fff;font:600 19pt 'Poppins';letter-spacing:7px;padding:1mm 8mm">${e(d.subtitle.toUpperCase())}</div>
    <div style="width:130mm;margin:3mm auto;height:3px;background:repeating-linear-gradient(90deg,#1f2d5c 0 30px,#9cc43a 30px 60px)"></div>
    <div style="font:700 21pt 'Oswald';color:#1f2d5c;letter-spacing:1px">${e(d.presented.toUpperCase())}</div>
    <div style="font-family:'Great Vibes';font-size:38pt;color:#1f2d5c;min-height:14mm">${e(d.name)}</div>
    <div style="width:200mm;margin:0 auto;border-top:2px solid #1f2d5c"></div>
    <div style="width:250mm;margin:1mm auto 0;font:13pt/1.35 'Lora';color:#111">${e(d.body)}</div>
    ${d.footnote ? `<div style="font:12pt 'Anton';margin-top:2mm">${e(d.footnote)}</div>` : ''}
  </div>
  <div class="abs c" style="left:30mm;bottom:18mm;width:72mm;border-top:2px solid #1b1440;padding-top:1mm;font:600 10pt 'Lora'">${e(d.leftSign)}</div>
  <div class="abs c" style="left:118mm;bottom:18mm;width:50mm;font:20pt 'Great Vibes'"><div style="border-top:2px dashed #1b1440;font:600 11pt 'Lora'">${e(d.date)}</div>Date</div>
  <div class="abs c" style="right:28mm;bottom:18mm;width:62mm;font:600 10pt 'Lora'"><div style="font:600 18pt 'Dancing Script';border-bottom:2px solid #1b1440">${e(d.rightSign)}</div>${e(d.role)}</div>
  <div class="no">${e(d.certNo)}</div></div>`;
}

const RENDER: Record<CertStyle, (d: CertData) => string> = { crimson, emerald, azure, royal, gilded, festival };
export const certificatePagesHtml = (list: CertData[]) => `${DESIGN_FONTS}<style>${BASE}</style>${list.map(d => RENDER[d.style](d)).join('')}`;

// ---------------- ID cards ----------------
export type IdStyle = 'navy' | 'crimson' | 'emerald';
export const ID_STYLES: { id: IdStyle; name: string; dark: string; accent: string }[] = [
  { id: 'navy', name: 'Midnight Circuit', dark: '#0d2350', accent: '#d42a2a' },
  { id: 'crimson', name: 'Crimson Wave', dark: '#5c0f1f', accent: '#e0a92c' },
  { id: 'emerald', name: 'Emerald Leaf', dark: '#0d4a33', accent: '#f0b429' },
];
export type IdPerson = { name: string; title: string; badge: string; number: string; line1Label: string; line1: string; line2Label: string; line2: string; photo: string | null; qr: string; phone: string; blood?: string };
export type IdSchool = { name: string; address: string; phone: string; logo: string | null; tagline: string; validTill: string };

const circuit = (c: string) => `<svg class="abs" style="left:0;top:0;opacity:.35" width="54mm" height="40mm" viewBox="0 0 54 40" fill="none" stroke="${c}" stroke-width=".35">
  <path d="M30 0v8h8v6h10M42 0v5h12M20 4h6v10h8M50 14v10h4M36 20h8v6h10"/>${[[38, 14], [26, 4], [34, 14], [44, 20], [54, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="${c}"/>`).join('')}</svg>`;

function idFront(s: IdSchool, p: IdPerson, st: (typeof ID_STYLES)[number]) {
  return `<div class="id">
  <div class="abs" style="left:0;right:0;top:0;height:46mm;background:linear-gradient(160deg,${st.dark},${st.dark}dd)"></div>${circuit('#6ea8ff')}
  <svg class="abs" style="left:0;top:34mm" width="54mm" height="18mm" viewBox="0 0 54 18" preserveAspectRatio="none"><path d="M0 8C18 0 36 0 54 8V18H0Z" fill="${st.accent}"/><path d="M0 10C18 3 36 3 54 10V18H0Z" fill="#fff"/></svg>
  <div class="abs" style="left:3mm;right:3mm;top:3.5mm;display:flex;gap:1.6mm;align-items:center;color:#fff">
    ${s.logo ? `<img src="${e(s.logo)}" style="width:8mm;height:8mm;border-radius:50%;background:#fff;object-fit:contain">` : ''}
    <div style="font:700 6.2pt/1.15 'Poppins';border-bottom:.4px solid #fff;padding-bottom:.6mm">${e(s.name)}<div style="font:400 4.6pt 'Poppins';opacity:.85">${e(s.tagline)}</div></div></div>
  <div class="abs" style="left:3mm;top:15mm;width:5mm;height:5mm;background:#f4c430;transform:rotate(45deg)"></div><div class="abs" style="left:4.5mm;top:18mm;width:4mm;height:4mm;background:${st.accent};transform:rotate(45deg)"></div>
  <div class="abs" style="left:50%;top:14mm;transform:translateX(-50%);width:27mm;height:27mm;border-radius:50%;background:#fff;padding:1mm;box-shadow:0 0 0 .7mm ${st.dark}">
    ${p.photo ? `<img src="${e(p.photo)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover">` : `<div style="width:100%;height:100%;border-radius:50%;background:#e8ecf3;display:flex;align-items:center;justify-content:center;font:700 14pt 'Poppins';color:${st.dark}">${e(p.name.split(' ').map(w => w[0]).slice(0, 2).join(''))}</div>`}</div>
  <div class="abs c" style="left:2mm;right:2mm;top:43mm">
    <div style="font:800 10pt/1.1 'Poppins';color:${st.dark};text-transform:uppercase">${e(p.name)}</div>
    <div style="font:600 6.5pt 'Poppins';color:${st.accent}">(${e(p.title)})</div>
    <div style="height:.4mm;background:${st.dark};margin:1.6mm 4mm"></div>
    <div style="display:inline-block;background:${st.dark};color:#fff;font:700 7pt 'Poppins';padding:.6mm 5mm;border-radius:1mm;letter-spacing:.5px">${e(p.badge)}</div>
    <div style="font:700 6.4pt 'Poppins';color:${st.dark};margin-top:1mm">ID: <span style="color:${st.accent}">${e(p.number)}</span></div>
  </div>
  <div class="abs" style="left:3mm;right:3mm;bottom:9mm;display:flex;align-items:center;gap:1.5mm;font:5pt/1.2 'Poppins';color:${st.dark}">
    <div style="flex:1"><b style="display:block;font-size:4.4pt;opacity:.7">${e(p.line1Label)}</b><b>${e(p.line1)}</b></div><div style="width:.3mm;height:5mm;background:${st.dark}"></div>
    <div style="flex:1"><b style="display:block;font-size:4.4pt;opacity:.7">${e(p.line2Label)}</b><b>${e(p.line2)}</b></div></div>
  <svg class="abs" style="left:0;bottom:0" width="54mm" height="8mm" viewBox="0 0 54 8" preserveAspectRatio="none"><path d="M0 3C18 7 36 7 54 1V8H0Z" fill="${st.accent}"/><path d="M0 4.5C18 8 36 8 54 3V8H0Z" fill="${st.dark}"/></svg>
  </div>`;
}

function idBack(s: IdSchool, p: IdPerson, st: (typeof ID_STYLES)[number]) {
  return `<div class="id" style="background:linear-gradient(160deg,#fff,#eef1f6)">
  <div class="abs c" style="left:5mm;right:5mm;top:3mm;background:${st.dark};color:#fff;border-radius:0 0 3mm 3mm;padding:2mm 1mm">
    <div style="font:800 7pt 'Poppins'">${e(s.name.toUpperCase())}</div><div style="font:500 5pt 'Poppins';opacity:.85">${e(p.badge)} IDENTITY CARD</div></div>
  <div class="abs" style="left:50%;top:17mm;transform:translateX(-50%);padding:1.6mm;border:.4mm solid ${st.dark};border-radius:2mm;background:#fff"><img src="${p.qr}" style="width:24mm;height:24mm;display:block"></div>
  <div class="abs c" style="left:5mm;right:5mm;top:47mm;font:5.4pt/1.35 'Poppins';color:#222">This card identifies the holder as an official ${e(p.badge.toLowerCase())} of ${e(s.name)}. If found, please return to the school office.</div>
  <div class="abs" style="left:5mm;right:5mm;top:58mm;font:5pt/1.6 'Poppins';color:${st.dark}">
    <div><b>Valid till:</b> ${e(s.validTill)}</div>${p.blood ? `<div><b>Blood group:</b> ${e(p.blood)}</div>` : ''}<div><b>Emergency:</b> ${e(p.phone || s.phone)}</div></div>
  <div class="abs c" style="left:0;right:0;bottom:11mm"><div style="font:16pt 'Great Vibes';color:${st.dark};line-height:.8">Principal</div>
    <div style="width:28mm;margin:0 auto;border-top:.3mm solid #333;font:4.8pt 'Poppins';padding-top:.5mm">Authorized Signature</div></div>
  <div class="abs c" style="left:0;right:0;bottom:0;height:8mm;background:${st.dark};color:#fff;font:4.6pt/1.3 'Poppins';padding-top:1.4mm;border-radius:3mm 3mm 0 0">${e(s.address)}<br>${e(s.phone)}</div>
  </div>`;
}

export function idCardsHtml(style: IdStyle, s: IdSchool, people: IdPerson[]) {
  const st = ID_STYLES.find(x => x.id === style)!;
  return `${DESIGN_FONTS}<style>
  .sheet{display:flex;flex-wrap:wrap;gap:5mm;padding:4mm}.pair{display:flex;gap:2mm;break-inside:avoid;page-break-inside:avoid}
  .id{position:relative;width:54mm;height:86mm;border-radius:3mm;overflow:hidden;background:#fff;box-shadow:0 0 0 .2mm #c9ced8;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .abs{position:absolute}.c{text-align:center}@page{size:A4;margin:8mm}</style>
  <div class="sheet">${people.map(p => `<div class="pair">${idFront(s, p, st)}${idBack(s, p, st)}</div>`).join('')}</div>`;
}
