export type Letter = {
  senderName: string; address: string; phone: string; email: string; date: string;
  companyName: string; companyAddress: string; subject: string;
  salutation: string; bodyHtml: string; signOff: string;
};
export type PaperSize = 'a4' | 'letter';
export type TextRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };
export type DocBlock = {
  runs: TextRun[]; subject?: boolean; align?: 'left' | 'center' | 'right';
  bullet?: boolean; gapAfter?: number;
};
export const PAGE = {
  a4: { width: 793.7008, height: 1122.5197 },
  letter: { width: 816, height: 1056 },
};
export const MARGIN = 72;
const CSS_PIXELS_PER_POINT = 4 / 3;
const BODY_FONT_SIZE = 12 * CSS_PIXELS_PER_POINT;
const SUBJECT_FONT_SIZE = 16 * CSS_PIXELS_PER_POINT;
export const PDF_FONT_SIZES = {
  body: BODY_FONT_SIZE,
  subject: SUBJECT_FONT_SIZE,
};
type FontSizes = { body: number; subject: number };
const LETTER_LINE_HEIGHT = 1.5;
export function createLetter(): Letter {
  return {
    senderName: '', address: '', phone: '', email: '',
    date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    companyName: '', companyAddress: '', subject: 'Application for [Job Title]',
    salutation: 'Dear Hiring Manager,',
    bodyHtml: '<p>I am writing to express my interest in the [Job Title] position at [Company Name]. With my experience in [Your Field], I am confident I can make a meaningful contribution to your team.</p><p>In my previous role, I [Describe a relevant achievement]. This experience has strengthened my ability to [Key Skill] and deliver thoughtful, reliable results.</p><p>I am particularly drawn to [Company Name] because of [What Excites You About the Company]. I would welcome the opportunity to bring my skills and enthusiasm to this role.</p><p>Thank you for your time and consideration. I look forward to the opportunity to discuss how I can contribute to your team.</p>',
    signOff: 'Sincerely,',
  };
}
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function safeHtml(text: string): string { return escapeHtml(text); }
// Only text + three formatting flags cross from the DOM to the PDF renderer.
// No raw HTML is passed to jsPDF (which would pull in screenshot dependencies).
export function bodyBlocks(html: string): DocBlock[] {
  const root = document.createElement('div');
  root.innerHTML = html;
  const blocks: DocBlock[] = [];
  let current: DocBlock = { runs: [], gapAfter: 12 };
  const flush = () => {
    if (current.runs.length) blocks.push(current);
    current = { runs: [], gapAfter: 12 };
  };
  const walk = (node: Node, flags: Omit<TextRun, 'text'> = {}) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) current.runs.push({ ...flags, text: node.textContent.replace(/\u00a0/g, ' ') });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (['SCRIPT', 'STYLE', 'IMG', 'IFRAME', 'OBJECT', 'SVG'].includes(tag)) return;
    const block = ['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE'].includes(tag);
    if (block) {
      flush();
      current.bullet = tag === 'LI';
      const alignment = node.style.textAlign || node.getAttribute('align');
      current.align = alignment === 'center' || alignment === 'right' ? alignment : 'left';
    }
    if (tag === 'BR') current.runs.push({ text: '\n', ...flags });
    else {
      const weight = node.style.fontWeight;
      const next = {
        bold: flags.bold || tag === 'B' || tag === 'STRONG' || weight === 'bold' || Number(weight) >= 600,
        italic: flags.italic || tag === 'I' || tag === 'EM' || node.style.fontStyle === 'italic',
        underline: flags.underline || tag === 'U' || node.style.textDecoration.includes('underline'),
      };
      node.childNodes.forEach(child => walk(child, next));
    }
    if (block) flush();
  };
  root.childNodes.forEach(node => walk(node));
  flush();
  return blocks;
}
export function letterBlocks(letter: Letter): DocBlock[] {
  const line = (text: string, gapAfter = 0): DocBlock => ({ runs: [{ text }], gapAfter });
  const blocks: DocBlock[] = [];
  if (letter.senderName) blocks.push(line(letter.senderName));
  if (letter.address) blocks.push(line(letter.address));
  if (letter.phone) blocks.push(line(letter.phone));
  if (letter.email) blocks.push(line(letter.email));
  if (blocks.length) blocks[blocks.length - 1].gapAfter = 22;
  if (letter.date) blocks.push(line(letter.date, 22));
  if (letter.companyName) blocks.push(line(letter.companyName));
  if (letter.companyAddress) blocks.push(line(letter.companyAddress));
  if (letter.companyName || letter.companyAddress) blocks[blocks.length - 1].gapAfter = 22;
  if (letter.subject) blocks.push({ runs: [{ text: letter.subject, bold: true }], subject: true, gapAfter: 22 });
  if (letter.salutation) blocks.push(line(letter.salutation, 16));
  blocks.push(...bodyBlocks(letter.bodyHtml));
  if (letter.signOff) blocks.push(line(letter.signOff, 16));
  if (letter.senderName) blocks.push(line(letter.senderName));
  return blocks;
}
export function wordCount(letter: Letter): number {
  return letterBlocks(letter).flatMap(b => b.runs.map(r => r.text)).join(' ').trim().match(/\S+/g)?.length ?? 0;
}
export type LayoutRun = TextRun & { x: number; width: number };
export type LayoutLine = {
  runs: LayoutRun[]; y: number; size: number; page: number; lineHeight: number;
};
// The same wrapping + pagination algorithm is used for page-fit and vector PDF.
// PDF uses embedded font metrics; on-screen measurement uses the browser's Arial.
export function layoutLetter(
  letter: Letter, size: PaperSize,
  measure: (text: string, size: number, run: TextRun) => number,
  fontSizes: FontSizes = { body: BODY_FONT_SIZE, subject: SUBJECT_FONT_SIZE },
): { lines: LayoutLine[]; pages: number } {
  const dimensions = PAGE[size];
  const right = dimensions.width - MARGIN;
  let y = MARGIN, page = 1;
  const lines: LayoutLine[] = [];
  for (const block of letterBlocks(letter)) {
    const fontSize = block.subject ? fontSizes.subject : fontSizes.body;
    const lineHeight = fontSize * LETTER_LINE_HEIGHT;
    const left = MARGIN + (block.bullet ? 12 : 0);
    let runs: LayoutRun[] = [], x = left;
    const finishLine = () => {
      if (y + lineHeight > dimensions.height - MARGIN) { page++; y = MARGIN; }
      const length = x - left;
      const offset = block.align === 'center' ? (right - left - length) / 2
        : block.align === 'right' ? right - left - length : 0;
      lines.push({ runs: runs.map(run => ({ ...run, x: run.x + offset })), y, size: fontSize, page, lineHeight });
      y += lineHeight;
      runs = []; x = left;
    };
    if (block.bullet) {
      runs.push({ text: '•', x: MARGIN, width: 7 });
    }
    for (const original of block.runs) {
      const run = { ...original, bold: block.subject || original.bold };
      for (const token of run.text.split(/(\n|[ \t]+)/)) {
        if (!token) continue;
        if (token === '\n') { finishLine(); continue; }
        if (x === left && /^\s+$/.test(token)) continue;
        const width = measure(token, fontSize, run);
        if (x > left && x + width > right) finishLine();
        if (/^\s+$/.test(token) && x === left) continue;
        // Split long unbroken strings, including long email addresses.
        if (width > right - left) {
          for (const character of token) {
            const charWidth = measure(character, fontSize, run);
            if (x + charWidth > right && x > left) finishLine();
            runs.push({ ...run, text: character, x, width: charWidth });
            x += charWidth;
          }
        } else {
          runs.push({ ...run, text: token, x, width }); x += width;
        }
      }
    }
    if (runs.length || x > left) finishLine();
    y += block.gapAfter ?? 12;
  }
  return { lines, pages: page };
}
let canvas: HTMLCanvasElement | null = null;
export function screenLayout(
  letter: Letter, size: PaperSize, fontSizes: FontSizes = { body: BODY_FONT_SIZE, subject: SUBJECT_FONT_SIZE },
) {
  canvas ??= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return layoutLetter(letter, size, (text, fontSize, run) => {
    if (!ctx) return text.length * fontSize * .55;
    ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}${fontSize}px Helvetica, Arial, sans-serif`;
    return ctx.measureText(text).width;
  }, fontSizes);
}
export function measurePages(letter: Letter, size: PaperSize): number {
  return screenLayout(letter, size).pages;
}
export function replacePlaceholders(letter: Letter, companyName: string, title: string, companyAddress = letter.companyAddress): Letter {
  const replace = (value: string) => value
    .replace(/\[Company Name\]/gi, companyName)
    .replace(/\[Company Address\]/gi, companyAddress)
    .replace(/\[Job Title\]/gi, title);
  return {
    ...letter,
    companyName,
    companyAddress,
    subject: `Application for ${title}`,
    bodyHtml: letter.bodyHtml
      .replace(/\[Company Name\]/gi, escapeHtml(companyName))
      .replace(/\[Company Address\]/gi, escapeHtml(companyAddress))
      .replace(/\[Job Title\]/gi, escapeHtml(title)),
    salutation: replace(letter.salutation),
  };
}
