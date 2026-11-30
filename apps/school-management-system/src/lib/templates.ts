import { esc, fmtDate, money } from './format';

export type School = { name: string; address: string; phone: string; logo: string | null; currency: string };

const RED = '#B20710';
const DARK = '#1c1c1c';

/** Decorative barcode stripes derived from a code. */
export function barcode(code: string, h = 34) {
  let bars = '';
  for (const ch of `*${code}*`) {
    const c = ch.charCodeAt(0);
    for (let i = 0; i < 5; i++) {
      const w = ((c >> i) & 1) + 1;
      bars += `<span style="display:inline-block;width:${w}px;height:${h}px;background:${i % 2 ? 'transparent' : '#111'};margin-right:1px"></span>`;
    }
  }
  return `<div style="line-height:0;white-space:nowrap">${bars}</div>`;
}

const logo = (s: School, size = 44) =>
  s.logo
    ? `<img src="${esc(s.logo)}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;background:#fff">`
    : `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${RED};color:#fff;display:grid;place-items:center;font-weight:800;font-size:${size / 2.6}px">${esc(s.name.slice(0, 1))}</div>`;

const avatar = (url: string | null, size: number, round = true) =>
  url
    ? `<img src="${esc(url)}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:${round ? '50%' : '10px'};border:3px solid #fff;box-shadow:0 0 0 2px ${RED}">`
    : `<div style="width:${size}px;height:${size}px;border-radius:${round ? '50%' : '10px'};background:#e5e5e5;display:grid;place-items:center;border:3px solid #fff;box-shadow:0 0 0 2px ${RED};font-size:${size / 2.5}px">👤</div>`;

// ---------------- Fee voucher (bank / school / parent copies) ----------------
export type VoucherData = {
  student: { name: string; number: string; className: string; guardian: string };
  invoices: { number: string; period: string; fee: string; total: number; paid: number; status: string; dueDate: string }[];
};

