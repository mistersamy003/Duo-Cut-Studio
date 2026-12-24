const FLOW_URL = 'https://labs.google/fx/tools/flow';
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

async function openOrFocusFlowTab() {
  const tabs = await chrome.tabs.query({ url: ['https://labs.google/fx/tools/flow*', 'https://labs.google/*'] });
  const flowTab = tabs.find((t) => (t.url || '').includes('/flow')) || tabs[0];
  if (flowTab?.id) {
    await chrome.tabs.update(flowTab.id, { active: true });
    if (flowTab.windowId) {
      await chrome.windows.update(flowTab.windowId, { focused: true }).catch(() => {});
    }
    return flowTab;
  }
  return chrome.tabs.create({ url: FLOW_URL, active: true });
}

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

// Relay downloaded files when user clicks Download directly inside Google Flow
chrome.downloads.onChanged.addListener(async (delta) => {
  if (delta.state?.current !== 'complete') return;
  const state = await getState();
  if (!state.running || !state.items.length) return;
  const current = state.items[state.currentIndex];
  if (!current || current.status === 'done') return;

  const [item] = await chrome.downloads.search({ id: delta.id });
  if (!item?.url || !item.mime?.startsWith('image/')) return;
  if (item.url.startsWith('data:')) return; // avoid loop with our own auto-download

  try {
    const dataUrl = await fetchImageAsDataUrl(item.url);
    await handleImageCaptured({ sceneId: current.sceneId, index: current.index, dataUrl, fromDownload: true });
  } catch {
    // User can still click "Utiliser" inside Flow HUD
  }
});

async function handleImageCaptured({ sceneId, index, dataUrl, fromDownload = false }) {
  const state = await getState();
  if (!dataUrl || !state.items.length) return { ok: false };

  const targetIdx = state.items.findIndex((it) => it.sceneId === sceneId);
  const idx = targetIdx !== -1 ? targetIdx : state.currentIndex;
  const item = state.items[idx];
  if (!item) return { ok: false };

  // Deliver image straight back to Duo Cut Studio tab
  if (state.sourceTabId) {
    chrome.tabs.sendMessage(state.sourceTabId, {
      type: 'IMAGE_CAPTURED',
      payload: {
        sceneId: item.sceneId,
        index: item.index,
        dataUrl,
      },
    }).catch(() => {});
  }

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
      ? `Terminé ! ${nextItems.length} scène(s) envoyée(s) vers Duo Cut Studio ✓`
      : `Scène ${item.index + 1} envoyée ! Passage à la scène ${nextItems[nextPending].index + 1}…`,
  });

  // Notify Flow tab HUD to advance
  const flowTabs = await chrome.tabs.query({ url: ['https://labs.google/*'] });
  for (const t of flowTabs) {
    if (t.id) {
      chrome.tabs.sendMessage(t.id, { type: 'STATE_UPDATED', state: nextState, advance: !finished }).catch(() => {});
    }
  }
  return { ok: true, finished, state: nextState };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type === 'GET_STATE') {
      sendResponse(await getState());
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
        statusText: items.length
          ? `${items.length} scène(s) prêtes — ouverture de Google Flow…`
          : 'Aucune scène à générer',
      });
      if (items.length > 0) {
        const flowTab = await openOrFocusFlowTab();
        if (flowTab?.id) {
          setTimeout(() => {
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
