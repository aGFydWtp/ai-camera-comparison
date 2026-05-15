import { Hono } from 'hono'

const app = new Hono()

app.get('/', (c) => {
  // Cloudflare Edge が自動でキャッシュ。デプロイは最大 5 分で全リージョンに反映される
  c.header('cache-control', 'public, max-age=300, s-maxage=300')
  c.header('content-type', 'text/html; charset=utf-8')
  return c.body(PAGE)
})

export default app

const PAGE = `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<title>AI Camera Assistant Comparison</title>
<style>
  :root { color-scheme: dark; }
  html, body { margin:0; padding:0; background:#0a0a0a; color:#fff;
               font-family: -apple-system, system-ui, "Segoe UI", sans-serif;
               -webkit-font-smoothing: antialiased; }
  .toolbar { display:flex; gap:12px; align-items:center;
             padding:14px 18px; border-bottom: 1px solid #1c1c1c;
             backdrop-filter: blur(10px); }
  .file-name { flex:1; min-width:0; color:#888; font-size:13px;
               white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  input[type=file] { display:none; }
  .btn { display:inline-flex; align-items:center; gap:8px;
         background: transparent; color:#fff;
         border: 1.5px solid rgba(255,255,255,0.25);
         padding: 9px 18px; font: 500 14px/1 inherit;
         cursor: pointer; border-radius: 999px;
         transition: border-color .15s, background-color .15s;
         user-select: none; }
  .btn:hover { border-color:#fff; background: rgba(255,255,255,0.06); }
  .btn svg { width:16px; height:16px; }
  .btn-primary { background:#fff; color:#000; border-color:#fff; font-weight:600; }
  .btn-primary:hover { background:#e5e5e5; border-color:#e5e5e5; }
  .btn-primary:disabled { opacity:.25; cursor:not-allowed;
                          background:#fff; border-color:#fff; }
  .privacy-note { padding: 8px 18px 0; color:#666; font-size: 11px; line-height: 1.5; }
  .privacy-note .ja, .privacy-note .en { display:block; }
  .dropzone { display:flex; align-items:center; justify-content:center;
              margin: 16px 18px 24px; padding: 56px 24px;
              border: 1.5px dashed rgba(255,255,255,0.18);
              border-radius: 16px; text-align:center;
              transition: border-color .15s, background-color .15s; }
  .dropzone.drag-active { border-color:#fff; background: rgba(255,255,255,0.04); }
  .dropzone.hidden { display:none; }
  .dz-title { font-size: 17px; font-weight: 600; margin: 12px 0 4px; }
  .dz-sub { font-size: 13px; color:#777; }
  .dz-icon { color:#444; margin-bottom: 4px; }
  .stage { padding: 8px; }
  #canvas { display:block; width:100%; height:auto; background:#000;
            border-radius: 8px; }
</style>
</head>
<body>
  <div class="toolbar">
    <label for="file" class="btn" id="pickBtn">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2"/>
        <circle cx="12" cy="12" r="3.5"/>
      </svg>
      <span id="pickLabel">画像を選択</span>
    </label>
    <input type="file" id="file" accept="image/jpeg,image/png,image/webp">
    <span class="file-name" id="fileName"></span>
    <button id="share" class="btn btn-primary" disabled>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/>
        <polyline points="16 6 12 2 8 6"/>
        <line x1="12" y1="2" x2="12" y2="15"/>
      </svg>
      Share
    </button>
  </div>
  <p class="privacy-note">
    <span class="ja">画像はお使いの端末内でのみ処理され、サーバーには送信されません。</span>
    <span class="en">All processing happens on your device. Images are never uploaded to a server.</span>
  </p>
  <div class="dropzone" id="dropzone">
    <div>
      <div class="dz-icon">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="1.5"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
      </div>
      <div class="dz-title">画像をドロップ または 選択</div>
      <div class="dz-sub">JPEG / PNG / WebP</div>
    </div>
  </div>
  <div class="stage">
    <canvas id="canvas" width="0" height="0"></canvas>
  </div>
  <script>
    const fileInput = document.getElementById('file');
    const shareBtn  = document.getElementById('share');
    const canvas    = document.getElementById('canvas');
    const ctx       = canvas.getContext('2d', { willReadFrequently: true });
    const fileName  = document.getElementById('fileName');
    const pickLabel = document.getElementById('pickLabel');
    const dropzone  = document.getElementById('dropzone');

    // CSS filter "brightness(B) contrast(C) saturate(S)" 相当をピクセル毎に適用
    // iOS Safari 17.4 未満で ctx.filter が動かない問題への対策
    function applyExposure(d, B, C, S) {
      const cMid = 127.5;
      const len = d.length;
      for (let i = 0; i < len; i += 4) {
        let r = d[i] * B, g = d[i+1] * B, b = d[i+2] * B;
        r = (r - cMid) * C + cMid;
        g = (g - cMid) * C + cMid;
        b = (b - cMid) * C + cMid;
        const gray = r * 0.299 + g * 0.587 + b * 0.114;
        r = gray + (r - gray) * S;
        g = gray + (g - gray) * S;
        b = gray + (b - gray) * S;
        d[i]   = r < 0 ? 0 : r > 255 ? 255 : r;
        d[i+1] = g < 0 ? 0 : g > 255 ? 255 : g;
        d[i+2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
    }

    let lastBlob = null;

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) processFile(file);
    });

    // Drag & drop (window 全体)
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      dragDepth++;
      dropzone.classList.add('drag-active');
    });
    window.addEventListener('dragover', (e) => { e.preventDefault(); });
    window.addEventListener('dragleave', () => {
      if (--dragDepth <= 0) { dragDepth = 0; dropzone.classList.remove('drag-active'); }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropzone.classList.remove('drag-active');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) processFile(file);
    });

    async function processFile(file) {
      shareBtn.disabled = true;
      lastBlob = null;
      fileName.textContent = file.name;

      let bitmap;
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (e) {
        fileName.textContent = '';
        alert('この画像形式は読み込めませんでした (JPEG / PNG / WebP を使ってください)');
        return;
      }

      dropzone.classList.add('hidden');
      pickLabel.textContent = '画像を変更';

      const pad = Math.max(8, Math.round(bitmap.width * 0.01));
      const gap = pad;
      const outW = bitmap.width * 2 + gap + pad * 2;
      const outH = bitmap.height + pad * 2;
      canvas.width = outW;
      canvas.height = outH;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, outW, outH);

      ctx.filter = 'none';
      ctx.drawImage(bitmap, pad, pad);

      // 右側: ピクセル直接処理で露出を飛ばす
      // (iOS Safari 17.4 未満は ctx.filter 非対応なので、互換性のため getImageData を使う)
      ctx.drawImage(bitmap, pad + bitmap.width + gap, pad);
      const right = ctx.getImageData(pad + bitmap.width + gap, pad,
                                     bitmap.width, bitmap.height);
      applyExposure(right.data, 2.5, 0.7, 0.7);
      ctx.putImageData(right, pad + bitmap.width + gap, pad);
      const fontSize = Math.round(bitmap.width * 0.045);
      ctx.fillStyle = '#fff';
      ctx.font = '600 ' + fontSize + 'px system-ui, -apple-system, "Helvetica Neue", sans-serif';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = fontSize * 0.25;
      ctx.shadowOffsetY = 1;
      const labelY = pad + fontSize * 0.6;
      ctx.fillText('Original',
        pad + bitmap.width / 2, labelY);
      ctx.fillText('AI Camera Assistant',
        pad + bitmap.width + gap + bitmap.width / 2, labelY);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (bitmap.close) bitmap.close();

      lastBlob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
      shareBtn.disabled = !lastBlob;
    }

    shareBtn.addEventListener('click', async () => {
      if (!lastBlob) return;
      const file = new File([lastBlob], 'ai-camera-assistant.jpg', { type: 'image/jpeg' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'AI Camera Assistant',
            text:  'Original vs AI Camera Assistant',
          });
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }

      const url = URL.createObjectURL(lastBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ai-camera-assistant.jpg';
      a.click();
      URL.revokeObjectURL(url);
    });
  </script>
</body></html>`
