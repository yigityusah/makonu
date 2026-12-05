import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteSubject, saveSubject, uid } from '../db/local';
import { signIn, signOut, signUp, storageUsage, syncNow, useSyncStatus } from '../db/sync';
import { AiError, listGeminiModels } from '../lib/ai';
import { exportBackup, importBackup, shareOrDownload, downloadBlob } from '../lib/backup';
import { DEFAULT_PROMPTS, updateSettings, useSettings } from '../lib/settings';
import { Section, TopBar, fmtBytes, toast, useSubjects } from '../components/ui';
import { Icon } from '../components/icons';

export default function Settings() {
  const loc = useLocation();
  useEffect(() => {
    const id = loc.hash.replace('#', '');
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [loc.hash]);

  return (
    <div className="page">
      <TopBar title="Ayarlar" />
      <SubjectsSection />
      <PromptsSection />
      <GeminiSection />
      <SyncSection />
      <BackupSection />
      <AboutSection />
    </div>
  );
}

// ---------------- Dersler ----------------
function SubjectsSection() {
  const subjects = useSubjects();
  const [name, setName] = useState('');
  return (
    <Section title="Dersler">
      <div className="list">
        {subjects.map((s) => (
          <div key={s.id} className="list-row">
            <input type="color" value={s.color} onChange={(e) => saveSubject({ id: s.id, name: s.name, color: e.target.value })} />
            <input
              className="grow"
              defaultValue={s.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && saveSubject({ id: s.id, name: e.target.value.trim() })}
            />
            <button
              className="icon-btn danger"
              aria-label="Dersi sil"
              onClick={async () => {
                const n = await db.questions.where('subjectId').equals(s.id).filter((q) => !q.deleted).count();
                if (confirm(n ? `"${s.name}" dersinde ${n} soru var. Ders listeden kaldırılsın mı? (Sorular silinmez)` : `"${s.name}" silinsin mi?`))
                  deleteSubject(s.id);
              }}
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        ))}
      </div>
      <form
        className="list-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const palette = ['#4f46e5', '#0891b2', '#dc2626', '#16a34a', '#d97706', '#9333ea', '#db2777', '#0d9488', '#2563eb', '#65a30d'];
          saveSubject({ name: name.trim(), color: palette[subjects.length % palette.length] });
          setName('');
        }}
      >
        <input className="grow" placeholder="Yeni ders adı" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn small primary">Ekle</button>
      </form>
    </Section>
  );
}

