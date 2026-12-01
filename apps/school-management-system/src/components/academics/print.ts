import { esc } from '../../lib/format';
import { GRADE_SCALE, PASS_MARK } from '../../lib/grading';
import { openPrint } from '../../lib/exporters';

type Ctx = { school: { name: string; address: string; phone: string; logo: string | null }; examLabel: string; className: string; subjects: { id: string; name: string }[] };
type Row = {
  studentId: string; name: string; number: string; total: number; max: number; pct: number; grade: string; position: number; remark: string;
  subjects: Record<string, { obtained: number; max: number; pct: number; grade: string; absent: boolean }>;
};

const header = (c: Ctx, title: string) => `
  <div class="hd">${c.school.logo ? `<img src="${esc(c.school.logo)}" />` : ''}<div><h1>${esc(c.school.name)}</h1><p>${esc(c.school.address)} ${esc(c.school.phone)}</p><h2>${esc(title)}</h2></div></div>`;

const CSS = `.hd{display:flex;gap:14px;align-items:center;border-bottom:3px solid #b20710;padding-bottom:8px;margin-bottom:12px}.hd img{height:64px;width:64px;object-fit:contain}
h1{margin:0;font-size:20px}h2{margin:4px 0 0;font-size:14px;color:#b20710;text-transform:uppercase;letter-spacing:.05em}p{margin:2px 0;font-size:11px;color:#555}
td,th{border:1px solid #ccc;padding:6px;font-size:12px}th{background:#141414;color:#fff}.meta td{border:0;padding:2px 6px}.sum{margin-top:10px}
.sig{display:flex;justify-content:space-between;margin-top:48px;font-size:12px}.sig div{border-top:1px solid #333;width:30%;text-align:center;padding-top:4px}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:10px}.card{border:2px dashed #b20710;border-radius:8px;padding:10px;page-break-inside:avoid}.card h3{margin:0 0 4px;font-size:14px}`;

export function printMarkSheets(c: Ctx, data: { subjectIds: string[]; rows: Row[]; classSize: number }) {
  const name = (id: string) => c.subjects.find(s => s.id === id)?.name ?? '';
  const pages = data.rows.map(r => `
    <div class="page">${header(c, `Mark sheet — ${c.examLabel}`)}
      <table class="meta"><tr><td><b>Student:</b> ${esc(r.name)}</td><td><b>ID:</b> ${esc(r.number)}</td><td><b>Class:</b> ${esc(c.className)}</td></tr></table>
      <table style="margin-top:8px"><tr><th>Subject</th><th>Marks</th><th>Max</th><th>%</th><th>Grade</th><th>Result</th></tr>
      ${data.subjectIds.map(s => { const m = r.subjects[s]; return m ? `<tr><td>${esc(name(s))}</td><td>${m.absent ? 'ABS' : m.obtained}</td><td>${m.max}</td><td>${m.pct}</td><td>${m.grade}</td><td>${m.pct >= PASS_MARK ? 'Pass' : 'Fail'}</td></tr>` : ''; }).join('')}
      <tr><th>Total</th><th>${r.total}</th><th>${r.max}</th><th>${r.pct}</th><th>${r.grade}</th><th>${r.pct >= PASS_MARK ? 'PASS' : 'FAIL'}</th></tr></table>
      <table class="sum meta"><tr><td><b>Position:</b> ${r.position || '—'} of ${data.classSize}</td><td><b>Teacher remark:</b> ${esc(r.remark || '—')}</td></tr></table>
      <p style="margin-top:10px">Grading: ${GRADE_SCALE.map(g => `${g.grade} ≥ ${g.min}%`).join(' · ')}</p>
      <div class="sig"><div>Class teacher</div><div>Director</div><div>Parent / guardian</div></div>
    </div>`).join('');
  openPrint(`Mark sheets ${c.className}`, pages, CSS);
}

export function printAdmitCards(c: Ctx, rows: Row[]) {
  const cards = rows.map(r => `<div class="card">${c.school.logo ? `<img src="${esc(c.school.logo)}" style="height:32px;float:right"/>` : ''}<h3>${esc(c.school.name)}</h3>
    <p style="color:#b20710;font-weight:700">ADMIT CARD · ${esc(c.examLabel)}</p><p><b>Name:</b> ${esc(r.name)}</p><p><b>ID:</b> ${esc(r.number)} &nbsp; <b>Class:</b> ${esc(c.className)}</p>
    <p style="margin-top:18px;text-align:right">_____________ Exam controller</p></div>`).join('');
  openPrint(`Admit cards ${c.className}`, `${header(c, `Admit cards — ${c.examLabel}`)}<div class="cards">${cards}</div>`, CSS);
}
