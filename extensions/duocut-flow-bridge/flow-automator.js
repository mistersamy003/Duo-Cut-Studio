// Content script injected into Google Flow (https://labs.google/*, https://flow.google/*, etc.)
// Built WITHOUT innerHTML (100% TrustedHTML / CSP safe) with Shadow DOM HUD + autonomous virtual AI cursor.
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

  // Virtual AI cursor overlay elements
  let cursorEl = null;
  let cursorLabelEl = null;
  let cursorRippleLayer = null;
  let cursorX = Math.max(80, window.innerWidth - 180);
  let cursorY = Math.max(80, window.innerHeight - 140);
  let cursorHideTimer = null;

  let seenImages = new Set();
  let busySceneId = null;
  let runningNow = false;
  let minimized = false;
  let watcherStarted = false;
  let syncInFlight = false;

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

  function createPointerSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '26');
    svg.setAttribute('height', '26');
    svg.setAttribute('viewBox', '0 0 28 28');
    svg.style.display = 'block';
    svg.style.filter = 'drop-shadow(0 3px 8px rgba(0,0,0,0.65)) drop-shadow(0 0 10px rgba(124,92,255,0.75))';

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M4 3 L23 12.5 L14.2 15.2 L11.5 24 Z');
    path.setAttribute('fill', '#7C5CFF');
    path.setAttribute('stroke', '#FFFFFF');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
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
    hudHost.style.setProperty('inset', '0', 'important');
    hudHost.style.setProperty('z-index', '2147483647', 'important');
    hudHost.style.setProperty('display', 'block', 'important');
    hudHost.style.setProperty('pointer-events', 'none', 'important');
    hudHost.style.setProperty('margin', '0', 'important');
    hudHost.style.setProperty('padding', '0', 'important');

    const shadow = hudHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, sans-serif; }
      .dc-card {
        position: fixed;
        right: 18px;
        bottom: 18px;
        pointer-events: auto;
        width: 332px;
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

      /* Autonomous AI Cursor Overlay */
      .dc-cursor {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        opacity: 0;
        transform: translate3d(0, 0, 0);
        transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
        z-index: 2147483647;
        display: flex;
        align-items: flex-start;
        gap: 6px;
      }
      .dc-cursor.dc-visible { opacity: 1; }
      .dc-cursor-label {
        margin-top: 18px;
        margin-left: -4px;
        background: rgba(15, 15, 22, 0.94);
        border: 1px solid rgba(124, 92, 255, 0.9);
        color: #FFFFFF;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 9px;
        border-radius: 999px;
        white-space: nowrap;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
      }
      .dc-ripple {
        position: fixed;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        border: 2.5px solid #38BDF8;
        background: rgba(124, 92, 255, 0.35);
        pointer-events: none;
        transform: translate(-50%, -50%) scale(0.4);
        opacity: 1;
        animation: dc-ripple-anim 0.55s ease-out forwards;
      }
      @keyframes dc-ripple-anim {
        0% { transform: translate(-50%, -50%) scale(0.35); opacity: 1; }
        100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
      }
    `;
    shadow.appendChild(style);

    // Ripple layer + AI cursor
    cursorRippleLayer = el('div');
    cursorEl = el('div', 'dc-cursor');
    cursorLabelEl = el('div', 'dc-cursor-label', 'IA Duo Cut');
    cursorEl.append(createPointerSvg(), cursorLabelEl);
    shadow.append(cursorRippleLayer, cursorEl);

    // Control Card
    hudCard = el('div', 'dc-card');

    const header = el('div', 'dc-row');
    titleEl = el('span', 'dc-title', 'Duo Cut · Google Flow');
    const right = el('div', 'dc-right');
    badgeEl = el('span', 'dc-badge', 'v1.3');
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
          updateStatus('Aucune nouvelle file trouvée — envoyez depuis Duo Cut.');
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

  function showRipple(x, y) {
    if (!cursorRippleLayer) return;
    const dot = el('div', 'dc-ripple');
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    cursorRippleLayer.appendChild(dot);
    setTimeout(() => dot.remove(), 600);
  }

  function scheduleHideCursor(delayMs = 2600) {
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    cursorHideTimer = setTimeout(() => {
      if (cursorEl && !runningNow) cursorEl.classList.remove('dc-visible');
    }, delayMs);
  }

  async function moveCursorTo(target, label, waitMs = 540) {
    buildHud();
    if (!cursorEl || !target) return { x: cursorX, y: cursorY };

    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    } catch {
      // ignore
    }
    await sleep(160);
    const rect = target.getBoundingClientRect();
    const x = Math.max(10, Math.min(window.innerWidth - 16, rect.left + rect.width / 2));
    const y = Math.max(10, Math.min(window.innerHeight - 16, rect.top + rect.height / 2));

    cursorX = x;
    cursorY = y;
    if (cursorLabelEl) cursorLabelEl.textContent = label || 'IA Duo Cut';
    cursorEl.classList.add('dc-visible');
    cursorEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;

    await sleep(waitMs);
    return { x, y };
  }

  function dispatchRealClick(target, x, y) {
    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 1,
    };
    try {
      target.dispatchEvent(new PointerEvent('pointerover', opts));
      target.dispatchEvent(new MouseEvent('mouseover', opts));
      target.dispatchEvent(new PointerEvent('pointerdown', opts));
      target.dispatchEvent(new MouseEvent('mousedown', opts));
      if (typeof target.focus === 'function') target.focus({ preventScroll: true });
      target.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0 }));
      target.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
      target.dispatchEvent(new MouseEvent('click', { ...opts, buttons: 0 }));
    } catch {
      if (typeof target.click === 'function') target.click();
    }
  }

  async function humanClick(target, label) {
    if (!target) return false;
    const { x, y } = await moveCursorTo(target, label, 540);
    showRipple(x, y);
    await sleep(90);
    dispatchRealClick(target, x, y);
    await sleep(220);
    return true;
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

    if (!total) {
      titleEl.textContent = 'Duo Cut · Google Flow';
      badgeEl.textContent = 'v1.3 · Prêt';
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
    const st = getComputedStyle(node);
    return rect.width > 8 && rect.height > 8 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
  }

  function isEnabledButton(btn) {
    if (!btn || !isVisible(btn)) return false;
    if (btn.disabled) return false;
    if (btn.getAttribute('aria-disabled') === 'true') return false;
    return true;
  }

  function isInsideHud(node) {
    return Boolean(node && node.closest && node.closest('#duocut-flow-hud-host'));
  }

  async function tryClickMatching(patterns, description) {
    const candidates = Array.from(
      document.querySelectorAll('button, a[role="button"], [role="button"], [role="option"], [role="menuitem"], [role="tab"]')
    );
    for (const node of candidates) {
      if (!isEnabledButton(node) || isInsideHud(node)) continue;
      const text = `${node.textContent || ''} ${node.getAttribute('aria-label') || ''} ${node.getAttribute('title') || ''}`.trim();
      if (patterns.some((re) => re.test(text))) {
        if (description) updateStatus(`${description}…`);
        await humanClick(node, description || text.slice(0, 28));
        await sleep(220);
        return true;
      }
    }
    return false;
  }

  function findPromptInput() {
    const textareas = Array.from(document.querySelectorAll('textarea')).filter(
      (n) => isVisible(n) && !isInsideHud(n)
    );
    if (textareas.length) {
      return textareas.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    }
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"], [role="textbox"]')).filter(
      (n) => isVisible(n) && !isInsideHud(n)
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

      if (!clickedNewProject && Date.now() - start > 1000) {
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
      await sleep(450);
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
      const opened = await tryClickMatching([/model|modèle|nano\s*banana|imagen|veo/i], 'Menu modèle');
      if (opened) {
        await sleep(300);
        await tryClickMatching(targetRe, model);
      }
    }

    const arRe =
      aspectRatio === '9:16'
        ? [/9\s*:\s*16/, /portrait/i, /vertical/i]
        : [/16\s*:\s*9/, /landscape/i, /paysage/i, /horizontal/i];
    const arOk = await tryClickMatching(arRe, `Format ${aspectRatio}`);
    if (!arOk) {
      const openedAr = await tryClickMatching([/aspect|ratio|format|proportions|crop/i], 'Menu format');
      if (openedAr) {
        await sleep(260);
        await tryClickMatching(arRe, `Format ${aspectRatio}`);
      }
    }
  }

  function getPromptText(node) {
    if (!node) return '';
    if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') return node.value || '';
    return node.innerText || node.textContent || '';
  }

  function setPromptValue(node, text) {
    node.focus();
    if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') {
      const proto = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(node, text);
      else node.value = text;
      node.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      node.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(range);
    try {
      document.execCommand('delete', false);
      const inserted = document.execCommand('insertText', false, text);
      if (!inserted) node.textContent = text;
    } catch {
      node.textContent = text;
    }
    node.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Locate Flow's generate/send/arrow button robustly (explicit labels, Material icons, OR bottom-right button in prompt box!)
  function findGenerateButton(promptInput) {
    const EXCLUDE_RE = /close|fermer|cancel|annuler|delete|supprimer|remove|add\s*media|ajouter|upload|importer|attach|joindre|settings|param|menu|more|plus|help|aide|share|partager|download|télécharger|aspect|ratio|model|modèle|crop|tune|filter/i;
    const SUBMIT_RE = /arrow_forward|arrow_upward|north_east|send|submit|soumettre|envoyer|generate|générer|create|créer|lancer|auto_awesome|spark|run\b/i;

    const describe = (b) =>
      `${b.textContent || ''} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.getAttribute('data-testid') || ''} ${b.type || ''}`.trim();

    const inputRect = promptInput ? promptInput.getBoundingClientRect() : null;

    // 1. Climb from promptInput to its local composer box (closest form or parent holding multiple buttons)
    const containers = [];
    if (promptInput) {
      const form = promptInput.closest('form');
      if (form) containers.push(form);
      let node = promptInput.parentElement;
      for (let depth = 0; depth < 6 && node && node !== document.body; depth++) {
        containers.push(node);
        node = node.parentElement;
      }
    }

    // Score buttons inside composer containers first
    for (const box of containers) {
      const btns = Array.from(box.querySelectorAll('button, [role="button"]')).filter(
        (b) => isEnabledButton(b) && !isInsideHud(b) && b !== promptInput
      );
      if (!btns.length) continue;

      const explicit = btns.find((b) => {
        const d = describe(b);
        return SUBMIT_RE.test(d) && !EXCLUDE_RE.test(d);
      });
      if (explicit) return explicit;

      // Also match Flow's icon-only circular submit button (type=submit OR has SVG/icon on the RIGHT side of the prompt bar!)
      const submitType = btns.find((b) => b.getAttribute('type') === 'submit');
      if (submitType) return submitType;

      if (inputRect) {
        const iconCandidates = btns.filter((b) => {
          const d = describe(b);
          if (EXCLUDE_RE.test(d)) return false;
          const r = b.getBoundingClientRect();
          const hasIcon = Boolean(b.querySelector('svg, i, span[class*="icon"], mat-icon'));
          const nearBottomRight =
            r.left >= inputRect.left + inputRect.width * 0.45 &&
            r.bottom >= inputRect.top - 24 &&
            r.top <= inputRect.bottom + 80;
          return (hasIcon || b.textContent.trim().length <= 12) && nearBottomRight;
        });
        if (iconCandidates.length) {
          // Pick the rightmost button (classic Flow send arrow button position!)
          return iconCandidates.sort(
            (a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right
          )[0];
        }
      }
    }

    // 2. Fallback: global enabled button matching explicit submit keywords/icons
    const globalBtns = Array.from(document.querySelectorAll('button, [role="button"]')).filter(
      (b) => isEnabledButton(b) && !isInsideHud(b)
    );
    const globalExplicit = globalBtns.find((b) => {
      const d = describe(b);
      return SUBMIT_RE.test(d) && !EXCLUDE_RE.test(d);
    });
    if (globalExplicit) return globalExplicit;

    return null;
  }

  async function waitForGenerateButton(promptInput, timeoutMs = 4000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const btn = findGenerateButton(promptInput);
      if (btn) return btn;
      await sleep(220);
    }
    return null;
  }

  function pressEnterCombo(inputNode, withCtrl = false) {
    if (!inputNode) return;
    inputNode.focus();
    const init = {
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
      ctrlKey: withCtrl,
      metaKey: withCtrl,
      bubbles: true,
      cancelable: true,
    };
    inputNode.dispatchEvent(new KeyboardEvent('keydown', init));
    inputNode.dispatchEvent(new KeyboardEvent('keypress', init));
    inputNode.dispatchEvent(new KeyboardEvent('keyup', init));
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
      if (!document.getElementById('duocut-flow-hud-host')) {
        buildHud();
        if (currentState) renderState(currentState);
      }

      const item = getCurrentItem();
      const imgs = Array.from(document.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.currentSrc || img.src;
        if (!src || isInsideHud(img)) continue;
        if (img.complete && img.naturalWidth >= 280 && img.naturalHeight >= 180) {
          if (item) attachPickButton(img);
          if (item && currentState?.running && !seenImages.has(src)) {
            seenImages.add(src);
            if (currentState.autoPickFirst && busySceneId === item.sceneId) {
              busySceneId = null;
              moveCursorTo(img, `Envoi scène ${item.index + 1} → Duo Cut`, 520).then(async ({ x, y }) => {
                showRipple(x, y);
                const dataUrl = await imgToDataUrl(img);
                if (!dataUrl) return;
                safeSend(
                  {
                    type: 'IMAGE_CAPTURED',
                    payload: { sceneId: item.sceneId, index: item.index, dataUrl },
                  },
                  (res) => {
                    if (res?.state) renderState(res.state);
                    scheduleHideCursor(2200);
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
      updateStatus(`Recherche du champ prompt — Scène ${item.index + 1}…`);

      const input = await ensurePromptInput(15000);
      if (!input) {
        updateStatus('Ouvrez un projet Flow puis cliquez « Coller & générer ». (Prompt copié)');
        return;
      }

      updateStatus(`Réglage ${currentState.model} · ${currentState.aspectRatio}…`);
      await selectModelAndAspect(currentState.model, currentState.aspectRatio);

      const activeInput = findPromptInput() || input;
      await humanClick(activeInput, `Collage scène ${item.index + 1}…`);
      setPromptValue(activeInput, item.prompt);
      await sleep(360);

      updateStatus(`Recherche du bouton Générer sur Flow…`);
      const genBtn = await waitForGenerateButton(activeInput, 4000);
      if (genBtn) {
        await humanClick(genBtn, `Lancement scène ${item.index + 1} !`);
        await sleep(550);

        // Verify prompt box cleared or button became busy; if still filled, try Enter once too
        const stillText = getPromptText(activeInput).trim();
        if (stillText && stillText === item.prompt.trim()) {
          pressEnterCombo(activeInput, false);
          await sleep(260);
          pressEnterCombo(activeInput, true);
        }
        updateStatus(`Génération lancée — Scène ${item.index + 1}… en attente de l’image.`);
      } else {
        pressEnterCombo(activeInput, false);
        await sleep(250);
        pressEnterCombo(activeInput, true);
        const form = activeInput.closest('form');
        if (form && typeof form.requestSubmit === 'function') {
          try { form.requestSubmit(); } catch { /* ignore */ }
        }
        updateStatus(`Prompt collé & Entrée envoyée — vérifiez la génération dans Flow.`);
      }
    } finally {
      runningNow = false;
      scheduleHideCursor(3000);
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
          setTimeout(() => runCurrentScene(false), 600);
        }
      }
    });
  } catch {
    // ignore
  }

  function pollDesktopQueue() {
    if (syncInFlight || runningNow) return;
    syncInFlight = true;
    safeSend({ type: 'GET_STATE' }, (state) => {
      syncInFlight = false;
      if (!state) return;
      const prevQueueId = currentState?.lastQueueId;
      const hasNewQueue =
        state.lastQueueId &&
        state.lastQueueId !== prevQueueId &&
        state.running &&
        Array.isArray(state.items) &&
        state.items.length > 0;
      renderState(state);
      if (hasNewQueue) {
        setTimeout(() => runCurrentScene(false), 500);
      }
    });
  }

  function boot() {
    try {
      buildHud();
      watchForNewImages();
      safeSend({ type: 'GET_STATE' }, (state) => {
        if (state) renderState(state);
        if (state?.running && state?.items?.length) {
          setTimeout(() => runCurrentScene(false), 1000);
        }
      });

      // Keep polling local desktop server every 2.5s so Duo Cut knows this Flow tab is ALREADY open (no duplicate tab!)
      setInterval(pollDesktopQueue, 2500);
    } catch (err) {
      console.error('[DuoCut Flow]', err);
    }
  }

  if (document.body || document.documentElement) boot();
  else window.addEventListener('DOMContentLoaded', boot, { once: true });
})();
