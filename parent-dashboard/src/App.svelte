<script>
  import { onMount } from 'svelte';
  import { createParentSocket } from './lib/socket.js';

  let activeView = 'dashboard';
  let isLoggedIn = false;
  let password = '';
  let loginError = '';

  let deviceStatus = { isOnline: false, batteryLevel: null, lastSeen: null, isCharging: false };
  let screenImage = null;
  let cameraImage = null;
  let fileList = [];
  let galleryItems = [];
  let selectedGalleryImage = null;
  let driveFiles = [];
  let photosItems = [];
  let driveError = '';
  let photosError = '';
  let lastAction = '';
  let actionLoading = false;

  let screenSocket;
  let cameraSocket;
  let controlSocket;

  onMount(() => {
    screenSocket = createParentSocket('/screen');
    cameraSocket = createParentSocket('/camera');
    controlSocket = createParentSocket('/control');

    screenSocket.on('screen:frame', (data) => {
      screenImage = data.image;
      lastAction = '';
      actionLoading = false;
    });

    cameraSocket.on('camera:snapshot', (data) => {
      cameraImage = data.image;
      lastAction = '';
      actionLoading = false;
    });

    controlSocket.on('status:update', (data) => {
      deviceStatus = {
        ...deviceStatus,
        batteryLevel: data.batteryLevel,
        isCharging: data.isCharging,
        isOnline: true,
        lastSeen: new Date(),
      };
    });

    controlSocket.on('files:list', (data) => {
      fileList = data.files || [];
      lastAction = '';
      actionLoading = false;
    });

    controlSocket.on('gallery:list', (data) => {
      galleryItems = data.items || [];
      lastAction = '';
      actionLoading = false;
    });

    controlSocket.on('drive:result', (data) => {
      if (data.error) { driveError = data.error; driveFiles = []; }
      else { driveFiles = data.files || []; driveError = ''; }
      lastAction = '';
      actionLoading = false;
    });

    controlSocket.on('photos:result', (data) => {
      if (data.error) { photosError = data.error; photosItems = []; }
      else { photosItems = data.items || []; photosError = ''; }
      lastAction = '';
      actionLoading = false;
    });

    controlSocket.on('disconnect', () => {
      deviceStatus = { ...deviceStatus, isOnline: false };
    });
  });

  async function handleLogin() {
    try {
      const res = await fetch('/api/auth/parent/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (data.ok) {
        isLoggedIn = true;
        loginError = '';
      } else {
        loginError = 'Contraseña incorrecta';
      }
    } catch (e) {
      loginError = 'Error de conexión con el servidor';
    }
  }

  function emitControl(event) {
    controlSocket.emit(event, { deviceToken: 'child-apa7-token' });
  }

  function requestScreenshot() {
    actionLoading = true;
    lastAction = 'screenshot';
    screenImage = null;
    emitControl('control:screenshot');
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 15000);
  }

  function requestCameraCapture() {
    actionLoading = true;
    lastAction = 'capture';
    cameraImage = null;
    emitControl('control:capture');
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 15000);
  }

  function requestFileScan() {
    actionLoading = true;
    lastAction = 'scan';
    fileList = [];
    emitControl('control:scan');
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 20000);
  }

  function requestGallery() {
    actionLoading = true;
    lastAction = 'gallery';
    galleryItems = [];
    emitControl('control:gallery');
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 20000);
  }

  function requestDriveFiles() {
    actionLoading = true;
    lastAction = 'drive';
    driveFiles = [];
    driveError = '';
    controlSocket.emit('drive:list', { deviceToken: 'child-apa7-token' });
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 15000);
  }

  function requestPhotos() {
    actionLoading = true;
    lastAction = 'photos';
    photosItems = [];
    photosError = '';
    controlSocket.emit('photos:list', { deviceToken: 'child-apa7-token' });
    setTimeout(() => { if (actionLoading) { actionLoading = false; lastAction = ''; } }, 15000);
  }

  function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
  }

  function getFileIcon(name) {
    const ext = (name || '').split('.').pop()?.toLowerCase() || '';
    if (['pdf'].includes(ext)) return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8';
    if (['docx', 'doc'].includes(ext)) return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3';
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext)) return 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12';
    return 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8';
  }

  function getFileTypeBadge(name) {
    const ext = (name || '').split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') return 'PDF';
    if (['docx', 'doc'].includes(ext)) return 'WORD';
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(ext)) return 'IMG';
    if (['mp4', '3gp', 'webm'].includes(ext)) return 'VID';
    if (ext === 'txt') return 'TXT';
    return ext.toUpperCase();
  }

  function formatDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