export function feeVoucherHtml(s: School, d: VoucherData, lateFee = 0) {
  const open = d.invoices.filter(i => i.status === 'Unpaid' || i.status === 'Partial');
  const total = open.reduce((x, i) => x + i.total - i.paid, 0);
  const due = open.map(i => i.dueDate).filter(Boolean).sort()[0] ?? '';
  const no = `V-${d.student.number}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const copy = (label: string, color: string) => `
    <div style="flex:1;border:1px solid #ddd;border-radius:12px;padding:14px;font-size:11px">
      <span style="background:${color};color:#fff;border-radius:999px;padding:2px 10px;font-size:9px;font-weight:700;letter-spacing:.08em">${label}</span>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px">${logo(s, 30)}<div><div style="font-weight:800;font-size:13px">${esc(s.name)}</div><div style="color:#666;font-size:9px">${esc(s.address)} · ${esc(s.phone)}</div></div></div>
      <div style="display:flex;justify-content:space-between;margin-top:10px;border-top:1px solid #eee;padding-top:8px"><b style="color:${color}">FEE VOUCHER</b><span style="color:#666">No. ${esc(no)}</span></div>
      <div style="background:#f7f7f7;border-radius:10px;padding:10px;margin-top:8px;display:flex;justify-content:space-between;align-items:end">
        <div><div style="font-size:8px;color:#666;font-weight:700">PAYABLE BY ${esc(fmtDate(due))}</div><div style="font-size:20px;font-weight:800">${esc(money(total, s.currency))}</div></div>
        ${lateFee ? `<div style="text-align:right;font-size:9px">After due date<div style="color:${RED};font-weight:800">${esc(money(total + lateFee, s.currency))}</div></div>` : ''}
      </div>
      <table style="margin-top:8px;font-size:10px"><tr><td style="color:#666">Student</td><td><b>${esc(d.student.name)}</b></td><td style="color:#666">Roll no.</td><td><b>${esc(d.student.number)}</b></td></tr>
        <tr><td style="color:#666">Parent</td><td><b>${esc(d.student.guardian)}</b></td><td style="color:#666">Class</td><td><b>${esc(d.student.className)}</b></td></tr></table>
      <table style="margin-top:8px;font-size:10px;border:1px solid #e5e5e5">
        <tr style="background:#f3f3f3"><th style="text-align:left;padding:5px">Fee</th><th style="text-align:right;padding:5px">Amount</th></tr>
        ${open.map(i => `<tr><td style="padding:5px;border-top:1px solid #eee">${esc(i.fee)} (${esc(i.period)})</td><td style="padding:5px;border-top:1px solid #eee;text-align:right">${esc(money(i.total - i.paid, s.currency))}</td></tr>`).join('') || '<tr><td style="padding:5px" colspan="2">No outstanding fees</td></tr>'}
        <tr style="background:${DARK};color:#fff"><td style="padding:6px;font-weight:700">Total payable</td><td style="padding:6px;text-align:right;font-weight:700">${esc(money(total, s.currency))}</td></tr>
      </table>
      <div style="margin-top:10px">${barcode(no, 28)}</div>
      <div style="margin-top:8px;font-size:8px;color:#666">* This is a computer generated fee voucher. No manual corrections will be accepted.</div>
      <div style="display:flex;justify-content:space-between;margin-top:36px;font-size:9px;color:#666"><span style="border-top:1px solid #999;padding-top:3px">Authorized signature</span><span style="border-top:1px solid #999;padding-top:3px">Bank / School stamp</span></div>
    </div>`;
  return `<div style="display:flex;gap:10px">${copy('BANK COPY', '#2563eb')}${copy('SCHOOL COPY', RED)}${copy('PARENT COPY', '#16a34a')}</div>`;
}

// ---------------- Payment receipt (school / parent) ----------------
export type ReceiptPayment = { number: string; amount: number; method: string; paidOn: string; invoice: string; period: string; receivedBy: string };

export function receiptHtml(s: School, student: VoucherData['student'], p: ReceiptPayment, remaining: number, pending: number) {
  const copy = (label: string, color: string) => `
    <div style="border:1px solid #e5e5e5;border-radius:14px;padding:22px;margin-bottom:14px;position:relative">
      <div style="display:flex;justify-content:space-between;align-items:start">
        <div style="display:flex;gap:10px;align-items:center">${logo(s, 40)}<div><div style="font-weight:800;font-size:18px">${esc(s.name.toUpperCase())}</div><div style="font-size:11px;color:#666">${esc(s.address)} · ${esc(s.phone)}</div></div></div>
        <div style="text-align:right"><span style="background:${color};color:#fff;border-radius:999px;padding:3px 12px;font-size:10px;font-weight:700">${label}</span><div style="font-size:11px;margin-top:6px">Receipt <b>${esc(p.number)}</b></div></div>
      </div>
      <div style="color:${color};font-weight:800;font-size:12px;margin-top:14px;letter-spacing:.05em">PAYMENT RECEIPT · ${esc(p.period.toUpperCase())}</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px;font-size:11px">
        <div><div style="color:#888;font-size:9px">STUDENT</div><b>${esc(student.name)}</b></div><div><div style="color:#888;font-size:9px">ROLL NO.</div><b>${esc(student.number)}</b></div>
        <div><div style="color:#888;font-size:9px">CLASS</div><b>${esc(student.className)}</b></div><div><div style="color:#888;font-size:9px">PARENT</div><b>${esc(student.guardian)}</b></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">
        <div style="background:#ecfdf3;border-radius:10px;padding:10px"><div style="font-size:9px;color:#666">AMOUNT RECEIVED</div><div style="font-size:18px;font-weight:800;color:#16a34a">${esc(money(p.amount, s.currency))}</div><div style="font-size:9px">${esc(new Date(p.paidOn).toLocaleString())}</div></div>
        <div style="background:#eff6ff;border-radius:10px;padding:10px"><div style="font-size:9px;color:#666">METHOD</div><div style="font-size:16px;font-weight:800;color:#2563eb">${esc(p.method)}</div></div>
        <div style="background:#f5f5f5;border-radius:10px;padding:10px"><div style="font-size:9px;color:#666">RECEIVED BY</div><div style="font-size:13px;font-weight:700">${esc(p.receivedBy || '—')}</div><div style="font-size:9px">Invoice ${esc(p.invoice)}</div></div>
        <div style="background:#fef2f2;border-radius:10px;padding:10px"><div style="font-size:9px;color:#666">STILL DUE</div><div style="font-size:18px;font-weight:800;color:${RED}">${esc(money(remaining, s.currency))}</div><div style="font-size:9px">${pending} pending fee(s)</div></div>
      </div>
      <div style="position:absolute;right:40px;bottom:40px;transform:rotate(-14deg);border:3px solid #16a34a66;color:#16a34a99;border-radius:10px;padding:4px 16px;font-weight:800;font-size:24px;letter-spacing:.2em">PAID</div>
      <div style="font-size:10px;color:#666;margin-top:14px">Keep this receipt as proof of payment. Fees once paid are non-refundable and non-transferable.</div>
      <div style="display:flex;justify-content:space-between;margin-top:36px;font-size:10px;color:#666"><span style="border-top:1px solid #999;padding-top:3px;width:200px;text-align:center">Authorized signature</span><span style="border-top:1px solid #999;padding-top:3px;width:200px;text-align:center">Bank / School stamp</span></div>
    </div>`;
  return copy('SCHOOL COPY', RED) + `<div style="border-top:1px dashed #aaa;margin:6px 0 16px"></div>` + copy('PARENT COPY', '#16a34a');
}

// ---------------- ID cards ----------------
export type CardStudent = { name: string; number: string; className: string; guardian: string; phone: string; dob: string; gender: string; photo: string | null };

export function studentCardsHtml(s: School, list: CardStudent[], layout: 'portrait' | 'landscape', year: string, validTill: string) {
  if (layout === 'portrait') {
    return `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${list.map(c => `
      <div style="border:1px solid #ddd;border-radius:14px;overflow:hidden;background:#fafafa;break-inside:avoid;text-align:center">
        <div style="background:linear-gradient(135deg,${RED},#6b0309);color:#fff;padding:14px 10px 46px;border-bottom-left-radius:50% 22px;border-bottom-right-radius:50% 22px">
          <div style="display:flex;justify-content:center">${logo(s, 30)}</div><div style="font-weight:800;font-size:12px;margin-top:6px">${esc(s.name.toUpperCase())}</div><div style="font-size:8px;letter-spacing:.15em;opacity:.85">STUDENT IDENTITY CARD</div>
        </div>
        <div style="margin-top:-38px;display:flex;justify-content:center">${avatar(c.photo, 78)}</div>
        <div style="font-weight:800;font-size:15px;margin-top:6px">${esc(c.name)}</div>
        <div style="display:inline-block;background:${DARK};color:#fff;border-radius:999px;padding:2px 12px;font-size:9px;margin-top:3px">Class ${esc(c.className)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:10px;text-align:left;font-size:9px">
          ${[['ROLL NO.', c.number], ['FATHER/GUARDIAN', c.guardian], ['DATE OF BIRTH', fmtDate(c.dob)], ['PHONE', c.phone]].map(([k, v]) => `<div style="background:#fff;border:1px solid #eee;border-radius:6px;padding:4px 6px"><div style="color:#888;font-size:7px">${k}</div><b>${esc(v)}</b></div>`).join('')}
        </div>
        <div style="display:flex;justify-content:center;padding-bottom:4px">${barcode(c.number, 18)}</div>
        <div style="background:${DARK};color:#fff;font-size:8px;display:flex;justify-content:space-between;padding:5px 10px"><span>Valid till ${esc(fmtDate(validTill))}</span><span>${esc(year)}</span></div>
      </div>`).join('')}</div>`;
  }
  return `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">${list.map(c => `
    <div style="border:1px solid #ddd;border-radius:14px;overflow:hidden;background:#fafafa;break-inside:avoid">
      <div style="background:linear-gradient(135deg,${RED},#6b0309);color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center">${logo(s, 30)}<div><div style="font-weight:800;font-size:12px">${esc(s.name.toUpperCase())}</div><div style="font-size:8px;letter-spacing:.15em;opacity:.85">STUDENT IDENTITY CARD · ${esc(year)}</div></div></div>
      <div style="display:flex;gap:12px;padding:12px">
        <div style="text-align:center">${avatar(c.photo, 72)}<div style="font-size:10px;font-weight:700;color:${RED};margin-top:4px">${esc(c.number)}</div></div>
        <div style="flex:1"><div style="font-weight:800;font-size:15px">${esc(c.name)}</div><div style="display:inline-block;background:${DARK};color:#fff;border-radius:999px;padding:1px 10px;font-size:9px">Class ${esc(c.className)}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:6px;font-size:9px">
          ${[['GUARDIAN', c.guardian], ['DATE OF BIRTH', fmtDate(c.dob)], ['PHONE', c.phone], ['GENDER', c.gender]].map(([k, v]) => `<div style="background:#fff;border:1px solid #eee;border-radius:6px;padding:3px 6px"><div style="color:#888;font-size:7px">${k}</div><b>${esc(v)}</b></div>`).join('')}</div></div>
      </div>
      <div style="background:${DARK};color:#fff;font-size:8px;display:flex;justify-content:space-between;padding:5px 12px"><span>Valid till ${esc(fmtDate(validTill))}</span><span>${esc(s.phone)}</span></div>
    </div>`).join('')}</div>`;
}

