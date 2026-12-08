(function (global) {
  'use strict';

  const STORAGE_KEY = 'farm-progression-v017:battle-ai-config:v2';
  const WINDOW_SESSION_ID = (global.crypto && typeof global.crypto.randomUUID === 'function')
    ? global.crypto.randomUUID()
    : ('win-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10));

  function isInsideIframe() {
    try { return window.self !== window.top; } catch (_) { return true; }
  }

  function mintBattleId() {
    return (global.crypto && typeof global.crypto.randomUUID === 'function')
      ? global.crypto.randomUUID()
      : (Date.now() + '-' + Math.random().toString(36).slice(2, 10));
  }

  function defaultSideProfile(side) {
    const isPlayer = side === 1;
    return {
      mode: isPlayer ? 'off' : 'stage',
      lastActiveMode: 'builtin',
      httpEndpoint: isPlayer ? 'http://127.0.0.1:8765/decide' : 'http://127.0.0.1:8775/decide',
      wsEndpoint: isPlayer ? 'ws://127.0.0.1:8766' : 'ws://127.0.0.1:8776',
      llmBaseUrl: 'https://api.openai.com/v1',
      llmApiKey: '',
      llmModel: 'gpt-4o-mini',
      timeoutMs: 3500,
    };
  }

  function createDefaultConfig() {
    return {
      thinkInterval: 0.55,
      fallbackToBuiltin: true,
      showActionToast: false,
      player: defaultSideProfile(1),
      enemy: defaultSideProfile(-1),
    };
  }

  const MODE_LABELS = {
    off: '手动操作',
    stage: '原版关卡AI',
    builtin: '内置屯田AI',
    http: '外部HTTP服务',
    ws: '外部WS服务',
    llm: '大模型API',
    js: 'JS脚本代理',
  };

  const PLAYER_MODES = ['off', 'builtin', 'http', 'ws', 'llm', 'js'];
  const ENEMY_MODES = ['stage', 'builtin', 'http', 'ws', 'llm', 'js'];
  const RANGED_IDS = new Set(['b1_huangjin', 'c_huang_guidao', 'b5_huangjin']);

  function sanitizeSideProfile(raw, side) {
    const base = defaultSideProfile(side);
    const allowed = side === 1 ? PLAYER_MODES : ENEMY_MODES;
    const merged = Object.assign({}, base, raw || {});
    if (!allowed.includes(merged.mode)) merged.mode = base.mode;
    if (!allowed.includes(merged.lastActiveMode) || merged.lastActiveMode === 'off' || merged.lastActiveMode === 'stage') {
      merged.lastActiveMode = 'builtin';
    }
    merged.timeoutMs = Math.max(400, Math.min(20000, Number(merged.timeoutMs) || 3500));
    merged.httpEndpoint = String(merged.httpEndpoint || base.httpEndpoint).trim();
    merged.wsEndpoint = String(merged.wsEndpoint || base.wsEndpoint).trim();
    merged.llmBaseUrl = String(merged.llmBaseUrl || base.llmBaseUrl).trim();
    merged.llmModel = String(merged.llmModel || base.llmModel).trim();
    merged.llmApiKey = String(merged.llmApiKey || '').trim();
    return merged;
  }

  function loadConfig() {
    const def = createDefaultConfig();
    let cfg = def;
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) || {};
        cfg = {
          thinkInterval: Math.max(0.2, Math.min(5, Number(parsed.thinkInterval) || 0.55)),
          fallbackToBuiltin: parsed.fallbackToBuiltin !== false,
          showActionToast: !!parsed.showActionToast,
          player: sanitizeSideProfile(parsed.player, 1),
          enemy: sanitizeSideProfile(parsed.enemy, -1),
        };
      }
    } catch (_) {
      cfg = def;
    }
    try {
      const search = (global.location && global.location.search) || '';
      if (search.includes('autostart_http_duel=1') || search.includes('duel=http')) {
        // Auto-exit persisted Global Test mode (100,000 -> normal 470 starting forage) unless explicitly allowed
        if (!search.includes('allow_global_test=1') && global.localStorage) {
          const suffixes = [
            'sgtt_recruit_05_review_local_test_active',
            'sgtt_recruit_05_review_local_test',
            'sgtt_recruit_05_review_local_test_backup',
            'sgtt_recruit_05_review_local_test_pending',
          ];
          for (const prefix of ['farm-progression-v017:', '']) {
            for (const sfx of suffixes) {
              try { global.localStorage.removeItem(prefix + sfx); } catch (_) {}
            }
          }
        }
        cfg.thinkInterval = 0.35;
        cfg.fallbackToBuiltin = false;
        cfg.player.mode = 'http';
        cfg.player.lastActiveMode = 'http';
        cfg.player.httpEndpoint = cfg.player.httpEndpoint || 'http://127.0.0.1:8765/decide';
        cfg.enemy.mode = 'http';
        cfg.enemy.lastActiveMode = 'http';
        cfg.enemy.httpEndpoint = cfg.enemy.httpEndpoint || 'http://127.0.0.1:8775/decide';
        saveConfig(cfg);
      }
    } catch (_) {}
    return cfg;
  }

  function saveConfig(cfg) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
      }
    } catch (_) {}
  }

  const state = {
    config: loadConfig(),
    battle: null,
    adapter: null,
    // Strictly isolated per-side JS agents, runtime states, and WebSocket clients!
    jsAgents: { 1: null, [-1]: null },
    sideRuntime: {
      1: { timer: 0.25, inflight: false, stepCount: 0, lastReason: '', lastError: '' },
      [-1]: { timer: 0.35, inflight: false, stepCount: 0, lastReason: '', lastError: '' },
    },
    wsPool: {
      1: { client: null, url: '', pending: new Map(), seq: 1 },
      [-1]: { client: null, url: '', pending: new Map(), seq: 1 },
    },
    syncPaused: false,
    userPauseOpen: false,
    sideSyncHold: { 1: false, [-1]: false },
    syncRound: 0,
    syncStatusText: '',
    logs: [],
    listeners: new Set(),
    overlayEl: null,
  };

  function sideKeyOf(side) {
    return side === -1 ? 'enemy' : 'player';
  }

  function sideProfile(side) {
    return side === -1 ? state.config.enemy : state.config.player;
  }

  function formatActionBrief(a) {
    if (!a) return '';
    switch (a.type) {
      case 'dig_ground': return `铲地(${a.col},${a.row}) -${a.cost || 10}粮草`;
      case 'play_resource': return `${a.cardName || a.cardId}(${a.col},${a.row}) -${a.cost}粮草`;
      case 'play_troop': return `${a.willMerge ? '合营' : '建营'}:${a.cardName || a.cardId}(${a.col},${a.row})`;
      case 'merge_camps': return `合兵Lv.${(a.level || 1) + 1}(${a.to ? a.to.join(',') : ''})`;
      case 'sell_camp': return `出售兵营:${a.cardId || ''}Lv.${a.level || 1}(${a.col},${a.row}) +${a.refund || 0}粮草`;
      case 'hold_auto_merge': return `长按合兵(${a.cardId || ''} Lv.${a.level || ''}->${(a.level || 1) + 1}${a.reserveGold ? ' 留' + a.reserveGold + '粮草' : ''})`;
      case 'play_hero': return `上阵:${a.cardName || a.heroId}(槽${a.slot})`;
      case 'recruit_hero': return `招募将领 -${a.fee}粮草`;
      case 'refresh_hand': return `刷新手牌 -${a.fee || 10}粮草`;
      default: return a.type;
    }
  }

  function pushLog(entry) {
    const b = state.battle;
    const sec = b && Number.isFinite(b.elapsed) ? Math.floor(b.elapsed) : 0;
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const item = Object.assign({ time: mm + ':' + ss }, entry);
    state.logs.push(item);
    if (state.logs.length > 80) state.logs.shift();
    renderLiveHudTicker();
  }

  function ensureSideDock(id) {
    if (typeof document === 'undefined') return null;
    let el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('div');
    el.id = id;
    el.dataset.collapsed = '0';
    document.body.appendChild(el);
    return el;
  }

  let resizeBound = false;
  function renderLiveHudTicker() {
    if (typeof document === 'undefined') return;
    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener('resize', renderLiveHudTicker);
    }
    const legacy = document.getElementById('battle-ai-live-ticker');
    if (legacy) legacy.style.display = 'none';

    const leftEl = document.getElementById('battle-ai-side-left');
    const rightEl = document.getElementById('battle-ai-side-right');
    const hideAll = () => {
      if (leftEl) leftEl.style.display = 'none';
      if (rightEl) rightEl.style.display = 'none';
    };

    // Inside /monitor iframe, left & right panels already sit outside the iframe — never cover game UI!
    let inIframe = false;
    try { inIframe = window.self !== window.top; } catch (_) { inIframe = true; }
    const activeBattle = !!(state.battle && !state.battle.ended);
    if (inIframe || !activeBattle) {
      hideAll();
      return;
    }

    // Measure actual black gutters on the left & right of the centered game board so we NEVER overlap UI!
    const cvs = document.getElementById('GameCanvas') || document.querySelector('canvas');
    const rect = cvs ? cvs.getBoundingClientRect() : null;
    const boardW = (state.battle && state.battle.viewport && state.battle.viewport.playerBoardWidth) ? 390 : 390;
    const estHalf = rect && rect.height > 0 ? Math.min(rect.width / 2, (rect.height * (boardW / 844)) / 2 + 12) : 205;
    const centerX = rect && rect.width > 0 ? (rect.left + rect.width / 2) : (window.innerWidth / 2);
    const leftGutter = Math.floor(centerX - estHalf - 16);
    const rightGutter = Math.floor(window.innerWidth - (centerX + estHalf) - 16);
    if (leftGutter < 136 || rightGutter < 136) {
      hideAll();
      return;
    }

    const pMode = state.config.player.mode;
    const eMode = state.config.enemy.mode;
    const anyAiActive = pMode !== 'off' || eMode !== 'stage';
    const leftBox = ensureSideDock('battle-ai-side-left');
    const rightBox = ensureSideDock('battle-ai-side-right');
    const wLeft = Math.min(248, leftGutter);
    const wRight = Math.min(248, rightGutter);

    if (!anyAiActive) {
      if (rightBox) rightBox.style.display = 'none';
      leftBox.style.cssText = `position:fixed;left:${Math.max(10, centerX - estHalf - wLeft - 10)}px;top:64px;width:${wLeft}px;z-index:9990;pointer-events:auto;display:block;`;
      leftBox.innerHTML = `<button id="ai-quick-dual-http" style="width:100%;border:1.5px solid #6b9e74;background:rgba(28,58,34,0.92);color:#e6ffea;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.4);">一键接通双外部AI (8765 vs 8775)</button>`;
      leftBox.querySelector('#ai-quick-dual-http').onclick = () => {
        api.enableDualHttpDuel();
        if (state.adapter && state.adapter.toast) state.adapter.toast('已接通双外部HTTP：我方8765 vs 敌方8775');
      };
      return;
    }

    const basePanelCss = [
      'position:fixed;top:58px;z-index:9990;pointer-events:none;',
      'background:rgba(20,15,11,0.88);border:1.5px solid #866843;border-radius:10px;',
      'padding:8px 10px;color:#f3e3c3;font-family:"Songti SC","Noto Serif CJK SC",monospace;font-size:12px;',
      'box-shadow:0 8px 24px rgba(0,0,0,0.45);display:block;',
    ].join('');
    leftBox.style.cssText = `${basePanelCss}left:${Math.max(10, Math.round(centerX - estHalf - wLeft - 10))}px;width:${wLeft}px;`;
    rightBox.style.cssText = `${basePanelCss}left:${Math.round(centerX + estHalf + 10)}px;width:${wRight}px;`;

    const pLogs = state.logs.filter(x => x.side === 1).slice(-6).reverse();
    const eLogs = state.logs.filter(x => x.side === -1).slice(-6).reverse();
    const fmtRow = item => {
      if (!item) return '<div style="opacity:0.55;">等待出招...</div>';
      if (item.error) return `<div style="color:#ff8b7b;">[${item.time}] 异常: ${escapeAttr(item.error)}</div>`;
      return `<div style="margin-top:3px;line-height:1.38;border-bottom:1px dashed rgba(255,255,255,0.06);padding-bottom:2px;"><span style="opacity:0.68;">[${item.time}]</span> <b>${escapeAttr(item.brief || item.action || '')}</b> <span style="opacity:0.85;color:#e7c98a;">${escapeAttr(item.reason || '')}</span></div>`;
    };

    leftBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(196,158,105,0.3);padding-bottom:5px;margin-bottom:5px;">
        <span style="color:#86efac;font-weight:800;font-size:12.5px;">【我方 AI】${MODE_LABELS[pMode] || pMode}</span>
        <span style="font-size:11px;opacity:0.8;">${state.sideRuntime[1].stepCount}步</span>
      </div>
      ${pLogs.length ? pLogs.map(fmtRow).join('') : fmtRow(null)}`;

    rightBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(196,158,105,0.3);padding-bottom:5px;margin-bottom:5px;">
        <span style="color:#fca5a5;font-weight:800;font-size:12.5px;">【敌方 AI】${MODE_LABELS[eMode] || eMode}</span>
        <span style="font-size:11px;opacity:0.8;">${state.sideRuntime[-1].stepCount}步</span>
      </div>
      ${eLogs.length ? eLogs.map(fmtRow).join('') : fmtRow(null)}`;
  }

  function emitChange() {
    const snap = api.getConfig();
    for (const fn of Array.from(state.listeners)) {
      try { fn(snap); } catch (_) {}
    }
    if (state.adapter && typeof state.adapter.onConfigChanged === 'function') {
      try { state.adapter.onConfigChanged(snap); } catch (_) {}
    }
    renderLiveHudTicker();
  }

  // ---------------------------------------------------------------------------
  // Scoped Observation & Legal Actions (Strictly isolated by `side`: 1 or -1)
  // ---------------------------------------------------------------------------
  function buildObservation(side) {
    const s = side === -1 ? -1 : 1;
    const b = state.battle;
    const ad = state.adapter;
    if (!b || !ad || b.ended) return null;
    return ad.getObservation(s);
  }

  function withSyncUnpaused(fn) {
    const b = state.battle;
    const restore = !!(b && state.syncPaused && b.paused);
    if (restore) b.paused = false;
    try {
      return fn();
    } finally {
      if (restore && b && state.syncPaused && !b.ended) b.paused = true;
    }
  }

  function buildLegalActions(side, obs) {
    const s = side === -1 ? -1 : 1;
    const b = state.battle;
    const ad = state.adapter;
    if (!b || !ad || b.ended) return [{ type: 'wait', side: s, reason: 'battle-inactive' }];
    const snapshot = obs || ad.getObservation(s);
    if (!snapshot) return [{ type: 'wait', side: s, reason: 'no-snapshot' }];
    return withSyncUnpaused(() => ad.getLegalActions(s, snapshot));
  }

  // ---------------------------------------------------------------------------
  // Built-In Tactical Gameplay AI ("TuntianSmartAI" — Supports Both Side 1 & -1)
  // ---------------------------------------------------------------------------
  function laneOf(col) {
    return col <= 1 ? 0 : col <= 4 ? 1 : 2;
  }

  function counterBonusScore(cardId, oppTroopCounts) {
    let bonus = 0;
    const oppSpear = (oppTroopCounts.spear || 0);
    const oppBlade = (oppTroopCounts.blade || 0);
    const oppShield = (oppTroopCounts.b3_huangjin || 0);
    const oppBow = (oppTroopCounts.b1_huangjin || 0) + (oppTroopCounts.c_huang_guidao || 0) + (oppTroopCounts.b5_huangjin || 0);
    const oppCav = (oppTroopCounts.b2_huangjin || 0);

    if (cardId === 'blade') bonus += oppSpear * 4.5 - oppBow * 1.5;
    if (cardId === 'spear') bonus += (oppBow + oppCav) * 4.2 - oppBlade * 1.5;
    if (cardId === 'b1_huangjin') bonus += oppBlade * 4.2 - (oppSpear + oppCav) * 1.2;
    if (cardId === 'c_huang_guidao') bonus += (oppShield + oppBlade) * 4.5;
    if (cardId === 'b2_huangjin') bonus += oppBow * 4.8 - oppSpear * 1.6;
    if (cardId === 'b3_huangjin') bonus += oppBow * 3.8 + oppBlade * 2.0;
    if (cardId === 'b5_huangjin') bonus += 2.6;
    if (cardId === 'c_huang_zombie') bonus += (oppBlade + oppShield) * 3.8;
    return bonus;
  }

  function isRearPlotRow(side, row) {
    return side === 1 ? row >= 18 : row <= 1;
  }

  function isSecondaryPlotRow(side, row) {
    return side === 1 ? row === 17 : row === 2;
  }

  function preferredTroopRowScore(side, row, isRanged) {
    if (side === 1) {
      if (isRanged) return row === 17 ? 8 : row === 16 ? 6 : row === 18 ? 4 : -3;
      return row === 15 ? 9 : row === 16 ? 7 : row === 14 ? 5 : row === 17 ? 1 : -6;
    }
    if (isRanged) return row === 2 ? 8 : row === 3 ? 6 : row === 1 ? 4 : -3;
    return row === 4 ? 9 : row === 3 ? 7 : row === 5 ? 5 : row === 2 ? 1 : -6;
  }

  function decideBuiltin(side, obsInput, actionsInput) {
    const s = side === -1 ? -1 : 1;
    const obs = obsInput || buildObservation(s);
    const actions = actionsInput || buildLegalActions(s, obs);
    if (!obs || !actions || !actions.length) return { type: 'wait', side: s, reason: 'no-actions' };

    const my = obs.my;
    const opp = obs.opp;
    const gold = my.gold;
    const plots = my.plots || [];
    const alivePlots = plots.filter(p => p.hp > 0);
    const emptySoils = alivePlots.filter(p => p.kind === 'soil');
    const growingPlots = alivePlots.filter(p => p.kind !== 'soil');
    const warehousesCount = alivePlots.filter(p => p.kind === 'warehouse').length;
    const soonMaturing = growingPlots.some(p => p.cycleLeft <= 4.5);
    const maturingSoonCount = growingPlots.filter(p => p.cycleLeft <= 6.0).length;
    const replantReserve = emptySoils.length * 50 + maturingSoonCount * 45 + (alivePlots.length < 5 ? 60 : 40);

    const allCamps = my.camps || [];
    const coreCamps = allCamps.filter(c => !c.isStaging);

    const laneThreat = [0, 0, 0];
    const oppTroopCounts = {};
    let urgentBreach = false;

    for (const u of (opp.units || [])) {
      const ln = laneOf(u.c);
      oppTroopCounts[u.kind] = (oppTroopCounts[u.kind] || 0) + 1;
      const distToMyLine = s === 1 ? Math.max(0, 19 - u.r) : Math.max(0, u.r);
      const urgency = 18 / (2 + distToMyLine);
      laneThreat[ln] += (u.hp / 90) * urgency;
      if (distToMyLine <= 8 && allCamps.length < 2) urgentBreach = true;
      if (distToMyLine <= 5) urgentBreach = true;
    }
    for (const c of (opp.camps || [])) {
      const ln = laneOf(c.c);
      oppTroopCounts[c.id] = (oppTroopCounts[c.id] || 0) + c.lv;
      laneThreat[ln] += 4.5 * c.lv;
    }

    const laneCamps = [0, 0, 0];
    const laneMelee = [0, 0, 0];
    for (const c of coreCamps) {
      const ln = laneOf(c.c);
      laneCamps[ln] += c.lv;
      if (!RANGED_IDS.has(c.id)) laneMelee[ln] += c.lv;
    }

    const undefendedThreatLane = [0, 1, 2].find(ln => laneThreat[ln] >= 8 && laneCamps[ln] === 0);
    if (undefendedThreatLane !== undefined && obs.elapsed >= 10) urgentBreach = true;

    const targetPlots = 5;
    const minCoreCamps = obs.elapsed < 22 ? 1 : obs.elapsed < 50 ? 3 : 4;
    const maxCoreCamps = undefendedThreatLane !== undefined ? 5 : 4;
    const amt = my.autoMergeTarget || null;
    const lowestCoreLv = amt ? amt.lv : coreCamps.filter(c => c.lv < 9).reduce((m, c) => Math.min(m, c.lv), 9);
    const extraEmptyNeeded = amt
      ? amt.additionalEmptyTilesNeeded
      : (lowestCoreLv < 9 ? Math.max(0, Math.max(0, lowestCoreLv - 1) - my.emptyOpenedCount) : 0);

    // 1. 将领两步纪律：手牌已有招募到的将领时立即上阵，且绝不误点刷新/长按合兵冲掉手牌将领！
    const heroInHand = (obs.hand || []).find(c => c.category === 'hero');
    const heroPlayAct = actions.find(a => a.type === 'play_hero');
    if (heroPlayAct && (!urgentBreach || allCamps.length >= 1)) {
      return Object.assign({}, heroPlayAct, { reason: '招募将领立即上阵' });
    }
    const protectHeroInHand = !!(heroInHand && (my.heroesPlaced || 0) < 6 && !urgentBreach);

    // 2. 场上零成本二合一先收拢，释放中转空格
    const mergeActs = actions.filter(a => a.type === 'merge_camps');
    if (mergeActs.length) {
      const holdStep = !protectHeroInHand && actions.find(a => a.type === 'hold_auto_merge' && a.hasPendingBoardMerge);
      if (holdStep) return Object.assign({}, holdStep, { reserveGold: replantReserve, reason: '收拢场上中转兵营升阶' });
      if (allCamps.length >= 4 || mergeActs.some(m => m.isStagingSource)) {
        mergeActs.sort((a, b) => (b.isStagingSource ? 1 : 0) - (a.isStagingSource ? 1 : 0) || a.level - b.level);
        return Object.assign({}, mergeActs[0], { reason: '二合一升级兵营 Lv.' + (mergeActs[0].level + 1) });
      }
    }

    function pickBestTroopPlay(modeFlag) {
      // modeFlag: 'new_only' | 'merge_only' | 'any'
      const troopPlays = actions.filter(a => {
        if (a.type !== 'play_troop') return false;
        if (modeFlag === 'new_only') return !a.willMerge;
        if (modeFlag === 'merge_only') return !!a.willMerge;
        if (coreCamps.length >= maxCoreCamps && !a.willMerge) return false;
        return true;
      });
      if (!troopPlays.length) return null;
      let best = null;
      let bestScore = -1e9;
      for (const act of troopPlays) {
        const ln = laneOf(act.col);
        const isRanged = RANGED_IDS.has(act.cardId);
        let sc = 0;
        if (act.willMerge) {
          sc += coreCamps.length >= 3 ? 28 : 6;
        } else {
          sc += preferredTroopRowScore(s, act.row, isRanged);
          sc += (laneThreat[ln] * 1.8) - (laneCamps[ln] * 11);
          if (!isRanged && laneMelee[ln] === 0) sc += 9;
          if (isRanged && laneMelee[ln] === 0 && coreCamps.length === 0) sc -= 12;
          if (ln === 1 && coreCamps.length === 0) sc += 5;
          if (isRearPlotRow(s, act.row) && alivePlots.length < targetPlots) sc -= 22;
        }
        sc += counterBonusScore(act.cardId, oppTroopCounts);
        sc -= act.cost * 0.06;
        if (sc > bestScore) {
          bestScore = sc;
          best = act;
        }
      }
      return best;
    }

    function pickBestDigForCamp(preferFrontMid, nearTarget) {
      const digs = actions.filter(a => a.type === 'dig_ground');
      if (!digs.length) return null;
      const nc = nearTarget ? nearTarget.c : 3;
      const nr = nearTarget ? nearTarget.r : (s === 1 ? 16 : 3);
      digs.sort((a, b) => {
        if (preferFrontMid) {
          const sa = preferredTroopRowScore(s, a.row, false);
          const sb = preferredTroopRowScore(s, b.row, false);
          return sb - sa || Math.abs(a.col - 3) - Math.abs(b.col - 3);
        }
        // 中转合兵格：靠近目标核心营且避开未铺满的后排农田区
        const penA = (isRearPlotRow(s, a.row) && alivePlots.length < targetPlots) ? 20 : 0;
        const penB = (isRearPlotRow(s, b.row) && alivePlots.length < targetPlots) ? 20 : 0;
        const da = penA + Math.abs(a.col - nc) + Math.abs(a.row - nr);
        const db = penB + Math.abs(b.col - nc) + Math.abs(b.row - nr);
        return da - db;
      });
      return digs[0];
    }

    // 3. 紧急防线或 4 田后补首营
    const needFirstDefenderNow = (alivePlots.length >= 4 && coreCamps.length === 0 && emptySoils.length === 0);
    if (urgentBreach || needFirstDefenderNow) {
      const defPlay = pickBestTroopPlay(coreCamps.length >= maxCoreCamps ? 'merge_only' : 'any');
      if (defPlay) return Object.assign({}, defPlay, { reason: urgentBreach ? '紧急布防拦截敌军' : '屯田完毕补首座守营' });

      const hasAffordableTroopInHand = (obs.hand || []).some(c => c.category === 'troop' && gold >= c.cost + 10);
      if (hasAffordableTroopInHand && my.emptyOpenedCount === 0 && coreCamps.length < maxCoreCamps) {
        const dig = pickBestDigForCamp(true, null);
        if (dig) return Object.assign({}, dig, { reason: '开垦前排地块准备放守营' });
      }
      if (!protectHeroInHand && gold >= 60 && !(obs.hand || []).some(c => c.category === 'troop' && gold >= c.cost)) {
        const ref = actions.find(a => a.type === 'refresh_hand');
        if (ref) return Object.assign({}, ref, { reason: '刷牌寻找防守兵营' });
      }
    }

    // 4. 空土立即播种稻田（注意 >=560 金牌库会推送粮仓，勿在 >=560 金时死刷稻田！）
    if (emptySoils.length > 0) {
      const farmPlay = actions.find(a => a.type === 'play_resource' && a.cardId === 'farm');
      if (farmPlay) return Object.assign({}, farmPlay, { reason: '在空土块及时补种稻田' });
      const whPlay = actions.find(a => a.type === 'play_resource' && a.cardId === 'warehouse');
      if (whPlay && gold >= 560 && coreCamps.length >= 2 && warehousesCount < 2) {
        return Object.assign({}, whPlay, { reason: '余粮>=560粮草顺势建造粮仓' });
      }
      if (!protectHeroInHand && gold >= 50 && gold < 560) {
        const ref = actions.find(a => a.type === 'refresh_hand');
        if (ref) return Object.assign({}, ref, { reason: '空土待种，刷新找稻田卡' });
      }
    }

    // 若手牌正在等几十金部署刚招募的英雄，暂停其他非紧急花销等待上阵
    if (protectHeroInHand && heroInHand && gold < heroInHand.cost) {
      return { type: 'wait', side: s, reason: '蓄金部署手牌将领' };
    }

    // 5. 后排铺齐 5 块田
    if (alivePlots.length < targetPlots) {
      const soilPlays = actions.filter(a => a.type === 'play_resource' && a.cardId === 'soil');
      if (soilPlays.length) {
        const rearSoils = soilPlays.filter(a => isRearPlotRow(s, a.row));
        const secSoils = soilPlays.filter(a => isSecondaryPlotRow(s, a.row));
        if (rearSoils.length) {
          rearSoils.sort((a, b) => (s === 1 ? b.row - a.row : a.row - b.row) || Math.abs(b.col - 3) - Math.abs(a.col - 3));
          return Object.assign({}, rearSoils[0], { reason: '后排铺设土块扩充农田' });
        }
        const rearDigs = actions.filter(a => a.type === 'dig_ground' && (isRearPlotRow(s, a.row) || isSecondaryPlotRow(s, a.row)));
        if (rearDigs.length && gold >= 90) {
          rearDigs.sort((a, b) => (s === 1 ? b.row - a.row : a.row - b.row));
          return Object.assign({}, rearDigs[0], { reason: '开垦后排安全区准备种田' });
        }
        const chosen = secSoils[0] || soilPlays[0];
        return Object.assign({}, chosen, { reason: '铺设土块扩充农田' });
      }

      const hasSoilInHand = (obs.hand || []).some(c => c.id === 'soil');
      if (hasSoilInHand && my.emptyOpenedCount === 0 && gold >= 90) {
        const digs = actions.filter(a => a.type === 'dig_ground');
        if (digs.length) {
          digs.sort((a, b) => (s === 1 ? b.row - a.row : a.row - b.row));
          return Object.assign({}, digs[0], { reason: '开垦新地块用于铺土种田' });
        }
      }
      if (!protectHeroInHand && !hasSoilInHand && (coreCamps.length >= 1 || obs.elapsed < 10) && gold >= 100) {
        const ref = actions.find(a => a.type === 'refresh_hand');
        if (ref) return Object.assign({}, ref, { reason: '刷新寻找土块补齐5田' });
      }
    }

    // 6. 严控核心兵营在 3~4 座（覆盖左中右三路），避免铺满 1 级营堵死自动合成中转位
    const targetCoreCamps = Math.min(maxCoreCamps, Math.max(minCoreCamps, alivePlots.length >= 5 ? 4 : 2));
    if (coreCamps.length < targetCoreCamps) {
      const play = pickBestTroopPlay('new_only');
      if (play && (!soonMaturing || gold >= play.cost + 40)) {
        return Object.assign({}, play, { reason: '铺设三路精简核心兵营(' + (coreCamps.length + 1) + '/' + targetCoreCamps + ')' });
      }
      const hasTroopInHand = (obs.hand || []).some(c => c.category === 'troop' && gold >= c.cost + 10);
      if (hasTroopInHand && my.emptyOpenedCount === 0) {
        const dig = pickBestDigForCamp(true, null);
        if (dig) return Object.assign({}, dig, { reason: '开垦阵地补齐核心防线' });
      }
      if (!protectHeroInHand && !hasTroopInHand && gold >= 90) {
        const ref = actions.find(a => a.type === 'refresh_hand');
        if (ref) return Object.assign({}, ref, { reason: '刷牌补充三路核心兵营' });
      }
    }

    // 7. 手牌若有可直接二合一升级现有兵营的同种卡，零刷牌顺手直合
    const directMergePlay = pickBestTroopPlay('merge_only');
    if (directMergePlay && gold >= directMergePlay.cost + (soonMaturing ? 45 : 0)) {
      return Object.assign({}, directMergePlay, { reason: '手牌同种卡直接二合一升阶' });
    }

    // 8. 刷招募英雄（无羁绊引子卡，留足招募费+上阵费+补田预留金，招出后下一步立即上阵）
    const recruitAct = !heroInHand && actions.find(a => a.type === 'recruit_hero');
    if (recruitAct && (alivePlots.length >= 4 || gold >= 350) && coreCamps.length >= 3) {
      const needTotal = (recruitAct.minTotalCost || (recruitAct.fee + 160)) + Math.min(80, replantReserve);
      if (gold >= needTotal) {
        return Object.assign({}, recruitAct, { reason: '刷招募英雄助战' });
      }
    }

    // 9. 核心自动合成策略：按 (目标等级 - 1) 提前铲够中转绿地，并预留补田金启动真实长按合兵！
    if (coreCamps.length >= 3 && !protectHeroInHand) {
      if ((my.needsStagingTile || extraEmptyNeeded > 0) && gold >= 10 + replantReserve) {
        const dig = pickBestDigForCamp(false, amt);
        if (dig) {
          const reqCap = amt ? amt.requiredStagingCapacity : Math.max(1, lowestCoreLv - 1);
          return Object.assign({}, dig, { reason: '提前铲开合兵中转格(需' + reqCap + '格升Lv.' + (lowestCoreLv + 1) + ')' });
        }
      }
      const holdMergeAct = actions.find(a => a.type === 'hold_auto_merge');
      if (holdMergeAct && extraEmptyNeeded === 0) {
        const minBudget = holdMergeAct.hasPendingBoardMerge ? 0 : ((holdMergeAct.minCost || 50) + 30 + replantReserve);
        if (holdMergeAct.hasPendingBoardMerge || gold >= minBudget) {
          return Object.assign({}, holdMergeAct, {
            reserveGold: replantReserve,
            reason: '长按自动合成Lv.' + holdMergeAct.level + '->' + (holdMergeAct.level + 1) + '(留' + replantReserve + '粮草补田)',
          });
        }
      }
    }

    // 10. 高余粮期：只扩充合兵中转空地(最多预留7格供Lv.9使用)或继续合兵，绝不乱塞1级杂营
    if (gold >= 320 && !protectHeroInHand) {
      if (my.emptyOpenedCount < Math.min(7, Math.max(3, lowestCoreLv))) {
        const dig = pickBestDigForCamp(false, amt);
        if (dig) return Object.assign({}, dig, { reason: '扩充高阶自动合成中转地格' });
      }
      const holdMore = actions.find(a => a.type === 'hold_auto_merge');
      if (holdMore) {
        return Object.assign({}, holdMore, { reserveGold: replantReserve, reason: '余粮充沛持续长按合兵冲高阶' });
      }
    }

    return { type: 'wait', side: s, reason: '蓄力等待收粮与合兵时机' };
  }

  // ---------------------------------------------------------------------------
  // Per-Side Independent External Transports (HTTP / WS / LLM / JS)
  // ---------------------------------------------------------------------------
  function withTimeout(promise, ms, label) {
    let timer = null;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + ' 超时 (' + ms + 'ms)')), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  function normalizeExternalChoice(raw, legalActions) {
    if (raw == null) return null;
    if (typeof raw === 'number' && Number.isInteger(raw)) {
      return legalActions[raw] || null;
    }
    if (typeof raw === 'string') {
      const m = raw.match(/\d+/);
      if (m) {
        const idx = Number(m[0]);
        if (legalActions[idx]) return legalActions[idx];
      }
      return null;
    }
    if (typeof raw === 'object') {
      for (const key of ['actionIndex', 'index', 'pick', 'action']) {
        if (Number.isInteger(raw[key]) && legalActions[raw[key]]) {
          const picked = Object.assign({}, legalActions[raw[key]]);
          if (raw.reason) picked.reason = String(raw.reason);
          if (Number.isFinite(raw.reserveGold)) picked.reserveGold = Math.max(0, Number(raw.reserveGold));
          return picked;
        }
      }
      if (raw.action && typeof raw.action === 'object') return raw.action;
      if (typeof raw.type === 'string') return raw;
    }
    return null;
  }

  function syncBattleReset(battleInstance) {
    if (!battleInstance) return Promise.resolve();
    battleInstance.__aiBattleId = battleInstance.__aiBattleId || mintBattleId();
    const httpProfiles = [state.config.player, state.config.enemy].filter(p => p.mode === 'http' && p.httpEndpoint);
    if (!httpProfiles.length) return Promise.resolve();
    const seenResetUrls = new Set();
    const tasks = [];
    for (const p of httpProfiles) {
      const resetUrl = p.httpEndpoint.trim().replace(/\/decide(?:\?.*)?\/?$/, '/reset');
      if (seenResetUrls.has(resetUrl)) continue;
      seenResetUrls.add(resetUrl);
      tasks.push(withTimeout(fetch(resetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          battleId: battleInstance.__aiBattleId,
          sessionId: WINDOW_SESSION_ID,
          inIframe: isInsideIframe(),
        }),
      }), p.timeoutMs, 'HTTP 开局同步').catch(() => {}));
    }
    battleInstance.__aiReset = Promise.all(tasks);
    return battleInstance.__aiReset;
  }

  async function decideViaHttp(side, profile, obs, legalActions) {
    const url = (profile.httpEndpoint || '').trim();
    const roleTag = side === 1 ? '我方HTTP' : 'PVE敌方HTTP';
    if (!url) throw new Error(roleTag + ' 未配置 HTTP 接口地址');
    const battle = state.battle;
    if (battle && battle.__aiEndReported && !battle.ended) {
      battle.__aiEndReported = false;
      battle.__aiBattleId = mintBattleId();
      syncBattleReset(battle);
    }
    await battle?.__aiReset;
    if (state.battle !== battle || battle?.ended) return null;
    const resp = await withTimeout(fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        game: 'tuntian-s1',
        role: side === 1 ? 'player' : 'pve_enemy',
        side,
        battleId: battle?.__aiBattleId,
        sessionId: WINDOW_SESSION_ID,
        inIframe: isInsideIframe(),
        observation: obs,
        legalActions,
      }),
    }), profile.timeoutMs, roleTag);
    if (!resp.ok) throw new Error(roleTag + ' 状态码 ' + resp.status);
    const data = await resp.json();
    if (state.battle === battle && !battle?.ended && data && typeof data === 'object') {
      state.sideSyncHold[side] = !!data.syncFreeze;
      if (data.syncRound !== undefined) state.syncRound = data.syncRound;
      if (data.syncStatus !== undefined) state.syncStatusText = String(data.syncStatus || '');
      syncBattleClockHold();
    }
    return normalizeExternalChoice(data, legalActions);
  }

  function syncBattleClockHold() {
    const b = state.battle;
    const ad = state.adapter;
    if (!b || b.ended) {
      state.syncPaused = false;
      state.userPauseOpen = false;
      state.sideSyncHold[1] = false;
      state.sideSyncHold[-1] = false;
      return;
    }
    // Never unpause or step AI while user opened the Settings / Pause dialog!
    if (state.userPauseOpen) return;
    const busyMerge = ad && ad.isSideInteracting && (ad.isSideInteracting(1) || ad.isSideInteracting(-1));
    const wantHold = !busyMerge && !!(
      (state.config.player.mode === 'http' && state.sideSyncHold[1]) ||
      (state.config.enemy.mode === 'http' && state.sideSyncHold[-1])
    );
    const applyPause = v => {
      if (typeof b.__aiOrigSetPaused === 'function') b.__aiOrigSetPaused(v);
      else if (typeof b.setPaused === 'function') b.setPaused(v);
      else b.paused = v;
    };
    if (wantHold && !b.paused) {
      state.syncPaused = true;
      applyPause(true);
      renderLiveHudTicker();
    } else if (!wantHold && state.syncPaused) {
      state.syncPaused = false;
      applyPause(false);
      renderLiveHudTicker();
    }
  }

  function ensureSideWebSocket(side, url) {
    const slot = state.wsPool[side];
    return new Promise((resolve, reject) => {
      if (slot.client && slot.url === url && slot.client.readyState === 1) {
        resolve(slot.client);
        return;
      }
      try {
        if (slot.client) {
          try { slot.client.close(); } catch (_) {}
        }
        const ws = new WebSocket(url);
        slot.client = ws;
        slot.url = url;
        ws.onmessage = evt => {
          try {
            const msg = JSON.parse(evt.data);
            const reqId = msg && msg.reqId;
            if (reqId && slot.pending.has(reqId)) {
              const resolver = slot.pending.get(reqId);
              slot.pending.delete(reqId);
              resolver(msg);
            }
          } catch (_) {}
        };
        ws.onopen = () => resolve(ws);
        ws.onerror = () => reject(new Error((side === 1 ? '我方' : '敌方') + ' WebSocket 连接失败'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function decideViaWs(side, profile, obs, legalActions) {
    const url = (profile.wsEndpoint || '').trim();
    const roleTag = side === 1 ? '我方WS' : 'PVE敌方WS';
    if (!url) throw new Error(roleTag + ' 未配置 WebSocket 地址');
    const slot = state.wsPool[side];
    const ws = await withTimeout(ensureSideWebSocket(side, url), profile.timeoutMs, roleTag);
    const reqId = (side === 1 ? 'p_' : 'e_') + (slot.seq++);
    const reply = await withTimeout(new Promise(resolve => {
      slot.pending.set(reqId, resolve);
      ws.send(JSON.stringify({
        reqId,
        game: 'tuntian-s1',
        role: side === 1 ? 'player' : 'pve_enemy',
        side,
        observation: obs,
        legalActions,
      }));
    }), profile.timeoutMs, roleTag);
    slot.pending.delete(reqId);
    return normalizeExternalChoice(reply, legalActions);
  }

  function compactCandidatesForLLM(side, obs, legalActions) {
    const rec = decideBuiltin(side, obs, legalActions);
    const scored = legalActions.map((act, idx) => {
      let pri = 0;
      if (rec && act.type === rec.type && act.col === rec.col && act.row === rec.row && act.cardId === rec.cardId) pri += 50;
      if (act.type === 'play_hero') pri += 45;
      if (act.type === 'play_resource') pri += act.cardId === 'soil' ? (isRearPlotRow(side, act.row) ? 35 : 18) : 38;
      if (act.type === 'hold_auto_merge' || act.type === 'merge_camps') pri += 34;
      if (act.type === 'play_troop') pri += 25 + preferredTroopRowScore(side, act.row, RANGED_IDS.has(act.cardId));
      if (act.type === 'recruit_hero') pri += 26;
      if (act.type === 'dig_ground') pri += isRearPlotRow(side, act.row) ? 20 : 18;
      if (act.type === 'refresh_hand') pri += 14;
      if (act.type === 'wait') pri += 10;
      return { act, idx, pri };
    });
    scored.sort((a, b) => b.pri - a.pri);
    const chosen = scored.slice(0, 12);
    if (!chosen.some(x => x.act.type === 'wait')) {
      const waitIdx = legalActions.findIndex(a => a.type === 'wait');
      if (waitIdx >= 0) chosen.push({ act: legalActions[waitIdx], idx: waitIdx, pri: 0 });
    }
    return chosen;
  }

  function describeActionShort(a) {
    switch (a.type) {
      case 'dig_ground': return `开垦本方地块(${a.col},${a.row}) 花费${a.cost}粮草`;
      case 'play_resource': return `放置本方资源[${a.cardName || a.cardId}]于(${a.col},${a.row}) 花费${a.cost}粮草`;
      case 'play_troop': return `${a.willMerge ? '二合一升阶' : '建造本方兵营'}[${a.cardName || a.cardId}]于(${a.col},${a.row}) 花费${a.cost}粮草`;
      case 'merge_camps': return `合并本方兵营[${a.cardId} Lv.${a.level}->Lv.${a.level + 1}] (${a.from[0]},${a.from[1]})->(${a.to[0]},${a.to[1]})`;
      case 'hold_auto_merge': return `长按自动合成[${a.cardId} Lv.${a.level}->Lv.${a.level + 1}]`;
      case 'play_hero': return `部署本方将领[${a.cardName || a.heroId}]至槽位${a.slot} 花费${a.cost}粮草`;
      case 'recruit_hero': return `刷招募将领 花费${a.fee}粮草`;
      case 'refresh_hand': return `刷新本方手牌 花费${a.fee}粮草`;
      default: return `等待蓄力(保留粮草)`;
    }
  }

  async function decideViaLLM(side, profile, obs, legalActions) {
    const base = (profile.llmBaseUrl || '').trim().replace(/\/+$/, '');
    const key = (profile.llmApiKey || '').trim();
    const model = (profile.llmModel || 'gpt-4o-mini').trim();
    const roleTag = side === 1 ? '我方LLM' : 'PVE敌方LLM';
    if (!base) throw new Error(roleTag + ' 未配置 Base URL');
    const endpoint = base.endsWith('/chat/completions') ? base : base + '/chat/completions';

    const shortlist = compactCandidatesForLLM(side, obs, legalActions);
    const lines = shortlist.map((item, i) => `${i}: ${describeActionShort(item.act)}`).join('\n');
    const zoneDesc = side === 1
      ? '下方玩家阵地(行14前排~行19后排)'
      : '上方PVE守军阵地(行5前排~行0后排)';
    const summary = [
      `关卡:${obs.stage} 时间:${Math.round(obs.elapsed)}s 你所控阵营:${zoneDesc}`,
      `本方状态: 生命${obs.my.life} 粮草${obs.my.gold} 田地${obs.my.plots.length}块(空土${obs.my.plots.filter(p => p.kind === 'soil').length}) 兵营${obs.my.camps.length}座 空绿地${obs.my.emptyOpenedCount}格`,
      `对手状态: 生命${obs.opp.life} 兵营${obs.opp.camps.length}座 场上敌兵${obs.opp.units.length}人`,
      `本方手牌: ${(obs.hand || []).map(c => `${c.name}(${c.cost}粮草)`).join(', ') || '无'}`,
      `本方可选合法动作:\n${lines}`,
      `策略: 前期优先在本方后排铺满5块稻田稳住经济并补1座50粮草近战守营；空土立即播种(>=560粮草建粮仓)；中期三路克制布防(刀克枪、枪克弓、弓克刀)；后期留空地二合一升阶。只回复JSON: {"pick": 编号, "reason": "简短理由"}`,
    ].join('\n');

    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;

    const resp = await withTimeout(fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 90,
        messages: [
          { role: 'system', content: `你是《屯田战》${side === 1 ? '我方玩家' : 'PVE敌军'}独立策略AI，只输出JSON如 {"pick":0,"reason":"后排种田"}。` },
          { role: 'user', content: summary },
        ],
      }),
    }), Math.max(profile.timeoutMs, 6500), roleTag);

    if (!resp.ok) throw new Error(roleTag + ' HTTP ' + resp.status);
    const body = await resp.json();
    const content = (((body.choices || [])[0] || {}).message || {}).content || '';
    let pickIdx = -1;
    let reason = roleTag;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Number.isInteger(parsed.pick)) pickIdx = parsed.pick;
        else if (Number.isInteger(parsed.action)) pickIdx = parsed.action;
        if (parsed.reason) reason = String(parsed.reason).slice(0, 24);
      }
    } catch (_) {}
    if (pickIdx < 0) {
      const m = content.match(/\d+/);
      if (m) pickIdx = Number(m[0]);
    }
    const chosenEntry = shortlist[pickIdx] || shortlist[0];
    if (!chosenEntry) return null;
    return Object.assign({}, chosenEntry.act, { reason: roleTag + ':' + reason });
  }

  async function decideForSide(side, mode, obs, legalActions) {
    const s = side === -1 ? -1 : 1;
    const profile = sideProfile(s);
    if (mode === 'builtin') return decideBuiltin(s, obs, legalActions);
    if (mode === 'js') {
      const fn = state.jsAgents[s];
      if (typeof fn !== 'function') {
        throw new Error((s === 1 ? '我方' : 'PVE敌方') + ' 未注册独立 JS 代理');
      }
      const raw = await withTimeout(Promise.resolve(fn(obs, legalActions, s)), profile.timeoutMs, (s === 1 ? '我方' : '敌方') + 'JS');
      return normalizeExternalChoice(raw, legalActions);
    }
    if (mode === 'http') return await decideViaHttp(s, profile, obs, legalActions);
    if (mode === 'ws') return await decideViaWs(s, profile, obs, legalActions);
    if (mode === 'llm') return await decideViaLLM(s, profile, obs, legalActions);
    return { type: 'wait', side: s };
  }

  // ---------------------------------------------------------------------------
  // Per-Tick Independent Side Driver (1 = 我方下方, -1 = PVE敌方上方)
  // ---------------------------------------------------------------------------
  function stepSideController(side, dt) {
    const s = side === -1 ? -1 : 1;
    const b = state.battle;
    const ad = state.adapter;
    if (!b || !ad || b.ended || (b.paused && !state.syncPaused)) return;

    const profile = sideProfile(s);
    const mode = profile.mode;

    if (s === 1 && mode === 'off') return;
    if (s === -1 && mode === 'stage') {
      ad.stepStageEnemyAI(dt);
      return;
    }

    if (ad.isSideInteracting ? ad.isSideInteracting(s) : (s === 1 && ad.isPlayerInteracting())) return;

    const rt = state.sideRuntime[s];
    rt.timer -= dt;
    if (rt.timer > 0 || rt.inflight) return;

    const baseInterval = state.config.thinkInterval;
    rt.timer = mode === 'llm' ? Math.max(1.1, baseInterval * 1.8) : baseInterval;

    const obs = buildObservation(s);
    if (!obs) return;
    const legalActions = buildLegalActions(s, obs);

    if (mode === 'builtin') {
      const action = decideBuiltin(s, obs, legalActions);
      if (action && action.type !== 'wait') {
        const ok = ad.executeAction(s, action, rt);
        rt.stepCount++;
        rt.lastReason = action.reason || action.type;
        pushLog({ side: s, role: s === 1 ? 'player' : 'pve_enemy', mode, action: action.type, brief: formatActionBrief(action), reason: rt.lastReason, ok });
      }
      return;
    }

    rt.inflight = true;
    const battleRef = b;
    decideForSide(s, mode, obs, legalActions)
      .then(chosen => {
        if (state.battle !== battleRef || battleRef.ended || (battleRef.paused && !state.syncPaused)) return;
        let act = chosen;
        if (!act) {
          if (state.config.fallbackToBuiltin) act = decideBuiltin(s, buildObservation(s));
          else return;
        }
        if (act && act.type !== 'wait') {
          // Strict side guard: executeAction(s, act) ONLY executes on side `s`!
          const ok = withSyncUnpaused(() => ad.executeAction(s, act, rt));
          syncBattleClockHold();
          rt.stepCount++;
          rt.lastReason = act.reason || act.type;
          rt.lastError = '';
          pushLog({ side: s, role: s === 1 ? 'player' : 'pve_enemy', mode, action: act.type, brief: formatActionBrief(act), reason: rt.lastReason, ok });
          if (ok && state.config.showActionToast && act.reason) {
            ad.toast((s === 1 ? '我方AI · ' : '敌方AI · ') + act.reason);
          }
        }
      })
      .catch(err => {
        const msg = (err && err.message) ? err.message : String(err);
        rt.lastError = msg;
        pushLog({ side: s, role: s === 1 ? 'player' : 'pve_enemy', mode, error: msg });
        if (state.battle === battleRef && !battleRef.ended && !battleRef.paused && state.config.fallbackToBuiltin) {
          const fb = decideBuiltin(s, buildObservation(s));
          if (fb && fb.type !== 'wait') {
            ad.executeAction(s, fb, rt);
            rt.lastReason = '回退内置AI: ' + (fb.reason || fb.type);
          }
        }
      })
      .finally(() => {
        rt.inflight = false;
      });
  }

  // ---------------------------------------------------------------------------
  // Per-Side Independent HTML Endpoint Editor (`side = 1` 我方 vs `side = -1` PVE敌方)
  // ---------------------------------------------------------------------------
  function openSideEndpointEditor(targetSide, onSaved) {
    if (typeof document === 'undefined') return;
    const s = targetSide === -1 ? -1 : 1;
    const isPlayer = s === 1;
    if (state.overlayEl) {
      state.overlayEl.remove();
      state.overlayEl = null;
    }

    const prof = sideProfile(s);
    const titleText = isPlayer ? '【我方 AI】独立外部接口配置' : '【PVE 敌方 AI】独立外部接口配置';
    const badgeColor = isPlayer ? '#275933' : '#7a2920';
    const subTitle = isPlayer
      ? '仅控制下方【我方玩家阵营 (side = 1)】，与敌方 AI 完全隔离'
      : '仅控制上方【PVE 敌军阵营 (side = -1)】，与我方 AI 完全隔离';

    const wrap = document.createElement('div');
    wrap.id = 'battle-ai-endpoint-modal';
    wrap.dataset.side = String(s);
    wrap.style.cssText = [
      'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;',
      'background:rgba(10,8,6,0.78);font-family:"Songti SC","Noto Serif CJK SC",serif;padding:14px;',
    ].join('');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(368px,94vw);max-height:90vh;overflow-y:auto;background:#f2e2c4;color:#2b1c12;',
      'border:2.5px solid #6f4e32;border-radius:12px;padding:15px 16px 14px;box-shadow:0 14px 36px rgba(0,0,0,0.65);',
    ].join('');

    const inputCss = 'width:100%;box-sizing:border-box;padding:7px 9px;margin-top:4px;border:1.5px solid #9d7a56;border-radius:6px;background:#fff9ec;color:#24160d;font-size:13px;font-family:monospace;';
    const labelCss = 'display:block;margin-top:9px;font-size:12.5px;font-weight:700;color:#3d2718;';
    const allowedModes = isPlayer ? PLAYER_MODES : ENEMY_MODES;
    const modeOptionsHtml = allowedModes.map(m =>
      `<option value="${m}" ${prof.mode === m ? 'selected' : ''}>${MODE_LABELS[m] || m}</option>`
    ).join('');

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbb089;padding-bottom:7px;">
        <div style="font-size:16.5px;font-weight:800;color:${badgeColor};">${titleText}</div>
        <button id="ai-ep-close" style="border:none;background:#593d28;color:#f7e7c6;border-radius:6px;padding:4px 10px;font-size:13px;cursor:pointer;">关闭</button>
      </div>
      <div style="margin-top:6px;font-size:12px;color:#fff7e6;background:${badgeColor};padding:5px 8px;border-radius:5px;">
        ${subTitle}
      </div>
      <label style="${labelCss}">当前启用控制源 (${isPlayer ? '我方 side=1' : '敌方 side=-1'})
        <select id="ai-ep-mode" style="${inputCss};font-family:inherit;font-weight:700;">${modeOptionsHtml}</select>
      </label>
      <label style="${labelCss}">1. 独立 HTTP 决策地址 (POST JSON)
        <input id="ai-ep-http" style="${inputCss}" value="${escapeAttr(prof.httpEndpoint)}" placeholder="${isPlayer ? 'http://127.0.0.1:8765/decide' : 'http://127.0.0.1:8775/decide'}" />
      </label>
      <label style="${labelCss}">2. 独立 WebSocket 地址
        <input id="ai-ep-ws" style="${inputCss}" value="${escapeAttr(prof.wsEndpoint)}" placeholder="${isPlayer ? 'ws://127.0.0.1:8766' : 'ws://127.0.0.1:8776'}" />
      </label>
      <label style="${labelCss}">3. 独立大模型 OpenAI 兼容 Base URL
        <input id="ai-ep-llm-url" style="${inputCss}" value="${escapeAttr(prof.llmBaseUrl)}" placeholder="https://api.openai.com/v1" />
      </label>
      <div style="display:flex;gap:8px;">
        <label style="${labelCss};flex:1.15;">Model 模型名
          <input id="ai-ep-llm-model" style="${inputCss}" value="${escapeAttr(prof.llmModel)}" placeholder="gpt-4o-mini / deepseek-chat" />
        </label>
        <label style="${labelCss};flex:0.85;">超时 (ms)
          <input id="ai-ep-timeout" type="number" style="${inputCss}" value="${Number(prof.timeoutMs) || 3500}" />
        </label>
      </div>
      <label style="${labelCss}">独立 API Key (仅保存在本地此阵营槽位)
        <input id="ai-ep-llm-key" type="password" style="${inputCss}" value="${escapeAttr(prof.llmApiKey)}" placeholder="sk-..." />
      </label>
      <div id="ai-ep-status" style="margin-top:10px;font-size:12px;line-height:1.45;color:#5a3d24;background:#e8d3ad;padding:7px 9px;border-radius:6px;">
        提示：我方默认端口 <code>8765</code>，PVE敌方默认端口 <code>8775</code>；两边可分别填不同 HTTP/WS 服务或不同大模型 Key 同场互打。
      </div>
      <div style="display:flex;gap:8px;margin-top:11px;">
        <button id="ai-ep-ping" style="flex:1;padding:8px 0;border:1.5px solid #6e5236;border-radius:7px;background:#dfd0b2;color:#2b1c12;font-weight:700;font-size:13px;cursor:pointer;">测试${isPlayer ? '我方' : '敌方'}接口</button>
        <button id="ai-ep-save" style="flex:1.2;padding:8px 0;border:1.5px solid ${badgeColor};border-radius:7px;background:${badgeColor};color:#f8edd2;font-weight:700;font-size:14px;cursor:pointer;">保存${isPlayer ? '我方' : '敌方'}配置</button>
      </div>
    `;
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    state.overlayEl = wrap;

    const readForm = () => {
      const defaults = defaultSideProfile(s);
      const pickedMode = card.querySelector('#ai-ep-mode').value;
      return {
        mode: pickedMode,
        lastActiveMode: (pickedMode !== 'off' && pickedMode !== 'stage') ? pickedMode : prof.lastActiveMode,
        httpEndpoint: card.querySelector('#ai-ep-http').value.trim() || defaults.httpEndpoint,
        wsEndpoint: card.querySelector('#ai-ep-ws').value.trim() || defaults.wsEndpoint,
        llmBaseUrl: card.querySelector('#ai-ep-llm-url').value.trim() || defaults.llmBaseUrl,
        llmModel: card.querySelector('#ai-ep-llm-model').value.trim() || defaults.llmModel,
        llmApiKey: card.querySelector('#ai-ep-llm-key').value.trim(),
        timeoutMs: Math.max(400, Math.min(20000, Number(card.querySelector('#ai-ep-timeout').value) || 3500)),
      };
    };

    const close = () => {
      if (state.overlayEl) {
        state.overlayEl.remove();
        state.overlayEl = null;
      }
    };

    card.querySelector('#ai-ep-close').onclick = close;
    wrap.onclick = e => { if (e.target === wrap) close(); };

    card.querySelector('#ai-ep-save').onclick = () => {
      api.setSideConfig(s, readForm());
      close();
      if (typeof onSaved === 'function') onSaved();
    };

    card.querySelector('#ai-ep-ping').onclick = async () => {
      const statusBox = card.querySelector('#ai-ep-status');
      const form = readForm();
      api.setSideConfig(s, form);
      const testMode = (form.mode !== 'off' && form.mode !== 'stage' && form.mode !== 'builtin') ? form.mode : 'http';
      statusBox.style.color = '#5a3d24';
      statusBox.textContent = `正在测试 [${isPlayer ? '我方 side=1' : 'PVE敌方 side=-1'} · ${MODE_LABELS[testMode] || testMode}]...`;
      const t0 = performance.now();
      try {
        const obs = buildObservation(s) || {
          stage: '1-1', elapsed: 0, side: s,
          my: { life: 30, gold: 470, plots: [], camps: [], emptyOpenedCount: 4 },
          opp: { life: 30, camps: [], units: [] },
          hand: [{ id: 'soil', name: '土块', cost: 40, category: 'resource' }],
        };
        const acts = buildLegalActions(s, obs);
        const res = await decideForSide(s, testMode, obs, acts);
        const ms = Math.round(performance.now() - t0);
        statusBox.style.color = '#1e5628';
        statusBox.textContent = `[${isPlayer ? '我方' : '敌方'}接口连通 ${ms}ms] 返回动作: ${res ? res.type + (res.reason ? ' · ' + res.reason : '') : 'wait'}`;
      } catch (err) {
        statusBox.style.color = '#9e261b';
        statusBox.textContent = `[${isPlayer ? '我方' : '敌方'}测试失败] ${err && err.message ? err.message : String(err)}`;
      }
    };
  }

  function escapeAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function createScopedSideFacade(side) {
    const s = side === -1 ? -1 : 1;
    return {
      side: s,
      role: s === 1 ? 'player' : 'pve_enemy',
      getConfig: () => Object.assign({}, sideProfile(s)),
      setConfig: patch => api.setSideConfig(s, patch),
      setMode: mode => api.setSideConfig(s, { mode }),
      getObservation: () => buildObservation(s),
      getLegalActions: () => buildLegalActions(s),
      decideBuiltin: () => decideBuiltin(s),
      act: actionOrIndex => api.act(s, actionOrIndex),
      registerAgent: fn => api.registerAgent(s, fn),
      unregisterAgent: () => api.unregisterAgent(s),
      openEndpointEditor: onSaved => openSideEndpointEditor(s, onSaved),
    };
  }

  // ---------------------------------------------------------------------------
  // Public Global API (`window.BattleAI` + `.player` & `.enemy` Isolated Facades)
  // ---------------------------------------------------------------------------
  const api = {
    version: '2.0.0',
    MODE_LABELS,
    PLAYER_MODES,
    ENEMY_MODES,

    // Dedicated, zero-confusion scoped controllers:
    //   window.BattleAI.player -> strictly controls 我方 (side = 1)
    //   window.BattleAI.enemy  -> strictly controls PVE敌方 (side = -1)
    player: null,
    enemy: null,

    attachBattle(battleInstance, adapter) {
      state.battle = battleInstance;
      state.adapter = adapter;
      state.logs = [];
      state.syncPaused = false;
      state.userPauseOpen = false;
      state.sideSyncHold = { 1: false, [-1]: false };
      state.syncRound = 0;
      state.syncStatusText = '';
      state.sideRuntime[1] = { timer: 0.15, inflight: false, stepCount: 0, lastReason: '', lastError: '' };
      state.sideRuntime[-1] = { timer: 0.2, inflight: false, stepCount: 0, lastReason: '', lastError: '' };
      // Wrap setPaused so user opening Settings ("battle-settings-entry") cleanly pauses AI & lockstep,
      // and closing Settings resumes seamlessly!
      if (battleInstance && typeof battleInstance.setPaused === 'function' && !battleInstance.__aiSetPausedPatched) {
        const origSetPaused = battleInstance.setPaused.bind(battleInstance);
        battleInstance.__aiOrigSetPaused = origSetPaused;
        battleInstance.__aiSetPausedPatched = true;
        battleInstance.setPaused = function (v) {
          state.userPauseOpen = !!v;
          if (v) state.syncPaused = false;
          origSetPaused(v);
          if (!v) setTimeout(syncBattleClockHold, 0);
        };
      }
      // Allow clicking "进入敌方地图" / "返回我方地图" freely even while lockstep or user pauses the battle!
      if (battleInstance && typeof battleInstance.switchField === 'function' && !battleInstance.__aiSwitchPatched) {
        const origSwitch = battleInstance.switchField.bind(battleInstance);
        battleInstance.__aiSwitchPatched = true;
        battleInstance.switchField = function () {
          const wasPaused = !!battleInstance.paused;
          if (wasPaused && !battleInstance.ended) battleInstance.paused = false;
          try {
            return origSwitch();
          } finally {
            if (wasPaused && !battleInstance.ended) battleInstance.paused = true;
          }
        };
      }
      battleInstance.__aiBattleId = mintBattleId();
      battleInstance.__aiEndReported = false;
      syncBattleReset(battleInstance);
      emitChange();
    },

    reportBattleEnd(battleInstance, outcome) {
      if (state.battle !== battleInstance || !state.adapter || battleInstance.__aiEndReported) return;
      battleInstance.__aiEndReported = true;
      syncBattleClockHold();
      const winner = outcome === 'draw' ? 'draw' : (outcome ? 'player' : 'enemy');
      const winnerSide = winner === 'player' ? 1 : (winner === 'enemy' ? -1 : 0);
      for (const side of [1, -1]) {
        const profile = sideProfile(side);
        if (profile.mode !== 'http' || !profile.httpEndpoint) continue;
        try {
          const url = profile.httpEndpoint.trim().replace(/\/decide(?:\?.*)?\/?$/, '/battle_end');
          const snap = state.adapter.getObservation(side);
          if (snap && typeof snap === 'object') {
            snap.ended = true;
            snap.matchEnded = true;
            snap.winner = winner;
            snap.winnerSide = winnerSide;
            if (winner === 'player') {
              if (side === 1 && snap.opp) snap.opp.life = 0;
              if (side === -1 && snap.my) snap.my.life = 0;
            } else if (winner === 'enemy') {
              if (side === 1 && snap.my) snap.my.life = 0;
              if (side === -1 && snap.opp) snap.opp.life = 0;
            }
          }
          const body = JSON.stringify({
            side,
            battleId: battleInstance.__aiBattleId,
            sessionId: WINDOW_SESSION_ID,
            inIframe: isInsideIframe(),
            observation: snap,
            ended: true,
            matchEnded: true,
            winner,
            winnerSide,
          });
          const postOnce = () => fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          }).then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r;
          });
          Promise.resolve(battleInstance.__aiReset).then(postOnce).catch(() =>
            new Promise(res => setTimeout(res, 250)).then(postOnce)
          ).catch(error => console.warn('[BattleAI] 终局同步失败', side, error));
        } catch (error) {
          console.warn('[BattleAI] 终局快照生成失败', side, error);
        }
      }
    },

    isSyncPaused() {
      return !!(state.syncPaused && !state.userPauseOpen);
    },

    detachBattle(battleInstance) {
      if (state.battle === battleInstance) {
        if (battleInstance && !battleInstance.ended && !battleInstance.__aiEndReported && battleInstance.__aiBattleId) {
          const profile = [state.config.player, state.config.enemy].find(p => p.mode === 'http' && p.httpEndpoint);
          if (profile) {
            const abortUrl = profile.httpEndpoint.trim().replace(/\/decide(?:\?.*)?\/?$/, '/battle_abort');
            fetch(abortUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                battleId: battleInstance.__aiBattleId,
                sessionId: WINDOW_SESSION_ID,
              }),
            }).catch(() => {});
          }
        }
        state.battle = null;
        state.adapter = null;
        renderLiveHudTicker();
      }
    },

    stepControllers(dt) {
      stepSideController(1, dt);
      stepSideController(-1, dt);
    },

    getBattle() {
      return state.battle;
    },

    getConfig() {
      return {
        thinkInterval: state.config.thinkInterval,
        fallbackToBuiltin: state.config.fallbackToBuiltin,
        showActionToast: state.config.showActionToast,
        playerMode: state.config.player.mode,
        enemyMode: state.config.enemy.mode,
        player: Object.assign({}, state.config.player),
        enemy: Object.assign({}, state.config.enemy),
      };
    },

    setSideConfig(side, patch) {
      const s = side === -1 ? -1 : 1;
      const key = sideKeyOf(s);
      const cur = state.config[key];
      const merged = Object.assign({}, cur, patch || {});
      if (merged.mode && merged.mode !== 'off' && merged.mode !== 'stage') {
        merged.lastActiveMode = merged.mode;
      }
      state.config[key] = sanitizeSideProfile(merged, s);
      saveConfig(state.config);
      emitChange();
      return Object.assign({}, state.config[key]);
    },

    setConfig(patch) {
      if (!patch || typeof patch !== 'object') return api.getConfig();
      if (patch.thinkInterval !== undefined) {
        state.config.thinkInterval = Math.max(0.2, Math.min(5, Number(patch.thinkInterval) || 0.55));
      }
      if (patch.fallbackToBuiltin !== undefined) state.config.fallbackToBuiltin = !!patch.fallbackToBuiltin;
      if (patch.showActionToast !== undefined) state.config.showActionToast = !!patch.showActionToast;
      if (patch.playerMode !== undefined) {
        state.config.player = sanitizeSideProfile(Object.assign({}, state.config.player, { mode: patch.playerMode }), 1);
      }
      if (patch.enemyMode !== undefined) {
        state.config.enemy = sanitizeSideProfile(Object.assign({}, state.config.enemy, { mode: patch.enemyMode }), -1);
      }
      if (patch.player && typeof patch.player === 'object') {
        state.config.player = sanitizeSideProfile(Object.assign({}, state.config.player, patch.player), 1);
      }
      if (patch.enemy && typeof patch.enemy === 'object') {
        state.config.enemy = sanitizeSideProfile(Object.assign({}, state.config.enemy, patch.enemy), -1);
      }
      saveConfig(state.config);
      emitChange();
      return api.getConfig();
    },

    togglePlayerAuto() {
      const p = state.config.player;
      if (p.mode !== 'off') {
        api.setSideConfig(1, { mode: 'off' });
        return { enabled: false, mode: 'off', label: MODE_LABELS.off };
      }
      const target = p.lastActiveMode || 'builtin';
      api.setSideConfig(1, { mode: target });
      return { enabled: true, mode: target, label: MODE_LABELS[target] || target };
    },

    cyclePlayerMode() {
      const cur = state.config.player.mode;
      const idx = PLAYER_MODES.indexOf(cur);
      const next = PLAYER_MODES[(idx + 1) % PLAYER_MODES.length];
      api.setSideConfig(1, { mode: next });
      return next;
    },

    cycleEnemyMode() {
      const cur = state.config.enemy.mode;
      const idx = ENEMY_MODES.indexOf(cur);
      const next = ENEMY_MODES[(idx + 1) % ENEMY_MODES.length];
      api.setSideConfig(-1, { mode: next });
      return next;
    },

    getObservation(side) {
      if (side !== 1 && side !== -1) throw new Error('请明确传入 side: 1 (我方) 或 -1 (PVE敌方)，或使用 BattleAI.player / BattleAI.enemy');
      return buildObservation(side);
    },

    getLegalActions(side) {
      if (side !== 1 && side !== -1) throw new Error('请明确传入 side: 1 (我方) 或 -1 (PVE敌方)，或使用 BattleAI.player / BattleAI.enemy');
      return buildLegalActions(side);
    },

    decideBuiltin(side) {
      const s = side === -1 ? -1 : 1;
      const obs = buildObservation(s);
      return decideBuiltin(s, obs, buildLegalActions(s, obs));
    },

    act(side, actionOrIndex) {
      if (side !== 1 && side !== -1) throw new Error('请明确传入 side: 1 (我方) 或 -1 (PVE敌方)');
      if (!state.battle || !state.adapter) return false;
      const legal = buildLegalActions(side);
      const action = normalizeExternalChoice(actionOrIndex, legal);
      if (!action) return false;
      if (action.type === 'wait') return true;
      const ok = withSyncUnpaused(() => state.adapter.executeAction(side, action, state.sideRuntime[side]));
      syncBattleClockHold();
      return ok;
    },

    registerAgent(side, decideFn) {
      if (side !== 1 && side !== -1) throw new Error('registerAgent 第一个参数必须为 1 (我方) 或 -1 (PVE敌方)');
      if (typeof decideFn !== 'function') throw new Error('decideFn 必须是函数 (obs, legalActions, side) => action');
      state.jsAgents[side] = decideFn;
      api.setSideConfig(side, { mode: 'js', lastActiveMode: 'js' });
      return true;
    },

    unregisterAgent(side) {
      if (side !== 1 && side !== -1) throw new Error('unregisterAgent 参数必须为 1 或 -1');
      state.jsAgents[side] = null;
      if (side === 1 && state.config.player.mode === 'js') api.setSideConfig(1, { mode: 'off' });
      if (side === -1 && state.config.enemy.mode === 'js') api.setSideConfig(-1, { mode: 'stage' });
    },

    openSideEndpointEditor,
    openPlayerEndpointEditor: onSaved => openSideEndpointEditor(1, onSaved),
    openEnemyEndpointEditor: onSaved => openSideEndpointEditor(-1, onSaved),

    enableDualHttpDuel() {
      api.setConfig({ fallbackToBuiltin: false, thinkInterval: 0.35 });
      api.setSideConfig(1, { mode: 'http', lastActiveMode: 'http', httpEndpoint: state.config.player.httpEndpoint || 'http://127.0.0.1:8765/decide' });
      api.setSideConfig(-1, { mode: 'http', lastActiveMode: 'http', httpEndpoint: state.config.enemy.httpEndpoint || 'http://127.0.0.1:8775/decide' });
      return api.getConfig();
    },

    getStatusSummary() {
      return {
        playerMode: state.config.player.mode,
        playerLabel: MODE_LABELS[state.config.player.mode],
        playerHttp: state.config.player.httpEndpoint,
        playerSteps: state.sideRuntime[1].stepCount,
        playerLastReason: state.sideRuntime[1].lastReason,
        enemyMode: state.config.enemy.mode,
        enemyLabel: MODE_LABELS[state.config.enemy.mode],
        enemyHttp: state.config.enemy.httpEndpoint,
        enemySteps: state.sideRuntime[-1].stepCount,
        enemyLastReason: state.sideRuntime[-1].lastReason,
      };
    },

    getLogs() {
      return state.logs.slice();
    },

    subscribe(fn) {
      state.listeners.add(fn);
      return () => state.listeners.delete(fn);
    },
  };

  // Keep battle simulation alive when user switches window/tab to chat with external AI agents!
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', e => {
      const anyAi = state.config.player.mode !== 'off' || state.config.enemy.mode !== 'stage';
      if (anyAi && state.battle && !state.battle.ended && document.hidden) {
        e.stopImmediatePropagation();
      }
    }, true);
    setInterval(() => {
      const anyAi = state.config.player.mode !== 'off' || state.config.enemy.mode !== 'stage';
      if (anyAi && state.battle && !state.battle.ended && state.syncPaused && !document.hidden) {
        syncBattleClockHold();
        stepSideController(1, 0.2);
        stepSideController(-1, 0.2);
      }
    }, 150);

    // Guard GameCanvas against rare browser GPU resets so user never faces a silent blank surface.
    const bindWebglGuard = () => {
      const cvs = document.getElementById('GameCanvas') || document.querySelector('canvas');
      if (!cvs || cvs.dataset.webglGuarded) return;
      cvs.dataset.webglGuarded = '1';
      cvs.addEventListener('webglcontextlost', evt => {
        evt.preventDefault();
        console.warn('[BattleAIHub] WebGL context lost — waiting for restore');
      }, false);
    };
    setTimeout(bindWebglGuard, 800);
    setTimeout(bindWebglGuard, 3000);
  }

  api.player = createScopedSideFacade(1);
  api.enemy = createScopedSideFacade(-1);

  global.BattleAI = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
