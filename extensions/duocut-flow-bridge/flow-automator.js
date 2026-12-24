// Content script injected into Google Flow (https://labs.google/*, https://flow.google/*, etc.)
// Built WITHOUT innerHTML so it never crashes under Google's TrustedHTML / CSP policy.
(() => {
  if (window.__duocutFlowAutomatorLoaded) {
    if (typeof window.__duocutShowHud === 'function') window.__duocutShowHud();
    return;
  }
  window.__duocutFlowAutomatorLoaded = true;

  let currentState = null;
  let hudHost = null;
  let hudCard = null;
  let bodyEl = null;
  let miniBtn = null;
  let statusEl = null;
  let titleEl = null;
  let promptEl = null;
  let badgeEl = null;
  let toggleBtn = null;
  let seenImages = new Set();
  let busySceneId = null;
  let runningNow = false;
  let minimized = false;
  let watcherStarted = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function safeSend(msg, cb) {
    try {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) {
          if (cb) cb(null);
          return;
        }
        if (cb) cb(res);
      });
    } catch {
      if (cb) cb(null);
    }
  }

  function updateStatus(text) {
    if (statusEl) statusEl.textContent = text;
    safeSend({ type: 'UPDATE_PREFS', statusText: text });
  }

  function ensureGlobalPickStyle() {
    if (document.getElementById('duocut-flow-pick-style')) return;
    const style = document.createElement('style');
    style.id = 'duocut-flow-pick-style';
    style.textContent = `
      .dc-pick-btn {
        position: absolute !important;
        top: 8px !important;
        left: 8px !important;
        z-index: 2147483635 !important;
        background: linear-gradient(90deg, #7C5CFF, #3B82F6) !important;
        color: #FFFFFF !important;
        border: none !important;
        border-radius: 8px !important;
        padding: 6px 10px !important;
        font-family: system-ui, -apple-system, sans-serif !important;
        font-size: 11px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55) !important;
      }
      .dc-pick-btn:hover { filter: brightness(1.08); }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildHud() {
    const existing = document.getElementById('duocut-flow-hud-host');
    if (existing && hudHost === existing) {
      existing.style.setProperty('display', 'block', 'important');
      return;
    }
    if (existing) existing.remove();

    hudHost = document.createElement('div');
    hudHost.id = 'duocut-flow-hud-host';
    hudHost.style.setProperty('position', 'fixed', 'important');
    hudHost.style.setProperty('right', '18px', 'important');
    hudHost.style.setProperty('bottom', '18px', 'important');
    hudHost.style.setProperty('z-index', '2147483647', 'important');
    hudHost.style.setProperty('display', 'block', 'important');
    hudHost.style.setProperty('pointer-events', 'auto', 'important');
    hudHost.style.setProperty('margin', '0', 'important');
    hudHost.style.setProperty('padding', '0', 'important');

    const shadow = hudHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, sans-serif; }
      .dc-card {
        width: 326px;
        background: rgba(15, 15, 22, 0.96);
        border: 1px solid rgba(124, 92, 255, 0.85);
        border-radius: 14px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.65);
        color: #F4F4F6;
        font-size: 12px;
        padding: 12px;
        backdrop-filter: blur(12px);
      }
      .dc-card.dc-min { width: auto; padding: 6px 12px; border-radius: 999px; }
      .dc-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .dc-right { display: flex; align-items: center; gap: 4px; }
      .dc-title { font-weight: 700; font-size: 12px; color: #FFFFFF; white-space: nowrap; }
      .dc-badge {
        font-size: 10px;
        padding: 2px 6px;
        border-radius: 6px;
        background: rgba(124, 92, 255, 0.3);
        color: #C4B5FD;
        white-space: nowrap;
      }
      .dc-icon-btn {
        background: transparent;
        border: none;
        color: #A1A1AA;
        cursor: pointer;
        font-size: 15px;
        line-height: 1;
        padding: 2px 6px;
      }
      .dc-icon-btn:hover { color: #FFFFFF; }
      .dc-prompt {
        margin: 8px 0;
        padding: 7px 8px;
        border-radius: 8px;
        background: #1A1A25;
        border: 1px solid #2C2C3A;
        color: #E4E4E7;
        font-size: 11px;
        max-height: 76px;
        overflow-y: auto;
        line-height: 1.38;
        word-break: break-word;
      }
      .dc-status {
        font-size: 10.5px;
        color: #93C5FD;
        margin-bottom: 8px;
        min-height: 14px;
        line-height: 1.32;
      }
      .dc-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .dc-btn {
        border: 1px solid #323244;
        background: #22222F;
        color: #F4F4F6;
        border-radius: 8px;
        padding: 7px 8px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .dc-btn:hover { background: #2D2D3E; }
      .dc-btn-primary {
        grid-column: span 2;
        background: linear-gradient(90deg, #7C5CFF, #3B82F6);
        border-color: transparent;
        color: #FFFFFF;
      }
      .dc-btn-primary:hover { filter: brightness(1.08); }
    `;
    shadow.appendChild(style);

    hudCard = el('div', 'dc-card');

    const header = el('div', 'dc-row');
    titleEl = el('span', 'dc-title', 'Duo Cut · Google Flow');
    const right = el('div', 'dc-right');
    badgeEl = el('span', 'dc-badge', 'v1.2');
    miniBtn = el('button', 'dc-icon-btn', '−');
    miniBtn.type = 'button';
    miniBtn.title = 'Réduire';
    right.append(badgeEl, miniBtn);
    header.append(titleEl, right);

    bodyEl = el('div');
    promptEl = el('div', 'dc-prompt', 'Cliquez « Sync Duo Cut » ou envoyez vos scènes depuis Duo Cut Studio.');
    statusEl = el('div', 'dc-status', 'Extension active sur Google Flow ✓');

    const actions = el('div', 'dc-actions');
    const injectBtn = el('button', 'dc-btn dc-btn-primary', 'Coller & générer cette scène');
    injectBtn.type = 'button';
    const syncBtn = el('button', 'dc-btn', 'Sync Duo Cut');
    syncBtn.type = 'button';
    const skipBtn = el('button', 'dc-btn', 'Passer');
    skipBtn.type = 'button';
    toggleBtn = el('button', 'dc-btn', 'Pause');
    toggleBtn.type = 'button';
    const copyBtn = el('button', 'dc-btn', 'Copier texte');
    copyBtn.type = 'button';
    actions.append(injectBtn, syncBtn, skipBtn, toggleBtn, copyBtn);

    bodyEl.append(promptEl, statusEl, actions);
    hudCard.append(header, bodyEl);
    shadow.appendChild(hudCard);

    const mountTarget = document.body || document.documentElement;
    mountTarget.appendChild(hudHost);

    miniBtn.addEventListener('click', () => {
      minimized = !minimized;
      bodyEl.style.display = minimized ? 'none' : 'block';
      hudCard.classList.toggle('dc-min', minimized);
      miniBtn.textContent = minimized ? '+' : '−';
    });

    injectBtn.addEventListener('click', () => runCurrentScene(true));

    syncBtn.addEventListener('click', () => {
      updateStatus('Recherche de la file dans Duo Cut Studio…');
      safeSend({ type: 'SYNC_DESKTOP' }, (res) => {
        if (res?.synced && res.state) {
          renderState(res.state);
          runCurrentScene(true);
        } else {
          updateStatus('Aucune file trouvée — cliquez « Envoyer » dans Duo Cut (onglet Flow).');
        }
      });
    });

    skipBtn.addEventListener('click', () => {
      safeSend({ type: 'SKIP_SCENE' }, (res) => {
        if (res?.state) renderState(res.state);
      });
    });

    copyBtn.addEventListener('click', () => {
      const item = getCurrentItem();
      if (!item) {
        updateStatus('Aucune scène sélectionnée à copier.');
        return;
      }
      navigator.clipboard.writeText(item.prompt).catch(() => {});
      updateStatus(`Texte scène ${item.index + 1} copié ✓`);
    });

    toggleBtn.addEventListener('click', () => {
      const nextRun = !currentState?.running;
      safeSend({ type: 'UPDATE_PREFS', running: nextRun }, (st) => {
        if (st) renderState(st);
        if (nextRun) runCurrentScene(false);
      });
    });

    ensureGlobalPickStyle();
  }

  function showHud() {
    minimized = false;
    buildHud();
    if (bodyEl) bodyEl.style.display = 'block';
    if (hudCard) hudCard.classList.remove('dc-min');
    if (miniBtn) miniBtn.textContent = '−';
  }
  window.__duocutShowHud = showHud;

  function getCurrentItem() {
    if (!currentState || !Array.isArray(currentState.items) || !currentState.items.length) return null;
    return currentState.items[currentState.currentIndex] || null;
  }

  function renderState(state) {
    currentState = state;
    buildHud();
    const item = getCurrentItem();
    const total = state.items?.length || 0;

    if (!total) {
      titleEl.textContent = 'Duo Cut · Google Flow';
      badgeEl.textContent = 'v1.2 · Prêt';
      promptEl.textContent = 'Envoyez une file depuis l’onglet Flow de Duo Cut Studio, puis cliquez « Sync Duo Cut ».';
      statusEl.textContent = state.statusText || 'Extension active sur Google Flow ✓';
      toggleBtn.textContent = 'Pause';
      return;
    }

    if (!item) {
      titleEl.textContent = 'Duo Cut · Terminé ✓';
      badgeEl.textContent = `${total}/${total}`;
      promptEl.textContent = 'Toutes les scènes ont été traitées.';
      statusEl.textContent = state.statusText || 'Retournez sur Duo Cut Studio !';
      toggleBtn.textContent = 'Reprendre';
      return;
    }

    titleEl.textContent = `Scène ${item.index + 1} (${state.currentIndex + 1}/${total})`;
    badgeEl.textContent = `${state.model === 'Nano Banana 2' ? 'NB 2' : 'NB Pro'} · ${state.aspectRatio}`;
    promptEl.textContent = item.prompt;
    statusEl.textContent = state.statusText || 'Prêt';
    toggleBtn.textContent = state.running ? 'Pause' : 'Reprendre';
  }

  function isVisible(node) {
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    return (
      rect.width > 8 &&
      rect.height > 8 &&
      getComputedStyle(node).visibility !== 'hidden' &&
      getComputedStyle(node).display !== 'none'
    );
  }

  async function tryClickMatching(patterns, description) {
    const candidates = Array.from(
      document.querySelectorAll('button, a[role="button"], [role="button"], [role="option"], [role="menuitem"], [role="tab"]')
    );
    for (const node of candidates) {
      if (!isVisible(node) || node.closest('#duocut-flow-hud-host')) continue;
      const text = `${node.textContent || ''} ${node.getAttribute('aria-label') || ''} ${node.getAttribute('title') || ''}`.trim();
      if (patterns.some((re) => re.test(text))) {
        node.click();
        if (description) updateStatus(`${description}…`);
        await sleep(300);
        return true;
      }
    }
    return false;
  }

  function findPromptInput() {
    const textareas = Array.from(document.querySelectorAll('textarea')).filter(
      (n) => isVisible(n) && !n.closest('#duocut-flow-hud-host')
    );
    if (textareas.length) {
      return textareas.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"], [role="textbox"]')).filter(
      (n) => isVisible(n) && !n.closest('#duocut-flow-hud-host')
    );
    if (editables.length) {
      return editables.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    return null;
  }

  async function ensurePromptInput(maxWaitMs = 15000) {
    const start = Date.now();
    let clickedNewProject = false;
    while (Date.now() - start < maxWaitMs) {
      const input = findPromptInput();
      if (input) return input;

      if (!clickedNewProject && Date.now() - start > 1200) {
        clickedNewProject = await tryClickMatching(
          [
            /nouveau\s*projet/i,
            /new\s*project/i,
            /create\s*with\s*flow/i,
            /commencer/i,
            /get\s*started/i,
          ],
          'Ouverture d’un nouveau projet Flow'
        );
      }
      await sleep(500);
    }
    return null;
  }

  async function selectModelAndAspect(model, aspectRatio) {
    const targetRe =
      model === 'Nano Banana 2'
        ? [/nano\s*banana\s*2/i, /banana\s*2/i]
        : [/nano\s*banana\s*pro/i, /banana\s*pro/i];
    const ok = await tryClickMatching(targetRe, model);
    if (!ok) {
      const opened = await tryClickMatching([/model|modèle|nano\s*banana|imagen|veo/i], 'Ouverture menu modèle');
      if (opened) {
        await sleep(320);
        await tryClickMatching(targetRe, model);
      }
    }

    const arRe =
      aspectRatio === '9:16'
        ? [/9\s*:\s*16/, /portrait/i, /vertical/i]
        : [/16\s*:\s*9/, /landscape/i, /paysage/i, /horizontal/i];
    const arOk = await tryClickMatching(arRe, `Format ${aspectRatio}`);
    if (!arOk) {
      const openedAr = await tryClickMatching([/aspect|ratio|format|proportions|crop/i], 'Ouverture menu format');
      if (openedAr) {
        await sleep(280);
        await tryClickMatching(arRe, `Format ${aspectRatio}`);
      }
    }
  }

  function setPromptValue(node, text) {
    node.focus();
    if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') {
      const proto = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(node, text);
      else node.value = text;
      node.dispatchEvent(new Event('input', { bubbles: true }));
      node.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, text);
    node.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }

  async function clickGenerateButton(promptInput) {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(
      (b) => isVisible(b) && !b.disabled && !b.closest('#duocut-flow-hud-host')
    );

    const match = buttons.find((b) => {
      const t = `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
      return /generate|générer|create|créer|send|envoyer|arrow_forward|arrow_upward|submit/i.test(t);
    });
    if (match) {
      match.click();
      return true;
    }

    if (promptInput) {
      promptInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
    return false;
  }

  async function imgToDataUrl(img) {
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return c.toDataURL('image/jpeg', 0.92);
    } catch {
      const src = img.currentSrc || img.src;
      if (!src) return null;
      return new Promise((resolve) => {
        safeSend({ type: 'FETCH_IMAGE_DATAURL', url: src }, (res) => {
          resolve(res?.ok ? res.dataUrl : null);
        });
      });
    }
  }

  function snapshotExistingImages() {
    document.querySelectorAll('img').forEach((img) => {
      const src = img.currentSrc || img.src;
      if (src) seenImages.add(src);
    });
  }

  function attachPickButton(img) {
    const parent = img.parentElement;
    if (!parent || parent.querySelector('.dc-pick-btn')) return;
    ensureGlobalPickStyle();
    const style = getComputedStyle(parent);
    if (style.position === 'static') parent.style.position = 'relative';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dc-pick-btn';
    btn.textContent = 'Utiliser → Duo Cut';
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      e.preventDefault();
      const item = getCurrentItem();
      if (!item) return;
      btn.textContent = 'Envoi…';
      const dataUrl = await imgToDataUrl(img);
      if (!dataUrl) {
        btn.textContent = 'Télécharger';
        updateStatus('Cliquez Télécharger sur Flow pour importer cette image.');
        return;
      }
      safeSend(
        {
          type: 'IMAGE_CAPTURED',
          payload: { sceneId: item.sceneId, index: item.index, dataUrl },
        },
        (res) => {
          btn.textContent = 'Envoyée ✓';
          if (res?.state) renderState(res.state);
        }
      );
    });
    parent.appendChild(btn);
  }

  function watchForNewImages() {
    if (watcherStarted) return;
    watcherStarted = true;

    const scan = () => {
      // Keep HUD alive if Google Flow's SPA replaced document.body
      if (!document.getElementById('duocut-flow-hud-host')) {
        buildHud();
        if (currentState) renderState(currentState);
      }

      const item = getCurrentItem();
      const imgs = Array.from(document.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.currentSrc || img.src;
        if (!src || img.closest('#duocut-flow-hud-host')) continue;
        if (img.complete && img.naturalWidth >= 280 && img.naturalHeight >= 180) {
          if (item) attachPickButton(img);
          if (item && currentState?.running && !seenImages.has(src)) {
            seenImages.add(src);
            if (currentState.autoPickFirst && busySceneId === item.sceneId) {
              busySceneId = null;
              imgToDataUrl(img).then((dataUrl) => {
                if (!dataUrl) return;
                safeSend(
                  {
                    type: 'IMAGE_CAPTURED',
                    payload: { sceneId: item.sceneId, index: item.index, dataUrl },
                  },
                  (res) => {
                    if (res?.state) renderState(res.state);
                  }
                );
              });
            } else {
              updateStatus('Image prête ! Cliquez « Utiliser → Duo Cut » ou Télécharger.');
            }
          }
        }
      }
    };

    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
    setInterval(scan, 1500);
  }

  async function runCurrentScene(force = false) {
    if (runningNow) return;
    const item = getCurrentItem();
    if (!item) {
      updateStatus('Aucune scène en file — cliquez « Sync Duo Cut ».');
      return;
    }
    if (!force && (!currentState?.running || !currentState?.autoRun)) return;

    runningNow = true;
    try {
      snapshotExistingImages();
      busySceneId = item.sceneId;

      navigator.clipboard.writeText(item.prompt).catch(() => {});
      updateStatus(`Recherche du champ prompt pour la scène ${item.index + 1}…`);

      const input = await ensurePromptInput(15000);
      if (!input) {
        updateStatus('Ouvrez un projet Flow puis cliquez « Coller & générer ». (Prompt copié)');
        return;
      }

      updateStatus(`Réglage ${currentState.model} · ${currentState.aspectRatio}…`);
      await selectModelAndAspect(currentState.model, currentState.aspectRatio);

      const activeInput = findPromptInput() || input;
      setPromptValue(activeInput, item.prompt);
      await sleep(380);

      const clicked = await clickGenerateButton(activeInput);
      if (clicked) {
        updateStatus(`Génération lancée — Scène ${item.index + 1}…`);
      } else {
        updateStatus(`Texte collé ✓ — vérifiez puis cliquez Générer dans Flow.`);
      }
    } finally {
      runningNow = false;
    }
  }

  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === 'SHOW_HUD') {
        showHud();
        return;
      }
      if (msg?.type === 'STATE_UPDATED' && msg.state) {
        renderState(msg.state);
        if (msg.advance && msg.state.running) {
          setTimeout(() => runCurrentScene(false), 700);
        }
      }
    });
  } catch {
    // ignore
  }

  function boot() {
    try {
      buildHud();
      watchForNewImages();
      safeSend({ type: 'GET_STATE' }, (state) => {
        if (state) renderState(state);
        if (state?.running && state?.items?.length) {
          setTimeout(() => runCurrentScene(false), 1200);
        }
      });

      setInterval(() => {
        if (!currentState || !currentState.items || !currentState.items.length) {
          safeSend({ type: 'SYNC_DESKTOP' }, (res) => {
            if (res?.synced && res.state) {
              renderState(res.state);
              runCurrentScene(false);
            }
          });
        }
      }, 4000);
    } catch (err) {
      console.error('[DuoCut Flow]', err);
    }
  }

  if (document.body || document.documentElement) boot();
  else window.addEventListener('DOMContentLoaded', boot, { once: true });
})();
