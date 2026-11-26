import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { screenLayout, PAGE, type Letter, type PaperSize } from '@/lib/document';

export const PAGE_DIMS: Record<PaperSize, { w: number; h: number; label: string }> = {
  a4: { w: PAGE.a4.width, h: PAGE.a4.height, label: 'A4' },
  letter: { w: PAGE.letter.width, h: PAGE.letter.height, label: 'US Letter' },
};

export function PagePreview({ letter, size, pro }: { letter: Letter; size: PaperSize; pro: boolean }) {
  const layout = useMemo(() => screenLayout(letter, size), [letter, size]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const dims = PAGE_DIMS[size];
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, width / dims.w);
  return (
    <div className="preview-wrap" ref={wrapRef}>
      {Array.from({ length: layout.pages }, (_, index) => (
          <div key={index} className="preview-stage" style={{ width: dims.w * scale, height: dims.h * scale, marginBottom: 16 }}>
          <div className={`page${pro ? '' : ' preview-no-select'}`} aria-label={`${dims.label}, page ${index + 1} of ${layout.pages}`}
            onCopy={pro ? undefined : (event) => event.preventDefault()}
            onCut={pro ? undefined : (event) => event.preventDefault()}
            onDragStart={pro ? undefined : (event) => event.preventDefault()}
            style={{ position: 'relative', width: dims.w, height: dims.h, minHeight: dims.h, padding: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            {layout.lines.filter(line => line.page === index + 1).map((line, i) => (
              <div key={i} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                {line.runs.map((run, j) => (
                  <span key={j} style={{
                    position: 'absolute', left: run.x, top: line.y,
                    fontFamily: 'Helvetica, Arial, sans-serif', fontSize: line.size,
                    lineHeight: `${line.lineHeight}px`, whiteSpace: 'pre',
                    fontWeight: run.bold ? 700 : 400, fontStyle: run.italic ? 'italic' : 'normal',
                    textDecoration: run.underline ? 'underline' : 'none',
                  }}>{run.text}</span>
                ))}
              </div>
            ))}
            {!pro && <div className="watermark" style={{ top: 'auto', bottom: 24 }}>Created with Cover Letter Writer</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
