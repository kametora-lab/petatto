(function () {
  'use strict';
  // Opening index.html directly on a PC still works without a service worker.
  if (!['https:', 'http:'].includes(location.protocol)) return;
  const bar = document.getElementById('pwa-bar');
  const status = document.getElementById('offline-status');
  const install = document.getElementById('install-app');
  const update = document.getElementById('update-app');
  const help = document.getElementById('install-dialog');
  const standalone = matchMedia('(display-mode: standalone)');
  let installPrompt = null;
  let registration = null;
  let offlineReady = false;
  let applyingUpdate = false;
  let setupTimeout;
  bar.hidden = false;
  function renderStatus() {
    if (offlineReady) {
      status.textContent = navigator.onLine ? 'オフラインで使えます' : 'オフラインで利用中';
      status.classList.add('is-ready');
    }
    install.hidden = standalone.matches;
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    renderStatus();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    install.hidden = true;
  });
  standalone.addEventListener('change', renderStatus);
  window.addEventListener('online', renderStatus);
  window.addEventListener('offline', renderStatus);
  document.getElementById('close-install').addEventListener('click', () => help.close());
  install.addEventListener('click', async () => {
    if (!installPrompt) { help.showModal(); return; }
    try {
      const prompt = installPrompt;
      installPrompt = null;
      await prompt.prompt();
      const result = await prompt.userChoice;
      if (result.outcome === 'accepted') install.hidden = true;
    } catch (error) { help.showModal(); }
  });
  function showUpdate() {
    if (registration?.waiting && navigator.serviceWorker.controller) update.hidden = false;
  }
  update.addEventListener('click', () => {
    if (!registration?.waiting) return;
    if (document.querySelector('dialog[open]')) {
      status.textContent = '入力画面を閉じてから更新してください';
      return;
    }
    applyingUpdate = true;
    update.disabled = true;
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  renderStatus();
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    status.textContent = 'オフライン利用には専用のHTTPS URLから開いてください';
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applyingUpdate) location.reload();
  });
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'OFFLINE_PREP_FAILED' && !offlineReady) {
      clearTimeout(setupTimeout);
      console.error('Petatto offline preparation failed:', event.data.reason);
      status.textContent = 'オフラインの準備に失敗しました。通信中に開き直してください';
    }
  });
  setupTimeout = setTimeout(() => {
    if (!offlineReady) status.textContent = 'オフラインの準備に時間がかかっています。通信中に開き直してください';
  }, 30000);
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(reg => {
    registration = reg;
    console.info('Petatto offline registration ' + JSON.stringify({ active: reg.active?.state, installing: reg.installing?.state, waiting: reg.waiting?.state }));
    if (!reg.active) status.textContent = 'オフライン用データを保存中…';
    showUpdate();
    function watch(worker) {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') showUpdate();
        if (worker.state === 'redundant' && !offlineReady) { console.error('Petatto offline worker installation failed'); status.textContent = 'オフラインの準備に失敗しました。通信中に開き直してください'; }
      });
    }
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    return navigator.serviceWorker.ready;
  }).then(() => {
    clearTimeout(setupTimeout);
    offlineReady = true;
    renderStatus();
  }).catch(error => {
    clearTimeout(setupTimeout);
    console.error('Petatto offline setup failed', error);
    status.textContent = 'オフラインの準備に失敗しました。通信中に開き直してください';
  });
})();