// ---------------- İstemler ----------------
function PromptsSection() {
  const s = useSettings();
  const setPrompt = (id: string, patch: { name?: string; text?: string }) =>
    updateSettings({ prompts: s.prompts.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  return (
    <Section
      title="Yapay zekâ istemleri"
      hint={
        <>
          “Yapay zekâya sor” dediğinde fotoğrafla birlikte gönderilen metin. Kullanabileceğin alanlar: <code>{'{ders}'}</code>{' '}
          <code>{'{konu}'}</code> <code>{'{konu_tire}'}</code> <code>{'{kaynak}'}</code> <code>{'{not}'}</code> <code>{'{not_satiri}'}</code>
        </>
      }
    >
      {s.prompts.map((p) => (
        <div key={p.id} className="prompt-edit">
          <div className="list-row">
            <input type="radio" name="defprompt" checked={s.defaultPromptId === p.id} onChange={() => updateSettings({ defaultPromptId: p.id })} title="Varsayılan" />
            <input className="grow" value={p.name} onChange={(e) => setPrompt(p.id, { name: e.target.value })} />
            {s.prompts.length > 1 && (
              <button className="icon-btn danger" onClick={() => confirm('İstem silinsin mi?') && updateSettings({ prompts: s.prompts.filter((x) => x.id !== p.id), defaultPromptId: s.defaultPromptId === p.id ? s.prompts.find((x) => x.id !== p.id)!.id : s.defaultPromptId })}>
                <Icon name="x" size={18} />
              </button>
            )}
          </div>
          <textarea rows={5} value={p.text} onChange={(e) => setPrompt(p.id, { text: e.target.value })} />
        </div>
      ))}
      <div className="add-row compact">
        <button className="btn small" onClick={() => updateSettings({ prompts: [...s.prompts, { id: uid(), name: 'Yeni istem', text: 'Ekteki {ders}{konu_tire} sorusunu ' }] })}>
          <Icon name="plus" size={16} /> İstem ekle
        </button>
        <button className="btn small" onClick={() => confirm('İstemler varsayılana dönsün mü?') && updateSettings({ prompts: DEFAULT_PROMPTS, defaultPromptId: 'coz' })}>
          Varsayılana dön
        </button>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={s.copyPromptOnShare} onChange={(e) => updateSettings({ copyPromptOnShare: e.target.checked })} />
        Paylaşırken istemi panoya da kopyala (metni almayan uygulamalarda yapıştırmak için)
      </label>
    </Section>
  );
}

// ---------------- Gemini ----------------
function GeminiSection() {
  const s = useSettings();
  const [show, setShow] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const test = async () => {
    setTesting(true);
    try {
      const m = await listGeminiModels(s.geminiKey.trim());
      setModels(m);
      toast(`Anahtar çalışıyor (${m.length} model)`);
    } catch (e) {
      toast(e instanceof AiError ? e.message : String(e));
    } finally {
      setTesting(false);
    }
  };
  return (
    <section className="card" id="yapay-zeka">
      <h2>Uygulamada çözüm (Gemini – ücretsiz)</h2>
      <ol className="steps small">
        <li>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> adresine Google hesabınla gir.
        </li>
        <li>“Create API key” de, anahtarı kopyala ve aşağı yapıştır.</li>
        <li>
          <b>Faturalandırmayı (billing) açma.</b> Açmadığın sürece ücret çıkmaz; günlük ücretsiz kota dolunca sadece uyarı verir.
        </li>
      </ol>
      <label className="field">
        <span>API anahtarı (sadece bu cihazda saklanır)</span>
        <div className="list-row">
          <input className="grow" type={show ? 'text' : 'password'} value={s.geminiKey} autoComplete="off" onChange={(e) => updateSettings({ geminiKey: e.target.value.trim() })} placeholder="AIza…" />
          <button className="btn small" onClick={() => setShow(!show)}>{show ? 'Gizle' : 'Göster'}</button>
        </div>
      </label>
      <label className="field">
        <span>Model</span>
        <input list="gemini-models" value={s.geminiModel} onChange={(e) => updateSettings({ geminiModel: e.target.value.trim() })} />
        <datalist id="gemini-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </label>
      <p className="muted small">
        Varsayılan <code>gemini-flash-latest</code> ücretsiz katmanda çalışır. “Test et” deyince kullanabileceğin modeller listelenir.
      </p>
      <button className="btn small" disabled={!s.geminiKey || testing} onClick={test}>
        {testing ? 'Deneniyor…' : 'Anahtarı test et'}
      </button>
    </section>
  );
}

// ---------------- Senkron ----------------
function SyncSection() {
  const s = useSettings();
  const st = useSyncStatus();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<{ bytes: number; files: number } | null>(null);
  const configured = !!(s.supabaseUrl && s.supabaseAnonKey);
  const loggedIn = configured && st.state !== 'signed-out' && st.state !== 'off' && !!st.email;

  useEffect(() => {
    if (loggedIn) storageUsage().then(setUsage).catch(() => {});
  }, [loggedIn, st.lastSyncAt]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const LIMIT = 1024 * 1024 * 1024;

  return (
    <section className="card" id="senkron">
      <h2>Telefon ↔ tablet senkronu (Supabase – ücretsiz)</h2>
      {!configured && (
        <details open>
          <summary>Kurulum (bir kez, ~5 dk)</summary>
          <ol className="steps small">
            <li>
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com</a>'da ücretsiz hesap aç (kart istemez, kart girme).
            </li>
            <li>“New project” → isim ver, bir veritabanı şifresi belirle, bölge olarak <b>Frankfurt (eu-central-1)</b> seç.</li>
            <li>Sol menü <b>SQL Editor</b> → uygulamayla birlikte verilen <code>supabase/schema.sql</code> dosyasının içeriğini yapıştır → <b>Run</b>.</li>
            <li>
              <b>Authentication → Sign In / Providers → Email</b>: “Confirm email” seçeneğini kapat (onay e-postasıyla uğraşmamak için).
            </li>
            <li>
              <b>Project Settings → API</b> (veya “Connect”): <b>Project URL</b> ve <b>publishable</b> (eski projelerde “anon public”) anahtarı aşağıya yapıştır. <b>secret / service_role</b> anahtarını asla girme.
            </li>
            <li>Aşağıdan e-posta + şifre ile <b>Kayıt ol</b>. Tablette aynı adres/anahtarı girip <b>Giriş yap</b>.</li>
          </ol>
        </details>
      )}
      <label className="field">
        <span>Project URL</span>
        <input value={s.supabaseUrl} placeholder="https://xxxx.supabase.co" onChange={(e) => updateSettings({ supabaseUrl: e.target.value.trim() })} />
      </label>
      <label className="field">
        <span>Publishable (anon) anahtar</span>
        <input value={s.supabaseAnonKey} placeholder="sb_publishable_… veya eyJhbGciOi…" onChange={(e) => updateSettings({ supabaseAnonKey: e.target.value.trim() })} />
      </label>

      {configured && !loggedIn && (
        <form className="form" onSubmit={(e) => e.preventDefault()}>
          <label className="field">
            <span>E-posta</span>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Şifre (en az 6 karakter)</span>
            <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
          <div className="add-row compact">
            <button className="btn primary" disabled={busy || !email || !pw} onClick={() => run(() => signIn(email, pw))}>
              Giriş yap
            </button>
            <button
              className="btn"
              disabled={busy || !email || !pw}
              onClick={() =>
                run(async () => {
                  const r = await signUp(email, pw);
                  toast(r === 'confirm-email' ? 'Onay e-postası gönderildi; onayladıktan sonra Giriş yap.' : 'Hesap oluşturuldu');
                })
              }
            >
              Kayıt ol
            </button>
          </div>
        </form>
      )}

      {loggedIn && (
        <div className="sync-info">
          <p>
            Hesap: <b>{st.email}</b>
          </p>
          <p className="small">
            Durum:{' '}
            {
              { idle: 'Eşitlendi', syncing: 'Eşitleniyor…', error: 'Hata', offline: 'Çevrimdışı', off: '', 'signed-out': '' }[st.state]
            }
            {st.lastSyncAt && <span className="muted"> · son: {new Date(st.lastSyncAt).toLocaleString('tr-TR')}</span>}
          </p>
          {st.error && <p className="error-box small">{st.error}</p>}
          {usage && (
            <div className="usage">
              <div className="usage-bar">
                <div style={{ width: `${Math.min(100, (usage.bytes / LIMIT) * 100)}%` }} />
              </div>
              <span className="small muted">
                Fotoğraf alanı: {fmtBytes(usage.bytes)} / 1 GB ({usage.files} dosya)
              </span>
            </div>
          )}
          <div className="add-row compact">
            <button className="btn small primary" disabled={st.state === 'syncing'} onClick={() => syncNow()}>
              Şimdi eşitle
            </button>
            <button className="btn small" onClick={() => confirm('Çıkış yapılsın mı? (Bu cihazdaki sorular silinmez)') && signOut()}>
              Çıkış yap
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------- Yedek ----------------
function BackupSection() {
  const [busy, setBusy] = useState<string | null>(null);
  const name = `makonu-yedek-${new Date().toISOString().slice(0, 10)}.zip`;
  return (
    <Section title="Yedek" hint="Tüm soruları ve fotoğrafları tek bir dosyaya kaydet. Drive'a ya da bilgisayara koyarsan telefon değişse bile kaybolmaz.">
      <div className="add-row compact">
        <button
          className="btn small primary"
          disabled={!!busy}
          onClick={async () => {
            setBusy('Hazırlanıyor…');
            try {
              const z = await exportBackup(setBusy);
              await shareOrDownload(z, name, 'application/zip');
            } finally {
              setBusy(null);
            }
          }}
        >
          <Icon name="share" size={16} /> Yedeği paylaş
        </button>
        <button
          className="btn small"
          disabled={!!busy}
          onClick={async () => {
            setBusy('Hazırlanıyor…');
            try {
              downloadBlob(await exportBackup(setBusy), name);
            } finally {
              setBusy(null);
            }
          }}
        >
          <Icon name="download" size={16} /> İndir
        </button>
        <label className="btn small">
          <Icon name="upload" size={16} /> Geri yükle
          <input
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setBusy('Geri yükleniyor…');
              try {
                const r = await importBackup(f);
                toast(`${r.questions} soru geri yüklendi`);
              } catch (err) {
                toast((err as Error).message);
              } finally {
                setBusy(null);
              }
            }}
          />
        </label>
      </div>
      {busy && <p className="muted small">{busy}</p>}
    </Section>
  );
}

// ---------------- Hakkında ----------------
function AboutSection() {
  const counts = useLiveQuery(async () => ({
    q: await db.questions.where('deleted').equals(0).count(),
    pending: await db.questions.where('dirty').equals(1).count(),
  }));
  const [est, setEst] = useState<{ usage?: number; quota?: number; persisted?: boolean } | null>(null);
  useEffect(() => {
    (async () => {
      const e = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setEst({ usage: e?.usage, quota: e?.quota, persisted });
    })();
  }, []);
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  return (
    <Section title="Hakkında">
      <p className="small">
        Bu cihazda <b>{counts?.q ?? 0}</b> soru
        {counts?.pending ? ` · ${counts.pending} değişiklik buluta gönderilmeyi bekliyor` : ''}.
      </p>
      {est?.usage != null && (
        <p className="small muted">
          Cihazda kullanılan alan: {fmtBytes(est.usage)}
          {est.persisted ? ' · kalıcı depolama açık' : ' · uygulamayı ana ekrana yüklersen veriler daha güvende olur'}
        </p>
      )}
      {!standalone && (
        <p className="small">
          <b>Ana ekrana yükle:</b> Chrome menüsü (⋮) → “Ana ekrana ekle / Uygulamayı yükle”. Yükledikten sonra ekran görüntüsünü
          <b> Paylaş → Makonu</b> ile doğrudan ekleyebilirsin.
        </p>
      )}
      <p className="small muted">Makonu v1.0 · Veriler sadece senin cihazlarında ve senin Supabase hesabında.</p>
    </Section>
  );
}
