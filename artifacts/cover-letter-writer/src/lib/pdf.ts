import { jsPDF } from 'jspdf';
import { layoutLetter, type Letter, type PaperSize, type TextRun, PAGE } from './document';

const fontFiles = {
  normal: 'arial.ttf', bold: 'arialbd.ttf', italic: 'ariali.ttf', bolditalic: 'arialbi.ttf',
} as const;
type Style = keyof typeof fontFiles;
const styleFor = (run: TextRun): Style => run.bold ? (run.italic ? 'bolditalic' : 'bold') : run.italic ? 'italic' : 'normal';

async function loadArial(pdf: jsPDF): Promise<boolean> {
  // Font requests contain no document data. Supply licensed font files locally.
  const results = await Promise.all(Object.entries(fontFiles).map(async ([style, filename]) => {
    const response = await fetch(`${import.meta.env.BASE_URL}fonts/${filename}`, { cache: 'force-cache' });
    if (!response.ok) return false;
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Avoid parsing Vite's SPA fallback HTML as a font.
    if (!(bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) return false;
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    pdf.addFileToVFS(filename, btoa(binary));
    pdf.addFont(filename, 'Arial', style);
    return true;
  }));
  return results.every(Boolean);
}
export async function downloadPdf(letter: Letter, size: PaperSize, pro: boolean): Promise<void> {
  const dimensions = PAGE[size];
  const pdf = new jsPDF({
    unit: 'px', format: [dimensions.width, dimensions.height],
    hotfixes: ['px_scaling'], compress: true, putOnlyUsedFonts: true,
  });
  const hasArial = await loadArial(pdf);
  // Explicit opt-in is required before substituting a non-Arial font.
  if (!hasArial && !window.confirm(
    'Arial PDF fonts have not been installed yet. Download using Helvetica, a similar business font? Choose Cancel to keep editing. Your letter stays on this device.',
  )) throw new Error('Download cancelled. Install licensed Arial fonts for exact Arial PDF output.');
  const family = hasArial ? 'Arial' : 'helvetica';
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
