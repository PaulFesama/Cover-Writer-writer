import { jsPDF } from 'jspdf';
import { layoutLetter, type Letter, type PaperSize, type TextRun, PAGE } from './document';

type Style = 'normal' | 'bold' | 'italic' | 'bolditalic';
const styleFor = (run: TextRun): Style => run.bold ? (run.italic ? 'bolditalic' : 'bold') : run.italic ? 'italic' : 'normal';

export function downloadPdf(letter: Letter, size: PaperSize, pro: boolean): void {
  const dimensions = PAGE[size];
  const pdf = new jsPDF({
    unit: 'px', format: [dimensions.width, dimensions.height],
    hotfixes: ['px_scaling'], compress: true, putOnlyUsedFonts: true,
  });
  const family = 'helvetica';
  const setFont = (fontSize: number, run: TextRun) => {
    pdf.setFont(family, styleFor(run));
    // CSS px -> points, because jsPDF setFontSize expects points.
    pdf.setFontSize(fontSize * .75);
  };
  const layout = layoutLetter(letter, size, (text, fontSize, run) => {
    setFont(fontSize, run);
    return pdf.getTextWidth(text);
  });
  let page = 1;
  for (const line of layout.lines) {
    while (page < line.page) { pdf.addPage(); page++; }
    for (const run of line.runs) {
      setFont(line.size, run);
      const baseline = line.y + line.size;
      pdf.setTextColor(24, 28, 29);
      pdf.text(run.text, run.x, baseline);
      if (run.underline) {
        pdf.setDrawColor(24, 28, 29);
        pdf.setLineWidth(.55);
        pdf.line(run.x, baseline + 1.6, run.x + run.width, baseline + 1.6);
      }
    }
  }
  if (!pro) {
    for (let index = 1; index <= page; index++) {
      pdf.setPage(index);
      pdf.setFont(family, 'normal');
      pdf.setFontSize(6);
      pdf.setTextColor(130);
      pdf.text('Created with Cover Letter Writer', dimensions.width / 2, dimensions.height - 30, { align: 'center' });
    }
  }
  const clean = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 80);
  const sender = clean(letter.senderName), company = clean(letter.company);
  const filename = sender && company ? `${sender}_${company}_Cover_Letter.pdf` : 'Cover_Letter.pdf';
  // No author metadata or remote render call. File is created locally in RAM.
  pdf.setProperties({ title: 'Cover Letter', creator: 'Cover Letter Writer' });
  pdf.save(filename);
}
