const FLOW_URL = 'https://labs.google/fx/tools/flow';
const LOCAL_PORTS = [3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009, 3010];
const FLOW_PATTERNS = [
  'https://labs.google/*',
  'https://*.labs.google/*',
  'https://labs.google.com/*',
  'https://flow.google/*',
  'https://*.flow.google/*',
  'https://flow.google.com/*',
];

const DEFAULT_STATE = {
  items: [],
  currentIndex: 0,
  model: 'Nano Banana Pro',
  aspectRatio: '16:9',
  autoRun: true,
  autoDownload: false,
  autoPickFirst: false,
  running: false,
  sourceTabId: null,
  desktopPort: null,
  lastQueueId: null,
  statusText: 'En attente d’une file depuis Duo Cut Studio',
};

async function getState() {
  const data = await chrome.storage.local.get('duocutFlowState');
  return { ...DEFAULT_STATE, ...(data.duocutFlowState || {}) };
}

async function setState(patch) {
  const next = { ...(await getState()), ...patch };
  await chrome.storage.local.set({ duocutFlowState: next });
  broadcastProgress(next);
  return next;
}

function broadcastProgress(state) {
  if (state.sourceTabId) {
    chrome.tabs.sendMessage(state.sourceTabId, {
      type: 'QUEUE_PROGRESS',
      payload: {
        running: state.running,
        currentIndex: state.currentIndex,
        total: state.items.length,
        statusText: state.statusText,
        items: state.items.map((it) => ({
          sceneId: it.sceneId,
          index: it.index,
          status: it.status,
        })),
      },
    }).catch(() => {});
  }
}

function isFlowUrl(url = '') {
  return /^https:\/\/([a-z0-9-]+\.)?(labs\.google|flow\.google)(\.com)?\//i.test(url);
}

async function findOpenFlowTab() {
  const tabs = await chrome.tabs.query({ url: FLOW_PATTERNS });
  return tabs.find((t) => /\/flow|flow\.google/i.test(t.url || '')) || tabs[0] || null;
}

async function ensureAutomatorInjected(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['flow-automator.js'],
    });
    return true;
  } catch {
    return false;
  }
}

async function notifyFlowTabs(state, advance = false) {
  const flowTabs = await chrome.tabs.query({ url: FLOW_PATTERNS });
  for (const t of flowTabs) {
    if (t.id) {
      chrome.tabs.sendMessage(t.id, { type: 'STATE_UPDATED', state, advance }).catch(() => {});
    }
  }
}

async function openOrFocusFlowTab() {
  const flowTab = await findOpenFlowTab();
  if (flowTab?.id) {
    await chrome.tabs.update(flowTab.id, { active: true });
    if (flowTab.windowId) {
      await chrome.windows.update(flowTab.windowId, { focused: true }).catch(() => {});
    }
    await ensureAutomatorInjected(flowTab.id);
    return flowTab;
  }
  return chrome.tabs.create({ url: FLOW_URL, active: true });
}

function orderedPorts(preferredPort) {
  if (!preferredPort) return LOCAL_PORTS;
  return [preferredPort, ...LOCAL_PORTS.filter((p) => p !== preferredPort)];
}

