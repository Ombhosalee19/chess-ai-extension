// offscreen.js — runs inside offscreen.html
// This page CAN create Workers, so we host Stockfish here.

'use strict';

let stockfish = null;
let pvLines = [];
let currentFen = '';
let isReady = false;

// ─── Start Stockfish as a Worker ─────────────────────────────────────────────

function startStockfish() {
  const url = chrome.runtime.getURL('stockfish.js');
  stockfish = new Worker(url);

  stockfish.onmessage = (e) => {
    const line = e.data;

    if (line === 'uciok') {
      stockfish.postMessage('isready');
      return;
    }

    if (line === 'readyok') {
      isReady = true;
      console.log('[ChessAI Offscreen] Stockfish ready!');
      return;
    }

    if (line.startsWith('info') && line.includes(' pv ')) {
      parseInfoLine(line);
    }

    if (line.startsWith('bestmove')) {
      const parts = line.split(' ');
      const bestMove = parts[1];
      if (bestMove && bestMove !== '(none)') {
        sendResult(bestMove);
      }
    }
  };

  stockfish.onerror = (e) => {
    console.error('[ChessAI Offscreen] Stockfish error:', e);
  };

  stockfish.postMessage('uci');
}

// ─── Parse Engine Output ──────────────────────────────────────────────────────

function parseInfoLine(line) {
  const pvMatch = line.match(/ pv (.+)/);
  if (!pvMatch) return;

  const scoreMatch = line.match(/score cp (-?\d+)/);
  const mateMatch  = line.match(/score mate (-?\d+)/);
  const multipvMatch = line.match(/multipv (\d+)/);

  const pvIndex = multipvMatch ? parseInt(multipvMatch[1]) - 1 : 0;
  const pvMoves = pvMatch[1].trim().split(' ');

  let score = 0;
  let scoreStr = null;

  if (mateMatch) {
    const mateIn = parseInt(mateMatch[1]);
    score = mateIn > 0 ? 999 : -999;
    scoreStr = (mateIn > 0 ? 'M' : '-M') + Math.abs(mateIn);
  } else if (scoreMatch) {
    score = parseInt(scoreMatch[1]) / 100;
  }

  pvLines[pvIndex] = {
    uci: pvMoves[0],
    score: scoreStr !== null ? scoreStr : score,
    continuationUCI: pvMoves.slice(0, 5).join(' ')
  };
}

function sendResult(bestMove) {
  if (pvLines.length === 0) {
    pvLines[0] = { uci: bestMove, score: 0 };
  }

  const topScore = pvLines[0] ? pvLines[0].score : 0;
  const evaluation = typeof topScore === 'number' ? topScore : 0;

  const result = {
    moves: pvLines.filter(Boolean).map(l => ({
      uci: l.uci,
      score: l.score
    })),
    evaluation,
    bestMove,
    fen: currentFen
  };

  // Send result to background service worker
  chrome.runtime.sendMessage({ type: 'ENGINE_RESULT', data: result });
  console.log('[ChessAI Offscreen] Sent result for', bestMove, 'eval:', evaluation);
}

// ─── Listen for Commands from Background ──────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'ENGINE_ANALYZE') {
    const { fen, depth, lines } = msg;
    currentFen = fen;
    pvLines = [];

    if (!stockfish) {
      startStockfish();
      // Retry after engine initializes
      setTimeout(() => {
        runAnalysis(fen, depth, lines);
      }, 1500);
      return;
    }

    runAnalysis(fen, depth, lines);
  }

  if (msg.type === 'ENGINE_STOP') {
    if (stockfish) stockfish.postMessage('stop');
  }
});

function runAnalysis(fen, depth, lines) {
  if (!stockfish) return;
  stockfish.postMessage('stop');
  stockfish.postMessage('setoption name MultiPV value ' + (lines || 3));
  stockfish.postMessage('position fen ' + fen);
  stockfish.postMessage('go depth ' + (depth || 15));
  console.log('[ChessAI Offscreen] Analyzing:', fen.split(' ')[0], 'depth:', depth);
}

// ─── Init ─────────────────────────────────────────────────────────────────────

startStockfish();
console.log('[ChessAI Offscreen] Engine page loaded');