</script>

{#if !isLoggedIn}
  <div class="login-screen">
    <div class="login-card">
      <div class="login-logo">
        <svg width="48" height="48" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#2b6cb0"/><text x="16" y="22" text-anchor="middle" fill="white" font-size="18" font-weight="bold">P</text></svg>
      </div>
      <h2>Panel de Monitoreo</h2>
      <p class="login-sub">Ingresa la contraseña de acceso</p>
      <input type="password" bind:value={password} placeholder="Contraseña" onkeydown={e => e.key === 'Enter' && handleLogin()} />
      <button class="btn-primary" onclick={handleLogin}>Ingresar</button>
      {#if loginError}<p class="error">{loginError}</p>{/if}
    </div>
  </div>
{:else}
  <div class="parent-dashboard">
    <header>
      <h1>Panel Parental</h1>
      <div class="device-badge" class:online={deviceStatus.isOnline} class:offline={!deviceStatus.isOnline}>
        {deviceStatus.isOnline ? '🟢 En línea' : '🔴 Desconectado'}
      </div>
    </header>

    <nav class="views">
      <button class:active={activeView === 'dashboard'} onclick={() => activeView = 'dashboard'}>Dashboard</button>
      <button class:active={activeView === 'screen'} onclick={() => activeView = 'screen'}>Pantalla</button>
      <button class:active={activeView === 'camera'} onclick={() => activeView = 'camera'}>Cámara</button>
      <button class:active={activeView === 'files'} onclick={() => activeView = 'files'}>Archivos</button>
      <button class:active={activeView === 'gallery'} onclick={() => activeView = 'gallery'}>Galería</button>
      <button class:active={activeView === 'drive'} onclick={() => activeView = 'drive'}>Drive</button>
      <button class:active={activeView === 'photos'} onclick={() => activeView = 'photos'}>Fotos</button>
    </nav>

    <main>
      {#if activeView === 'dashboard'}
        <div class="dashboard-grid">
          <div class="card">
            <h3>Estado del Dispositivo</h3>
            <div class="stat"><span>Estado:</span> <span class:online={deviceStatus.isOnline} class:offline={!deviceStatus.isOnline}>{deviceStatus.isOnline ? 'Online' : 'Offline'}</span></div>
            <div class="stat"><span>Batería:</span> <span>{deviceStatus.batteryLevel ?? '---'}% {#if deviceStatus.isCharging}⚡{/if}</span></div>
            <div class="stat"><span>Última vez:</span> <span>{deviceStatus.lastSeen ? deviceStatus.lastSeen.toLocaleTimeString() : '---'}</span></div>
            {#if actionLoading && lastAction}
              <div class="stat"><span>Ejecutando:</span> <span class="loading-text">{lastAction === 'screenshot' ? 'Capturando pantalla...' : lastAction === 'capture' ? 'Tomando foto...' : lastAction === 'scan' ? 'Escaneando...' : 'Cargando galería...'}</span></div>
            {/if}
          </div>
          <div class="card">
            <h3>Acciones Rápidas</h3>
            <button class="btn-action" onclick={requestScreenshot} disabled={actionLoading}>🖥️ Capturar Pantalla</button>
            <button class="btn-action" onclick={requestCameraCapture} disabled={actionLoading}>📷 Tomar Foto</button>
            <button class="btn-action" onclick={requestFileScan} disabled={actionLoading}>📁 Escanear Archivos</button>
            <button class="btn-action" onclick={requestGallery} disabled={actionLoading}>🖼️ Abrir Galería</button>
          </div>
        </div>
      {:else if activeView === 'screen'}
        <div class="screen-view">
          <div class="view-header">
            <h2>Pantalla en Vivo</h2>
            <button class="btn-primary" onclick={requestScreenshot} disabled={actionLoading}>{actionLoading && lastAction === 'screenshot' ? 'Capturando...' : 'Solicitar Captura'}</button>
          </div>
          <div class="screen-frame">
            {#if screenImage}
              <img src={screenImage} alt="Screen capture" />
            {:else}
              <div class="placeholder">
                <p>Esperando captura de pantalla...</p>
                <button class="btn-primary" onclick={requestScreenshot} disabled={actionLoading}>Solicitar ahora</button>
              </div>
            {/if}
          </div>
        </div>
      {:else if activeView === 'camera'}
        <div class="camera-view">
          <div class="view-header">
            <h2>Cámara Remota</h2>
            <button class="btn-primary" onclick={requestCameraCapture} disabled={actionLoading}>{actionLoading && lastAction === 'capture' ? 'Capturando...' : 'Tomar Foto'}</button>
          </div>
          <div class="camera-frame">
            {#if cameraImage}
              <img src={cameraImage} alt="Camera capture" />
            {:else}
              <div class="placeholder">
                <p>Esperando foto de la cámara...</p>
                <button class="btn-primary" onclick={requestCameraCapture} disabled={actionLoading}>Tomar foto ahora</button>
              </div>
            {/if}
          </div>
        </div>
      {:else if activeView === 'files'}
        <div class="files-view">
          <div class="view-header">
            <h2>Archivos Remotos</h2>
            <button class="btn-primary" onclick={requestFileScan} disabled={actionLoading}>{actionLoading && lastAction === 'scan' ? 'Escaneando...' : 'Escanear'}</button>
          </div>
          {#if actionLoading && lastAction === 'scan'}
            <div class="placeholder"><p>Escaneando el dispositivo...</p><span class="spinner"></span></div>
          {:else if fileList.length === 0}
            <div class="placeholder"><p>No hay archivos sincronizados. Escanea para obtener la lista.</p></div>
          {:else}
            <div class="file-list">
              {#each fileList as file}
                <div class="file-item">
                  <div class="file-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d={getFileIcon(file.name)}/></svg>
                  </div>
                  <div class="file-data">
                    <span class="file-name">{file.name}</span>
                    <span class="file-meta">{formatFileSize(file.size)} · <span class="file-type-badge">{getFileTypeBadge(file.name)}</span></span>
                  </div>
                  <span class="file-date">{formatDate(file.lastModified)}</span>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if activeView === 'gallery'}
        <div class="gallery-view">
          <div class="view-header">
            <h2>Galería Remota</h2>
            <button class="btn-primary" onclick={requestGallery} disabled={actionLoading}>{actionLoading && lastAction === 'gallery' ? 'Cargando...' : 'Refrescar'}</button>
          </div>
          {#if selectedGalleryImage}
            <div class="gallery-preview">
              <img src={selectedGalleryImage} alt="Gallery preview" />
              <button class="btn-close" onclick={() => selectedGalleryImage = null}>Cerrar</button>
            </div>
          {:else if actionLoading && lastAction === 'gallery'}
            <div class="placeholder"><p>Cargando galería...</p><span class="spinner"></span></div>
          {:else if galleryItems.length === 0}
            <div class="placeholder"><p>No hay imágenes en la galería.</p></div>
          {:else}
            <div class="gallery-grid">
              {#each galleryItems as item}
                <div class="gallery-item" onclick={() => selectedGalleryImage = item.path}>
                  <div class="gallery-thumb" style="background-image: url('data:image/svg+xml,{encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="#64748b"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12"/></svg>')}'); background-repeat: no-repeat; background-position: center;">
                  </div>
                  <span>{item.name}</span>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if activeView === 'drive'}
        <div class="drive-view">
          <div class="view-header">
            <h2>Google Drive del niño</h2>
            <button class="btn-primary" onclick={requestDriveFiles} disabled={actionLoading}>{actionLoading && lastAction === 'drive' ? 'Cargando...' : 'Listar archivos'}</button>
          </div>
          {#if driveError}
            <div class="placeholder"><p class="error">{driveError}</p></div>
          {:else if actionLoading && lastAction === 'drive'}
            <div class="placeholder"><p>Solicitando archivos de Drive...</p><span class="spinner"></span></div>
          {:else if driveFiles.length === 0}
            <div class="placeholder"><p>Presiona "Listar archivos" para ver los documentos del niño.</p></div>
          {:else}
            <div class="drive-list">
              {#each driveFiles as file}
                <div class="drive-item">
                  <div class="drive-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      {#if file.mimeType?.includes('document')}
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3"/>
                      {:else if file.mimeType?.includes('pdf')}
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8"/>
                      {:else if file.mimeType?.includes('image')}
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12"/>
                      {:else if file.mimeType?.includes('spreadsheet')}
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h2 M8 17h2 M14 13h2 M14 17h2"/>
                      {:else}
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8"/>
                      {/if}
                    </svg>
                  </div>
                  <div class="drive-data">
                    <span class="drive-name">{file.name}</span>
                    <span class="drive-meta">{file.mimeType?.split('/').pop()?.toUpperCase() || 'N/A'} · {file.size ? formatFileSize(parseInt(file.size)) : '---'}</span>
                  </div>
                  <a class="drive-link" href={file.webViewLink} target="_blank" rel="noopener noreferrer" title="Abrir en Drive">↗</a>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if activeView === 'photos'}
        <div class="photos-view">
          <div class="view-header">
            <h2>Google Photos del niño</h2>
            <button class="btn-primary" onclick={requestPhotos} disabled={actionLoading}>{actionLoading && lastAction === 'photos' ? 'Cargando...' : 'Listar fotos'}</button>
          </div>
          {#if photosError}
            <div class="placeholder"><p class="error">{photosError}</p></div>
          {:else if actionLoading && lastAction === 'photos'}
            <div class="placeholder"><p>Solicitando fotos de Google Photos...</p><span class="spinner"></span></div>
          {:else if photosItems.length === 0}
            <div class="placeholder"><p>Presiona "Listar fotos" para ver las imágenes del niño.</p></div>
          {:else}
            <div class="photos-grid">
              {#each photosItems as item}
                <div class="photo-item">
                  {#if item.baseUrl}
                    <img src={item.baseUrl} alt={item.filename || 'Photo'} loading="lazy" />
                  {:else}
                    <div class="photo-thumb-placeholder">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12"/></svg>
                    </div>
                  {/if}
                  <span class="photo-name">{item.filename || 'Sin nombre'}</span>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </main>
  </div>
{/if}

<style>
  :global(*) { margin: 0; padding: 0; box-sizing: border-box; }
  :global(body) { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; }

  .login-screen { display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
  .login-card { background: #1e293b; padding: 40px; border-radius: 16px; text-align: center; width: 100%; max-width: 360px; }
  .login-logo { margin-bottom: 16px; }
  .login-card h2 { font-size: 22px; color: #f1f5f9; }
  .login-sub { color: #94a3b8; font-size: 14px; margin: 8px 0 24px; }
  .login-card input { width: 100%; padding: 12px 16px; background: #0f172a; border: 1px solid #334155; border-radius: 8px; color: white; font-size: 16px; outline: none; }
  .login-card input:focus { border-color: #3b82f6; }
  .login-card .btn-primary { width: 100%; margin-top: 12px; padding: 12px; }
  .error { color: #ef4444; font-size: 13px; margin-top: 8px; }

  .parent-dashboard { max-width: 1200px; margin: 0 auto; padding: 16px; }
  header { display: flex; align-items: center; justify-content: space-between; padding: 16px 0; border-bottom: 1px solid #1e293b; margin-bottom: 16px; }
  header h1 { font-size: 20px; color: #f1f5f9; }
  .device-badge { font-size: 13px; padding: 4px 12px; border-radius: 20px; }
  .device-badge.online { background: rgba(34,197,94,0.15); color: #22c55e; }
  .device-badge.offline { background: rgba(239,68,68,0.15); color: #ef4444; }

  .views { display: flex; gap: 4px; background: #1e293b; border-radius: 12px; padding: 4px; margin-bottom: 20px; overflow-x: auto; }
  .views button { padding: 8px 16px; border: none; background: transparent; border-radius: 8px; font-size: 13px; font-weight: 500; color: #94a3b8; cursor: pointer; white-space: nowrap; }
  .views button.active { background: #3b82f6; color: white; }
  .views button:hover:not(.active) { color: #e2e8f0; }

  .btn-primary { padding: 10px 20px; background: #3b82f6; color: white; border: none; border-radius: 8px; font-size: 14px; cursor: pointer; }
  .btn-primary:hover { background: #2563eb; }
  .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-action { width: 100%; padding: 10px; background: #1e293b; border: 1px solid #334155; border-radius: 8px; color: #e2e8f0; font-size: 13px; cursor: pointer; text-align: left; }
  .btn-action:hover { background: #334155; }
  .btn-action:disabled { opacity: 0.4; cursor: not-allowed; }

  .dashboard-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card { background: #1e293b; border-radius: 12px; padding: 20px; }
  .card h3 { font-size: 14px; color: #94a3b8; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
  .stat { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; border-bottom: 1px solid #0f172a; }
  .stat:last-child { border-bottom: none; }
  .stat span:first-child { color: #94a3b8; }
  .online { color: #22c55e; }
  .offline { color: #ef4444; }
  .loading-text { color: #3b82f6; font-style: italic; }
  .card .btn-action { margin-bottom: 8px; }
  .card .btn-action:last-child { margin-bottom: 0; }

  .view-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .view-header h2 { font-size: 18px; }

  .screen-frame, .camera-frame { background: #1e293b; border-radius: 12px; overflow: hidden; min-height: 400px; }
  .screen-frame img, .camera-frame img { width: 100%; display: block; }
  .placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 48px 24px; color: #64748b; min-height: 300px; }
  .spinner { display: inline-block; width: 20px; height: 20px; border: 2px solid #334155; border-top-color: #3b82f6; border-radius: 50%; animation: spin 0.6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  .file-list { background: #1e293b; border-radius: 12px; overflow: hidden; }
  .file-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #0f172a; font-size: 13px; }
  .file-item:last-child { border-bottom: none; }
  .file-icon { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; color: #64748b; flex-shrink: 0; }
  .file-data { flex: 1; min-width: 0; }
  .file-name { display: block; color: #e2e8f0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .file-meta { display: block; font-size: 11px; color: #64748b; margin-top: 2px; }
  .file-type-badge { padding: 1px 6px; background: #0f172a; border-radius: 4px; font-size: 10px; font-weight: 600; color: #94a3b8; }
  .file-date { font-size: 11px; color: #64748b; white-space: nowrap; flex-shrink: 0; }

  .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .gallery-item { background: #1e293b; border-radius: 8px; overflow: hidden; text-align: center; padding-bottom: 8px; cursor: pointer; transition: transform 0.15s; }
  .gallery-item:hover { transform: scale(1.03); }
  .gallery-item span { display: block; padding: 4px 8px; font-size: 11px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gallery-thumb { height: 120px; background: #334155; background-size: cover; background-position: center; }
  .gallery-preview { background: #1e293b; border-radius: 12px; overflow: hidden; }
  .gallery-preview img { width: 100%; display: block; }
  .btn-close { width: 100%; padding: 10px; border: none; background: #334155; color: #e2e8f0; font-size: 14px; cursor: pointer; }
  .btn-close:hover { background: #475569; }

  .drive-list { background: #1e293b; border-radius: 12px; overflow: hidden; }
  .drive-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #0f172a; font-size: 13px; }
  .drive-item:last-child { border-bottom: none; }
  .drive-icon { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; color: #64748b; flex-shrink: 0; }
  .drive-data { flex: 1; min-width: 0; }
  .drive-name { display: block; color: #e2e8f0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .drive-meta { display: block; font-size: 11px; color: #64748b; margin-top: 2px; }
  .drive-link { color: #3b82f6; text-decoration: none; font-size: 16px; padding: 4px; flex-shrink: 0; }
  .drive-link:hover { color: #60a5fa; }

  .photos-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .photo-item { background: #1e293b; border-radius: 8px; overflow: hidden; text-align: center; padding-bottom: 8px; }
  .photo-item img { width: 100%; height: 120px; object-fit: cover; display: block; }
  .photo-thumb-placeholder { height: 120px; display: flex; align-items: center; justify-content: center; background: #334155; color: #64748b; }
  .photo-name { display: block; padding: 4px 8px; font-size: 11px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>