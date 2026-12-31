/**
 * src/browser-bundle.mjs — Generates the lightweight runtime JS injected via CDP
 */
import { WORLDLINES, ACCENT_SWATCHES } from './themes.mjs';

export function buildBrowserBundle({ config, cssText }) {
  const bootPayload = JSON.stringify({
    config,
    cssText,
    worldlines: Object.values(WORLDLINES).map((w) => ({
      id: w.id,
      code: w.code || w.divergence,
      name: w.name,
      divergence: w.code || w.divergence,
      tagline: w.tagline,
      swatches: w.swatches
    })),
    accents: ACCENT_SWATCHES
  });

  return `((boot) => {
  if (window.top !== window) return;

  // Clean previous injection safely on hot-reload
  if (typeof window.__wl_cleanup === 'function') {
    try { window.__wl_cleanup(); } catch {}
  }
  window.__wl_latest_metrics = null;
  window.__wl_last_cid = '';

  // Preserve active Settings tab & scroll across hot-reloads
  let restoreSettingsOpen = false;
  let prevPaneScroll = 0;
  let prevRightScroll = 0;
  try {
    const prevBtn = document.getElementById('wl-settings-nav-btn');
    const prevPane = document.getElementById('wl-settings-pane');
    restoreSettingsOpen = Boolean(
      (prevBtn && prevBtn.getAttribute('data-active') === '1') ||
      (prevPane && prevPane.style.display !== 'none')
    );
    if (prevPane) {
      prevPaneScroll = prevPane.scrollTop || 0;
      prevRightScroll = prevPane.parentElement ? (prevPane.parentElement.scrollTop || 0) : 0;
    }
  } catch {}

  // Remove stale Settings & Metrics nodes so updated layout and listeners mount cleanly
  try {
    for (const oldId of ['wl-settings-nav-btn', 'wl-settings-pane', 'wl-metrics-pill', 'wl-metrics-popover', 'wl-quota-pill', 'wl-quota-popover', 'wl-top-activity-bar']) {
      const el = document.getElementById(oldId);
      if (el) el.remove();
    }
    document.querySelectorAll('[data-wl-hidden="1"]').forEach((el) => {
      el.style.display = '';
      el.removeAttribute('data-wl-hidden');
    });
    document.querySelectorAll('[data-wl-nav-bound="1"]').forEach((el) => el.removeAttribute('data-wl-nav-bound'));
    document.querySelectorAll('[data-testid="model-selector-trigger"], [data-testid="permissions-selector-trigger"]').forEach((el) => { delete el.__wlSig; });
  } catch {}

  // Clean any leftover DOM artifacts from previously uninstalled third-party themes
  try {
    for (const staleId of [
      'ag-live-metrics-pill',
      'ag-side-metrics-pill',
      'ag-live-metrics-tooltip',
      'ag-turn-metrics-tooltip',
      'ag-codex-theme',
      'ag-user-theme-vars',
      'ag-user-custom-style'
    ]) {
      const el = document.getElementById(staleId);
      if (el) el.remove();
    }
    document.querySelectorAll('.ag-live-metrics-pill, .ag-turn-metrics').forEach((el) => el.remove());
  } catch {}

  const cfg = boot.config || {};
  const isEnabled = cfg.enabled !== false;
  const root = document.documentElement;
  root.removeAttribute('data-wl-animated-bg');
  root.removeAttribute('data-wl-quota-probe');
  const cleanups = [];

  const resetVisualModAttributes = () => {
    root.removeAttribute('data-wl-active');
    root.removeAttribute('data-wl-preset');
    root.removeAttribute('data-wl-running');
    root.removeAttribute('data-wl-doc-hidden');
    root.removeAttribute('data-wl-quota-probe');
    for (const id of ['wl-metrics-pill', 'wl-metrics-popover', 'wl-quota-pill', 'wl-quota-popover', 'wl-top-activity-bar']) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
    document.querySelectorAll('[data-wl-model], [data-wl-orch], [data-wl-effort], [data-wl-perm], [data-wl-view-usage], [data-wl-view-usage-label], [data-wl-proj], [data-wl-proj-child], [data-wl-copied], [data-wl-copied-btn]').forEach((el) => {
      el.removeAttribute('data-wl-model');
      el.removeAttribute('data-wl-orch');
      el.removeAttribute('data-wl-effort');
      el.removeAttribute('data-wl-perm');
      el.removeAttribute('data-wl-view-usage');
      el.removeAttribute('data-wl-view-usage-label');
      el.removeAttribute('data-wl-proj');
      el.removeAttribute('data-wl-proj-child');
      el.removeAttribute('data-wl-copied');
      el.removeAttribute('data-wl-copied-btn');
      if (el.style) el.style.removeProperty('--wl-proj-color');
      delete el.__wlSig;
    });
    document.querySelectorAll('svg[data-wl-logo-enhanced="1"]').forEach((svg) => {
      if (svg.dataset.wlOrigSvg) svg.innerHTML = svg.dataset.wlOrigSvg;
      svg.removeAttribute('data-wl-logo-enhanced');
      delete svg.dataset.wlOrigSvg;
    });
  };

  if (cfg.uninstall) {
    resetVisualModAttributes();
    for (const id of ['wl-theme-style', 'wl-settings-nav-btn', 'wl-settings-pane']) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
    return;
  }

  let styleEl = document.getElementById('wl-theme-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'wl-theme-style';
    (document.head || root).appendChild(styleEl);
  }
  styleEl.textContent = boot.cssText || '';

  if (!isEnabled) {
    resetVisualModAttributes();
  } else {
    // 1. Mount CSS & theme attributes
    root.setAttribute('data-wl-active', '1');
    root.setAttribute('data-wl-preset', cfg.preset || 'cyberpunk');
  }

  // 1a. Enhance top-left Antigravity vector logo with authentic rainbow gradient
  function enhanceAntigravityLogo() {
    try {
      const svgs = document.querySelectorAll('button[data-testid="app-logo-menu-trigger"] svg, button[data-testid="app-icon-new-conversation-button"] svg');
      for (const svg of svgs) {
        if (svg.getAttribute('data-wl-logo-enhanced') === '1') continue;
        const paths = Array.from(svg.querySelectorAll('path'))
          .map((p) => p.getAttribute('d') || '')
          .filter(Boolean);
        if (paths.length === 0) continue;
        if (!svg.dataset.wlOrigSvg) svg.dataset.wlOrigSvg = svg.innerHTML;
        const clipPaths = paths.map((d) => '<path d="' + d.replace(/"/g, '&quot;') + '"/>').join('');
        svg.innerHTML =
          '<defs>' +
          '<clipPath id="wl-agy-logo-clip">' + clipPaths + '</clipPath>' +
          '<radialGradient id="wl-agy-g-green" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#38d977" stop-opacity="0.95"/>' +
          '<stop offset="68%" stop-color="#38d977" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<radialGradient id="wl-agy-g-gold" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#facc15" stop-opacity="0.98"/>' +
          '<stop offset="68%" stop-color="#facc15" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<radialGradient id="wl-agy-g-coral" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#ff5a4e" stop-opacity="0.96"/>' +
          '<stop offset="70%" stop-color="#ff5a4e" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<radialGradient id="wl-agy-g-sky" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#2f88ff" stop-opacity="0.95"/>' +
          '<stop offset="75%" stop-color="#2f88ff" stop-opacity="0"/>' +
          '</radialGradient>' +
          '</defs>' +
          '<g clip-path="url(#wl-agy-logo-clip)">' +
          '<rect width="180" height="180" fill="#2575fc"/>' +
          '<circle cx="52" cy="78" r="68" fill="url(#wl-agy-g-green)"/>' +
          '<circle cx="88" cy="34" r="54" fill="url(#wl-agy-g-gold)"/>' +
          '<circle cx="122" cy="60" r="56" fill="url(#wl-agy-g-coral)"/>' +
          '<circle cx="92" cy="118" r="78" fill="url(#wl-agy-g-sky)"/>' +
          '</g>';
        svg.setAttribute('data-wl-logo-enhanced', '1');
      }
    } catch {}
  }

  // 1b. Colorize model names, reasoning effort, Permissions pill & View Usage
  function classifyModel(rawText) {
    const t = String(rawText || '').trim();
    if (!t) return '';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*neon/i.test(t)) return 'neon';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*carbon/i.test(t)) return 'carbon';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*argon/i.test(t)) return 'argon';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*hydrogen/i.test(t)) return 'hydrogen';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*helium/i.test(t)) return 'helium';
    if (/gemini\\s*\\d*(?:\\.\\d+)?\\s*flash/i.test(t)) return 'flash';
    if (/claude/i.test(t)) return 'claude';
    if (/\\bgpt\\b/i.test(t)) return 'gpt';
    return '';
  }

  function classifyEffort(rawText) {
    const t = String(rawText || '').trim();
    if (/^(?:extra[\\s_-]*high|x[\\s_-]*high)$/i.test(t)) return 'extra-high';
    if (/^high$/i.test(t)) return 'high';
    if (/^medium$/i.test(t)) return 'medium';
    if (/^low$/i.test(t)) return 'low';
    return '';
  }

  function classifyPermission(rawText) {
    const t = String(rawText || '').trim();
    if (/\\bturbo\\b/i.test(t)) return 'turbo';
    if (/\\bauto\\b/i.test(t)) return 'auto';
    if (/\\bstrict\\b/i.test(t)) return 'strict';
    if (/\\bdefault\\b/i.test(t)) return 'default';
    return '';
  }

  function findModelLabelSpan(container, fallbackEl) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const val = (node.nodeValue || '').trim();
      if (!val || /^(New|Leaving Soon|Notice|Low|Medium|High|Extra High|Orchestrator)$/i.test(val)) continue;
      if (classifyModel(val)) {
        return node.parentElement || fallbackEl;
      }
    }
    return fallbackEl;
  }

  function tagOrchestratorLabels(container) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const val = (node.nodeValue || '').trim();
      if (/^orchestrator$/i.test(val) && node.parentElement && !node.parentElement.hasAttribute('data-wl-model')) {
        node.parentElement.setAttribute('data-wl-orch', '1');
      }
    }
  }

  function tagEffortLabels(container) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const val = (node.nodeValue || '').trim();
      const effort = classifyEffort(val);
      if (effort && node.parentElement && !node.parentElement.hasAttribute('data-wl-model')) {
        node.parentElement.setAttribute('data-wl-effort', effort);
      }
    }
  }

  const observedTriggers = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
  let triggerObserver = null;
  if (typeof MutationObserver !== 'undefined') {
    triggerObserver = new MutationObserver(() => {
      if (isEnabled) tagModelElements();
    });
    cleanups.push(() => {
      try { triggerObserver.disconnect(); } catch {}
    });
  }
  function observeTrigger(el) {
    if (!triggerObserver || !el) return;
    if (observedTriggers) {
      if (observedTriggers.has(el)) return;
      observedTriggers.add(el);
    }
    try {
      triggerObserver.observe(el, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-model-label']
      });
    } catch {}
  }

  function tagModelElements() {
    try {
      const triggers = document.querySelectorAll('[data-testid="model-selector-trigger"]');
      for (const trig of triggers) {
        observeTrigger(trig);
        const labelAttr = trig.getAttribute('data-model-label') || '';
        const textVal = trig.textContent || '';
        const raw = labelAttr || textVal;
        const sig = 'm:' + labelAttr + '|' + textVal;
        const kind = classifyModel(raw);
        const hasOrch = /\\borchestrator\\b/i.test(raw);
        const hasApplied = (!kind || Boolean(trig.querySelector('[data-wl-model="' + kind + '"]'))) &&
          (!hasOrch || Boolean(trig.querySelector('[data-wl-orch="1"]')));
        if (trig.__wlSig === sig && hasApplied) continue;
        trig.__wlSig = sig;
        trig.querySelectorAll('[data-wl-model], [data-wl-orch], [data-wl-effort]').forEach((el) => {
          el.removeAttribute('data-wl-model');
          el.removeAttribute('data-wl-orch');
          el.removeAttribute('data-wl-effort');
        });
        const labelHost = trig.querySelector('[data-testid="model-selector-trigger-label"]') || trig;
        if (hasOrch) {
          labelHost.setAttribute('data-wl-orch', '1');
        }
        if (kind) {
          const targetSpan = findModelLabelSpan(trig, trig);
          targetSpan.setAttribute('data-wl-model', kind);
        }
        tagOrchestratorLabels(trig);
        tagEffortLabels(trig);
      }

      const permTrigs = document.querySelectorAll('[data-testid="permissions-selector-trigger"]');
      for (const pt of permTrigs) {
        observeTrigger(pt);
        const raw = pt.textContent || '';
        const sig = 'p:' + raw;
        const pKind = classifyPermission(raw);
        const appliedPerm = pt.getAttribute('data-wl-perm') || '';
        if (pt.__wlSig === sig && appliedPerm === (pKind || '')) continue;
        pt.__wlSig = sig;
        if (pKind) pt.setAttribute('data-wl-perm', pKind);
        else pt.removeAttribute('data-wl-perm');
      }

      const menuItems = document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] [role="menuitemradio"], [role="listbox"] [role="option"]');
      for (const item of menuItems) {
        const txt = (item.textContent || '').trim();
        const sig = 'i:' + txt;
        if (item.__wlSig === sig) continue;
        item.__wlSig = sig;
        item.querySelectorAll('[data-wl-model], [data-wl-orch], [data-wl-effort], [data-wl-view-usage-label]').forEach((el) => {
          el.removeAttribute('data-wl-model');
          el.removeAttribute('data-wl-orch');
          el.removeAttribute('data-wl-effort');
          el.removeAttribute('data-wl-view-usage-label');
        });
        item.removeAttribute('data-wl-orch');
        item.removeAttribute('data-wl-view-usage');
        item.removeAttribute('data-wl-perm');

        if (/view\\s*usage/i.test(txt)) {
          item.setAttribute('data-wl-view-usage', '1');
          const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const val = (walker.currentNode.nodeValue || '').trim();
            if (/view\\s*usage/i.test(val) && walker.currentNode.parentElement) {
              walker.currentNode.parentElement.setAttribute('data-wl-view-usage-label', '1');
              break;
            }
          }
          continue;
        }

        const kind = classifyModel(txt);
        if (/\\borchestrator\\b/i.test(txt)) {
          item.setAttribute('data-wl-orch', '1');
        }
        if (kind) {
          const labelEl = findModelLabelSpan(item, item);
          labelEl.setAttribute('data-wl-model', kind);
        } else {
          const pKind = classifyPermission(txt);
          if (pKind) item.setAttribute('data-wl-perm', pKind);
        }
        tagOrchestratorLabels(item);
        tagEffortLabels(item);
      }
    } catch {}
  }

  if (document.body && typeof MutationObserver !== 'undefined') {
    let pendModels = false;
    let pendSettings = false;
    let pendLogo = false;
    let flushTimer = 0;

    const flushObserver = () => {
      flushTimer = 0;
      const doLogo = pendLogo && isEnabled;
      const doSettings = pendSettings;
      const doModels = pendModels && isEnabled;
      pendLogo = false;
      pendSettings = false;
      pendModels = false;
      if (doLogo) enhanceAntigravityLogo();
      if (doSettings) mountSettingsEntry();
      if (doModels) {
        tagModelElements();
        captureQuotaFromDom();
      }
    };

    const scheduleFlush = () => {
      if (flushTimer) return;
      if (typeof requestAnimationFrame === 'function') {
        flushTimer = requestAnimationFrame(flushObserver);
      } else {
        flushTimer = setTimeout(flushObserver, 50);
      }
    };

    const uiObserver = new MutationObserver((muts) => {
      let dirty = false;
      for (const m of muts) {
        if (
          isEnabled &&
          m.target &&
          m.target.nodeType === 1 &&
          m.target.closest &&
          m.target.closest('[data-testid="model-selector-trigger"], [data-testid="permissions-selector-trigger"]')
        ) {
          pendModels = true;
          dirty = true;
        }
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.childElementCount === 0 && !n.hasAttribute('role') && !n.hasAttribute('data-testid')) continue;
          if (
            (n.matches && n.matches('[role="dialog"]')) ||
            (n.querySelector && n.querySelector('[role="dialog"]'))
          ) {
            pendSettings = true;
            dirty = true;
          }
          if (
            isEnabled &&
            ((n.matches && n.matches('[role="menu"], [role="listbox"], [role="menuitem"], [role="menuitemradio"], [data-testid="model-selector-trigger"], [data-testid="permissions-selector-trigger"]')) ||
              (n.querySelector && n.querySelector('[role="menu"], [role="listbox"], [data-testid="model-selector-trigger"], [data-testid="permissions-selector-trigger"]')))
          ) {
            pendModels = true;
            dirty = true;
          }
          if (
            isEnabled &&
            ((n.matches && n.matches('[data-testid="app-logo-menu-trigger"], [data-testid="app-icon-new-conversation-button"]')) ||
              (n.querySelector && n.querySelector('[data-testid="app-logo-menu-trigger"], [data-testid="app-icon-new-conversation-button"]')))
          ) {
            pendLogo = true;
            dirty = true;
          }
        }
      }
      if (dirty) scheduleFlush();
    });
    uiObserver.observe(document.body, { childList: true, subtree: true });
    cleanups.push(() => {
      uiObserver.disconnect();
      if (flushTimer) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(flushTimer);
        else clearTimeout(flushTimer);
      }
    });
  }

  function sendConfigPatch(patch) {
    if (typeof window.__wlUpdateConfig === 'function') {
      try {
        window.__wlUpdateConfig(JSON.stringify(patch));
      } catch {}
    }
  }

  // 2. Escape closes popovers
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      closePopover();
      closeQuotaPopover();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  cleanups.push(() => window.removeEventListener('keydown', onKeyDown, true));

  // 3. Extract active conversation UUID
  const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
  function getActiveCascadeId() {
    try {
      const m = String(window.location.pathname || '').match(UUID_RE);
      if (m && m[1]) return m[1];
      const view = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
      if (view) return view.getAttribute('data-cascade-id') || '';
      const row = document.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      if (row) return row.getAttribute('data-cascade-id') || '';
    } catch {}
    return '';
  }
  window.__wl_get_cid = getActiveCascadeId;

  // 4. Gemini Telemetry Pill + Hover / Click Popover
  let pinned = false;
  let hideTimer = null;
  let latestMetrics = window.__wl_latest_metrics || null;

  function ensurePopover() {
    let pop = document.getElementById('wl-metrics-popover');
    if (!pop && document.body) {
      pop = document.createElement('div');
      pop.id = 'wl-metrics-popover';
      document.body.appendChild(pop);
      pop.addEventListener('mouseenter', () => {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      });
      pop.addEventListener('mouseleave', () => {
        if (!pinned) scheduleHidePopover();
      });
    }
    return pop;
  }

  function positionPopover(pill, pop) {
    if (!pill || !pop) return;
    const rect = pill.getBoundingClientRect();
    const popW = pop.offsetWidth || 264;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const left = rect.left < 320
      ? Math.max(10, Math.min(Math.round(rect.left - (popW - rect.width)), vw - popW - 10))
      : Math.max(10, Math.min(Math.round(rect.left + rect.width / 2 - popW / 2), vw - popW - 10));
    const bottom = Math.max(10, Math.round(vh - rect.top + 8));
    pop.style.left = left + 'px';
    pop.style.bottom = bottom + 'px';
    pop.style.top = 'auto';
  }

  function showPopover(pill) {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    const pop = ensurePopover();
    if (!pop) return;
    if (latestMetrics && latestMetrics.popoverHtml) {
      pop.innerHTML = latestMetrics.popoverHtml;
    }
    positionPopover(pill, pop);
    pop.setAttribute('data-visible', '1');
  }

  function scheduleHidePopover() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!pinned) closePopover();
    }, 170);
  }

  function closePopover() {
    pinned = false;
    const pop = document.getElementById('wl-metrics-popover');
    if (pop) pop.removeAttribute('data-visible');
  }

  const onDocClick = (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#wl-metrics-pill') || t.closest('#wl-metrics-popover') || t.closest('#wl-quota-pill') || t.closest('#wl-quota-popover')) return;
    closePopover();
    closeQuotaPopover();
  };
  document.addEventListener('click', onDocClick, true);
  cleanups.push(() => document.removeEventListener('click', onDocClick, true));

  function findComposerFooterRow(inputBox, modelTrigger) {
    let row = modelTrigger.parentElement;
    for (let i = 0; i < 8 && row && row !== inputBox; i++, row = row.parentElement) {
      try {
        const cs = window.getComputedStyle(row);
        const isRow = cs && cs.display.includes('flex') && cs.flexDirection.startsWith('row');
        if (isRow && row.children.length >= 2) {
          const leftGroup = row.children[0];
          if (leftGroup && leftGroup.contains(modelTrigger)) {
            const leftCs = window.getComputedStyle(leftGroup);
            if (leftCs && leftCs.display.includes('flex') && leftCs.flexDirection.startsWith('row')) {
              return leftGroup;
            }
          }
          return row;
        }
      } catch {}
    }
    return modelTrigger.parentElement;
  }

  function mountMetricsPill() {
    const existing = document.getElementById('wl-metrics-pill');
    if (!cfg.showMetrics) {
      if (existing) existing.remove();
      closePopover();
      return;
    }
    const inputBox = document.getElementById('antigravity.agentSidePanelInputBox');
    if (!inputBox) return;
    if (existing && existing.isConnected && inputBox.contains(existing)) {
      if (latestMetrics && latestMetrics.pillHtml && existing.innerHTML !== latestMetrics.pillHtml) {
        existing.innerHTML = latestMetrics.pillHtml;
      }
      return;
    }
    const modelTrigger = inputBox.querySelector('[data-testid="model-selector-trigger"]');
    if (!modelTrigger || !modelTrigger.parentElement) return;

    let pill = existing;
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'wl-metrics-pill';
      pill.className = 'wl-metrics-pill';
      pill.title = 'Memoria usada en este chat';
      pill.innerHTML = '<span class="wl-dot"></span><span>0% memoria</span>';
      pill.addEventListener('mouseenter', () => {
        closeQuotaPopover();
        showPopover(pill);
      });
      pill.addEventListener('mouseleave', () => {
        if (!pinned) scheduleHidePopover();
      });
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        closeQuotaPopover();
        const pop = ensurePopover();
        const visible = pop && pop.getAttribute('data-visible') === '1';
        if (visible && pinned) {
          closePopover();
        } else {
          pinned = true;
          showPopover(pill);
        }
      });
    }

    const hostRow = findComposerFooterRow(inputBox, modelTrigger);
    if (hostRow && pill.parentElement !== hostRow) {
      const refRight = hostRow.lastElementChild;
      if (hostRow.children.length >= 2 && refRight && !refRight.contains(modelTrigger) && refRight !== pill) {
        hostRow.insertBefore(pill, refRight);
      } else {
        hostRow.appendChild(pill);
      }
    }

    if (latestMetrics && latestMetrics.pillHtml && pill.innerHTML !== latestMetrics.pillHtml) {
      pill.innerHTML = latestMetrics.pillHtml;
    }
  }

  // 4b. Bottom-left Quota Pill & Hover Popover next to Settings (like ChatGPT)
  const QUOTA_KEY = 'wl_quota_snapshot_v1';
  let quotaHideTimer = null;
  let quotaRefreshing = false;
  let cachedQuotaRuntime = null;

  function findQuotaRuntime() {
    if (cachedQuotaRuntime && cachedQuotaRuntime.cloudCodeService && cachedQuotaRuntime.store) {
      return cachedQuotaRuntime;
    }
    try {
      const rootEl = document.getElementById('root');
      if (!rootEl) return cachedQuotaRuntime;
      const rk = Object.keys(rootEl).find((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
      if (!rk || !rootEl[rk]) return cachedQuotaRuntime;
      let cloudCodeService = cachedQuotaRuntime?.cloudCodeService || null;
      let store = cachedQuotaRuntime?.store || null;
      const stack = [rootEl[rk]];
      let steps = 0;
      while (stack.length && steps < 400) {
        const f = stack.pop();
        if (!f) continue;
        steps++;
        const v = f.memoizedProps && f.memoizedProps.value;
        if (!cloudCodeService && v && v.core && v.core.cloudCodeService && typeof v.core.cloudCodeService.retrieveUserQuotaSummary === 'function') {
          cloudCodeService = v.core.cloudCodeService;
        }
        if (!store && v && v.store && typeof v.store.getState === 'function') {
          try {
            if (v.store.getState()?.modelQuotaApi) store = v.store;
          } catch {}
        }
        if (cloudCodeService && store) break;
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      if (cloudCodeService || store) {
        cachedQuotaRuntime = { cloudCodeService, store };
      }
    } catch {}
    return cachedQuotaRuntime;
  }

  function formatResetDurationEs(resetSec) {
    const diffSec = Math.round(Number(resetSec) - Date.now() / 1000);
    if (!Number.isFinite(diffSec) || diffSec <= 0) return '';
    const totalMins = Math.floor(diffSec / 60);
    const days = Math.floor(totalMins / (60 * 24));
    const hours = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    if (days > 0) return 'Reinicia en ' + days + 'd ' + hours + 'h';
    if (hours > 0) return 'Reinicia en ' + hours + 'h ' + mins + 'm';
    return 'Reinicia en ' + Math.max(1, mins) + 'm';
  }

  function normalizeQuotaGroups(rawGroups) {
    if (!Array.isArray(rawGroups) || rawGroups.length === 0) return null;
    const cleanGroups = [];
    for (const g of rawGroups) {
      if (!g) continue;
      const rows = [];
      for (const b of (g.buckets || [])) {
        if (!b || b.disabled) continue;
        const frac = b.remaining && b.remaining.case === 'remainingFraction'
          ? Number(b.remaining.value)
          : (typeof b.remainingFraction === 'number' ? b.remainingFraction : NaN);
        if (!Number.isFinite(frac)) continue;
        const pctLeft = Math.max(0, Math.min(100, Math.round(frac * 100)));
        const rawKind = String(b.window || b.displayName || '');
        const label = /weekly/i.test(rawKind)
          ? 'Weekly limit'
          : /5h|five/i.test(rawKind)
            ? '5h limit'
            : (b.displayName || b.window || 'Límite');
        const resets = pctLeft < 100 && b.resetTime && b.resetTime.seconds != null
          ? formatResetDurationEs(Number(b.resetTime.seconds))
          : '';
        rows.push({ label, pctLeft, resets });
      }
      if (rows.length > 0) {
        cleanGroups.push({ name: g.displayName || 'Cuota', rows });
      }
    }
    if (cleanGroups.length === 0) return null;
    return { updatedAt: Date.now(), groups: cleanGroups };
  }

  function readQuotaFromStore() {
    try {
      const rt = findQuotaRuntime();
      const rawGroups = rt?.store?.getState?.()?.modelQuotaApi?.queries?.all?.data?.groups;
      return normalizeQuotaGroups(rawGroups);
    } catch {
      return null;
    }
  }

  function loadQuotaSnapshot() {
    try {
      const raw = localStorage.getItem(QUOTA_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.groups) && parsed.groups.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveQuotaSnapshot(snap) {
    try {
      localStorage.setItem(QUOTA_KEY, JSON.stringify(snap));
    } catch {}
  }

  function parseQuotaFromContainer(el) {
    const text = String(el.innerText || el.textContent || '');
    if (!/weekly\\s+limit|5h\\s+limit/i.test(text)) return null;
    const lines = text.split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean);
    const groups = [];
    let currentGroup = null;
    let currentRow = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^usage$/i.test(line)) continue;
      if (/models$/i.test(line) && line.length <= 40) {
        currentGroup = { name: line, rows: [] };
        groups.push(currentGroup);
        currentRow = null;
        continue;
      }
      const limitMatch = line.match(/^(Weekly\\s+limit|5h\\s+limit)$/i);
      if (limitMatch) {
        if (!currentGroup) {
          currentGroup = { name: 'Cuota', rows: [] };
          groups.push(currentGroup);
        }
        currentRow = { label: limitMatch[1], pctLeft: null, resets: '' };
        currentGroup.rows.push(currentRow);
        continue;
      }
      const pctMatch = line.match(/(\\d{1,3})\\s*%\\s*left/i);
      if (pctMatch) {
        if (!currentRow && currentGroup && currentGroup.rows.length > 0) {
          currentRow = currentGroup.rows[currentGroup.rows.length - 1];
        }
        if (currentRow && currentRow.pctLeft === null) {
          currentRow.pctLeft = Math.max(0, Math.min(100, Number(pctMatch[1])));
        }
        continue;
      }
      if (/^resets\\s+in/i.test(line) && currentRow) {
        currentRow.resets = line.replace(/^resets\\s+in\\s*/i, 'Reinicia en ');
      }
    }
    const cleanGroups = groups
      .map((g) => ({ name: g.name, rows: g.rows.filter((r) => r.pctLeft !== null) }))
      .filter((g) => g.rows.length > 0);
    if (cleanGroups.length === 0) return null;
    return { updatedAt: Date.now(), groups: cleanGroups };
  }

  function quotaLevel(pctLeft) {
    if (pctLeft <= 15) return 'crit';
    if (pctLeft <= 35) return 'warn';
    return 'ok';
  }

  function renderQuotaPillHtml() {
    return (
      '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="wl-gemini-spark-grad" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#38bdf8"/>' +
      '<stop offset="48%" stop-color="#818cf8"/>' +
      '<stop offset="78%" stop-color="#c084fc"/>' +
      '<stop offset="100%" stop-color="#f472b6"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<path fill="url(#wl-gemini-spark-grad)" d="M12 1.5C12.35 7.45 16.55 11.65 22.5 12C16.55 12.35 12.35 16.55 12 22.5C11.65 16.55 7.45 12.35 1.5 12C7.45 11.65 11.65 7.45 12 1.5Z"/>' +
      '</svg>'
    );
  }

  let lastQuotaProbeAt = 0;

  function renderQuotaPopoverHtml(snap, loading = false) {
    if (!snap || !snap.groups || snap.groups.length === 0) {
      return '<div class="wl-card">' +
        '<div class="wl-card-hdr"><span class="wl-card-title"><span class="wl-dot"></span><span>Cuota restante</span></span></div>' +
        '<div class="wl-meta-row" style="margin-bottom:0;"><span>' + (loading ? 'Actualizando cuota...' : 'Cargando cuota...') + '</span></div>' +
        '</div>';
    }
    const groupsHtml = snap.groups.map((g) => {
      const rowsHtml = g.rows.map((r) => {
        const lvl = quotaLevel(r.pctLeft);
        const labelEs = /weekly/i.test(r.label) ? 'Semanal' : /5h/i.test(r.label) ? 'Límite 5h' : r.label;
        return '<div class="wl-quota-row">' +
          '<div class="wl-quota-row-top"><span>' + labelEs + '</span><strong class="wl-val-' + lvl + '">' + r.pctLeft + '% libre</strong></div>' +
          '<div class="wl-bar-track" style="margin-bottom:0;height:6px;"><div class="wl-bar-fill is-' + lvl + '" style="width:' + Math.max(3, r.pctLeft) + '%"></div></div>' +
          (r.resets ? '<div class="wl-quota-row-sub">' + r.resets + '</div>' : '') +
          '</div>';
      }).join('');
      return '<div class="wl-quota-group"><div class="wl-quota-gname">' + g.name + '</div>' + rowsHtml + '</div>';
    }).join('');
    return '<div class="wl-card">' +
      '<div class="wl-card-hdr"><span class="wl-card-title"><span class="wl-dot"></span><span>Cuota restante</span></span></div>' +
      groupsHtml +
      '</div>';
  }

  function ensureQuotaPopover() {
    let pop = document.getElementById('wl-quota-popover');
    if (!pop && document.body) {
      pop = document.createElement('div');
      pop.id = 'wl-quota-popover';
      document.body.appendChild(pop);
      pop.addEventListener('mouseenter', () => {
        if (quotaHideTimer) { clearTimeout(quotaHideTimer); quotaHideTimer = null; }
      });
      pop.addEventListener('mouseleave', () => {
        scheduleHideQuotaPopover();
      });
    }
    return pop;
  }

  function positionQuotaPopover(pill, pop) {
    if (!pill || !pop) return;
    const rect = pill.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    pop.style.left = '10px';
    pop.style.bottom = Math.max(10, Math.round(vh - rect.top + 8)) + 'px';
    pop.style.top = 'auto';
  }

  function showQuotaPopover(pill, allowRefresh = true) {
    if (quotaHideTimer) { clearTimeout(quotaHideTimer); quotaHideTimer = null; }
    closePopover();
    const pop = ensureQuotaPopover();
    if (!pop) return;
    const storeSnap = readQuotaFromStore();
    if (storeSnap) saveQuotaSnapshot(storeSnap);
    const snap = storeSnap || loadQuotaSnapshot();
    const needRefresh = allowRefresh && (!snap || Date.now() - lastQuotaProbeAt > 5000);
    pop.innerHTML = renderQuotaPopoverHtml(snap, !snap && needRefresh);
    positionQuotaPopover(pill, pop);
    pop.setAttribute('data-visible', '1');
    if (needRefresh) {
      refreshQuotaLive(pill);
    }
  }

  function scheduleHideQuotaPopover() {
    if (quotaHideTimer) clearTimeout(quotaHideTimer);
    quotaHideTimer = setTimeout(() => {
      closeQuotaPopover();
    }, 170);
  }

  function closeQuotaPopover() {
    const pop = document.getElementById('wl-quota-popover');
    if (pop) pop.removeAttribute('data-visible');
  }

  function captureQuotaFromDom() {
    try {
      const nodes = document.querySelectorAll('[role="menu"], [role="dialog"]');
      for (const el of nodes) {
        if (el.id === 'wl-settings-pane') continue;
        const snap = parseQuotaFromContainer(el);
        if (snap) {
          saveQuotaSnapshot(snap);
          const qPill = document.getElementById('wl-quota-pill');
          if (qPill) qPill.innerHTML = renderQuotaPillHtml(snap);
          const qPop = document.getElementById('wl-quota-popover');
          if (qPop && qPop.getAttribute('data-visible') === '1') {
            qPop.innerHTML = renderQuotaPopoverHtml(snap);
          }
          return snap;
        }
      }
    } catch {}
    return null;
  }

  async function refreshQuotaLive(pill) {
    if (quotaRefreshing) return;
    const rt = findQuotaRuntime();
    if (!rt || !rt.cloudCodeService || typeof rt.cloudCodeService.retrieveUserQuotaSummary !== 'function') {
      const fallbackSnap = readQuotaFromStore();
      if (fallbackSnap) {
        saveQuotaSnapshot(fallbackSnap);
        const qPop = document.getElementById('wl-quota-popover');
        if (qPop && qPop.getAttribute('data-visible') === '1') {
          qPop.innerHTML = renderQuotaPopoverHtml(fallbackSnap, false);
          if (pill && pill.isConnected) positionQuotaPopover(pill, qPop);
        }
      }
      return;
    }
    quotaRefreshing = true;
    lastQuotaProbeAt = Date.now();
    let snap = null;
    try {
      const res = await rt.cloudCodeService.retrieveUserQuotaSummary(true);
      const rawGroups = (res && res.response && res.response.groups) || (res && res.groups) || [];
      snap = normalizeQuotaGroups(rawGroups) || readQuotaFromStore();
      if (snap) saveQuotaSnapshot(snap);
    } catch {
      snap = readQuotaFromStore();
    } finally {
      quotaRefreshing = false;
      const qPop = document.getElementById('wl-quota-popover');
      if (qPop && qPop.getAttribute('data-visible') === '1') {
        qPop.innerHTML = renderQuotaPopoverHtml(snap || loadQuotaSnapshot(), false);
        if (pill && pill.isConnected) positionQuotaPopover(pill, qPop);
      }
    }
  }

  function mountQuotaPill() {
    const existing = document.getElementById('wl-quota-pill');
    if (!cfg.showMetrics) {
      if (existing) existing.remove();
      closeQuotaPopover();
      return;
    }
    const settingsBtn = document.querySelector('[data-testid="settings-button"]');
    const settingsRow = settingsBtn && settingsBtn.parentElement ? settingsBtn.parentElement : null;
    if (!settingsRow) return;
    if (existing && existing.isConnected && existing.parentElement === settingsRow) {
      return;
    }
    let pill = existing;
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'wl-quota-pill';
      pill.className = 'wl-quota-pill';
      pill.setAttribute('role', 'status');
      pill.setAttribute('aria-label', 'Cuota restante');
      pill.title = 'Cuota restante';
      pill.innerHTML = renderQuotaPillHtml(loadQuotaSnapshot());
      pill.addEventListener('mouseenter', () => showQuotaPopover(pill, true));
      pill.addEventListener('mouseleave', () => scheduleHideQuotaPopover());
      const swallow = (e) => {
        e.preventDefault();
        e.stopPropagation();
      };
      pill.addEventListener('mousedown', swallow);
      pill.addEventListener('click', swallow);
    }
    settingsRow.appendChild(pill);
  }

  window.__wl_render_metrics = (payload) => {
    if (!isEnabled || !payload) return;
    latestMetrics = payload;
    window.__wl_latest_metrics = payload;
    root.setAttribute('data-wl-running', payload.isRunning ? '1' : '0');
    const pill = document.getElementById('wl-metrics-pill');
    if (pill && payload.pillHtml) {
      pill.innerHTML = payload.pillHtml;
    }
    const pop = document.getElementById('wl-metrics-popover');
    if (pop && payload.popoverHtml) {
      pop.innerHTML = payload.popoverHtml;
      if (pill && pop.getAttribute('data-visible') === '1') {
        positionPopover(pill, pop);
      }
    }
  };

  // 5. Simple Settings -> Neon Themes Tab (in Spanish)
  function renderSettingsPaneHtml() {
    const presetCards = boot.worldlines
      .map(
        (w) =>
          '<button type="button" class="wl-preset-card" data-wl-pick-preset="' + w.id + '" data-selected="' + (cfg.preset === w.id ? '1' : '0') + '">' +
          '<div class="wl-preset-top"><span class="wl-preset-name">' + w.name + '</span></div>' +
          '<div class="wl-preset-desc">' + w.tagline + '</div>' +
          '<div class="wl-swatches">' + w.swatches.map((c) => '<span class="wl-swatch" style="background:' + c + '"></span>').join('') + '</div>' +
          '</button>'
      )
      .join('');

    const accentBtns = boot.accents
      .map(
        (a) =>
          '<button type="button" class="wl-accent-btn" data-wl-pick-accent="' + a.id + '" data-selected="' + (cfg.accent === a.id ? '1' : '0') + '">' +
          '<span class="wl-accent-dot" style="background:' + (a.color || 'var(--wl-accent)') + '"></span>' +
          '<span>' + a.label + '</span></button>'
      )
      .join('');

    const toggleRow = (key, title, desc, isOn) =>
      '<div class="wl-toggle-row">' +
      '<div><div class="wl-toggle-title">' + title + '</div><div class="wl-toggle-desc">' + desc + '</div></div>' +
      '<button type="button" class="wl-switch" data-wl-toggle="' + key + '" data-on="' + (isOn ? '1' : '0') + '"></button>' +
      '</div>';

    const sliderRow = (key, title, desc, value, min, max, unit) =>
      '<div class="wl-slider-row">' +
      '<div class="wl-slider-top">' +
      '<div><div class="wl-toggle-title">' + title + '</div><div class="wl-toggle-desc">' + desc + '</div></div>' +
      '<span class="wl-slider-val" data-wl-val-for="' + key + '">' + value + ' ' + unit + '</span>' +
      '</div>' +
      '<input type="range" class="wl-range" data-wl-range="' + key + '" data-wl-unit="' + unit + '" min="' + min + '" max="' + max + '" step="1" value="' + value + '" />' +
      '</div>';

    const activeWl = boot.worldlines.find((w) => w.id === cfg.preset) || boot.worldlines[0];
    const blurPx = Number.isFinite(Number(cfg.blurPx)) ? Number(cfg.blurPx) : 18;
    const panelOpacity = Number.isFinite(Number(cfg.panelOpacity)) ? Number(cfg.panelOpacity) : 72;

    return (
      '<h2 class="wl-sp-title"><span class="wl-dot"></span><span>Antigravity · Neon Themes</span> <span class="wl-div-badge">' + (isEnabled ? activeWl.code : 'OFF') + '</span></h2>' +
      '<p class="wl-sp-sub">Personaliza la apariencia de Antigravity y el indicador de memoria del chat.</p>' +
      '<div class="wl-toggle-row wl-master-card" data-on="' + (isEnabled ? '1' : '0') + '">' +
      '<div><div class="wl-toggle-title">Activar Antigravity · Neon Themes <span class="wl-status-pill" data-on="' + (isEnabled ? '1' : '0') + '">' + (isEnabled ? 'ACTIVO' : 'PREDETERMINADO') + '</span></div>' +
      '<div class="wl-toggle-desc">Apágalo para volver al aspecto predeterminado de Antigravity al instante sin desinstalar nada.</div></div>' +
      '<button type="button" class="wl-switch" data-wl-toggle="enabled" data-on="' + (isEnabled ? '1' : '0') + '"></button>' +
      '</div>' +
      '<div class="wl-controls-body" data-disabled="' + (isEnabled ? '0' : '1') + '">' +
      '<div class="wl-sp-section">Future Gadgets</div>' +
      '<div class="wl-preset-grid">' + presetCards + '</div>' +
      '<div class="wl-sp-section">Color de acento</div>' +
      '<div class="wl-accent-row">' + accentBtns + '</div>' +
      '<div class="wl-sp-section">Cristal y fondo</div>' +
      '<div class="wl-toggle-list">' +
      sliderRow('blurPx', 'Desenfoque (Blur)', 'Intensidad del efecto cristal esmerilado en paneles y barra lateral.', blurPx, 0, 32, 'px') +
      sliderRow('panelOpacity', 'Opacidad del panel', 'Baja el porcentaje para dejar ver más el degradado de fondo.', panelOpacity, 40, 95, '%') +
      '</div>' +
      '<div class="wl-sp-section">Opciones</div>' +
      '<div class="wl-toggle-list">' +
      toggleRow('showMetrics', 'Memoria y cuota', 'Muestra la memoria del chat junto al modelo y el botón de cuota junto a Settings.', cfg.showMetrics) +
      toggleRow('cleanFont', 'Tipografía limpia', 'Usa Inter / JetBrains Mono para texto y bloques de código.', cfg.cleanFont) +
      '</div>' +
      '</div>'
    );
  }

  function findSettingsColumns(dialog, anchorBtn) {
    let cur = anchorBtn.parentElement;
    while (cur && cur !== dialog) {
      const parent = cur.parentElement;
      if (!parent || parent === document.body) break;
      const curRect = cur.getBoundingClientRect();
      const kids = Array.from(parent.children).filter((el) => el.nodeType === 1 && el.id !== 'wl-settings-pane');
      const idx = kids.indexOf(cur);
      if (idx >= 0 && kids.length >= 2) {
        const rightCol = kids.find((k, i) => {
          if (i <= idx) return false;
          const r = k.getBoundingClientRect();
          return r.width >= 300 && r.width >= curRect.width * 1.2;
        });
        if (rightCol) {
          return { leftCol: cur, rightCol };
        }
      }
      cur = parent;
    }
    return null;
  }

  function isDialogCloseBtn(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'BUTTON') {
      const lbl = String(el.getAttribute('aria-label') || '').toLowerCase();
      const rect = el.getBoundingClientRect();
      if (lbl.includes('close') || lbl.includes('cerrar') || (rect.width > 0 && rect.width <= 44 && rect.height <= 44)) {
        return true;
      }
    }
    return false;
  }

  function mountSettingsEntry() {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) {
      restoreSettingsOpen = false;
      return;
    }

    const navButtons = Array.from(dialog.querySelectorAll('button, a'));
    const appearanceBtn =
      dialog.querySelector('[data-testid="settings-nav-item-Appearance"]') ||
      navButtons.find((b) => /^(?:Appearance|Aspecto|Apariencia)$/i.test((b.textContent || '').trim()));
    if (!appearanceBtn || !appearanceBtn.parentElement) return;

    const layout = findSettingsColumns(dialog, appearanceBtn);
    if (!layout) return;
    const { leftCol, rightCol } = layout;

    // Place the Worldline button cleanly right after "Browser" (or "Appearance" if not found)
    const browserBtn =
      dialog.querySelector('[data-testid="settings-nav-item-Browser"]') ||
      navButtons.find((b) => /^(?:Browser|Navegador)$/i.test((b.textContent || '').trim()));
    const navList = (browserBtn && browserBtn.parentElement) || appearanceBtn.parentElement;

    let btn = document.getElementById('wl-settings-nav-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'wl-settings-nav-btn';
      btn.type = 'button';
      btn.innerHTML = '<span>✦</span><span>Neon Themes</span>';
      navList.appendChild(btn);

      const closeWorldlinePane = () => {
        btn.removeAttribute('data-active');
        const pane = document.getElementById('wl-settings-pane');
        if (pane) pane.style.display = 'none';
        Array.from(rightCol.children).forEach((ch) => {
          if (ch.id !== 'wl-settings-pane' && ch.getAttribute('data-wl-hidden') === '1') {
            ch.style.display = '';
            ch.removeAttribute('data-wl-hidden');
          }
        });
      };

      const openWorldlinePane = () => {
        btn.setAttribute('data-active', '1');
        Array.from(rightCol.children).forEach((ch) => {
          if (ch.id === 'wl-settings-pane' || isDialogCloseBtn(ch)) return;
          if (ch.style.display !== 'none') {
            ch.setAttribute('data-wl-hidden', '1');
            ch.style.display = 'none';
          }
        });
        let pane = document.getElementById('wl-settings-pane');
        if (!pane || pane.parentElement !== rightCol) {
          if (pane) pane.remove();
          pane = document.createElement('div');
          pane.id = 'wl-settings-pane';
          rightCol.appendChild(pane);
          pane.addEventListener('click', (ev) => {
            const presetBtn = ev.target.closest('[data-wl-pick-preset]');
            if (presetBtn) {
              cfg.preset = presetBtn.getAttribute('data-wl-pick-preset');
              sendConfigPatch({ preset: cfg.preset });
              pane.innerHTML = renderSettingsPaneHtml();
              return;
            }
            const accentBtn = ev.target.closest('[data-wl-pick-accent]');
            if (accentBtn) {
              cfg.accent = accentBtn.getAttribute('data-wl-pick-accent');
              sendConfigPatch({ accent: cfg.accent });
              pane.innerHTML = renderSettingsPaneHtml();
              return;
            }
            const toggleBtn = ev.target.closest('[data-wl-toggle]');
            if (toggleBtn) {
              const key = toggleBtn.getAttribute('data-wl-toggle');
              if (key === 'enabled') {
                const nextEnabled = cfg.enabled === false;
                cfg.enabled = nextEnabled;
                sendConfigPatch({ enabled: nextEnabled });
                pane.innerHTML = renderSettingsPaneHtml();
                return;
              }
              cfg[key] = !cfg[key];
              sendConfigPatch({ [key]: cfg[key] });
              pane.innerHTML = renderSettingsPaneHtml();
            }
          });
          pane.addEventListener('input', (ev) => {
            const range = ev.target.closest('[data-wl-range]');
            if (!range) return;
            const key = range.getAttribute('data-wl-range');
            const unit = range.getAttribute('data-wl-unit') || '';
            const val = Number(range.value);
            cfg[key] = val;
            const lbl = pane.querySelector('[data-wl-val-for="' + key + '"]');
            if (lbl) lbl.textContent = val + ' ' + unit;
            if (key === 'blurPx') {
              root.style.setProperty('--wl-blur', val + 'px');
            } else if (key === 'panelOpacity') {
              root.style.setProperty('--wl-panel-alpha', (val / 100).toFixed(2));
            }
          });
          pane.addEventListener('change', (ev) => {
            const range = ev.target.closest('[data-wl-range]');
            if (!range) return;
            const key = range.getAttribute('data-wl-range');
            const val = Number(range.value);
            cfg[key] = val;
            sendConfigPatch({ [key]: val });
          });
        }
        pane.style.display = 'block';
        pane.innerHTML = renderSettingsPaneHtml();
      };

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openWorldlinePane();
      });

      if (!leftCol.getAttribute('data-wl-nav-bound')) {
        leftCol.setAttribute('data-wl-nav-bound', '1');
        const onLeftNavClick = (e) => {
          if (e.target && e.target.closest && e.target.closest('#wl-settings-nav-btn')) return;
          if (e.target && e.target.closest && e.target.closest('button, a')) {
            closeWorldlinePane();
          }
        };
        leftCol.addEventListener('click', onLeftNavClick);
        cleanups.push(() => leftCol.removeEventListener('click', onLeftNavClick));
      }

      if (restoreSettingsOpen) {
        restoreSettingsOpen = false;
        openWorldlinePane();
        const pane = document.getElementById('wl-settings-pane');
        if (pane && prevPaneScroll) pane.scrollTop = prevPaneScroll;
        if (prevRightScroll) rightCol.scrollTop = prevRightScroll;
      }
    }
  }

  // 6. Lightweight periodic sync for SPA navigation & visibility awareness
  const syncConversationMetrics = () => {
    if (!isEnabled) return;
    const cid = getActiveCascadeId();
    if (cid !== window.__wl_last_cid) {
      const hadPrev = Boolean(window.__wl_last_cid);
      window.__wl_last_cid = cid;
      latestMetrics = null;
      window.__wl_latest_metrics = null;
      const pop = document.getElementById('wl-metrics-popover');
      if (pop) pop.innerHTML = '';
      if (hadPrev && cid) scheduleChatScrollToBottom();
      if (typeof window.__wlRequestMetrics === 'function') {
        try { window.__wlRequestMetrics(cid); } catch {}
      }
    }
  };

  const PROJECT_COLORS = [
    '#a855f7',
    '#38bdf8',
    '#34d399',
    '#f59e0b',
    '#f472b6',
    '#818cf8',
    '#2dd4bf',
    '#fb923c'
  ];

  function hashProjectName(name) {
    const s = String(name || '').trim().toLowerCase();
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % PROJECT_COLORS.length;
  }

  function tagProjectColors() {
    try {
      const firstProj = document.querySelector('[data-testid="project-header-container"]');
      if (!firstProj) return;
      const listHost = firstProj.parentElement && firstProj.parentElement.parentElement;
      if (!listHost) return;
      const used = new Set();
      let currentColor = null;
      const ordered = Array.from(listHost.children)
        .filter((el) => el && el.nodeType === 1)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      for (const child of ordered) {
        if (!child || child.nodeType !== 1) continue;
        const projHeader = child.querySelector('[data-testid="project-header-container"]');
        if (projHeader) {
          const nameEl = projHeader.querySelector('[data-testid="project-header-name"]');
          const name = (nameEl && nameEl.textContent ? nameEl.textContent : projHeader.textContent || '').trim();
          let idx = hashProjectName(name);
          let color = PROJECT_COLORS[idx];
          if (used.size < PROJECT_COLORS.length) {
            while (used.has(color)) {
              idx = (idx + 1) % PROJECT_COLORS.length;
              color = PROJECT_COLORS[idx];
            }
          }
          used.add(color);
          currentColor = color;
          projHeader.setAttribute('data-wl-proj', '1');
          projHeader.style.setProperty('--wl-proj-color', color);
          continue;
        }
        if (child.querySelector('[data-testid="section-header"]')) {
          currentColor = null;
          continue;
        }
        const row = child.querySelector('[data-testid="conversation-row-sidebar"]');
        if (row) {
          if (currentColor && /\\bpl-/.test(String(child.className || ''))) {
            child.setAttribute('data-wl-proj-child', '1');
            child.style.setProperty('--wl-proj-color', currentColor);
          } else {
            child.removeAttribute('data-wl-proj-child');
            if (child.style) child.style.removeProperty('--wl-proj-color');
          }
        }
      }
    } catch {}
  }

  // Neon flash when copying code blocks
  const onCopyClick = (e) => {
    if (!isEnabled || !e.target || !e.target.closest) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    const meta = (btn.getAttribute('aria-label') || '') + ' ' + (btn.getAttribute('title') || '') + ' ' + (btn.getAttribute('data-testid') || '');
    const txt = (btn.textContent || '').trim();
    if (!/copiar|copy/i.test(meta) && !/^(?:copiar|copy)$/i.test(txt)) return;
    btn.setAttribute('data-wl-copied-btn', '1');
    setTimeout(() => {
      try { btn.removeAttribute('data-wl-copied-btn'); } catch {}
    }, 1100);
    let cur = btn.parentElement;
    for (let i = 0; i < 4 && cur; i++, cur = cur.parentElement) {
      const pre = cur.querySelector && cur.querySelector('pre');
      if (pre) {
        pre.setAttribute('data-wl-copied', '1');
        setTimeout(() => {
          try { pre.removeAttribute('data-wl-copied'); } catch {}
        }, 950);
        break;
      }
    }
  };
  document.addEventListener('click', onCopyClick, true);
  cleanups.push(() => document.removeEventListener('click', onCopyClick, true));

  // Auto-scroll assist when switching project conversations (Antigravity sometimes opens at scrollTop=0)
  let scrollAssistTimer = 0;
  let scrollAssistUntil = 0;
  let userScrolledChat = false;

  const stopScrollAssist = () => {
    if (scrollAssistTimer) {
      clearInterval(scrollAssistTimer);
      scrollAssistTimer = 0;
    }
  };

  const onUserScrollIntent = (e) => {
    if (e.target && e.target.closest && e.target.closest('[data-testid="autoscroll-viewport"]')) {
      userScrolledChat = true;
      stopScrollAssist();
    }
  };
  document.addEventListener('wheel', onUserScrollIntent, { passive: true, capture: true });
  document.addEventListener('touchstart', onUserScrollIntent, { passive: true, capture: true });
  document.addEventListener('pointerdown', onUserScrollIntent, { passive: true, capture: true });
  cleanups.push(() => {
    stopScrollAssist();
    document.removeEventListener('wheel', onUserScrollIntent, true);
    document.removeEventListener('touchstart', onUserScrollIntent, true);
    document.removeEventListener('pointerdown', onUserScrollIntent, true);
  });

  function scheduleChatScrollToBottom() {
    userScrolledChat = false;
    scrollAssistUntil = Date.now() + 1400;
    stopScrollAssist();
    const step = () => {
      if (userScrolledChat || Date.now() >= scrollAssistUntil) {
        stopScrollAssist();
        return;
      }
      const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
      if (vp && vp.scrollHeight > vp.clientHeight) {
        vp.scrollTop = vp.scrollHeight;
      }
    };
    step();
    scrollAssistTimer = setInterval(step, 120);
  }

  function mountTopActivityBar() {
    if (!document.body) return;
    let bar = document.getElementById('wl-top-activity-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'wl-top-activity-bar';
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
    }
  }

  const tick = (force = false) => {
    if (!force && document.hidden) return;
    mountSettingsEntry();
    if (!isEnabled) return;
    enhanceAntigravityLogo();
    tagModelElements();
    tagProjectColors();
    mountMetricsPill();
    mountQuotaPill();
    mountTopActivityBar();
    syncConversationMetrics();
  };

  const syncVisibility = () => {
    root.setAttribute('data-wl-doc-hidden', document.hidden ? '1' : '0');
    if (!document.hidden) tick(true);
  };
  syncVisibility();
  document.addEventListener('visibilitychange', syncVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', syncVisibility));

  let switchTimer = 0;
  const onSidebarChatSwitch = (e) => {
    if (!isEnabled || !e.target || !e.target.closest) return;
    const clickedRow = e.target.closest('[data-testid="conversation-row-sidebar"]');
    if (clickedRow || e.target.closest('[data-testid="app-icon-new-conversation-button"]')) {
      if (clickedRow) scheduleChatScrollToBottom();
      if (switchTimer) clearTimeout(switchTimer);
      switchTimer = setTimeout(() => {
        switchTimer = 0;
        syncConversationMetrics();
        mountMetricsPill();
        tagProjectColors();
      }, 120);
    }
  };
  document.addEventListener('click', onSidebarChatSwitch, true);
  cleanups.push(() => {
    document.removeEventListener('click', onSidebarChatSwitch, true);
    if (switchTimer) clearTimeout(switchTimer);
  });

  tick(true);
  const timer = setInterval(() => tick(false), 4000);
  cleanups.push(() => clearInterval(timer));

  window.__wl_cleanup = () => {
    for (const fn of cleanups) {
      try { fn(); } catch {}
    }
  };
})(${bootPayload});`;
}
