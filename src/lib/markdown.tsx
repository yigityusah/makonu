import type { ReactNode } from 'react';

/** Yapay zekâ çözümleri için çok basit, güvenli markdown gösterimi (HTML enjekte etmez). */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<strong key={i++}>{m[1]}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <div className="md">
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={i} className="md-gap" />;
        const h = /^#{1,6}\s+(.*)$/.exec(line);
        if (h) return <h4 key={i}>{inline(h[1])}</h4>;
        const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
        if (li) {
          const num = /^\s*(\d+[.)])/.exec(line)?.[1];
          return (
            <div key={i} className="md-li">
              <span className="md-bullet">{num ?? '•'}</span>
              <span>{inline(li[1])}</span>
            </div>
          );
        }
        return <p key={i}>{inline(line)}</p>;
      })}
    </div>
  );
}