// Background heartbeat + queue sync so Duo Cut ALWAYS knows whether a Flow tab is already open in Brave!
async function syncFromDesktopApp(force = false) {
  const current = await getState();
  const flowTab = await findOpenFlowTab();
  const flowTabOpen = flowTab ? '1' : '0';
  const flowUrl = flowTab?.url ? encodeURIComponent(flowTab.url.slice(0, 180)) : '';

  for (const port of orderedPorts(current.desktopPort)) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 500);
      const res = await fetch(
        `http://127.0.0.1:${port}/api/flow/queue?flowTabOpen=${flowTabOpen}&flowUrl=${flowUrl}`,
        { signal: controller.signal }
      );
      clearTimeout(t);
      if (!res.ok) continue;
      const data = await res.json();

      if (current.desktopPort !== port) {
        await setState({ desktopPort: port });
      }

      if (!data || !Array.isArray(data.items) || !data.items.length) {
        return { synced: false, port, state: { ...current, desktopPort: port } };
      }
      if (!force && data.queueId && data.queueId === current.lastQueueId) {
        return { synced: false, port, state: { ...current, desktopPort: port } };
      }

      const next = await setState({
        items: data.items.map((it) => ({
          sceneId: String(it.sceneId),
          index: Number(it.index) || 0,
          title: String(it.title || `Scène ${(Number(it.index) || 0) + 1}`),
          prompt: String(it.prompt || ''),
          status: 'pending',
        })),
        currentIndex: 0,
        model: data.model || 'Nano Banana Pro',
        aspectRatio: data.aspectRatio || '16:9',
        autoRun: data.autoRun !== false,
        autoDownload: Boolean(data.autoDownload),
        autoPickFirst: Boolean(data.autoPickFirst),
        running: true,
        desktopPort: port,
        lastQueueId: data.queueId || String(Date.now()),
        statusText: `${data.items.length} scène(s) reçues de Duo Cut Studio !`,
      });

      if (flowTab?.id) {
        await ensureAutomatorInjected(flowTab.id);
      }
      await notifyFlowTabs(next, true);
      return { synced: true, port, state: next };
    } catch {
      // port not running Duo Cut Studio
    }
  }
  return { synced: false, port: null, state: current };
}

// Ask the local Duo Cut Studio server (Gemini) to read the Flow page snapshot and pick the exact element ref
async function askDesktopAiDecision(payload) {
  const current = await getState();
  for (const port of orderedPorts(current.desktopPort)) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`http://127.0.0.1:${port}/api/flow/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(t);
      if (!res.ok) continue;
      const data = await res.json();
      return data;
    } catch {
      // try next port
    }
  }
  return { ok: false, source: 'fallback', action: 'none', ref: '', reason: '' };
}

async function postImageToDesktop(port, payload) {
  for (const p of orderedPorts(port)) {
    try {
      const res = await fetch(`http://127.0.0.1:${p}/api/flow/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return true;
    } catch {
      // try next port
    }
  }
  return false;
}

// Keep background heartbeat running even when the Flow tab is inactive in Brave!
try {
  chrome.alarms.create('duocut-heartbeat', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'duocut-heartbeat') syncFromDesktopApp(false);
  });
} catch {
  // ignore
}
setInterval(() => {
  syncFromDesktopApp(false);
}, 4000);
syncFromDesktopApp(false);

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const url = changeInfo.url || tab?.url || '';
  if (!isFlowUrl(url)) return;
  if (changeInfo.status !== 'complete' && !changeInfo.url) return;

  await ensureAutomatorInjected(tabId);
  await syncFromDesktopApp(false);
  const state = await getState();
  setTimeout(() => {
    chrome.tabs.sendMessage(tabId, { type: 'SHOW_HUD' }).catch(() => {});
    if (state.running && state.items.length > 0) {
      chrome.tabs.sendMessage(tabId, { type: 'STATE_UPDATED', state, advance: true }).catch(() => {});
    }
  }, 800);
});

async function fetchImageAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Lecture image impossible'));
    reader.readAsDataURL(blob);
  });
}

function downloadDataUrl(dataUrl, sceneIndex) {
  const num = String(sceneIndex + 1).padStart(2, '0');
  const ext = dataUrl.startsWith('data:image/png') ? 'png' : dataUrl.startsWith('data:image/webp') ? 'webp' : 'jpg';
  chrome.downloads.download({
    url: dataUrl,
    filename: `DuoCut_Scene_${num}.${ext}`,
    saveAs: false,
  }).catch(() => {});
}

