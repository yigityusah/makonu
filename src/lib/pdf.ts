/**
 * Soruları A4 PDF'e dönüştürür.
 * Türkçe karakterler (ğ, ş, ı, İ) jsPDF'in yerleşik fontlarında bozulduğu için
 * her sayfa önce canvas'a çizilir, sonra PDF'e resim olarak eklenir.
 */
import { jsPDF } from 'jspdf';
import type { Question, Subject } from '../db/local';
import { getImageBlob } from './useImage';
import { loadImage } from './image';

export interface PdfOptions {
  title: string;
  perPage: 1 | 2 | 3;
  includeNotes: boolean;
  includeSolutions: boolean;
  /** Çözümleri soruların hemen altına değil, en sona "Cevap anahtarı" olarak koy */
  solutionsAtEnd: boolean;
}

// A4 @ 150 dpi
const W = 1240;
const H = 1754;
const M = 70; // kenar boşluğu
const CW = W - 2 * M;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

class PageWriter {
  pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  canvas = document.createElement('canvas');
  ctx = this.canvas.getContext('2d')!;
  y = M;
  pageNo = 0;
  hasContent = false;

  constructor(private footer: string) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.newCanvas();
  }

  private newCanvas() {
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(0, 0, W, H);
    this.y = M;
    this.pageNo++;
    this.hasContent = false;
  }

  flush() {
    const ctx = this.ctx;
    ctx.fillStyle = '#94a3b8';
    ctx.font = `22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${this.footer} · ${this.pageNo}`, W / 2, H - 35);
    ctx.textAlign = 'left';
    if (this.pageNo > 1) this.pdf.addPage();
    this.pdf.addImage(this.canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 210, 297);
  }

  newPage() {
    this.flush();
    this.newCanvas();
  }

  remaining() {
    return H - M - 30 - this.y;
  }

  ensure(h: number) {
    if (this.hasContent && this.remaining() < h) this.newPage();
  }

  text(t: string, opts: { size?: number; bold?: boolean; color?: string; gap?: number } = {}) {
    const size = opts.size ?? 26;
    const lh = Math.round(size * 1.35);
    const ctx = this.ctx;
    ctx.font = `${opts.bold ? '700 ' : ''}${size}px ${FONT}`;
    for (const para of t.replace(/\r/g, '').split('\n')) {
      const lines = wrap(ctx, para.replace(/\*\*/g, ''), CW);
      for (const line of lines) {
        this.ensure(lh);
        ctx.font = `${opts.bold ? '700 ' : ''}${size}px ${FONT}`;
        ctx.fillStyle = opts.color ?? '#0f172a';
        ctx.fillText(line, M, this.y + size);
        this.y += lh;
        this.hasContent = true;
      }
    }
    this.y += opts.gap ?? 6;
  }

  image(img: HTMLImageElement, maxH: number) {
    const scale = Math.min(CW / img.naturalWidth, maxH / img.naturalHeight, 2.5);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    this.ensure(h);
    this.ctx.drawImage(img, M, this.y, w, h);
    this.ctx.strokeStyle = '#e2e8f0';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(M, this.y, w, h);
    this.y += h + 14;
    this.hasContent = true;
  }

  separator() {
    if (!this.hasContent) return;
    this.y += 10;
    this.ctx.strokeStyle = '#cbd5e1';
    this.ctx.setLineDash([10, 8]);
    this.ctx.beginPath();
    this.ctx.moveTo(M, this.y);
    this.ctx.lineTo(W - M, this.y);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
    this.y += 24;
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (!text) return [''];
  const words = text.split(/(\s+)/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line.trim()) {
      lines.push(line.trimEnd());
      line = w.trimStart();
      // tek kelime bile sığmıyorsa harf harf böl
      while (ctx.measureText(line).width > maxW) {
        let i = line.length;
        while (i > 1 && ctx.measureText(line.slice(0, i)).width > maxW) i--;
        lines.push(line.slice(0, i));
        line = line.slice(i);
      }
    } else line = test;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

/** Fotoğrafı açar; bozuk/okunamayan bir fotoğraf tüm PDF'i bozmasın diye hata yerine null döner. */
async function openImage(id: string | undefined): Promise<HTMLImageElement | null> {
  const blob = await getImageBlob(id);
  if (!blob) return null;
  try {
    return await loadImage(blob);
  } catch {
    return null;
  }
}

function solutionText(q: Question) {
  return [q.solutionNote.trim(), q.aiSolution?.trim()].filter(Boolean).join('\n\n');
}

export async function buildPdf(
  questions: Question[],
  subjects: Map<string, Subject>,
  opts: PdfOptions,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const date = new Date().toLocaleDateString('tr-TR');
  const pw = new PageWriter(`${opts.title} · ${date}`);
  pw.text(opts.title, { size: 44, bold: true, gap: 2 });
  pw.text(`${questions.length} soru · ${date}`, { size: 24, color: '#64748b', gap: 20 });

  const contentH = H - 2 * M - 40;
  const slot = contentH / opts.perPage;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    onProgress?.(i, questions.length);
    const s = subjects.get(q.subjectId);
    const head = `${i + 1}.  ` + [s?.name, q.topic].filter(Boolean).join(' · ');
    const sub = [q.source, '★'.repeat(q.difficulty)].filter(Boolean).join(' · ');

    // Sayfa başına N soru: soru kendi diliminde başlasın
    const headerH = 90;
    const imgMax = Math.max(250, slot - headerH - (opts.includeNotes && q.note ? 60 : 0) - 40);
    if (i > 0) pw.separator();
    pw.ensure(Math.min(slot, headerH + 300));
    pw.text(head, { size: 28, bold: true, gap: 0 });
    if (sub) pw.text(sub, { size: 22, color: '#64748b', gap: 4 });

    const img = await openImage(q.imageId);
    if (img) {
      pw.image(img, imgMax);
      URL.revokeObjectURL(img.src);
    } else pw.text('(fotoğraf bu cihazda yok)', { color: '#dc2626' });

    if (opts.includeNotes && q.note.trim()) pw.text('Not: ' + q.note.trim(), { size: 22, color: '#334155' });

    if (opts.includeSolutions && !opts.solutionsAtEnd) {
      const sol = solutionText(q);
      const simg = await openImage(q.solutionImageId);
      // Çözüm fotoğrafı açılamasa da not varsa "Çözüm:" başlığı yazılsın
      if (simg || sol) pw.text('Çözüm:', { size: 24, bold: true, color: '#16a34a', gap: 2 });
      if (simg) {
        pw.image(simg, imgMax);
        URL.revokeObjectURL(simg.src);
      }
      if (sol) pw.text(sol, { size: 22, color: '#1e293b' });
    }
  }

  // Hiç çözüm yoksa boş bir "Cevap anahtarı" sayfası eklenmesin
  const anySolution = questions.some((q) => q.solutionImageId || solutionText(q));
  if (opts.includeSolutions && opts.solutionsAtEnd && anySolution) {
    pw.newPage();
    pw.text('Cevap anahtarı / Çözümler', { size: 36, bold: true, gap: 16 });
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const sol = solutionText(q);
      if (!sol && !q.solutionImageId) continue;
      pw.separator();
      pw.text(`${i + 1}. soru`, { size: 26, bold: true, gap: 2 });
      const simg = await openImage(q.solutionImageId);
      if (simg) {
        pw.image(simg, 600);
        URL.revokeObjectURL(simg.src);
      }
      if (sol) pw.text(sol, { size: 22 });
    }
  }

  onProgress?.(questions.length, questions.length);
  pw.flush();
  return pw.pdf.output('blob');
}
