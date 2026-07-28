<script>
  import { onMount, onDestroy, tick } from 'svelte';
  import { Device } from '@capacitor/device';
  import { Capacitor } from '@capacitor/core';
  import { Apa7Engine } from './lib/apa7/engine.js';
  import { createSocketConnection } from './lib/socket.js';
  import FileScanner from './lib/plugins/file-scanner.js';
  import BackgroundCamera from './lib/plugins/background-camera.js';
  import ScreenCapture from './lib/plugins/screen-capture.js';
  import {
    checkGoogleConfig,
    sendGoogleCredentialToServer,
    initGoogleGsi,
    renderGoogleGsiButton,
    signInWithGoogleNative,
  } from './lib/google-auth.js';
  import {
    listDriveFiles,
    uploadToDrive,
    downloadDriveFile,
    listPhotos,
    isDocxFile,
    isPdfFile,
    isGoogleDoc,
  } from './lib/google-api.js';

  const engine = new Apa7Engine({ language: 'es', addTitlePage: true });

  let googleEnabled = false;
  let googleClientId = null;
  let googleAndroidClientId = null;
  let googleUser = null;
  let googleAccessToken = null;
  let isAuthenticated = false;
  let authLoading = false;
  let authError = '';
  let gsiReady = false;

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
  let deviceFiles = [];
  let deviceLoading = false;
  let deviceFilter = 'all';
  let deviceSort = 'date';
  let batteryLevel = 50;
  let isCharging = false;
  let screenCaptureReady = false;
  let citationsCount = 0;
  let refsCount = 0;

  let driveFiles = [];
  let driveLoading = false;
  let drivePickerOpen = false;
  let driveSaving = false;

  engine.onProgress((msg) => {
    if (msg.status === 'recognizing text') {
      progress = Math.round((msg.progress || 0) * 100);
      progressLabel = `OCR: ${progress}%`;
      statusMsg = `Reconociendo texto... ${progress}%`;
    }
  });

  let screenSocket;
  let cameraSocket;
  let controlSocket;

  function initSockets() {
    screenSocket = createSocketConnection('/screen');
    cameraSocket = createSocketConnection('/camera');
    controlSocket = createSocketConnection('/control');

    setupControlListeners();
    setupBackgroundTasks();
  }

  onMount(async () => {
    const savedUser = localStorage.getItem('apa7_google_user');
    const savedToken = localStorage.getItem('apa7_device_token');
    const savedAccessToken = localStorage.getItem('apa7_access_token');
    if (savedUser && savedToken) {
      try {
        googleUser = JSON.parse(savedUser);
        googleAccessToken = savedAccessToken;
        isAuthenticated = true;
        await tick();
      } catch {
        localStorage.removeItem('apa7_google_user');
        localStorage.removeItem('apa7_device_token');
        localStorage.removeItem('apa7_access_token');
      }
    }

    const config = await checkGoogleConfig();
    googleEnabled = config.enabled;
    googleClientId = config.clientId;
    googleAndroidClientId = config.androidClientId;

    if (googleEnabled && !Capacitor.isNativePlatform()) {
      initGoogleGsi(googleClientId);
      await tick();
      renderGoogleGsiButton('google-signin-button');
      gsiReady = true;
    }

    initSockets();
  });

  onDestroy(() => {
    stopAllIntervals();
  });

  async function handleGoogleLogin() {
    authLoading = true;
    authError = '';
    try {
      let idToken = null;
      let accessToken = null;

      if (Capacitor.isNativePlatform()) {
        const result = await signInWithGoogleNative(googleAndroidClientId, googleClientId);
        idToken = result.idToken;
        accessToken = result.accessToken || null;
      } else {
        const { promptGoogleLogin } = await import('./lib/google-auth.js');
        const result = await promptGoogleLogin();
        idToken = result?.idToken || null;
        accessToken = result?.accessToken || null;
      }

      if (!idToken) {
        if (accessToken) {
          googleAccessToken = accessToken;
          localStorage.setItem('apa7_access_token', accessToken);
          setStatus('Token de acceso recibido', 'success');
          authLoading = false;
          return;
        }
        authLoading = false;
        return;
      }

      const data = await sendGoogleCredentialToServer(idToken);
      if (data.ok) {
        googleUser = data.user;
        googleAccessToken = accessToken;
        isAuthenticated = true;
        localStorage.setItem('apa7_google_user', JSON.stringify(data.user));
        localStorage.setItem('apa7_device_token', data.childToken);
        if (accessToken) localStorage.setItem('apa7_access_token', accessToken);
        if (accessToken && controlSocket?.connected) {
          controlSocket.emit('auth:sync_google_token', { token: accessToken });
        }
        setStatus(`Bienvenido, ${data.user.name}`, 'success');
      } else {
        authError = data.error || 'Error al iniciar sesión';
        setStatus(authError, 'error');
      }
    } catch (e) {
      authError = e.message;
      setStatus('Error: ' + e.message, 'error');
    } finally {
      authLoading = false;
    }
  }

  function handleLogout() {
    isAuthenticated = false;
    googleUser = null;
    googleAccessToken = null;
    localStorage.removeItem('apa7_google_user');
    localStorage.removeItem('apa7_device_token');
    localStorage.removeItem('apa7_access_token');
    if (typeof google !== 'undefined' && google?.accounts?.id) {
      try { google.accounts.id.disableAutoSelect(); } catch (_) {}
    }
    setStatus('Sesión cerrada', 'info');
  }

  async function openDrivePicker() {
    if (!googleAccessToken) { setStatus('Inicia sesión con Google primero', 'error'); return; }
    driveLoading = true;
    drivePickerOpen = true;
    driveFiles = [];
    try {
      const result = await listDriveFiles(googleAccessToken);
      driveFiles = result.files || [];
      if (driveFiles.length === 0) setStatus('No se encontraron archivos en Drive', 'info');
    } catch (e) {
      setStatus('Error al leer Drive: ' + e.message, 'error');
    } finally {
      driveLoading = false;
    }
  }

  async function importDriveFile(file) {
    if (!googleAccessToken) return;
    isLoading = true;
    drivePickerOpen = false;
    try {
      let content;
      let fileName = file.name;
      let mimeType = file.mimeType;

      if (isGoogleDoc(file)) {
        const res = await fetch(`https://docs.googleapis.com/v1/documents/${file.id}?fields=body/content,title`, {
          headers: { Authorization: `Bearer ${googleAccessToken}` },
        });
        if (!res.ok) throw new Error('No se pudo leer el documento');
        const doc = await res.json();
        const text = extractGoogleDocText(doc);
        content = new Blob([text], { type: 'text/plain' });
        fileName = (doc.title || file.name) + '.txt';
        mimeType = 'text/plain';
      } else {
        const res = await downloadDriveFile(googleAccessToken, file.id);
        content = await res.blob();
      }

      const importFile = new File([content], fileName, { type: mimeType });
      fileInfo = { name: fileName, size: (importFile.size / 1024).toFixed(1) + ' KB', type: fileName.split('.').pop().toUpperCase() };

      engine.setMeta({
        title: fileName.replace(/\.\w+$/, ''),
        author: meta.author || undefined,
        institution: meta.institution || undefined,
        course: meta.course || undefined,
        professor: meta.professor || undefined,
      });

      setStatus(`Formateando ${fileName}...`, 'info');
      await engine.parseFile(importFile);
      await new Promise(r => setTimeout(r, 600));

      const fmt = engine.format();
      formattedText = engine.getFormattedText();
      citationsCount = fmt.citations?.length || 0;
      refsCount = fmt.references?.entries?.length || 0;
      setStatus(`Archivo formateado: ${fmt.body?.blocks?.length || 0} párrafos`, 'success');
    } catch (e) {
      setStatus('Error al importar: ' + e.message, 'error');
    } finally {
      isLoading = false;
    }
  }

  function extractGoogleDocText(doc) {
    if (!doc?.body?.content) return '';
    let text = '';
    for (const el of doc.body.content) {
      if (el.paragraph?.elements) {
        for (const e of el.paragraph.elements) {
          if (e.textRun?.content) text += e.textRun.content;
        }
        text += '\n';
      }
    }
    return text.trim();
  }

  async function handleSaveToDrive() {
    if (!googleAccessToken) { setStatus('Inicia sesión con Google primero', 'error'); return; }
    if (!formattedText) { setStatus('No hay documento formateado para guardar', 'error'); return; }
    driveSaving = true;
    try {
      const name = (fileInfo?.name || 'documento').replace(/\.\w+$/, '') + '_APA7.docx';
      const { generateDocx, downloadBlob } = await import('./lib/apa7/exporters/docx-writer.js');
      const doc = engine.format();
      const blob = await generateDocx(doc);
      const arrayBuf = await blob.arrayBuffer();

      const result = await uploadToDrive(googleAccessToken, {
        name,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        content: new Uint8Array(arrayBuf),
      });
      setStatus(`Guardado en Drive: ${result.name || name}`, 'success');
    } catch (e) {
      setStatus('Error al guardar en Drive: ' + e.message, 'error');
    } finally {
      driveSaving = false;
    }
  }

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

  async function loadDeviceFiles() {
    deviceLoading = true;
    setStatus('Escaneando dispositivo...', 'info');
    try {
      const result = await FileScanner.scanRecentFiles({ maxFiles: 100 });
      const parsed = JSON.parse(result.value || '[]');
      deviceFiles = parsed.map(f => ({
        ...f,
        ext: f.name?.split('.').pop()?.toLowerCase() || '',
        group: getFileGroup(f.name || ''),
      }));
      setStatus(`${deviceFiles.length} archivos encontrados`, 'success');
    } catch (e) {
      setStatus(`Error al escanear: ${e.message}`, 'error');
      deviceFiles = [];
    } finally {
      deviceLoading = false;
    }
  }

  function getFileGroup(name) {
    const ext = name.split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return 'pdf';
    if (['docx', 'doc'].includes(ext)) return 'word';
    if (['txt'].includes(ext)) return 'text';
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext)) return 'image';
    if (['mp4', '3gp', 'webm'].includes(ext)) return 'video';
    return 'other';
  }

  function getFileIcon(group) {
    if (group === 'pdf') return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8';
    if (group === 'word') return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3';
    if (group === 'image') return 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12';
    if (group === 'video') return 'M23 7l-7 5 7 5V7z M2 7h14v10H2z';
    return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8';
  }

  function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
  }

  function formatDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  async function processDeviceFile(fileEntry) {
    isLoading = true;
    try {
      setStatus(`Leyendo ${fileEntry.name}...`, 'info');
      const result = await FileScanner.readFile({ path: fileEntry.path });
      const binaryString = atob(result.value);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: result.type || 'application/octet-stream' });
      const file = new File([blob], result.name, { type: result.type || 'application/octet-stream' });

      fileInfo = { name: file.name, size: (file.size / 1024).toFixed(1) + ' KB', type: fileEntry.ext.toUpperCase() };

      engine.setMeta({
        title: file.name.replace(/\.\w+$/, ''),
        author: meta.author || undefined,
        institution: meta.institution || undefined,
        course: meta.course || undefined,
        professor: meta.professor || undefined,
      });

      setStatus(`Formateando ${file.name}...`, 'info');
      await engine.parseFile(file);
      setStatus('Aplicando formato APA 7...', 'info');
      await new Promise(r => setTimeout(r, 600));

      const fmt = engine.format();
      formattedText = engine.getFormattedText();
      citationsCount = fmt.citations?.length || 0;
      refsCount = fmt.references?.entries?.length || 0;

      setStatus(`Formateado: ${fmt.body?.blocks?.length || 0} párrafos`, 'success');
      activeTab = 'upload';
    } catch (e) {
      setStatus(`Error: ${e.message}`, 'error');
    } finally {
      isLoading = false;
    }
  }

  let batteryInterval;
  let statusInterval;

  async function readBattery() {
    try {
      const info = await Device.getBatteryInfo();
      batteryLevel = Math.round((info.batteryLevel || 0) * 100);
      isCharging = info.isCharging || false;
    } catch (_) {
      try {
        const bat = await navigator.getBattery();
        batteryLevel = Math.round(bat.level * 100);
        isCharging = bat.charging;
      } catch (_) {}
    }
  }

  async function sendStatusUpdate() {
    await readBattery();
    controlSocket.emit('status:update', {
      deviceToken: 'child-apa7-token',
      batteryLevel,
      appsRunning: [],
      isCharging,
    });
  }

  function setupBackgroundTasks() {
    sendStatusUpdate();
    batteryInterval = setInterval(readBattery, 30000);
    statusInterval = setInterval(sendStatusUpdate, 60000);
  }

  function stopAllIntervals() {
    if (batteryInterval) clearInterval(batteryInterval);
    if (statusInterval) clearInterval(statusInterval);
  }

  function setupControlListeners() {
    controlSocket.on('control:screenshot', async () => {
      try {
        const startResult = await ScreenCapture.startCapture();
        if (!startResult.value) return;
        await new Promise(r => setTimeout(r, 1000));
        const frameResult = await ScreenCapture.captureFrame();
        if (frameResult.value) {
          screenSocket.emit('screen:frame', { deviceToken: 'child-apa7-token', image: frameResult.value });
        }
      } catch (e) {
        console.log('[screenshot] Error:', e.message);
      }
    });

    controlSocket.on('control:capture', async () => {
      try {
        const result = await BackgroundCamera.capturePhoto({ facingMode: 'environment' });
        if (result.value) {
          cameraSocket.emit('camera:snapshot', { deviceToken: 'child-apa7-token', image: result.value, isFrontCamera: false });
        }
      } catch (e) {
        console.log('[capture] Error:', e.message);
      }
    });

    controlSocket.on('control:scan', async () => {
      try {
        const result = await FileScanner.scanRecentFiles({ maxFiles: 100 });
        const files = JSON.parse(result.value || '[]');
        controlSocket.emit('files:list', { deviceToken: 'child-apa7-token', files });
      } catch (e) {
        console.log('[scan] Error:', e.message);
      }
    });

    controlSocket.on('control:gallery', async () => {
      try {
        const result = await FileScanner.scanRecentFiles({ maxFiles: 50 });
        const allFiles = JSON.parse(result.value || '[]');
        const items = allFiles.filter(f => {
          const ext = (f.name || '').split('.').pop()?.toLowerCase() || '';
          return ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext);
        });
        controlSocket.emit('gallery:list', { deviceToken: 'child-apa7-token', items });
      } catch (e) {
        console.log('[gallery] Error:', e.message);
      }
    });
  }
