// background.js — MV3 Service Worker
// Manages the offscreen document and relays messages between content <-> engine

'use strict';

let analysisSenderTabId = null;
let currentSettings = { depth: 15, lines: 3 };
let offscreenReady = false;

// ─── Offscreen Document Management ───────────────────────────────────────────

async function ensureOffscreen() {
  // Check if offscreen document already exists
  const existing = await chrome.offscreen.hasDocument().catch(() => false);
  if (existing) {
    offscreenReady = true;
    return;
  }

  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['WORKERS'],         // We need it to spawn a Worker
    justification: 'Run Stockfish chess engine as a Web Worker'
  });

  offscreenReady = true;
  console.log('[ChessAI BG] Offscreen document created');
}

async function analyzePosition(fen, tabId) {
  analysisSenderTabId = tabId;
  await ensureOffscreen();

  chrome.runtime.sendMessage({
    type: 'ENGINE_ANALYZE',
    fen,
    depth: currentSettings.depth,
    lines: currentSettings.lines
  }).catch(e => console.warn('[ChessAI BG] Engine msg failed:', e));
}

// ─── Message Hub ──────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // ── FROM content.js: FEN to analyze ──────────────────────────────────────
  if (message.type === 'ANALYZE_FEN') {
    const tabId = sender.tab ? sender.tab.id : null;
    currentSettings.depth = message.depth || 15;
    currentSettings.lines = message.lines || 3;
    analyzePosition(message.fen, tabId);
    sendResponse({ ok: true });
    return false;
  }

  // ── FROM offscreen.js: Engine result ─────────────────────────────────────
  if (message.type === 'ENGINE_RESULT') {
    console.log('[ChessAI BG] Got result, forwarding to tab', analysisSenderTabId);

    // Forward to the content script in the chess tab
    if (analysisSenderTabId) {
      chrome.tabs.sendMessage(analysisSenderTabId, {
        type: 'ANALYSIS_RESULT',
        data: message.data
      }).catch(() => {});
    }

    // Also forward to popup if it's open
    chrome.runtime.sendMessage({
      type: 'ANALYSIS_RESULT',
      data: message.data
    }).catch(() => {});

    return false;
  }

  // ── FROM popup.js: Force analyze ─────────────────────────────────────────
  if (message.type === 'FORCE_ANALYZE_TAB') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'FORCE_ANALYZE' }).catch(() => {});
      }
    });
    return false;
  }

  // ── Settings update ───────────────────────────────────────────────────────
  if (message.type === 'UPDATE_ENGINE_SETTINGS') {
    Object.assign(currentSettings, message.settings || {});
    return false;
  }

  return false;
});

// ─── Lifecycle ────────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.set({
    enabled: true,
    depth: 15,
    lines: 3,
    arrowColor: '#10b981',
    showArrows: true,
    showHighlights: true
  });
  await ensureOffscreen();
  console.log('[ChessAI] Extension installed and ready!');
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureOffscreen();
});
