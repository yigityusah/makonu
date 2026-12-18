/* Uygulama içi kamera (Makonu + Makoç).
   Telefonun kamera uygulamasına geçince Android, Chrome'u bellekten atabiliyor ve fotoğraf kayboluyor.
   Bu dosya <input type="file" capture> dokunuşlarını yakalar, sayfanın içinde çeker ve fotoğrafı aynı
   girişe bırakır. Kamera açılamazsa telefonun kamerası seçenek olarak kalır. */
(() => {
  if (window.Kamera || !navigator.mediaDevices?.getUserMedia || !window.HTMLDialogElement) return;
  const css = `
.kam{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:#fff;font:600 16px/1.4 system-ui,sans-serif}
.kam[open]{display:flex;flex-direction:column}
.kam::backdrop{background:#000}
.kam-view{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center}
.kam video{width:100%;height:100%;object-fit:contain}
.kam-msg{position:absolute;inset:auto 24px;text-align:center}
.kam-bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:16px 16px calc(16px + env(safe-area-inset-bottom))}
.kam button{font:inherit;color:#fff;background:#262626;border:0;border-radius:12px;min-height:48px;padding:0 16px;margin:0;box-shadow:none;justify-self:start}
.kam button:focus-visible{outline:3px solid #7dd3fc;outline-offset:3px}
.kam button[hidden]{display:none}
.kam .kam-shot{width:76px;height:76px;min-height:0;padding:0;border-radius:50%;background:#fff;border:5px solid #000;box-shadow:0 0 0 4px #fff}
.kam .kam-shot:disabled{opacity:.35}
.kam .kam-light{justify-self:end}
.kam .kam-light[aria-pressed=true]{background:#fde047;color:#000}
.kam .kam-phone{justify-self:center;background:none;min-height:44px;margin:0 auto calc(6px + env(safe-area-inset-bottom));font-size:14px;text-decoration:underline}
.kam .kam-bar{padding-bottom:8px}`;
  let native = null, opened = false;

  function open(input) {
    opened = true;
    const d = document.createElement('dialog');
    d.className = 'kam';
    d.setAttribute('aria-label', 'Kamera');
    d.innerHTML = `<style>${css}</style><div class="kam-view"><video playsinline muted autoplay></video><div class="kam-msg" role="status">Kamera açılıyor…</div></div>
<div class="kam-bar"><button type="button" class="kam-x">Vazgeç</button><button type="button" class="kam-shot" aria-label="Fotoğraf çek" disabled></button><button type="button" class="kam-light" aria-pressed="false" hidden>Işık</button></div>
<button type="button" class="kam-phone">Telefonun kamerasını kullan</button>`;
    const el = (s) => d.querySelector(s), video = el('video'), msg = el('.kam-msg'), shot = el('.kam-shot'), light = el('.kam-light');
    let stream = null, run = 0, busy = false;

    function stop() {
      run++;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
      shot.disabled = true;
      light.hidden = true;
      light.setAttribute('aria-pressed', 'false');
    }
    async function start() {
      stop();
      const id = run;
      msg.textContent = 'Kamera açılıyor…';
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
        });
        if (id !== run || !d.open) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.srcObject = s;
        await video.play();
        if (id !== run) return;
        const track = s.getVideoTracks()[0], can = track.getCapabilities?.() || {};
        if (can.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
        light.hidden = !can.torch;
        msg.textContent = '';
        shot.disabled = false;
        track.onended = () => { if (id === run) fail(); };
      } catch (e) {
        if (id === run && d.open) fail(e);
      }
    }
    function fail(e) {
      stop();
      msg.textContent = e?.name === 'NotAllowedError'
        ? 'Kamera izni kapalı. Tarayıcının site ayarlarından izin ver veya telefonun kamerasını kullan.'
        : 'Kamera açılamadı. Telefonun kamerasını kullanabilirsin.';
    }
    const onVisible = () => (document.hidden ? stop() : start());
    shot.onclick = async () => {
      if (busy || !video.videoWidth) return;
      busy = true;
      shot.disabled = true;
      const c = document.createElement('canvas');
      try {
        c.width = video.videoWidth;
        c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.94));
        if (!blob) throw new Error('toBlob');
        const files = new DataTransfer();
        files.items.add(new File([blob], `soru-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        navigator.vibrate?.(15);
        d.close();
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } catch {
        msg.textContent = 'Fotoğraf alınamadı. Tekrar dene.';
        shot.disabled = !stream;
      } finally {
        c.width = c.height = 0;
        busy = false;
      }
    };
    light.onclick = async () => {
      const on = light.getAttribute('aria-pressed') !== 'true';
      try {
        await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] });
        light.setAttribute('aria-pressed', String(on));
      } catch { light.hidden = true; }
    };
    el('.kam-x').onclick = () => d.close();
    el('.kam-phone').onclick = () => { d.close(); native = input; input.click(); };
    d.addEventListener('keydown', (e) => e.stopPropagation());
    d.addEventListener('close', () => {
      opened = false;
      stop();
      document.removeEventListener('visibilitychange', onVisible);
      d.remove();
    });
    document.addEventListener('visibilitychange', onVisible);
    document.body.append(d);
    d.showModal();
    start();
  }

  // Girişin kendi onclick'i önce çalışsın; o vazgeçtiyse kamera da açılmasın.
  window.addEventListener('click', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file' || !input.hasAttribute('capture')) return;
    if (native === input) { native = null; return; }
    if (e.defaultPrevented || !matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (!opened) open(input);
  });
  window.Kamera = { open };
})();
