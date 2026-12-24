// Content script injected into Google Flow (https://labs.google/* & https://flow.google/*)
(() => {
  if (window.__duocutFlowAutomatorLoaded) return;
  window.__duocutFlowAutomatorLoaded = true;

  let currentState = null;
  let hudEl = null;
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

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function updateStatus(text) {
    if (statusEl) statusEl.textContent = text;
    chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', statusText: text }).catch(() => {});
  }

  function buildHud() {
    if (hudEl) return;
    hudEl = document.createElement('div');
    hudEl.id = 'duocut-flow-hud';
    hudEl.innerHTML = `
      <style>
        #duocut-flow-hud {
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 2147483640;
          width: 320px;
          background: rgba(15, 15, 22, 0.96);
          border: 1px solid rgba(124, 92, 255, 0.72);
          border-radius: 14px;
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.6);
          color: #F4F4F6;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px;
          padding: 12px;
          backdrop-filter: blur(10px);
        }
        #duocut-flow-hud * { box-sizing: border-box; }
        #duocut-flow-hud.dc-min { width: auto; padding: 6px 10px; border-radius: 999px; }
        .dc-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .dc-title { font-weight: 700; font-size: 12px; color: #FFFFFF; }
        .dc-badge {
          font-size: 10px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(124, 92, 255, 0.28);
          color: #C4B5FD;
          white-space: nowrap;
        }
        .dc-icon-btn {
          background: transparent;
          border: none;
          color: #A1A1AA;
          cursor: pointer;
          font-size: 14px;
          line-height: 1;
          padding: 2px 5px;
        }
        .dc-icon-btn:hover { color: #FFFFFF; }
        .dc-prompt {
          margin: 8px 0;
          padding: 7px 8px;
          border-radius: 8px;
          background: #1A1A25;
          border: 1px solid #2C2C3A;
          color: #D4D4D8;
          font-size: 11px;
          max-height: 72px;
          overflow-y: auto;
          line-height: 1.35;
        }
        .dc-status {
          font-size: 10.5px;
          color: #93C5FD;
          margin-bottom: 8px;
          min-height: 14px;
          line-height: 1.3;
        }
        .dc-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .dc-btn {
          border: 1px solid #323244;
          background: #22222F;
          color: #F4F4F6;
          border-radius: 8px;
          padding: 6px 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .dc-btn:hover { background: #2D2D3E; }
        .dc-btn-primary {
          grid-column: span 2;
          background: linear-gradient(90deg, #7C5CFF, #3B82F6);
          border-color: transparent;
          color: #FFFFFF;
        }
        .dc-btn-primary:hover { filter: brightness(1.08); }
        .dc-pick-btn {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 2147483635;
          background: linear-gradient(90deg, #7C5CFF, #3B82F6);
          color: #FFFFFF;
          border: none;
          border-radius: 8px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
        }
      </style>
      <div class="dc-row">
        <span class="dc-title" id="dc-hud-title">Duo Cut · Google Flow</span>
        <div style="display:flex;align-items:center;gap:4px;">
          <span class="dc-badge" id="dc-hud-badge">Prêt</span>
          <button class="dc-icon-btn" id="dc-btn-min" title="Réduire">−</button>
        </div>
      </div>
      <div id="dc-hud-body">
        <div class="dc-prompt" id="dc-hud-prompt">Cliquez « Sync Duo Cut » ou envoyez vos scènes depuis Duo Cut Studio.</div>
        <div class="dc-status" id="dc-hud-status">Extension active sur Google Flow ✓</div>
        <div class="dc-actions">
          <button class="dc-btn dc-btn-primary" id="dc-btn-inject">Coller &amp; générer cette scène</button>
          <button class="dc-btn" id="dc-btn-sync">Sync Duo Cut</button>
          <button class="dc-btn" id="dc-btn-skip">Passer</button>
          <button class="dc-btn" id="dc-btn-toggle">Pause</button>
          <button class="dc-btn" id="dc-btn-copy">Copier texte</button>
        </div>
      </div>
    `;
    document.body.appendChild(hudEl);

    titleEl = hudEl.querySelector('#dc-hud-title');
    badgeEl = hudEl.querySelector('#dc-hud-badge');
    promptEl = hudEl.querySelector('#dc-hud-prompt');
    statusEl = hudEl.querySelector('#dc-hud-status');
    toggleBtn = hudEl.querySelector('#dc-btn-toggle');
    bodyEl = hudEl.querySelector('#dc-hud-body');
    miniBtn = hudEl.querySelector('#dc-btn-min');

    miniBtn.addEventListener('click', () => {
      minimized = !minimized;
      bodyEl.style.display = minimized ? 'none' : 'block';
      hudEl.classList.toggle('dc-min', minimized);
      miniBtn.textContent = minimized ? '+' : '−';
    });

    hudEl.querySelector('#dc-btn-inject').addEventListener('click', () => runCurrentScene(true));

    hudEl.querySelector('#dc-btn-sync').addEventListener('click', () => {
      updateStatus('Recherche de la file dans Duo Cut Studio…');
      chrome.runtime.sendMessage({ type: 'SYNC_DESKTOP' }, (res) => {
        if (res?.synced && res.state) {
          renderState(res.state);
          runCurrentScene(true);
        } else {
          updateStatus('Aucune file trouvée — cliquez « Envoyer » dans Duo Cut (onglet Flow).');
        }
      });
    });

    hudEl.querySelector('#dc-btn-skip').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SKIP_SCENE' }, (res) => {
        if (res?.state) renderState(res.state);
      });
    });

    hudEl.querySelector('#dc-btn-copy').addEventListener('click', () => {
      const item = getCurrentItem();
      if (!item) return;
      navigator.clipboard.writeText(item.prompt).catch(() => {});
      updateStatus(`Texte scène ${item.index + 1} copié ✓`);
    });

    toggleBtn.addEventListener('click', () => {
      const nextRun = !currentState?.running;
      chrome.runtime.sendMessage({ type: 'UPDATE_PREFS', running: nextRun }, (st) => {
        if (st) renderState(st);
        if (nextRun) runCurrentScene(false);
      });
    });
  }

  function getCurrentItem() {
    if (!currentState || !Array.isArray(currentState.items) || !currentState.items.length) return null;
    return currentState.items[currentState.currentIndex] || null;
  }

  function renderState(state) {
    currentState = state;
    buildHud();
    const item = getCurrentItem();
    const total = state.items?.length || 0;
    hudEl.style.display = 'block';

    if (!total) {
      titleEl.textContent = 'Duo Cut · Google Flow';
      badgeEl.textContent = 'En attente';
      promptEl.textContent = 'Envoyez une file depuis l’onglet Flow de Duo Cut Studio, puis cliquez « Sync Duo Cut ».';
      statusEl.textContent = state.statusText || 'Extension prête ✓';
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

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 8 && rect.height > 8 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  }

  async function tryClickMatching(patterns, description) {
    const candidates = Array.from(document.querySelectorAll('button, a[role="button"], [role="button"], [role="option"], [role="menuitem"], [role="tab"]'));
    for (const el of candidates) {
      if (!isVisible(el) || el.closest('#duocut-flow-hud')) continue;
      const text = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.trim();
      if (patterns.some((re) => re.test(text))) {
        el.click();
        if (description) updateStatus(`${description}…`);
        await sleep(300);
        return true;
      }
    }
    return false;
  }

  function findPromptInput() {
    const textareas = Array.from(document.querySelectorAll('textarea')).filter((el) => isVisible(el) && !el.closest('#duocut-flow-hud'));
    if (textareas.length) {
      return textareas.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"], [role="textbox"]')).filter((el) => isVisible(el) && !el.closest('#duocut-flow-hud'));
    if (editables.length) {
      return editables.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    return null;
  }

  // Wait for Flow's SPA to show the prompt box (and click "New project" if on landing page!)
  async function ensurePromptInput(maxWaitMs = 15000) {
    const start = Date.now();
    let clickedNewProject = false;
    while (Date.now() - start < maxWaitMs) {
      const input = findPromptInput();
      if (input) return input;

      if (!clickedNewProject && Date.now() - start > 1400) {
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
    // Try model switch
    const targetRe = model === 'Nano Banana 2'
      ? [/nano\s*banana\s*2/i, /banana\s*2/i]
      : [/nano\s*banana\s*pro/i, /banana\s*pro/i];
    let ok = await tryClickMatching(targetRe, model);
    if (!ok) {
      const opened = await tryClickMatching([/model|modèle|nano\s*banana|imagen|veo/i], 'Ouverture menu modèle');
      if (opened) {
        await sleep(320);
        await tryClickMatching(targetRe, model);
      }
    }

    // Try aspect ratio switch
    const arRe = aspectRatio === '9:16'
      ? [/9\s*:\s*16/, /portrait/i, /vertical/i]
      : [/16\s*:\s*9/, /landscape/i, /paysage/i, /horizontal/i];
    let arOk = await tryClickMatching(arRe, `Format ${aspectRatio}`);
    if (!arOk) {
      const openedAr = await tryClickMatching([/aspect|ratio|format|proportions|crop/i], 'Ouverture menu format');
      if (openedAr) {
        await sleep(280);
        await tryClickMatching(arRe, `Format ${aspectRatio}`);
      }
    }
  }

  function setPromptValue(el, text) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, text);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }

  async function clickGenerateButton(promptInput) {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(
      (b) => isVisible(b) && !b.disabled && !b.closest('#duocut-flow-hud')
    );

    const match = buttons.find((b) => {
      const t = `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
      return /generate|générer|create|créer|send|envoyer|arrow_forward|arrow_upward|submit/i.test(t);
    });
    if (match) {
      match.click();
      return true;
    }

    // Fallback: press Enter inside the prompt input
    if (promptInput) {
      promptInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      return false;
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
      const res = await chrome.runtime.sendMessage({ type: 'FETCH_IMAGE_DATAURL', url: src });
      return res?.ok ? res.dataUrl : null;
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
      chrome.runtime.sendMessage(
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
    const scan = () => {
      const item = getCurrentItem();
      const imgs = Array.from(document.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.currentSrc || img.src;
        if (!src || img.closest('#duocut-flow-hud')) continue;
        if (img.complete && img.naturalWidth >= 280 && img.naturalHeight >= 180) {
          if (item) attachPickButton(img);
          if (item && currentState?.running && !seenImages.has(src)) {
            seenImages.add(src);
            if (currentState.autoPickFirst && busySceneId === item.sceneId) {
              busySceneId = null;
              imgToDataUrl(img).then((dataUrl) => {
                if (!dataUrl) return;
                chrome.runtime.sendMessage(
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
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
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

      // Re-acquire prompt box in case switching model/ratio re-rendered DOM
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

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'STATE_UPDATED' && msg.state) {
      renderState(msg.state);
      if (msg.advance && msg.state.running) {
        setTimeout(() => runCurrentScene(false), 700);
      }
    }
  });

  // Boot immediately and poll local Windows Electron app once per 4s if no queue yet
  buildHud();
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (state) => {
    if (state) renderState(state);
    watchForNewImages();
    if (state?.running && state?.items?.length) {
      setTimeout(() => runCurrentScene(false), 1200);
    }
  });

  setInterval(() => {
    if (!currentState || !currentState.items || !currentState.items.length) {
      chrome.runtime.sendMessage({ type: 'SYNC_DESKTOP' }, (res) => {
        if (res?.synced && res.state) {
          renderState(res.state);
          runCurrentScene(false);
        }
      });
    }
  }, 4000);
})();
