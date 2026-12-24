// Content script injected into Google Flow (https://labs.google/*, https://flow.google/*, etc.)
// v1.5.0: Reads the ENTIRE semantic DOM of Google Flow (labels, aria-labels, roles, icons, zones, status texts),
// asks the local Duo Cut Studio Gemini AI (/api/flow/decide) which exact element ref to click,
// and moves the visible autonomous AI cursor with live reasoning.
// Zero innerHTML (100% TrustedHTML / CSP safe).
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
  let readEl = null;
  let titleEl = null;
  let promptEl = null;
  let badgeEl = null;
  let toggleBtn = null;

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

  function sendAsync(msg) {
    return new Promise((resolve) => safeSend(msg, resolve));
  }

  function updateStatus(text) {
    if (statusEl) statusEl.textContent = text;
    safeSend({ type: 'UPDATE_PREFS', statusText: text });
  }

  function updateReadInfo(text) {
    if (readEl) readEl.textContent = text;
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
        width: 342px;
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
        margin: 8px 0 6px;
        padding: 7px 8px;
        border-radius: 8px;
        background: #1A1A25;
        border: 1px solid #2C2C3A;
        color: #E4E4E7;
        font-size: 11px;
        max-height: 70px;
        overflow-y: auto;
        line-height: 1.35;
        word-break: break-word;
      }
      .dc-read {
        font-size: 10px;
        color: #A7F3D0;
        background: rgba(16, 185, 129, 0.1);
        border: 1px solid rgba(16, 185, 129, 0.25);
        border-radius: 6px;
        padding: 4px 7px;
        margin-bottom: 6px;
        line-height: 1.28;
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

      .dc-cursor {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        opacity: 0;
        transform: translate3d(0, 0, 0);
        transition: transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
        z-index: 2147483647;
        display: flex;
        align-items: flex-start;
        gap: 6px;
      }
      .dc-cursor.dc-visible { opacity: 1; }
      .dc-cursor-label {
        margin-top: 18px;
        margin-left: -4px;
        background: rgba(15, 15, 22, 0.96);
        border: 1px solid rgba(124, 92, 255, 0.95);
        color: #FFFFFF;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        white-space: nowrap;
        max-width: 280px;
        overflow: hidden;
        text-overflow: ellipsis;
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

    cursorRippleLayer = el('div');
    cursorEl = el('div', 'dc-cursor');
    cursorLabelEl = el('div', 'dc-cursor-label', 'IA Duo Cut');
    cursorEl.append(createPointerSvg(), cursorLabelEl);
    shadow.append(cursorRippleLayer, cursorEl);

    hudCard = el('div', 'dc-card');

    const header = el('div', 'dc-row');
    titleEl = el('span', 'dc-title', 'Duo Cut · Google Flow');
    const right = el('div', 'dc-right');
    badgeEl = el('span', 'dc-badge', 'v1.5');
    miniBtn = el('button', 'dc-icon-btn', '−');
    miniBtn.type = 'button';
    miniBtn.title = 'Réduire';
    right.append(badgeEl, miniBtn);
    header.append(titleEl, right);

    bodyEl = el('div');
    promptEl = el('div', 'dc-prompt', 'Cliquez « Sync Duo Cut » ou envoyez vos scènes depuis Duo Cut Studio.');
    readEl = el('div', 'dc-read', 'Lecture page Flow prête');
    statusEl = el('div', 'dc-status', 'Extension active sur Google Flow ✓');

    const actions = el('div', 'dc-actions');
    const injectBtn = el('button', 'dc-btn dc-btn-primary', 'Analyser & générer cette scène');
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

    bodyEl.append(promptEl, readEl, statusEl, actions);
    hudCard.append(header, bodyEl);
    shadow.appendChild(hudCard);

    (document.body || document.documentElement).appendChild(hudHost);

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

  function scheduleHideCursor(delayMs = 2400) {
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    cursorHideTimer = setTimeout(() => {
      if (cursorEl && !runningNow) cursorEl.classList.remove('dc-visible');
    }, delayMs);
  }

  async function moveCursorTo(target, label, waitMs = 480) {
    buildHud();
    if (!cursorEl || !target) return { x: cursorX, y: cursorY };
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    } catch {
      // ignore
    }
    await sleep(110);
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
      target.click();
    } catch {
      if (typeof target.click === 'function') target.click();
    }
  }

  async function humanClick(target, label) {
    if (!target) return false;
    const { x, y } = await moveCursorTo(target, label, 480);
    showRipple(x, y);
    await sleep(80);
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
      badgeEl.textContent = 'v1.5 · Prêt';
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
    return (
      rect.width > 8 &&
      rect.height > 8 &&
      st.visibility !== 'hidden' &&
      st.display !== 'none' &&
      Number(st.opacity) > 0.05
    );
  }

  function isInsideHud(node) {
    return Boolean(node && node.closest && node.closest('#duocut-flow-hud-host'));
  }

  function getAccessibleLabel(node) {
    const parts = [
      node.getAttribute('aria-label') || '',
      node.getAttribute('title') || '',
      node.getAttribute('placeholder') || '',
      node.getAttribute('data-placeholder') || '',
      node.getAttribute('data-tooltip') || '',
    ];
    const ariaLabelled = node.getAttribute('aria-labelledby');
    if (ariaLabelled) {
      ariaLabelled.split(/\s+/).forEach((id) => {
        const refNode = document.getElementById(id);
        if (refNode) parts.push(refNode.textContent || '');
      });
    }
    const text = (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) parts.push(text.slice(0, 80));
    return parts.filter(Boolean).join(' · ').slice(0, 120);
  }

  function detectIconHint(node) {
    const text = (node.textContent || '').trim().toLowerCase();
    if (/arrow_forward|arrow_upward|north_east|send/.test(text)) return 'arrow-submit';
    if (/^stop$|stop_circle/.test(text)) return 'square-stop';
    if (/settings|tune/.test(text)) return 'gear-settings';
    if (/auto_awesome|spark/.test(text)) return 'spark-toggle';
    if (/^add$|add_circle/.test(text)) return 'plus-add';

    const label = getAccessibleLabel(node).toLowerCase();
    if (/\bstop\b|arrêter|arreter|interrompre|cancel|annuler/.test(label)) return 'square-stop';
    if (/envoyer|send|submit|soumettre|générer|generer|generate|lancer/.test(label)) return 'arrow-submit';
    if (/param|réglage|reglage|setting|config|tune/.test(label)) return 'gear-settings';

    const svg = node.querySelector('svg');
    if (svg) {
      const hasOnlyRect = Boolean(svg.querySelector('rect')) && !svg.querySelector('path, polyline, polygon, circle');
      if (hasOnlyRect) return 'square-stop';
      const paths = Array.from(svg.querySelectorAll('path')).map((p) => p.getAttribute('d') || '').join(' ');
      if (node.getAttribute('role') === 'switch' || node.getAttribute('aria-checked') !== null) return 'spark-toggle';
      if (paths.length > 0 && node.getBoundingClientRect().width <= 54) {
        if (node.closest('form') || node.getAttribute('type') === 'submit') return 'arrow-submit';
      }
      return 'svg';
    }
    return '';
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

  function findPromptBar(promptInput) {
    if (!promptInput) return null;
    const inputRect = promptInput.getBoundingClientRect();
    let node = promptInput.parentElement;
    for (let depth = 0; depth < 6 && node && node !== document.body; depth++) {
      const r = node.getBoundingClientRect();
      const btns = Array.from(node.querySelectorAll('button, [role="button"], [role="switch"]')).filter(
        (b) => isVisible(b) && !isInsideHud(b)
      );
      if (
        btns.length >= 2 &&
        r.width >= inputRect.width &&
        r.width <= window.innerWidth * 0.88 &&
        r.height <= 260
      ) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  // Classify semantic zone of any element by inspecting its true DOM ancestry & relationship to the prompt bar
  function classifyZone(node, promptBar) {
    if (node.closest('[role="menu"], [role="listbox"], [role="dialog"], [data-radix-popper-content-wrapper], .cdk-overlay-pane')) {
      return 'popup-menu';
    }
    if (promptBar && promptBar.contains(node)) return 'prompt-bar';
    if (node.closest('aside, nav, [role="navigation"]')) return 'sidebar';
    if (node.closest('header')) return 'top-header';
    const rect = node.getBoundingClientRect();
    if (rect.top < 72) return 'top-header';
    if (rect.left < window.innerWidth * 0.16 && rect.top < window.innerHeight * 0.78) return 'sidebar';
    return 'main';
  }

  // READ THE ENTIRE VISIBLE SEMANTIC DOM OF GOOGLE FLOW
  function readFlowPageSnapshot() {
    document.querySelectorAll('[data-dc-ref]').forEach((n) => n.removeAttribute('data-dc-ref'));

    const promptInput = findPromptInput();
    const promptBar = findPromptBar(promptInput);
    const refMap = new Map();
    const elements = [];

    const selector = [
      'button',
      'a[role="button"]',
      '[role="button"]',
      '[role="switch"]',
      '[role="option"]',
      '[role="menuitem"]',
      '[role="menuitemradio"]',
      '[role="tab"]',
      '[role="combobox"]',
      'textarea',
      'input:not([type="hidden"])',
      '[contenteditable="true"]',
      '[role="textbox"]',
    ].join(',');

    const nodes = Array.from(document.querySelectorAll(selector)).filter(
      (n) => isVisible(n) && !isInsideHud(n)
    );

    let idx = 1;
    for (const node of nodes) {
      if (elements.length >= 85) break;
      const ref = `el_${idx++}`;
      node.setAttribute('data-dc-ref', ref);
      refMap.set(ref, node);

      const zone = classifyZone(node, promptBar);
      const role =
        node.getAttribute('role') ||
        (node.tagName === 'TEXTAREA' || node.isContentEditable ? 'textbox' : node.tagName.toLowerCase());
      const rect = node.getBoundingClientRect();
      const icon = detectIconHint(node);
      const isInput = role === 'textbox' || node.tagName === 'TEXTAREA' || node.tagName === 'INPUT';
      const val = isInput
        ? (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT' ? node.value : node.innerText || node.textContent || '')
        : '';

      elements.push({
        ref,
        zone,
        role,
        label: getAccessibleLabel(node),
        icon,
        enabled: !node.disabled && node.getAttribute('aria-disabled') !== 'true',
        checked: node.getAttribute('aria-checked') === 'true' ? true : node.getAttribute('aria-checked') === 'false' ? false : null,
        valuePreview: String(val || '').trim().slice(0, 60),
        rightEdge: Math.round(rect.right),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    }

    // Read visible generation/status texts inside the page (e.g. "Génération de 1 image...", "53 %")
    const statusTexts = [];
    const seenTxt = new Set();
    const textWalker = document.querySelectorAll('div, span, p');
    for (const t of textWalker) {
      if (isInsideHud(t) || t.children.length > 0) continue;
      const txt = (t.textContent || '').trim();
      if (!txt || txt.length > 90) continue;
      if (/génération|generating|\b\d{1,3}\s*%|erreur|error|impossible|quota|limite/i.test(txt)) {
        if (!seenTxt.has(txt)) {
          seenTxt.add(txt);
          statusTexts.push(txt);
          if (statusTexts.length >= 8) break;
        }
      }
    }

    return {
      url: location.href,
      title: document.title,
      hasPromptInput: Boolean(promptInput),
      elements,
      statusTexts,
      refMap,
    };
  }

  // Ask Gemini on local server to read the snapshot and choose the exact ref (with safe semantic local fallback!)
  async function decideAction(goal, snapshot, state) {
    const aiRes = await sendAsync({
      type: 'DECIDE_FLOW_ACTION',
      payload: {
        goal,
        model: state.model,
        aspectRatio: state.aspectRatio,
        snapshot: {
          url: snapshot.url,
          statusTexts: snapshot.statusTexts,
          elements: snapshot.elements.map(({ ref, zone, role, label, icon, enabled, checked, valuePreview }) => ({
            ref,
            zone,
            role,
            label,
            icon,
            enabled,
            checked,
            valuePreview,
          })),
        },
      },
    });

    if (aiRes?.ok && aiRes.source === 'gemini' && aiRes.action) {
      updateReadInfo(`IA Gemini (${snapshot.elements.length} él.) : ${aiRes.reason || aiRes.action}`);
      return aiRes;
    }

    // Pure semantic local fallback (still reads exact zone/role/label/icon — never blind pixels!)
    const els = snapshot.elements;
    const isDanger = (e) => /collection|biblioth|library|dossier|folder|outil|tool|personnage|character/i.test(e.label);

    if (goal === 'ensure_prompt_open') {
      if (snapshot.hasPromptInput) return { action: 'done', ref: '', reason: 'Champ prompt déjà ouvert' };
      const btn = els.find(
        (e) => e.enabled && !isDanger(e) && /nouveau\s*projet|new\s*project|create\s*with\s*flow|commencer|get\s*started/i.test(e.label)
      );
      return btn ? { action: 'click', ref: btn.ref, reason: 'Ouverture nouveau projet' } : { action: 'none', ref: '', reason: 'En attente de la page projet' };
    }

    if (goal === 'focus_prompt') {
      const box =
        els.find((e) => e.zone === 'prompt-bar' && e.role === 'textbox') ||
        els.find((e) => e.role === 'textbox' && e.zone !== 'sidebar' && e.zone !== 'top-header');
      return box ? { action: 'click', ref: box.ref, reason: 'Focus champ prompt' } : { action: 'none', ref: '', reason: 'Champ prompt introuvable' };
    }

    if (goal === 'open_settings') {
      if (els.some((e) => e.zone === 'popup-menu')) return { action: 'done', ref: '', reason: 'Menu déjà ouvert' };
      const gear = els.find(
        (e) => e.zone === 'prompt-bar' && e.enabled && (e.icon === 'gear-settings' || /settings|param|tune|modèle|model/i.test(e.label))
      );
      return gear ? { action: 'click', ref: gear.ref, reason: 'Réglages modèle & format' } : { action: 'none', ref: '', reason: 'Aucun bouton réglages' };
    }

    if (goal === 'pick_model') {
      const re = state.model === 'Nano Banana 2' ? /nano\s*banana\s*2|banana\s*2/i : /nano\s*banana\s*pro|banana\s*pro/i;
      const opt = els.find((e) => (e.zone === 'popup-menu' || e.zone === 'prompt-bar') && e.enabled && re.test(e.label));
      return opt ? { action: 'click', ref: opt.ref, reason: `Modèle ${state.model}` } : { action: 'none', ref: '', reason: 'Modèle déjà sélectionné' };
    }

    if (goal === 'pick_ratio') {
      const re = state.aspectRatio === '9:16' ? /9\s*:\s*16|portrait|vertical/i : /16\s*:\s*9|paysage|landscape|horizontal/i;
      const opt = els.find((e) => (e.zone === 'popup-menu' || e.zone === 'prompt-bar') && e.enabled && re.test(e.label));
      return opt ? { action: 'click', ref: opt.ref, reason: `Format ${state.aspectRatio}` } : { action: 'none', ref: '', reason: 'Format déjà sélectionné' };
    }

    if (goal === 'click_generate') {
      const barBtns = els.filter((e) => e.zone === 'prompt-bar' && e.role !== 'textbox' && !isDanger(e));
      const rightmost = [...barBtns].sort((a, b) => b.rightEdge - a.rightEdge);
      if (rightmost[0]?.icon === 'square-stop' || snapshot.statusTexts.some((t) => /génération|generating|\d+\s*%/i.test(t))) {
        return { action: 'wait', ref: '', reason: 'Génération déjà en cours sur Flow' };
      }
      const explicit = rightmost.find((e) => e.enabled && e.icon === 'arrow-submit');
      if (explicit) {
        updateReadInfo(`Lecture locale (${els.length} él.) : bouton d’envoi identifié`);
        return { action: 'click', ref: explicit.ref, reason: 'Clic bouton Générer' };
      }
      const circle = rightmost.find(
        (e) =>
          e.enabled &&
          e.role !== 'switch' &&
          e.icon !== 'gear-settings' &&
          e.icon !== 'spark-toggle' &&
          e.icon !== 'plus-add' &&
          e.icon !== 'square-stop' &&
          e.width >= 24 &&
          e.width <= 62 &&
          e.height >= 24 &&
          e.height <= 62
      );
      if (circle) {
        updateReadInfo(`Lecture locale (${els.length} él.) : bouton rond de la barre prompt`);
        return { action: 'click', ref: circle.ref, reason: 'Clic bouton rond Générer' };
      }
      return { action: 'none', ref: '', reason: 'Bouton Générer introuvable' };
    }

    return { action: 'none', ref: '', reason: '' };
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

  function pressEnter(inputNode) {
    if (!inputNode) return;
    inputNode.focus();
    const init = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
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
      const res = await sendAsync({ type: 'FETCH_IMAGE_DATAURL', url: src });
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

      // STEP 1: Read page and open project if needed
      updateStatus(`Lecture complète de Google Flow (scène ${item.index + 1})…`);
      let snap = readFlowPageSnapshot();
      updateReadInfo(`${snap.elements.length} contrôle(s) lu(s) sur la page`);

      if (!snap.hasPromptInput) {
        const dOpen = await decideAction('ensure_prompt_open', snap, currentState);
        if (dOpen.action === 'click' && snap.refMap.get(dOpen.ref)) {
          await humanClick(snap.refMap.get(dOpen.ref), dOpen.reason || 'Nouveau projet Flow');
          await sleep(1600);
          snap = readFlowPageSnapshot();
        }
      }

      if (!snap.hasPromptInput) {
        updateStatus('Ouvrez un projet Flow puis cliquez « Analyser & générer ».');
        return;
      }

      // STEP 2: Check if Flow is currently busy generating
      if (snap.statusTexts.some((t) => /génération|generating|\d+\s*%/i.test(t))) {
        updateStatus('Génération déjà en cours sur Flow — patientez…');
        return;
      }

      // STEP 3: Optional model & ratio configuration inside prompt bar / popup menu ONLY
      const dSettings = await decideAction('open_settings', snap, currentState);
      if (dSettings.action === 'click' && snap.refMap.get(dSettings.ref)) {
        await humanClick(snap.refMap.get(dSettings.ref), dSettings.reason || 'Réglages Flow');
        await sleep(350);
        const menuSnap = readFlowPageSnapshot();
        const dModel = await decideAction('pick_model', menuSnap, currentState);
        if (dModel.action === 'click' && menuSnap.refMap.get(dModel.ref)) {
          await humanClick(menuSnap.refMap.get(dModel.ref), dModel.reason || currentState.model);
          await sleep(250);
        }
        const ratioSnap = readFlowPageSnapshot();
        const dRatio = await decideAction('pick_ratio', ratioSnap, currentState);
        if (dRatio.action === 'click' && ratioSnap.refMap.get(dRatio.ref)) {
          await humanClick(ratioSnap.refMap.get(dRatio.ref), dRatio.reason || currentState.aspectRatio);
          await sleep(220);
        }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await sleep(240);
      }

      // STEP 4: Re-read page, focus prompt box, paste prompt
      snap = readFlowPageSnapshot();
      const dFocus = await decideAction('focus_prompt', snap, currentState);
      const inputEl = (dFocus.ref && snap.refMap.get(dFocus.ref)) || findPromptInput();
      if (!inputEl) {
        updateStatus('Champ prompt introuvable sur la page Flow.');
        return;
      }

      await humanClick(inputEl, dFocus.reason || `Saisie scène ${item.index + 1}`);
      setPromptValue(inputEl, item.prompt);
      await sleep(450);

      // STEP 5: Re-read page AFTER pasting so AI sees the newly enabled exact Generate button!
      updateStatus('Relecture de la page pour cibler le bouton Générer…');
      snap = readFlowPageSnapshot();
      const dGen = await decideAction('click_generate', snap, currentState);

      if (dGen.action === 'wait') {
        updateStatus(dGen.reason || 'Génération déjà en cours sur Flow…');
        return;
      }

      const genEl = dGen.action === 'click' && dGen.ref ? snap.refMap.get(dGen.ref) : null;
      if (genEl) {
        await humanClick(genEl, dGen.reason || `Génération scène ${item.index + 1}`);
        await sleep(750);

        // Verify by re-reading page if generation started
        const afterSnap = readFlowPageSnapshot();
        const started =
          afterSnap.statusTexts.some((t) => /génération|generating|\d+\s*%/i.test(t)) ||
          afterSnap.elements.some((e) => e.zone === 'prompt-bar' && e.icon === 'square-stop');

        if (!started) {
          pressEnter(inputEl);
          updateStatus(`Clic + Entrée envoyés — vérifiez la scène ${item.index + 1} sur Flow.`);
        } else {
          updateStatus(`Génération confirmée — Scène ${item.index + 1} en cours ✓`);
        }
      } else {
        pressEnter(inputEl);
        updateStatus('Prompt collé & Entrée envoyée — vérifiez la barre de prompt Flow.');
      }
    } finally {
      runningNow = false;
      scheduleHideCursor(2600);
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
        const snap = readFlowPageSnapshot();
        updateReadInfo(`${snap.elements.length} contrôle(s) lu(s) · prêt`);
        if (state?.running && state?.items?.length) {
          setTimeout(() => runCurrentScene(false), 1000);
        }
      });

      setInterval(pollDesktopQueue, 2500);
    } catch (err) {
      console.error('[DuoCut Flow]', err);
    }
  }

  if (document.body || document.documentElement) boot();
  else window.addEventListener('DOMContentLoaded', boot, { once: true });
})();
