import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { addQuestion } from '../db/local';
import { takeSharedFiles } from '../lib/shared';
import CropEditor from '../components/CropEditor';
import QuestionForm, { type FormValue } from '../components/QuestionForm';
import { AddButtons, TopBar, clearPendingFiles, peekPendingFiles, toast, useSubjects } from '../components/ui';

const LAST_KEY = 'makonu-last-form';

function initialForm(): FormValue {
  // Aynı kitaptan art arda soru eklerken ders/kaynak hatırlansın
  try {
    const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}');
    return { subjectId: last.subjectId ?? '', topic: last.topic ?? '', source: last.source ?? '', tags: [], note: '', difficulty: 2 };
  } catch {
    return { subjectId: '', topic: '', source: '', tags: [], note: '', difficulty: 2 };
  }
}

export default function Capture() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const subjects = useSubjects();
  const [queue, setQueue] = useState<Blob[]>(() => peekPendingFiles());
  const [total, setTotal] = useState(queue.length);
  useEffect(() => clearPendingFiles(), []);
  const [saved, setSaved] = useState(0);
  const [cropped, setCropped] = useState<Blob | null>(null);
  const [form, setForm] = useState<FormValue>(initialForm);
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const enqueue = (files: Blob[]) => {
    if (!files.length) return;
    setQueue((q) => [...q, ...files]);
    setTotal((t) => t + files.length);
  };

  // Android "Paylaş" menüsünden gelen fotoğraflar
  const sharedTaken = useRef(false);
  useEffect(() => {
    if (!params.has('paylasim') || sharedTaken.current) return;
    sharedTaken.current = true;
    takeSharedFiles().then(enqueue);
  }, [params]);

  // Masaüstü / klavyeli tablet: Ctrl+V ile ekran görüntüsü yapıştırma
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      enqueue(Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/')));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const current = queue[0];
  const previewUrl = useMemo(() => (cropped ? URL.createObjectURL(cropped) : null), [cropped]);
  useEffect(() => () => void (previewUrl && URL.revokeObjectURL(previewUrl)), [previewUrl]);

  const next = () => {
    // Kuyruk bitince sayaç sıfırlansın; yoksa sonra eklenen fotoğraflarda "(3/3)" gibi yanlış sıra görünür
    if (queue.length <= 1) setTotal(0);
    setQueue((q) => q.slice(1));
    setCropped(null);
  };

  const save = async () => {
    if (!cropped) return;
    if (!form.subjectId) return toast('Önce dersi seç');
    setSaving(true);
    try {
      await addQuestion({ ...form, topic: form.topic.trim(), source: form.source.trim() }, cropped);
      localStorage.setItem(LAST_KEY, JSON.stringify({ subjectId: form.subjectId, topic: form.topic, source: form.source }));
      setSaved((n) => n + 1);
      toast('Soru kaydedildi ✓');
      setForm((f) => ({ ...f, note: '', tags: [] }));
      setFormKey((k) => k + 1);
      next();
    } finally {
      setSaving(false);
    }
  };

  const position = total > 1 ? ` (${total - queue.length + 1}/${total})` : '';

  // 1) Fotoğraf seçimi
  if (!current) {
    return (
      <div className="page">
        <TopBar title="Soru ekle" back />
        {saved > 0 && <p className="success-box">✓ {saved} soru kaydedildi.</p>}
        <AddButtons onPick={enqueue} />
        <div className="card muted small">
          <p>
            <b>İpucu:</b> Ekran görüntüsü aldıktan sonra <b>Paylaş → Makonu</b>'u seçersen soru doğrudan buraya gelir
            (uygulamayı ana ekrana yüklemiş olman gerekir).
          </p>
          <p>Birden fazla fotoğrafı galeriden aynı anda seçebilirsin; sırayla kırpıp kaydedersin.</p>
        </div>
        {saved > 0 && (
          <Link to="/sorular" className="btn block">
            Sorularıma git
          </Link>
        )}
      </div>
    );
  }

  // 2) Kırpma
  if (!cropped) {
    return (
      <div className="page full">
        <TopBar title={'Soruyu kırp' + position} back />
        <CropEditor
          key={total - queue.length}
          file={current}
          onDone={setCropped}
          onCancel={() => (queue.length > 1 ? next() : nav(-1))}
        />
      </div>
    );
  }

  // 3) Bilgiler
  return (
    <div className="page">
      <TopBar title={'Soru bilgileri' + position} back />
      <img className="preview" src={previewUrl!} alt="Kırpılmış soru" onClick={() => setCropped(null)} />
      <p className="muted small center">Yeniden kırpmak için görsele dokun</p>
      {subjects.length === 0 && <p className="muted">Ders listesi yükleniyor…</p>}
      <QuestionForm key={formKey} value={form} onChange={setForm} />
      <div className="sticky-actions">
        <button className="btn" onClick={next} disabled={saving}>
          Atla
        </button>
        <button className="btn primary grow" onClick={save} disabled={saving}>
          {saving ? 'Kaydediliyor…' : queue.length > 1 ? 'Kaydet ve sonraki ›' : 'Kaydet ✓'}
        </button>
      </div>
    </div>
  );
}
