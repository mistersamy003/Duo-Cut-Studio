// Content script injected into Google Flow (https://labs.google/fx/tools/flow*)
(() => {
  if (window.__duocutFlowAutomatorLoaded) return;
  window.__duocutFlowAutomatorLoaded = true;

  let currentState = null;
  let hudEl = null;
  let statusEl = null;
  let titleEl = null;
  let promptEl = null;
  let badgeEl = null;
  let toggleBtn = null;
  let seenImages = new Set();
  let busySceneId = null;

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
          width: 310px;
          background: rgba(15, 15, 20, 0.96);
          border: 1px solid rgba(124, 92, 255, 0.65);
          border-radius: 14px;
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55);
          color: #F4F4F6;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px;
          padding: 12px;
          backdrop-filter: blur(10px);
        }
        #duocut-flow-hud * { box-sizing: border-box; }
        .dc-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .dc-title { font-weight: 700; font-size: 12px; color: #FFFFFF; }
        .dc-badge {
          font-size: 10px;
          padding: 2px 6px;
          border-radius: 6px;
          background: rgba(124, 92, 255, 0.25);
          color: #C4B5FD;
          white-space: nowrap;
        }
        .dc-prompt {
          margin: 8px 0;
          padding: 7px 8px;
          border-radius: 8px;
          background: #1A1A23;
          border: 1px solid #2B2B36;
          color: #D4D4D8;
          font-size: 11px;
          max-height: 70px;
          overflow-y: auto;
          line-height: 1.35;
        }
        .dc-status {
          font-size: 10.5px;
          color: #93C5FD;
          margin-bottom: 8px;
          min-height: 14px;
        }
        .dc-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .dc-btn {
          border: 1px solid #323240;
          background: #22222D;
          color: #F4F4F6;
          border-radius: 8px;
          padding: 6px 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .dc-btn:hover { background: #2D2D3C; }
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
          padding: 5px 9px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
        }
      </style>
      <div class="dc-row">
        <span class="dc-title" id="dc-hud-title">Duo Cut · Google Flow</span>
        <span class="dc-badge" id="dc-hud-badge">Prêt</span>
      </div>
      <div class="dc-prompt" id="dc-hud-prompt">Aucune file active.</div>
      <div class="dc-status" id="dc-hud-status">En attente…</div>
      <div class="dc-actions">
        <button class="dc-btn dc-btn-primary" id="dc-btn-inject">Coller &amp; générer cette scène</button>
        <button class="dc-btn" id="dc-btn-toggle">Pause</button>
        <button class="dc-btn" id="dc-btn-skip">Passer</button>
        <button class="dc-btn" id="dc-btn-copy">Copier texte</button>
        <button class="dc-btn" id="dc-btn-back">Duo Cut</button>
      </div>
    `;
    document.body.appendChild(hudEl);

    titleEl = hudEl.querySelector('#dc-hud-title');
    badgeEl = hudEl.querySelector('#dc-hud-badge');
    promptEl = hudEl.querySelector('#dc-hud-prompt');
    statusEl = hudEl.querySelector('#dc-hud-status');
    toggleBtn = hudEl.querySelector('#dc-btn-toggle');

    hudEl.querySelector('#dc-btn-inject').addEventListener('click', () => runCurrentScene(true));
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
    hudEl.querySelector('#dc-btn-back').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'FOCUS_DUOCUT' }).catch(() => {});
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
    const idx = currentState.currentIndex;
    return currentState.items[idx] || null;
  }

  function renderState(state) {
    currentState = state;
    buildHud();
    const item = getCurrentItem();
    const total = state.items?.length || 0;
    hudEl.style.display = total > 0 ? 'block' : 'none';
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
    return rect.width > 8 && rect.height > 8 && getComputedStyle(el).visibility !== 'hidden';
  }

  async function tryClickMatching(patterns, description) {
    const candidates = Array.from(document.querySelectorAll('button, [role="button"], [role="option"], [role="menuitem"], [role="tab"]'));
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.trim();
      if (patterns.some((re) => re.test(text))) {
        el.click();
        updateStatus(`${description} sélectionné`);
        await sleep(220);
        return true;
      }
    }
    return false;
  }

  async function selectModelAndAspect(model, aspectRatio) {
    // 1. Try opening a model selector if not directly visible
    const targetRe = model === 'Nano Banana 2'
      ? [/nano\s*banana\s*2/i, /banana\s*2/i]
      : [/nano\s*banana\s*pro/i, /banana\s*pro/i];
    let ok = await tryClickMatching(targetRe, model);
    if (!ok) {
      const opened = await tryClickMatching([/model|modèle|nano\s*banana|imagen/i], 'Menu modèle');
      if (opened) {
        await sleep(260);
        await tryClickMatching(targetRe, model);
      }
    }

    // 2. Try selecting the aspect ratio (16:9 or 9:16)
    const arRe = aspectRatio === '9:16'
      ? [/9\s*:\s*16/, /portrait/i, /vertical/i]
      : [/16\s*:\s*9/, /landscape/i, /paysage/i, /horizontal/i];
    let arOk = await tryClickMatching(arRe, `Format ${aspectRatio}`);
    if (!arOk) {
      const openedAr = await tryClickMatching([/aspect|ratio|format|proportions/i], 'Menu format');
      if (openedAr) {
        await sleep(240);
        await tryClickMatching(arRe, `Format ${aspectRatio}`);
      }
    }
  }

  function findPromptInput() {
    const textareas = Array.from(document.querySelectorAll('textarea')).filter(isVisible);
    if (textareas.length) {
      return textareas.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"], [role="textbox"]')).filter(isVisible);
    if (editables.length) {
      return editables.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    return null;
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
    // contenteditable / Slate / ProseMirror compatible insertion
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, text);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }

  async function clickGenerateButton() {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter((b) => isVisible(b) && !b.disabled);
    const match = buttons.find((b) => {
      const t = `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
      return /generate|générer|create|créer|send|envoyer|arrow_forward|submit/i.test(t) && !b.closest('#duocut-flow-hud');
    });
    if (match) {
      match.click();
      return true;
    }
    return false;
  }

  async function imgToDataUrl(img) {
    // Fast path: draw directly onto canvas if CORS permits
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return c.toDataURL('image/jpeg', 0.92);
    } catch {
      // Fallback: let background service worker fetch image bytes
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
        btn.textContent = 'Erreur (téléchargez)';
        updateStatus('Cliquez Télécharger sur Flow pour importer cette image.');
        return;
      }
      chrome.runtime.sendMessage({
        type: 'IMAGE_CAPTURED',
        payload: { sceneId: item.sceneId, index: item.index, dataUrl },
      }, (res) => {
        btn.textContent = 'Envoyée ✓';
        if (res?.state) renderState(res.state);
      });
    });
    parent.appendChild(btn);
  }

  function watchForNewImages() {
    const observer = new MutationObserver(() => {
      const item = getCurrentItem();
      if (!item || !currentState?.running) return;
      const imgs = Array.from(document.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.currentSrc || img.src;
        if (!src || img.closest('#duocut-flow-hud')) continue;
        if (img.complete && img.naturalWidth >= 320 && img.naturalHeight >= 220) {
          attachPickButton(img);
          if (!seenImages.has(src)) {
            seenImages.add(src);
            if (currentState.autoPickFirst && busySceneId === item.sceneId) {
              busySceneId = null;
              imgToDataUrl(img).then((dataUrl) => {
                if (!dataUrl) return;
                chrome.runtime.sendMessage({
                  type: 'IMAGE_CAPTURED',
                  payload: { sceneId: item.sceneId, index: item.index, dataUrl },
                }, (res) => {
                  if (res?.state) renderState(res.state);
                });
              });
            } else {
              updateStatus('Image prête ! Cliquez « Utiliser → Duo Cut » ou Télécharger.');
            }
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  }

  async function runCurrentScene(force = false) {
    const item = getCurrentItem();
    if (!item) return;
    if (!force && (!currentState?.running || !currentState?.autoRun)) return;

    snapshotExistingImages();
    busySceneId = item.sceneId;

    navigator.clipboard.writeText(item.prompt).catch(() => {});
    updateStatus(`Scène ${item.index + 1} : configuration modèle & format…`);
    await selectModelAndAspect(currentState.model, currentState.aspectRatio);

    const input = findPromptInput();
    if (!input) {
      updateStatus(`Champ texte non trouvé — le prompt est copié (Ctrl+V).`);
      return;
    }

    setPromptValue(input, item.prompt);
    await sleep(300);

    if (force || currentState.autoRun) {
      const clicked = await clickGenerateButton();
      if (clicked) {
        updateStatus(`Génération lancée pour la scène ${item.index + 1}…`);
      } else {
        updateStatus(`Texte collé ✓ — cliquez sur Générer dans Flow.`);
      }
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

  // Boot
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (state) => {
    if (!state) return;
    renderState(state);
    watchForNewImages();
    if (state.running && state.items?.length) {
      setTimeout(() => runCurrentScene(false), 1200);
    }
  });
})();