chrome.downloads.onChanged.addListener(async (delta) => {
  if (delta.state?.current !== 'complete') return;
  const state = await getState();
  if (!state.running || !state.items.length) return;
  const current = state.items[state.currentIndex];
  if (!current || current.status === 'done') return;

  const [item] = await chrome.downloads.search({ id: delta.id });
  if (!item?.url || !item.mime?.startsWith('image/')) return;
  if (item.url.startsWith('data:')) return;

  try {
    const dataUrl = await fetchImageAsDataUrl(item.url);
    await handleImageCaptured({ sceneId: current.sceneId, index: current.index, dataUrl, fromDownload: true });
  } catch {
    // ignore
  }
});

async function handleImageCaptured({ sceneId, index, dataUrl, fromDownload = false }) {
  const state = await getState();
  if (!dataUrl || !state.items.length) return { ok: false };

  const targetIdx = state.items.findIndex((it) => it.sceneId === sceneId);
  const idx = targetIdx !== -1 ? targetIdx : state.currentIndex;
  const item = state.items[idx];
  if (!item) return { ok: false };

  const payload = { sceneId: item.sceneId, index: item.index, dataUrl };

  if (state.sourceTabId) {
    chrome.tabs.sendMessage(state.sourceTabId, {
      type: 'IMAGE_CAPTURED',
      payload,
    }).catch(() => {});
  }

  await postImageToDesktop(state.desktopPort, payload);

  if (state.autoDownload && !fromDownload) {
    downloadDataUrl(dataUrl, item.index);
  }

  const nextItems = state.items.map((it, i) =>
    i === idx ? { ...it, status: 'done' } : it
  );
  const nextPending = nextItems.findIndex((it) => it.status !== 'done');
  const finished = nextPending === -1;

  const nextState = await setState({
    items: nextItems,
    currentIndex: finished ? nextItems.length : nextPending,
    running: finished ? false : state.running,
    statusText: finished
      ? `Terminé ! ${nextItems.length} scène(s) envoyée(s) ✓`
      : `Scène ${item.index + 1} envoyée ! Suite : scène ${nextItems[nextPending].index + 1}…`,
  });

  await notifyFlowTabs(nextState, !finished);
  return { ok: true, finished, state: nextState };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type === 'GET_STATE') {
      const synced = await syncFromDesktopApp(false);
      sendResponse(synced.state);
      return;
    }

    if (msg?.type === 'SYNC_DESKTOP') {
      const synced = await syncFromDesktopApp(true);
      sendResponse(synced);
      return;
    }

    if (msg?.type === 'DECIDE_FLOW_ACTION') {
      const decision = await askDesktopAiDecision(msg.payload || {});
      sendResponse(decision);
      return;
    }

    if (msg?.type === 'INJECT_ACTIVE_TAB') {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) {
        sendResponse({ ok: false, error: 'Aucun onglet actif.' });
        return;
      }
      const ok = await ensureAutomatorInjected(activeTab.id);
      await syncFromDesktopApp(false);
      const state = await getState();
      chrome.tabs.sendMessage(activeTab.id, { type: 'SHOW_HUD' }).catch(() => {});
      chrome.tabs.sendMessage(activeTab.id, { type: 'STATE_UPDATED', state, advance: false }).catch(() => {});
      sendResponse({ ok, url: activeTab.url || '', state });
      return;
    }

    if (msg?.type === 'UPDATE_PREFS') {
      const patch = {};
      if (typeof msg.model === 'string') patch.model = msg.model;
      if (typeof msg.aspectRatio === 'string') patch.aspectRatio = msg.aspectRatio;
      if (typeof msg.autoRun === 'boolean') patch.autoRun = msg.autoRun;
      if (typeof msg.autoDownload === 'boolean') patch.autoDownload = msg.autoDownload;
      if (typeof msg.autoPickFirst === 'boolean') patch.autoPickFirst = msg.autoPickFirst;
      if (typeof msg.running === 'boolean') patch.running = msg.running;
      if (typeof msg.statusText === 'string') patch.statusText = msg.statusText;
      const next = await setState(patch);
      sendResponse(next);
      return;
    }

    if (msg?.type === 'QUEUE_START') {
      const payload = msg.payload || {};
      const items = Array.isArray(payload.items)
        ? payload.items.map((it) => ({
            sceneId: String(it.sceneId),
            index: Number(it.index) || 0,
            title: String(it.title || `Scène ${(Number(it.index) || 0) + 1}`),
            prompt: String(it.prompt || ''),
            status: 'pending',
          }))
        : [];
      const sourceTabId = sender.tab?.id || (await getState()).sourceTabId;
      const next = await setState({
        items,
        currentIndex: 0,
        model: payload.model || 'Nano Banana Pro',
        aspectRatio: payload.aspectRatio || '16:9',
        autoRun: payload.autoRun !== false,
        autoDownload: Boolean(payload.autoDownload),
        autoPickFirst: Boolean(payload.autoPickFirst),
        running: items.length > 0,
        sourceTabId,
        lastQueueId: payload.queueId || String(Date.now()),
        statusText: items.length
          ? `${items.length} scène(s) prêtes — contrôle de l’onglet Flow…`
          : 'Aucune scène à générer',
      });
      if (items.length > 0) {
        const flowTab = await openOrFocusFlowTab();
        if (flowTab?.id) {
          setTimeout(() => {
            chrome.tabs.sendMessage(flowTab.id, { type: 'SHOW_HUD' }).catch(() => {});
            chrome.tabs.sendMessage(flowTab.id, { type: 'STATE_UPDATED', state: next, advance: true }).catch(() => {});
          }, 900);
        }
      }
      sendResponse({ ok: true, state: next });
      return;
    }

    if (msg?.type === 'SKIP_SCENE') {
      const state = await getState();
      if (!state.items.length) return sendResponse({ ok: false });
      const nextItems = state.items.map((it, i) =>
        i === state.currentIndex ? { ...it, status: 'skipped' } : it
      );
      const nextPending = nextItems.findIndex((it, i) => i > state.currentIndex && it.status === 'pending');
      const fallbackPending = nextItems.findIndex((it) => it.status === 'pending');
      const idx = nextPending !== -1 ? nextPending : fallbackPending;
      const finished = idx === -1;
      const next = await setState({
        items: nextItems,
        currentIndex: finished ? nextItems.length : idx,
        running: finished ? false : state.running,
        statusText: finished ? 'File terminée.' : `Scène suivante : ${nextItems[idx].index + 1}`,
      });
      await notifyFlowTabs(next, !finished);
      sendResponse({ ok: true, state: next });
      return;
    }

    if (msg?.type === 'CLEAR_QUEUE') {
      const next = await setState({
        items: [],
        currentIndex: 0,
        running: false,
        statusText: 'File vidée',
      });
      await notifyFlowTabs(next, false);
      sendResponse({ ok: true, state: next });
      return;
    }

    if (msg?.type === 'FETCH_IMAGE_DATAURL') {
      try {
        const dataUrl = await fetchImageAsDataUrl(msg.url);
        sendResponse({ ok: true, dataUrl });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
      return;
    }

    if (msg?.type === 'IMAGE_CAPTURED') {
      const res = await handleImageCaptured(msg.payload || {});
      sendResponse(res);
      return;
    }

    if (msg?.type === 'OPEN_FLOW') {
      await syncFromDesktopApp(false);
      await openOrFocusFlowTab();
      sendResponse({ ok: true });
      return;
    }

    if (msg?.type === 'FOCUS_DUOCUT') {
      const state = await getState();
      if (state.sourceTabId) {
        await chrome.tabs.update(state.sourceTabId, { active: true }).catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }

    sendResponse({ ok: false });
  })();
  return true;
});
