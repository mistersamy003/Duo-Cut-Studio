const queueCount = document.getElementById('queue-count');
const statusText = document.getElementById('status-text');
const modelSelect = document.getElementById('model-select');
const autoPick = document.getElementById('auto-pick');
const autoDl = document.getElementById('auto-dl');

let lastState = null;

function render(state) {
  lastState = state;
  const total = state.items?.length || 0;
  const done = (state.items || []).filter((i) => i.status === 'done').length;
  queueCount.textContent = total ? `${done}/${total} scènes` : '0 scène';
  statusText.textContent = state.statusText || 'Prêt';
  modelSelect.value = state.model || 'Nano Banana Pro';
  autoPick.checked = Boolean(state.autoPickFirst);
  autoDl.checked = Boolean(state.autoDownload);
}

chrome.runtime.sendMessage({ type: 'GET_STATE' }, (st) => {
  if (st) render(st);
});

modelSelect.addEventListener('change', () => {
  chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', model: modelSelect.value }, (st) => st && render(st));
});
autoPick.addEventListener('change', () => {
  chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', autoPickFirst: autoPick.checked }, (st) => st && render(st));
});
autoDl.addEventListener('change', () => {
  chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', autoDownload: autoDl.checked }, (st) => st && render(st));
});

document.getElementById('btn-show-hud').addEventListener('click', () => {
  statusText.textContent = 'Affichage du panneau sur l’onglet actif…';
  chrome.runtime.sendMessage({ type: 'INJECT_ACTIVE_TAB' }, (res) => {
    if (res?.ok) {
      statusText.textContent = 'Panneau affiché en bas à droite de Flow ✓';
      if (res.state) render(res.state);
    } else {
      statusText.textContent = 'Ouvrez d’abord un onglet Google Flow, puis réessayez.';
    }
  });
});
document.getElementById('btn-sync').addEventListener('click', () => {
  statusText.textContent = 'Recherche de la file dans Duo Cut Studio…';
  chrome.runtime.sendMessage({ type: 'SYNC_DESKTOP' }, (res) => {
    if (res?.synced && res.state) {
      render(res.state);
    } else {
      statusText.textContent = 'Aucune file trouvée — cliquez « Envoyer » dans Duo Cut.';
    }
  });
});
document.getElementById('btn-open-flow').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_FLOW' });
});
document.getElementById('btn-toggle').addEventListener('click', () => {
  const running = !lastState?.running;
  chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', running }, (st) => st && render(st));
});
document.getElementById('btn-clear').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_QUEUE' }, (st) => st && render(st));
});
