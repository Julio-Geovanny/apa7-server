<script>
  import { onMount } from 'svelte';
  import { createParentSocket } from './lib/socket.js';

  let activeView = 'dashboard';
  let isLoggedIn = false;
  let password = '';
  let loginError = '';

  let deviceStatus = { isOnline: false, batteryLevel: null, lastSeen: null };
  let screenImage = null;
  let cameraImage = null;
  let fileList = [];
  let galleryItems = [];

  let screenSocket;
  let cameraSocket;
  let controlSocket;

  onMount(() => {
    screenSocket = createParentSocket('/screen');
    cameraSocket = createParentSocket('/camera');
    controlSocket = createParentSocket('/control');

    screenSocket.on('screen:frame', (data) => {
      screenImage = data.image;
    });

    cameraSocket.on('camera:snapshot', (data) => {
      cameraImage = data.image;
    });

    controlSocket.on('status:update', (data) => {
      deviceStatus = { ...deviceStatus, ...data, isOnline: true, lastSeen: new Date() };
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

  function requestScreenshot() {
    controlSocket.emit('control:screenshot', { deviceToken: 'child-apa7-token' });
  }

  function requestCameraCapture() {
    controlSocket.emit('control:capture', { deviceToken: 'child-apa7-token' });
  }

  function requestFileScan() {
    controlSocket.emit('control:scan', { deviceToken: 'child-apa7-token' });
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
    </nav>

    <main>
      {#if activeView === 'dashboard'}
        <div class="dashboard-grid">
          <div class="card">
            <h3>Estado del Dispositivo</h3>
            <div class="stat"><span>Estado:</span> {deviceStatus.isOnline ? 'Online' : 'Offline'}</div>
            <div class="stat"><span>Batería:</span> {deviceStatus.batteryLevel ?? '---'}%</div>
            <div class="stat"><span>Última vez:</span> {deviceStatus.lastSeen?.toLocaleTimeString() ?? '---'}</div>
          </div>
          <div class="card">
            <h3>Acciones Rápidas</h3>
            <button class="btn-action" onclick={requestScreenshot}>Capturar Pantalla</button>
            <button class="btn-action" onclick={requestCameraCapture}>Tomar Foto</button>
            <button class="btn-action" onclick={requestFileScan}>Escanear Archivos</button>
          </div>
        </div>
      {:else if activeView === 'screen'}
        <div class="screen-view">
          <div class="view-header">
            <h2>Pantalla en Vivo</h2>
            <button class="btn-primary" onclick={requestScreenshot}>Solicitar Captura</button>
          </div>
          <div class="screen-frame">
            {#if screenImage}
              <img src={screenImage} alt="Screen capture" />
            {:else}
              <div class="placeholder">
                <p>Esperando captura de pantalla...</p>
                <button class="btn-primary" onclick={requestScreenshot}>Solicitar ahora</button>
              </div>
            {/if}
          </div>
        </div>
      {:else if activeView === 'camera'}
        <div class="camera-view">
          <div class="view-header">
            <h2>Cámara Remota</h2>
            <button class="btn-primary" onclick={requestCameraCapture}>Tomar Foto</button>
          </div>
          <div class="camera-frame">
            {#if cameraImage}
              <img src={cameraImage} alt="Camera capture" />
            {:else}
              <div class="placeholder">
                <p>Esperando foto de la cámara...</p>
                <button class="btn-primary" onclick={requestCameraCapture}>Tomar foto ahora</button>
              </div>
            {/if}
          </div>
        </div>
      {:else if activeView === 'files'}
        <div class="files-view">
          <div class="view-header">
            <h2>Archivos Remotos</h2>
            <button class="btn-primary" onclick={requestFileScan}>Escanear</button>
          </div>
          {#if fileList.length === 0}
            <div class="placeholder"><p>No hay archivos sincronizados aún. Escanea para obtener la lista.</p></div>
          {:else}
            <div class="file-list">
              {#each fileList as file}
                <div class="file-item">
                  <span class="file-name">{file.name}</span>
                  <span class="file-size">{file.size}</span>
                  <span class="file-type">{file.type}</span>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if activeView === 'gallery'}
        <div class="gallery-view">
          <div class="view-header">
            <h2>Galería Remota</h2>
          </div>
          {#if galleryItems.length === 0}
            <div class="placeholder"><p>No hay elementos en la galería.</p></div>
          {:else}
            <div class="gallery-grid">
              {#each galleryItems as item}
                <div class="gallery-item">
                  <div class="gallery-thumb"></div>
                  <span>{item.fileName}</span>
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
  .btn-action { width: 100%; padding: 10px; background: #1e293b; border: 1px solid #334155; border-radius: 8px; color: #e2e8f0; font-size: 13px; cursor: pointer; text-align: left; }
  .btn-action:hover { background: #334155; }

  .dashboard-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card { background: #1e293b; border-radius: 12px; padding: 20px; }
  .card h3 { font-size: 14px; color: #94a3b8; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
  .stat { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; border-bottom: 1px solid #0f172a; }
  .stat:last-child { border-bottom: none; }
  .stat span:first-child { color: #94a3b8; }
  .card .btn-action { margin-bottom: 8px; }
  .card .btn-action:last-child { margin-bottom: 0; }

  .view-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .view-header h2 { font-size: 18px; }

  .screen-frame, .camera-frame { background: #1e293b; border-radius: 12px; overflow: hidden; min-height: 400px; }
  .screen-frame img, .camera-frame img { width: 100%; display: block; }
  .placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 48px 24px; color: #64748b; min-height: 300px; }

  .file-list { background: #1e293b; border-radius: 12px; overflow: hidden; }
  .file-item { display: flex; align-items: center; gap: 16px; padding: 12px 16px; border-bottom: 1px solid #0f172a; font-size: 13px; }
  .file-item:last-child { border-bottom: none; }
  .file-name { flex: 1; color: #e2e8f0; }
  .file-size, .file-type { color: #64748b; font-size: 12px; }

  .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .gallery-item { background: #1e293b; border-radius: 8px; overflow: hidden; text-align: center; padding-bottom: 8px; }
  .gallery-item span { display: block; padding: 4px 8px; font-size: 11px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gallery-thumb { height: 120px; background: #334155; }
</style>
