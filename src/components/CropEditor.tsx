import { useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { compressBlob, compressCanvas } from '../lib/image';
import { Icon } from './icons';

/** Fotoğrafı kırpma / döndürme ekranı. Sonuç sıkıştırılmış Blob olarak döner. */
export default function CropEditor({
  file,
  onDone,
  onCancel,
  doneLabel = 'Devam',
}: {
  file: Blob;
  onDone: (b: Blob) => void;
  onCancel: () => void;
  doneLabel?: string;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const cropper = useRef<Cropper | null>(null);
  const [url] = useState(() => URL.createObjectURL(file));
  const [busy, setBusy] = useState(false);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    const img = imgRef.current!;
    const init = () => {
      cropper.current?.destroy();
      cropper.current = new Cropper(img, {
        viewMode: 1,
        autoCropArea: 1,
        background: false,
        movable: false,
        zoomable: true,
        zoomOnWheel: false,
        dragMode: 'crop',
        responsive: true,
        checkOrientation: true,
      });
    };
    if (img.complete && img.naturalWidth) init();
    else img.addEventListener('load', init, { once: true });
    return () => {
      img.removeEventListener('load', init);
      cropper.current?.destroy();
      cropper.current = null;
    };
  }, [url]);

  const finish = async (whole = false) => {
    setBusy(true);
    try {
      if (whole || !cropper.current) return onDone(await compressBlob(file));
      const canvas = cropper.current.getCroppedCanvas({
        maxWidth: 4000,
        maxHeight: 4000,
        imageSmoothingQuality: 'high',
        fillColor: '#fff',
      });
      onDone(await compressCanvas(canvas));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="crop">
      <div className="crop-area">
        <img ref={imgRef} src={url} alt="" />
      </div>
      <div className="crop-tools">
        <button className="icon-btn" onClick={() => cropper.current?.rotate(-90)} title="Sola döndür" aria-label="Sola döndür">
          <Icon name="rotL" size={22} />
        </button>
        <button className="icon-btn" onClick={() => cropper.current?.rotate(90)} title="Sağa döndür" aria-label="Sağa döndür">
          <Icon name="rotR" size={22} />
        </button>
        <button className="btn small" onClick={() => cropper.current?.reset()}>
          Sıfırla
        </button>
        <button className="btn small" onClick={() => finish(true)} disabled={busy}>
          Kırpmadan kullan
        </button>
      </div>
      <div className="crop-actions">
        <button className="btn" onClick={onCancel} disabled={busy}>
          Vazgeç
        </button>
        <button className="btn primary" onClick={() => finish()} disabled={busy}>
          {busy ? 'Hazırlanıyor…' : doneLabel}
        </button>
      </div>
    </div>
  );
}
