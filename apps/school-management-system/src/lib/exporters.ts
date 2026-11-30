// Browser-only helpers: printing, PDF, Excel and CSV exports.

export function openPrint(title: string, body: string, extraCss = '') {
  const w = window.open('', '_blank', 'width=1000,height=800');
  if (!w) throw new Error('Allow pop-ups to print');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&family=Cormorant+Garamond:wght@600;700&family=EB+Garamond:wght@400;600&family=Noto+Sans+Ethiopic:wght@400;700&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box} body{margin:0;font-family:'Plus Jakarta Sans','Noto Sans Ethiopic',sans-serif;color:#171717;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @page{size:A4;margin:10mm} table{border-collapse:collapse;width:100%} .page{page-break-after:always} .page:last-child{page-break-after:auto}
    ${extraCss}
  </style></head><body>${body}<script>document.fonts.ready.then(()=>setTimeout(()=>window.print(),300))</script></body></html>`);
  w.document.close();
}

export type Sheet = { name: string; columns: { key: string; label: string }[]; rows: Record<string, unknown>[] };

export async function buildExcel(sheets: Sheet[]) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'School Management System';
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.columns = s.columns.map(c => ({ header: c.label, key: c.key, width: Math.max(12, c.label.length + 4) }));
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB20710' } };
    s.rows.forEach(r => ws.addRow(r));
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function buildCsv(sheet: Sheet) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [sheet.columns.map(c => cell(c.label)).join(','), ...sheet.rows.map(r => sheet.columns.map(c => cell(r[c.key])).join(','))];
  return new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function exportPdf(title: string, subtitle: string, sheet: Sheet) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: sheet.columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(16);
  doc.setTextColor(178, 7, 16);
  doc.text(title, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(subtitle, 14, 22);
  autoTable(doc, {
    startY: 27,
    head: [sheet.columns.map(c => c.label)],
    body: sheet.rows.map(r => sheet.columns.map(c => String(r[c.key] ?? ''))),
    headStyles: { fillColor: [178, 7, 16] },
    styles: { fontSize: 8 },
  });
  doc.save(`${title.replace(/\s+/g, '-').toLowerCase()}.pdf`);
}
