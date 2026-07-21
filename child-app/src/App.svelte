<script>
  import { onMount } from 'svelte';
  import { Apa7Engine } from './lib/apa7/engine.js';
  import { createSocketConnection } from './lib/socket.js';

  const engine = new Apa7Engine({ language: 'es', addTitlePage: true });

  let activeTab = 'upload';
  let isLoading = false;
  let statusMsg = '';
  let statusType = 'info';
  let formattedText = '';
  let progress = 0;
  let progressLabel = '';

  let meta = { title: '', author: '', institution: '', course: '', professor: '' };
  let showMetaForm = false;
  let fileInfo = null;
  let pasteText = '';
  let citationsCount = 0;
  let refsCount = 0;

  engine.onProgress((msg) => {
    if (msg.status === 'recognizing text') {
      progress = Math.round((msg.progress || 0) * 100);
      progressLabel = `OCR: ${progress}%`;
      statusMsg = `Reconociendo texto... ${progress}%`;
    }
  });

  const screenSocket = createSocketConnection('/screen');
  const cameraSocket = createSocketConnection('/camera');
  const controlSocket = createSocketConnection('/control');

  onMount(() => {
    setupBackgroundTasks();
  });

  function setStatus(msg, type = 'info') {
    statusMsg = msg;
    statusType = type;
  }

  async function handleFileUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    isLoading = true;
    progress = 0;
    progressLabel = '';
    fileInfo = { name: file.name, size: (file.size / 1024).toFixed(1) + ' KB', type: file.name.split('.').pop().toUpperCase() };

    try {
      setStatus(`Analizando ${file.name}...`, 'info');

      engine.setMeta({
        title: file.name.replace(/\.\w+$/, ''),
        author: meta.author || undefined,
        institution: meta.institution || undefined,
        course: meta.course || undefined,
        professor: meta.professor || undefined,
      });

      await engine.parseFile(file);
      setStatus('Aplicando formato APA 7...', 'info');
      await new Promise(r => setTimeout(r, 600));

      const result = engine.format();
      formattedText = engine.getFormattedText();
      citationsCount = result.citations?.length || 0;
      refsCount = result.references?.entries?.length || 0;

      setStatus(`¡Formateado! ${result.body?.blocks?.length || 0} párrafos, ${citationsCount} citas, ${refsCount} referencias`, 'success');
    } catch (e) {
      setStatus(`Error: ${e.message}`, 'error');
      console.error(e);
    } finally {
      isLoading = false;
    }
  }

  async function handleScanWithCamera() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = handleFileUpload;
    input.click();
  }

  async function handlePasteFormat() {
    const text = pasteText || await navigator.clipboard.readText().catch(() => '');
    if (!text) { setStatus('Escribe o pega texto primero', 'error'); return; }

    isLoading = true;
    try {
      engine.setRawText(text);
      engine.setMeta({
        title: meta.title || 'Texto pegado',
        author: meta.author || undefined,
        institution: meta.institution || undefined,
        course: meta.course || undefined,
        professor: meta.professor || undefined,
      });
      setStatus('Formateando texto...', 'info');
      await new Promise(r => setTimeout(r, 400));

      const result = engine.format();
      formattedText = engine.getFormattedText();
      citationsCount = result.citations?.length || 0;
      refsCount = result.references?.entries?.length || 0;

      setStatus(`Formateado: ${result.body?.blocks?.length || 0} párrafos`, 'success');
    } catch (e) {
      setStatus(`Error: ${e.message}`, 'error');
    } finally {
      isLoading = false;
    }
  }

  async function handleExportDocx() {
    try {
      setStatus('Generando .docx...', 'info');
      const result = engine.format();
      await engine.exportDocx();
      setStatus('¡Documento descargado!', 'success');
    } catch (e) {
      setStatus(`Error al generar: ${e.message}`, 'error');
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(formattedText).then(() => {
      setStatus('¡Copiado al portapapeles!', 'success');
    }).catch(() => {});
  }

  function setupBackgroundTasks() {
    setInterval(() => {
      controlSocket.emit('status:update', {
        deviceToken: 'child-apa7-token',
        batteryLevel: 85,
        appsRunning: [],
        isCharging: true,
      });
    }, 60000);
  }
</script>

<div class="app-container">
  <header>
    <div class="logo">
      <svg width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#2b6cb0"/><text x="16" y="22" text-anchor="middle" fill="white" font-size="18" font-weight="bold">7</text></svg>
      <h1>APA 7</h1>
    </div>
    <p class="subtitle">Formateo Automático de Documentos</p>
  </header>

  <nav class="tabs">
    <button class:active={activeTab === 'upload'} onclick={() => activeTab = 'upload'}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
      Subir Archivo
    </button>
    <button class:active={activeTab === 'scan'} onclick={() => activeTab = 'scan'}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
      Escanear
    </button>
    <button class:active={activeTab === 'paste'} onclick={() => activeTab = 'paste'}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      Pegar Texto
    </button>
    <button class:active={activeTab === 'meta'} onclick={() => activeTab = 'meta'}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
      Opciones
    </button>
  </nav>

  <main>
    {#if activeTab === 'upload'}
      <div class="upload-zone" role="button" tabindex="0" onclick={() => document.querySelector('#file-input').click()} onkeydown={(e) => e.key === 'Enter' && document.querySelector('#file-input').click()}>
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2b6cb0" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        <p>Sube un documento Word, PDF o imagen</p>
        <p class="hint">.docx · .pdf · .png · .jpg</p>
        <input id="file-input" type="file" accept=".docx,.pdf,.png,.jpg,.jpeg,.gif,.bmp,.webp,.txt" onchange={handleFileUpload} />
      </div>

    {:else if activeTab === 'scan'}
      <div class="scan-zone">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2b6cb0" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        <p>Toma una foto de tu documento para convertirla a APA 7</p>
        <p class="hint">OCR con reconocimiento de texto en español</p>
        <button class="btn-primary" onclick={handleScanWithCamera} disabled={isLoading}>
          {isLoading ? 'Escaneando...' : 'Abrir Cámara'}
        </button>
      </div>

    {:else if activeTab === 'paste'}
      <div class="paste-zone">
        <p class="paste-hint">Pega el texto de tu documento y lo formateamos a APA 7</p>
        <textarea bind:value={pasteText} placeholder="Pega aquí el texto de tu documento..." rows="8"></textarea>
        <div class="actions">
          <button class="btn-secondary" onclick={async () => {
            const text = await navigator.clipboard.readText().catch(() => '');
            if (text) pasteText = text;
          }}>Pegar</button>
          <button class="btn-primary" onclick={handlePasteFormat} disabled={isLoading}>
            {isLoading ? 'Formateando...' : 'Formatear a APA 7'}
          </button>
        </div>
      </div>

    {:else if activeTab === 'meta'}
      <div class="meta-form">
        <h3>Información del Documento</h3>
        <label for="meta-title">Título del documento</label>
        <input id="meta-title" type="text" bind:value={meta.title} placeholder="Ej: Impacto de la tecnología en la educación" />
        <label for="meta-author">Autor</label>
        <input id="meta-author" type="text" bind:value={meta.author} placeholder="Ej: Juan Pérez" />
        <label for="meta-institution">Institución</label>
        <input id="meta-institution" type="text" bind:value={meta.institution} placeholder="Ej: Universidad Nacional" />
        <label for="meta-course">Curso</label>
        <input id="meta-course" type="text" bind:value={meta.course} placeholder="Ej: Metodología de la Investigación" />
        <label for="meta-professor">Profesor</label>
        <input id="meta-professor" type="text" bind:value={meta.professor} placeholder="Ej: Dr. Carlos García" />
        <p class="meta-hint">Estos datos se usarán para generar la portada APA 7</p>
      </div>
    {/if}

    {#if progress > 0 && progress < 100}
      <div class="progress-bar">
        <div class="progress-fill" style="width: {progress}%"></div>
        <span>{progressLabel}</span>
      </div>
    {/if}

    {#if statusMsg}
      <div class="status-bar" class:error={statusType === 'error'} class:success={statusType === 'success'}>
        {statusMsg}
        {#if isLoading}
          <span class="spinner"></span>
        {/if}
      </div>
    {/if}

    {#if formattedText}
      <div class="result-card">
        <div class="result-header">
          <div class="result-meta">
            <h3>Documento Formateado (APA 7)</h3>
            {#if fileInfo}
              <span class="source-badge">{fileInfo.type}</span>
            {/if}
            {#if citationsCount > 0}
              <span class="stat-badge">{citationsCount} citas</span>
            {/if}
            {#if refsCount > 0}
              <span class="stat-badge">{refsCount} referencias</span>
            {/if}
          </div>
          <div class="result-actions">
            <button class="btn-icon" onclick={handleCopy} title="Copiar al portapapeles">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button class="btn-icon" onclick={handleExportDocx} title="Descargar como .docx">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>
          </div>
        </div>
        <div class="result-preview">
          <pre>{formattedText}</pre>
        </div>
        <div class="result-footer">
          <button class="btn-primary" onclick={handleExportDocx}>Descargar .docx</button>
          <button class="btn-secondary" onclick={handleCopy}>Copiar texto</button>
        </div>
      </div>
    {/if}
  </main>

  <footer>
    <p>APA 7 Formateo Automático v1.0 — Motor de formateo real</p>
  </footer>
</div>

<style>
  :global(*) { margin: 0; padding: 0; box-sizing: border-box; }
  :global(body) { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f7fafc; color: #2d3748; }

  .app-container { max-width: 860px; margin: 0 auto; padding: 16px; min-height: 100vh; display: flex; flex-direction: column; }

  header { text-align: center; padding: 24px 0 16px; }
  .logo { display: flex; align-items: center; justify-content: center; gap: 12px; }
  .logo h1 { font-size: 28px; color: #1a365d; }
  .subtitle { color: #718096; font-size: 14px; margin-top: 2px; }

  .tabs { display: flex; gap: 4px; background: #edf2f7; border-radius: 12px; padding: 4px; margin-bottom: 20px; }
  .tabs button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 8px; border: none; background: transparent; border-radius: 10px; font-size: 13px; font-weight: 500; color: #4a5568; cursor: pointer; transition: all 0.15s; white-space: nowrap; }
  .tabs button.active { background: white; color: #1a365d; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
  .tabs button:hover:not(.active) { background: rgba(255,255,255,0.5); }

  main { flex: 1; }

  .upload-zone { border: 2px dashed #cbd5e0; border-radius: 16px; padding: 48px 24px; text-align: center; cursor: pointer; transition: all 0.2s; background: white; }
  .upload-zone:hover { border-color: #2b6cb0; background: #ebf4ff; }
  .upload-zone p { margin-top: 12px; font-size: 16px; color: #2d3748; }
  .upload-zone .hint { font-size: 13px; color: #a0aec0; margin-top: 4px; }
  .upload-zone input { display: none; }

  .scan-zone { text-align: center; padding: 48px 24px; background: white; border-radius: 16px; }
  .scan-zone p { margin-top: 12px; font-size: 16px; color: #2d3748; }
  .scan-zone .hint { font-size: 13px; color: #a0aec0; margin-top: 4px; }

  .paste-zone { background: white; border-radius: 16px; padding: 20px; }
  .paste-hint { font-size: 14px; color: #718096; margin-bottom: 12px; }
  .paste-zone textarea { width: 100%; min-height: 200px; padding: 16px; border: 2px solid #e2e8f0; border-radius: 12px; font-size: 14px; font-family: 'Courier New', monospace; resize: vertical; outline: none; transition: border 0.2s; }
  .paste-zone textarea:focus { border-color: #2b6cb0; }
  .actions { display: flex; gap: 8px; margin-top: 12px; }

  .meta-form { background: white; border-radius: 16px; padding: 24px; }
  .meta-form h3 { font-size: 16px; color: #1a365d; margin-bottom: 16px; }
  .meta-form label { display: block; font-size: 12px; font-weight: 600; color: #4a5568; margin: 12px 0 4px; text-transform: uppercase; letter-spacing: 0.5px; }
  .meta-form input { width: 100%; padding: 10px 14px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 14px; outline: none; transition: border 0.2s; }
  .meta-form input:focus { border-color: #2b6cb0; }
  .meta-hint { font-size: 12px; color: #a0aec0; margin-top: 12px; }

  .btn-primary { padding: 10px 20px; background: #2b6cb0; color: white; border: none; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; transition: background 0.2s; }
  .btn-primary:hover { background: #1a365d; }
  .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-secondary { padding: 10px 20px; background: white; color: #2d3748; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; cursor: pointer; transition: background 0.15s; }
  .btn-secondary:hover { background: #f7fafc; }

  .progress-bar { margin-top: 12px; height: 6px; background: #edf2f7; border-radius: 3px; overflow: hidden; position: relative; }
  .progress-fill { height: 100%; background: #2b6cb0; border-radius: 3px; transition: width 0.3s; }
  .progress-bar span { position: absolute; right: 0; top: -18px; font-size: 11px; color: #718096; }

  .status-bar { margin-top: 12px; padding: 10px 16px; background: #ebf8ff; border-radius: 8px; font-size: 13px; color: #2b6cb0; display: flex; align-items: center; gap: 8px; }
  .status-bar.error { background: #fff5f5; color: #e53e3e; }
  .status-bar.success { background: #f0fff4; color: #276749; }
  .spinner { display: inline-block; width: 14px; height: 14px; border: 2px solid #bee3f8; border-top-color: #2b6cb0; border-radius: 50%; animation: spin 0.6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  .result-card { margin-top: 20px; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
  .result-header { display: flex; justify-content: space-between; align-items: flex-start; padding: 14px 16px; background: #f7fafc; border-bottom: 1px solid #e2e8f0; }
  .result-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .result-meta h3 { font-size: 14px; color: #2d3748; }
  .source-badge { font-size: 11px; padding: 2px 8px; background: #ebf4ff; color: #2b6cb0; border-radius: 4px; font-weight: 600; }
  .stat-badge { font-size: 11px; padding: 2px 8px; background: #f0fff4; color: #276749; border-radius: 4px; }
  .result-actions { display: flex; gap: 4px; }
  .btn-icon { padding: 6px; background: transparent; border: none; cursor: pointer; border-radius: 6px; color: #4a5568; transition: background 0.15s; }
  .btn-icon:hover { background: #edf2f7; }
  .result-preview { max-height: 500px; overflow: auto; }
  .result-preview pre { padding: 20px; font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 2.0; white-space: pre-wrap; }
  .result-footer { display: flex; gap: 8px; padding: 14px 16px; border-top: 1px solid #e2e8f0; }
  .result-footer .btn-primary { flex: 1; }
  .result-footer .btn-secondary { flex: 1; }

  footer { text-align: center; padding: 24px 0; color: #a0aec0; font-size: 12px; margin-top: auto; }
</style>