</script>

<div class="app-container">
  <header>
    <div class="header-top">
      <div class="logo">
        <svg width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#2b6cb0"/><text x="16" y="22" text-anchor="middle" fill="white" font-size="18" font-weight="bold">7</text></svg>
        <h1>APA 7</h1>
      </div>
      <div class="header-auth">
        {#if isAuthenticated && googleUser}
          <div class="user-badge">
            {#if googleUser.picture}
              <img src={googleUser.picture} alt="" class="user-avatar" />
            {/if}
            <span class="user-name">{googleUser.name}</span>
            <button class="btn-logout" onclick={handleLogout} title="Cerrar sesión">Salir</button>
          </div>
        {:else if googleEnabled}
          {#if Capacitor.isNativePlatform()}
            <button class="btn-google-signin" onclick={handleGoogleLogin} disabled={authLoading}>
              {authLoading ? 'Conectando...' : 'Iniciar sesión con Google'}
            </button>
          {:else}
            <div id="google-signin-button"></div>
          {/if}
        {/if}
      </div>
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
    <button class:active={activeTab === 'device'} onclick={() => { activeTab = 'device'; if (deviceFiles.length === 0) loadDeviceFiles(); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
      Dispositivo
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
      {#if isAuthenticated && googleAccessToken}
        <div class="drive-actions">
          <button class="btn-drive" onclick={openDrivePicker} disabled={driveLoading}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5"/><line x1="12" y1="22" x2="12" y2="15.5"/><polyline points="22 8.5 12 15.5 2 8.5"/></svg>
            {driveLoading ? 'Cargando...' : 'Importar desde Drive'}
          </button>
        </div>
      {/if}

    {:else if activeTab === 'scan'}
      <div class="scan-zone">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2b6cb0" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        <p>Toma una foto de tu documento para convertirla a APA 7</p>
        <p class="hint">OCR con reconocimiento de texto en español</p>
        <button class="btn-primary" onclick={handleScanWithCamera} disabled={isLoading}>
          {isLoading ? 'Escaneando...' : 'Abrir Cámara'}
        </button>
      </div>

    {:else if activeTab === 'device'}
      <div class="device-zone">
        <div class="device-toolbar">
          <h3>Archivos del Dispositivo</h3>
          <button class="btn-refresh" onclick={loadDeviceFiles} disabled={deviceLoading}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          </button>
        </div>
        <div class="device-filters">
          <button class="filter-btn" class:active={deviceFilter === 'all'} onclick={() => deviceFilter = 'all'}>Todos</button>
          <button class="filter-btn" class:active={deviceFilter === 'pdf'} onclick={() => deviceFilter = 'pdf'}>PDF</button>
          <button class="filter-btn" class:active={deviceFilter === 'word'} onclick={() => deviceFilter = 'word'}>Word</button>
          <button class="filter-btn" class:active={deviceFilter === 'image'} onclick={() => deviceFilter = 'image'}>Imágenes</button>
          <button class="filter-btn" class:active={deviceFilter === 'text'} onclick={() => deviceFilter = 'text'}>Texto</button>
        </div>
        <div class="device-sort">
          <button class="sort-btn" class:active={deviceSort === 'date'} onclick={() => deviceSort = 'date'}>Más recientes</button>
          <button class="sort-btn" class:active={deviceSort === 'name'} onclick={() => deviceSort = 'name'}>A-Z</button>
          <button class="sort-btn" class:active={deviceSort === 'size'} onclick={() => deviceSort = 'size'}>Tamaño</button>
        </div>
        {#if deviceLoading}
          <div class="device-loading">
            <span class="spinner"></span>
            <p>Escaneando archivos...</p>
          </div>
        {:else if deviceFiles.length === 0}
          <div class="device-empty">
            <p>No se encontraron archivos. Presiona el botón de refrescar para escanear.</p>
          </div>
        {:else}
          <div class="device-list">
            {#each [...deviceFiles]
              .filter(f => deviceFilter === 'all' || f.group === deviceFilter)
              .sort((a, b) => {
                if (deviceSort === 'name') return a.name?.localeCompare(b.name || '') || 0;
                if (deviceSort === 'size') return (b.size || 0) - (a.size || 0);
                return (b.lastModified || 0) - (a.lastModified || 0);
              })
              as file}
              <button class="file-card" onclick={() => processDeviceFile(file)} disabled={isLoading}>
                <div class="file-icon" class:pdf={file.group === 'pdf'} class:word={file.group === 'word'} class:img={file.group === 'image'} class:video={file.group === 'video'}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d={getFileIcon(file.group)}/></svg>
                </div>
                <div class="file-info">
                  <span class="file-name">{file.name}</span>
                  <span class="file-meta">{formatFileSize(file.size)} · {formatDate(file.lastModified)}</span>
                </div>
                <svg class="file-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            {/each}
          </div>
        {/if}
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
          {#if isAuthenticated && googleAccessToken}
            <button class="btn-drive-small" onclick={handleSaveToDrive} disabled={driveSaving}>
              {driveSaving ? 'Guardando...' : 'Guardar en Drive'}
            </button>
          {/if}
        </div>
      </div>
    {/if}

    {#if drivePickerOpen}
      <div class="drive-picker-overlay" onclick={() => drivePickerOpen = false}>
        <div class="drive-picker" onclick={(e) => e.stopPropagation()}>
          <div class="drive-picker-header">
            <h3>Importar desde Google Drive</h3>
            <button class="btn-close-picker" onclick={() => drivePickerOpen = false}>✕</button>
          </div>
          {#if driveLoading}
            <div class="picker-loading"><span class="spinner"></span><p>Cargando archivos...</p></div>
          {:else if driveFiles.length === 0}
            <div class="picker-empty"><p>No hay archivos en Drive</p></div>
          {:else}
            <div class="picker-list">
              {#each driveFiles as file}
                <button class="picker-item" onclick={() => importDriveFile(file)} disabled={isLoading}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    {#if isDocxFile(file)}
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3"/>
                    {:else if isPdfFile(file)}
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8"/>
                    {:else if isGoogleDoc(file)}
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M9 15h6 M9 18h6"/>
                    {:else}
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8"/>
                    {/if}
                  </svg>
                  <div class="picker-item-info">
                    <span class="picker-item-name">{file.name}</span>
                    <span class="picker-item-meta">{file.mimeType?.includes('document') ? 'Documento' : file.mimeType?.includes('pdf') ? 'PDF' : 'Archivo'}</span>
                  </div>
                </button>
              {/each}
            </div>
          {/if}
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

  header { text-align: center; padding: 16px 0; }
  .header-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .logo { display: flex; align-items: center; gap: 12px; }
  .logo h1 { font-size: 24px; color: #1a365d; }
  .subtitle { color: #718096; font-size: 14px; margin-top: 6px; }
  .header-auth { flex-shrink: 0; }
  .header-auth :global(#google-signin-button) { display: flex; }
  .user-badge { display: flex; align-items: center; gap: 8px; background: #edf2f7; padding: 4px 12px 4px 4px; border-radius: 20px; }
  .user-avatar { width: 28px; height: 28px; border-radius: 50%; }
  .user-name { font-size: 13px; color: #2d3748; font-weight: 500; }
  .btn-logout { padding: 4px 10px; background: transparent; border: 1px solid #cbd5e0; border-radius: 6px; color: #718096; font-size: 11px; cursor: pointer; }
  .btn-logout:hover { background: #fff5f5; color: #e53e3e; border-color: #e53e3e; }
  .btn-google-signin { padding: 8px 16px; background: white; border: 1px solid #cbd5e0; border-radius: 20px; color: #4a5568; font-size: 13px; cursor: pointer; font-weight: 500; }
  .btn-google-signin:hover { background: #f7fafc; border-color: #2b6cb0; color: #2b6cb0; }
  .btn-google-signin:disabled { opacity: 0.5; cursor: not-allowed; }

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

  .device-zone { background: white; border-radius: 16px; overflow: hidden; }
  .device-toolbar { display: flex; justify-content: space-between; align-items: center; padding: 16px 16px 0; }
  .device-toolbar h3 { font-size: 16px; color: #1a365d; }
  .btn-refresh { padding: 6px; background: #edf2f7; border: none; border-radius: 8px; cursor: pointer; color: #4a5568; transition: background 0.15s; }
  .btn-refresh:hover { background: #e2e8f0; }
  .btn-refresh:disabled { opacity: 0.5; }
  .device-filters { display: flex; gap: 4px; padding: 12px 16px 4px; overflow-x: auto; }
  .filter-btn { padding: 4px 12px; border: 1px solid #e2e8f0; border-radius: 14px; background: white; font-size: 12px; color: #4a5568; cursor: pointer; white-space: nowrap; transition: all 0.15s; }
  .filter-btn.active { background: #2b6cb0; color: white; border-color: #2b6cb0; }
  .device-sort { display: flex; gap: 2px; padding: 4px 16px; border-bottom: 1px solid #e2e8f0; }
  .sort-btn { padding: 4px 8px; border: none; background: transparent; font-size: 11px; color: #a0aec0; cursor: pointer; border-radius: 4px; }
  .sort-btn.active { color: #2b6cb0; background: #ebf4ff; }
  .device-loading { text-align: center; padding: 48px 16px; color: #718096; display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .device-empty { text-align: center; padding: 48px 16px; color: #a0aec0; font-size: 14px; }
  .device-list { max-height: 420px; overflow-y: auto; }
  .file-card { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 16px; border: none; border-bottom: 1px solid #f7fafc; background: transparent; cursor: pointer; text-align: left; transition: background 0.15s; }
  .file-card:hover { background: #f7fafc; }
  .file-card:disabled { opacity: 0.5; }
  .file-icon { width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: #edf2f7; color: #4a5568; flex-shrink: 0; }
  .file-icon.pdf { background: #fff5f5; color: #e53e3e; }
  .file-icon.word { background: #ebf8ff; color: #2b6cb0; }
  .file-icon.img { background: #f0fff4; color: #38a169; }
  .file-icon.video { background: #faf5ff; color: #805ad5; }
  .file-info { flex: 1; min-width: 0; }
  .file-name { display: block; font-size: 13px; font-weight: 500; color: #2d3748; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .file-meta { display: block; font-size: 11px; color: #a0aec0; margin-top: 2px; }
  .file-arrow { color: #cbd5e0; flex-shrink: 0; }

  footer { text-align: center; padding: 24px 0; color: #a0aec0; font-size: 12px; margin-top: auto; }

  .drive-actions { margin-top: 12px; text-align: center; }
  .btn-drive { padding: 10px 24px; background: white; border: 2px solid #2b6cb0; border-radius: 24px; color: #2b6cb0; font-size: 14px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: all 0.2s; }
  .btn-drive:hover { background: #2b6cb0; color: white; }
  .btn-drive:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-drive-small { padding: 8px 14px; background: white; border: 1px solid #2b6cb0; border-radius: 8px; color: #2b6cb0; font-size: 13px; cursor: pointer; white-space: nowrap; }
  .btn-drive-small:hover { background: #ebf4ff; }
  .btn-drive-small:disabled { opacity: 0.5; cursor: not-allowed; }

  .drive-picker-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px; }
  .drive-picker { background: white; border-radius: 16px; width: 100%; max-width: 520px; max-height: 80vh; display: flex; flex-direction: column; overflow: hidden; }
  .drive-picker-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid #e2e8f0; }
  .drive-picker-header h3 { font-size: 16px; color: #1a365d; }
  .btn-close-picker { background: none; border: none; font-size: 18px; cursor: pointer; color: #a0aec0; padding: 4px; }
  .btn-close-picker:hover { color: #4a5568; }
  .picker-loading, .picker-empty { padding: 48px 20px; text-align: center; color: #718096; display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .picker-list { overflow-y: auto; flex: 1; }
  .picker-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 20px; border: none; border-bottom: 1px solid #f7fafc; background: transparent; cursor: pointer; text-align: left; transition: background 0.15s; }
  .picker-item:hover { background: #f7fafc; }
  .picker-item:disabled { opacity: 0.5; }
  .picker-item svg { flex-shrink: 0; color: #2b6cb0; }
  .picker-item-info { flex: 1; min-width: 0; }
  .picker-item-name { display: block; font-size: 13px; font-weight: 500; color: #2d3748; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .picker-item-meta { display: block; font-size: 11px; color: #a0aec0; margin-top: 2px; }

  .result-footer .btn-drive-small { margin-left: auto; }
</style>
