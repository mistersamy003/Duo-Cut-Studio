// Content script injected into Duo Cut Studio tabs (localhost, GitHub Pages, AI Studio)
(() => {
  const announce = () => {
    window.postMessage(
      { source: 'DUOCUT_FLOW_EXT', type: 'DUOCUT_EXT_READY', version: '1.3.0' },
      '*'
    );
  };

  // Announce presence immediately and on ping
  announce();
  setTimeout(announce, 800);

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data) return;
    const { source, type, payload } = event.data;
    if (source !== 'DUOCUT_STUDIO') return;

    if (type === 'DUOCUT_EXT_PING') {
      announce();
      return;
    }

    if (type === 'DUOCUT_FLOW_QUEUE') {
      chrome.runtime.sendMessage({ type: 'QUEUE_START', payload }, () => {
        // Queue handed to background service worker
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'IMAGE_CAPTURED') {
      window.postMessage(
        {
          source: 'DUOCUT_FLOW_EXT',
          type: 'DUOCUT_IMAGE_READY',
          payload: msg.payload,
        },
        '*'
      );
    } else if (msg.type === 'QUEUE_PROGRESS') {
      window.postMessage(
        {
          source: 'DUOCUT_FLOW_EXT',
          type: 'DUOCUT_QUEUE_PROGRESS',
          payload: msg.payload,
        },
        '*'
      );
    }
  });
})();