export type CardStaff = { name: string; number: string; role: string; specialization: string; phone: string; joined: string; photo: string | null };

export function staffCardsHtml(s: School, list: CardStaff[], year: string, validTill: string) {
  return `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">${list.map(c => `
    <div style="border:1px solid #ddd;border-radius:14px;overflow:hidden;display:flex;background:#fafafa;break-inside:avoid;position:relative">
      <div style="width:120px;background:${DARK};color:#fff;text-align:center;padding:16px 8px;clip-path:polygon(0 0,100% 0,85% 100%,0 100%)">
        ${avatar(c.photo, 70, false)}<div style="font-weight:800;font-size:11px;margin-top:6px">${esc(c.number)}</div><div style="font-size:7px;color:#f5b3b6;letter-spacing:.15em">STAFF ID</div>
      </div>
      <div style="flex:1;padding:12px">
        <div style="font-weight:800;font-size:10px">${esc(s.name.toUpperCase())}</div><div style="font-size:7px;color:${RED};letter-spacing:.15em">STAFF IDENTITY CARD</div>
        <div style="font-weight:800;font-size:15px;margin-top:6px">${esc(c.name)}</div>
        <div style="display:inline-block;background:#fde8e9;color:${RED};border-radius:999px;padding:1px 10px;font-size:9px;font-weight:700">${esc(c.role)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:6px;font-size:9px">
          ${[['DEPARTMENT', c.specialization || '—'], ['PHONE', c.phone], ['JOINED', fmtDate(c.joined)], ['SESSION', year]].map(([k, v]) => `<div style="background:#fff;border:1px solid #eee;border-radius:6px;padding:3px 6px"><div style="color:#888;font-size:7px">${k}</div><b>${esc(v)}</b></div>`).join('')}
        </div>
      </div>
      <div style="position:absolute;bottom:0;left:0;right:0;background:${RED};color:#fff;font-size:8px;text-align:center;padding:3px">Valid till ${esc(fmtDate(validTill))}</div>
    </div>`).join('')}</div>`;
}

// ---------------- Certificates ----------------
export type CertKind = 'leaving' | 'character' | 'dob';
export type CertStudent = CardStudent & { enrolled: string };

const words = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

export function certificateHtml(s: School, kind: CertKind, st: CertStudent, certNo: string, year: string) {
  const today = new Date().toISOString().slice(0, 10);
  const theme = { leaving: { c: '#1e3a5f', t: 'SCHOOL LEAVING CERTIFICATE' }, character: { c: '#0b4d3a', t: 'CHARACTER CERTIFICATE' }, dob: { c: RED, t: 'DATE OF BIRTH CERTIFICATE' } }[kind];
  const pron = st.gender === 'Female' ? ['daughter', 'She', 'her'] : ['son', 'He', 'him'];
  const body = {
    leaving: `<p>This is to certify that <b>${esc(st.name)}</b>, ${pron[0]} of <b>${esc(st.guardian)}</b>, bearing Student ID <b>${esc(st.number)}</b>, was a bonafide student of this school from <b>${esc(fmtDate(st.enrolled))}</b> to <b>${esc(fmtDate(today))}</b> and left from class <b>${esc(st.className)}</b>.</p>
      <p>${pron[1]} was born on <b>${esc(fmtDate(st.dob))}</b> (${esc(words(st.dob))}) as per our admission record. ${pron[1]} bears a good moral character.</p><p>We wish ${pron[2]} every success in the future.</p>`,
    character: `<p>This is to certify that <b>${esc(st.name)}</b>, ${pron[0]} of <b>${esc(st.guardian)}</b>, has been a student of this school in class <b>${esc(st.className)}</b> during the session <b>${esc(year)}</b>.</p>
      <p>To the best of our knowledge ${pron[1].toLowerCase()} bears a good moral character and has not taken part in any activity against the school.</p>`,
    dob: `<p>This is to certify that <b>${esc(st.name)}</b>, ${pron[0]} of <b>${esc(st.guardian)}</b>, Student ID <b>${esc(st.number)}</b>, is a student of class <b>${esc(st.className)}</b> in this school.</p>
      <p>According to the admission record of the school, ${st.gender === 'Female' ? 'her' : 'his'} date of birth is <b>${esc(fmtDate(st.dob))}</b> (${esc(words(st.dob))}).</p>`,
  }[kind];
  return `<div class="page" style="padding:6mm">
    <div style="border:10px solid ${theme.c};padding:6px;min-height:265mm;background:linear-gradient(#fffdf7,#f7efe0)">
      <div style="border:2px solid #b8963e;min-height:250mm;padding:40px 48px;position:relative;font-family:'EB Garamond',serif">
        <div style="position:absolute;right:40px;top:30px">${avatar(st.photo, 96, false)}</div>
        <div style="text-align:center;margin-top:40px"><div style="display:flex;justify-content:center">${logo(s, 54)}</div>
          <div style="font-family:'Cormorant Garamond',serif;font-weight:700;font-size:32px;color:${theme.c};margin-top:8px">${esc(s.name.toUpperCase())}</div>
          <div style="font-size:13px;color:#555">${esc(s.address)}<br>Phone ${esc(s.phone)}</div>
          <div style="width:60%;margin:14px auto;border-top:2px solid #b8963e"></div>
          <div style="font-family:'Cormorant Garamond',serif;font-weight:700;font-size:34px;letter-spacing:.08em;color:${theme.c}">${theme.t}</div></div>
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#555;margin-top:18px"><b>Certificate No. ${esc(certNo)}</b><b>Date: ${esc(fmtDate(today))}</b></div>
        <div style="font-size:19px;line-height:1.9;margin-top:22px">${body}</div>
        <div style="position:absolute;bottom:60px;left:48px;right:48px;display:flex;justify-content:space-between;align-items:end;font-size:14px">
          <div style="border-top:2px solid #333;width:200px;text-align:center;padding-top:4px">Class Teacher</div>
          ${barcode(certNo, 36)}
          <div style="border-top:2px solid #333;width:200px;text-align:center;padding-top:4px">Principal</div>
        </div>
      </div>
    </div></div>`;
}
