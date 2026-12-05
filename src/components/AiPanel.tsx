import { useState } from 'react';
import { Link } from 'react-router-dom';
import { updateQuestion, type Question } from '../db/local';
import { AiError, solveWithGemini } from '../lib/ai';
import { Markdown } from '../lib/markdown';
import { useSettings } from '../lib/settings';
import { buildPrompt, copyText, shareQuestionToAi } from '../lib/shareToAi';
import { getImageBlob } from '../lib/useImage';
import { toast } from './ui';
import { Icon } from './icons';

/**
 * Yapay zekâ ile çözüm:
 *  1) "Yapay zekâya sor" → Android paylaş menüsü (Claude / ChatGPT / Gemini uygulaması), istem hazır. Ücretsiz, her zaman çalışır.
 *  2) "Uygulamada çöz" → Gemini ücretsiz API; çözüm soruya kaydedilir.
 */
export default function AiPanel({ q, subjectName }: { q: Question; subjectName: string }) {
  const settings = useSettings();
  const [tplId, setTplId] = useState(settings.defaultPromptId);
  const tpl = settings.prompts.find((p) => p.id === tplId) ?? settings.prompts[0];
  const [busy, setBusy] = useState<'share' | 'ai' | null>(null);
  const [err, setErr] = useState<AiError | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  const prompt = tpl ? buildPrompt(tpl, q, subjectName) : '';

  const share = async () => {
    setBusy('share');
    try {
      const img = await getImageBlob(q.imageId);
      if (!img) return toast('Fotoğraf bu cihazda yok, önce eşitle');
      const r = await shareQuestionToAi(img, prompt, settings.copyPromptOnShare);
      if (r === 'downloaded') toast('Fotoğraf indirildi, istem panoya kopyalandı');
      else if (r === 'shared' && settings.copyPromptOnShare) toast('İstem panoda — metin gelmezse yapıştır');
    } catch (e) {
      toast('Paylaşılamadı: ' + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const solve = async () => {
    setErr(null);
    setBusy('ai');
    try {
      const img = await getImageBlob(q.imageId);
      if (!img) throw new AiError('other', 'Fotoğraf bu cihazda yok, önce eşitle.');
      const text = await solveWithGemini({ key: settings.geminiKey, model: settings.geminiModel, image: img, prompt });
      await updateQuestion(q.id, { aiSolution: text, aiModel: settings.geminiModel });
    } catch (e) {
      setErr(e instanceof AiError ? e : new AiError('other', String((e as Error).message)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card ai">
      <h2>Yapay zekâ ile çöz</h2>
      {settings.prompts.length > 1 && (
        <div className="chips">
          {settings.prompts.map((p) => (
            <button key={p.id} className={'chip' + (p.id === tpl?.id ? ' on' : '')} onClick={() => setTplId(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div className="ai-buttons">
        <button className="btn primary" onClick={share} disabled={!!busy}>
          <span className="bl"><Icon name="share" size={18} /> Yapay zekâya sor</span>
          <small>Claude · ChatGPT · Gemini uygulaması</small>
        </button>
        <button className="btn" onClick={solve} disabled={!!busy}>
          <span className="bl"><Icon name="spark" size={18} /> {busy === 'ai' ? 'Çözülüyor…' : q.aiSolution ? 'Yeniden çöz' : 'Uygulamada çöz'}</span>
          <small>Gemini ücretsiz API</small>
        </button>
      </div>

      <button className="link small" onClick={() => setShowPrompt(!showPrompt)}>
        {showPrompt ? 'İstemi gizle' : 'Gönderilecek istemi gör'}
      </button>
      {showPrompt && (
        <div className="prompt-box">
          <pre>{prompt}</pre>
          <button className="btn small" onClick={() => copyText(prompt).then(() => toast('İstem kopyalandı'))}>
            Kopyala
          </button>
        </div>
      )}

      {err && (
        <div className="error-box">
          <p>{err.message}</p>
          {(err.kind === 'no-key' || err.kind === 'bad-key' || err.kind === 'model') && (
            <Link to="/ayarlar#yapay-zeka" className="btn small">
              Ayarlara git
            </Link>
          )}
          <button className="btn small primary" onClick={share}>
            <Icon name="share" size={16} /> Bunun yerine uygulamaya paylaş
          </button>
        </div>
      )}

      {q.aiSolution && (
        <div className="ai-solution">
          <div className="ai-solution-head">
            <span className="muted small">Gemini çözümü{q.aiModel ? ` · ${q.aiModel}` : ''}</span>
            <button className="link small" onClick={() => copyText(q.aiSolution!).then(() => toast('Çözüm kopyalandı'))}>
              Kopyala
            </button>
            <button
              className="link small danger"
              onClick={() => confirm('Yapay zekâ çözümü silinsin mi?') && updateQuestion(q.id, { aiSolution: undefined })}
            >
              Sil
            </button>
          </div>
          <Markdown text={q.aiSolution} />
        </div>
      )}
    </section>
  );
}
