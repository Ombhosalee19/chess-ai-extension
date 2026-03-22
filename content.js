// content.js — Chess AI Assistant
// Detects board position, sends to background engine, renders overlay + arrows
// Supports: chess.com (Shadow DOM), lichess.org, chess24.com

(function () {
  'use strict';

  // ─── State ─────────────────────────────────────────────────────────────────

  let settings = {
    enabled: true,
    depth: 15,
    lines: 3,
    arrowColor: '#10b981',
    showArrows: true,
    showHighlights: true
  };

  let playerColor = 'w'; // 'w' = playing as White, 'b' = playing as Black
  let currentFen = '';
  let overlayPanel = null;
  let toggleBtn = null;
  let arrowSVG = null;
  let boardObserver = null;
  let isAnalyzing = false;

  // ─── Init ──────────────────────────────────────────────────────────────────

  async function init() {
    const stored = await chrome.storage.local.get(null);
    Object.assign(settings, stored);
    if (stored.playerColor) playerColor = stored.playerColor;
    if (settings.enabled === false) return;

    createOverlay();
    startBoardObserver();
    setTimeout(checkBoard, 1200);

    console.log('[ChessAI] Content script ready on', window.location.hostname);
  }

  // ─── Site Detection ────────────────────────────────────────────────────────

  function getSite() {
    const h = window.location.hostname;
    if (h.includes('chess.com'))  return 'chesscom';
    if (h.includes('lichess.org')) return 'lichess';
    if (h.includes('chess24.com')) return 'chess24';
    return 'unknown';
  }

  // ─── FEN Extraction ────────────────────────────────────────────────────────

  function extractFEN() {
    try {
      const site = getSite();
      if (site === 'chesscom')  return fenFromChessCom();
      if (site === 'lichess')   return fenFromLichess();
      return fenFromGeneric();
    } catch (e) {
      return null;
    }
  }

  // ── chess.com ──
  // chess-board uses Shadow DOM — must use .shadowRoot to get pieces
  function fenFromChessCom() {
    const boardEl = document.querySelector('chess-board') ||
                    document.querySelector('wc-chess-board');
    if (!boardEl) return null;

    // Try to read FEN from the web-component's internal game property first
    try {
      const g = boardEl.game || (boardEl.controller && boardEl.controller.game);
      if (g && typeof g.getFEN === 'function') {
        const fen = g.getFEN();
        if (isValidFenShape(fen)) return fen;
      }
    } catch (_) {}

    // Shadow DOM: pieces live inside boardEl.shadowRoot
    const root = boardEl.shadowRoot || boardEl;
    const pieces = root.querySelectorAll('.piece');
    if (!pieces.length) {
      console.warn('[ChessAI] chess.com: no pieces found in shadow root');
      return null;
    }

    // Detect board orientation — DOM attrs are unreliable; trust playerColor as the
    // authoritative fallback since the user explicitly told us which side they play.
    const isFlipped = boardEl.getAttribute('flipped') !== null ||
                      boardEl.classList.contains('flipped') ||
                      (boardEl.orientation && boardEl.orientation === 'black') ||
                      playerColor === 'b';

    const grid = makeEmptyGrid();

    pieces.forEach(p => {
      const cls = p.className || '';
      // Piece type: bb, wq, bn, wp, etc.
      const pm = cls.match(/\b([wb])([prnbqk])\b/i);
      // Square: square-14 means file=1, rank=4
      const sm = cls.match(/\bsquare-(\d)(\d)\b/);
      if (!pm || !sm) return;

      let file = parseInt(sm[1]) - 1; // 0-indexed
      let rank = parseInt(sm[2]) - 1; // 0-indexed

      if (isFlipped) { file = 7 - file; rank = 7 - rank; }
      if (file < 0 || file > 7 || rank < 0 || rank > 7) return;

      const color = pm[1].toLowerCase();
      const type  = pm[2].toLowerCase();
      grid[7 - rank][file] = color === 'w' ? type.toUpperCase() : type;
    });

    const fenBoard = gridToFenRanks(grid);
    const turn = detectTurnChessCom();
    return fenBoard + ' ' + turn + ' KQkq - 0 1';
  }

  function detectTurnChessCom() {
    // Use the manually selected player color
    return playerColor;
  }

  // ── lichess.org ──
  function fenFromLichess() {
    // Attempt 1: read from Lichess's internal state via data attributes
    const groundEl = document.querySelector('cg-board');
    if (!groundEl) return null;

    // Attempt 2: DOM pieces
    const pieces = groundEl.querySelectorAll('piece');
    if (!pieces.length) return null;

    const isFlipped = !!document.querySelector('.cg-wrap.orientation-black') || playerColor === 'b';
    const grid = makeEmptyGrid();

    pieces.forEach(p => {
      const cls = p.className || '';
      const colorM = cls.match(/\b(white|black)\b/);
      const typeM  = cls.match(/\b(pawn|rook|knight|bishop|queen|king)\b/);
      const style  = p.getAttribute('style') || '';
      // Lichess uses transform: translate(N%, M%)
      const tM = style.match(/translate\(([\d.]+)%,\s*([\d.]+)%\)/);
      if (!colorM || !typeM || !tM) return;

      const typeMap = { pawn:'p', rook:'r', knight:'n', bishop:'b', queen:'q', king:'k' };
      const color = colorM[1][0];           // 'w' or 'b'
      const type  = typeMap[typeM[1]];
      const piece = color === 'w' ? type.toUpperCase() : type;

      let fileIdx = Math.round(parseFloat(tM[1]) / 12.5);
      let rankIdx = 7 - Math.round(parseFloat(tM[2]) / 12.5);

      if (isFlipped) { fileIdx = 7 - fileIdx; rankIdx = 7 - rankIdx; }
      if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return;

      grid[7 - rankIdx][fileIdx] = piece;
    });

    return gridToFenRanks(grid) + ' ' + playerColor + ' KQkq - 0 1';
  }

  // ── Generic: scan page scripts for embedded FEN ──
  function fenFromGeneric() {
    const fenPattern = /([rnbqkpRNBQKP1-8\/]{10,})\s+([wb])\s+([KQkq-]+)\s+([a-h\d-]+)\s+(\d+)\s+(\d+)/;
    const scripts = document.querySelectorAll('script');
    for (const s of scripts) {
      const m = s.textContent.match(fenPattern);
      if (m) {
        // Override the embedded turn with user's choice
        const parts = m[0].split(' ');
        parts[1] = playerColor;
        return parts.join(' ');
      }
    }
    const bodyText = document.body.innerText || '';
    const m2 = bodyText.match(fenPattern);
    if (m2) {
      const parts = m2[0].split(' ');
      parts[1] = playerColor;
      return parts.join(' ');
    }
    return null;
  }

  // ─── Grid Helpers ──────────────────────────────────────────────────────────

  function makeEmptyGrid() {
    return Array.from({ length: 8 }, () => Array(8).fill(null));
  }

  function gridToFenRanks(grid) {
    return grid.map(row => {
      let s = '', empty = 0;
      for (const cell of row) {
        if (cell) { if (empty) { s += empty; empty = 0; } s += cell; }
        else empty++;
      }
      if (empty) s += empty;
      return s;
    }).join('/');
  }

  function isValidFenShape(fen) {
    if (!fen || typeof fen !== 'string') return false;
    const parts = fen.trim().split(' ');
    return parts.length >= 2 && parts[0].split('/').length === 8;
  }

  // ─── Piece lookup in FEN ───────────────────────────────────────────────────

  function pieceAt(fen, square) {
    if (!fen || !square) return null;
    const ranks = fen.split(' ')[0].split('/');
    const file = square.charCodeAt(0) - 97;
    const rank = parseInt(square[1]) - 1;
    const rankStr = ranks[7 - rank];
    if (!rankStr) return null;
    let col = 0;
    for (const ch of rankStr) {
      if (isNaN(ch)) { if (col === file) return ch; col++; }
      else { const n = parseInt(ch); if (col + n > file) return null; col += n; }
    }
    return null;
  }

  // ─── UCI → readable move notation ─────────────────────────────────────────

  function uciToLabel(uci) {
    if (!uci || uci.length < 4) return uci || '?';
    const from = uci.slice(0, 2);
    const to   = uci.slice(2, 4);
    const promo = uci.length > 4 ? '=' + uci[4].toUpperCase() : '';
    const p = pieceAt(currentFen, from);
    // Castling
    if (p && p.toLowerCase() === 'k') {
      if (from === 'e1' && to === 'g1') return 'O-O';
      if (from === 'e1' && to === 'c1') return 'O-O-O';
      if (from === 'e8' && to === 'g8') return 'O-O';
      if (from === 'e8' && to === 'c8') return 'O-O-O';
    }
    if (!p || p.toLowerCase() === 'p') {
      return from[0] !== to[0] ? from[0] + 'x' + to + promo : to + promo;
    }
    const names = { r:'R', n:'N', b:'B', q:'Q', k:'K' };
    return (names[p.toLowerCase()] || '') + to + promo;
  }

  // ─── Send FEN to background for analysis ──────────────────────────────────

  function requestAnalysis(fen) {
    isAnalyzing = true;
    setThinking(true);
    chrome.runtime.sendMessage({
      type: 'ANALYZE_FEN',
      fen,
      depth: settings.depth,
      lines: settings.lines
    }).catch(() => {});
  }

  // ─── Board Observer ────────────────────────────────────────────────────────

  function startBoardObserver() {
    boardObserver = new MutationObserver(debounce(checkBoard, 400));
    boardObserver.observe(document.body, {
      subtree: true, childList: true,
      attributes: true, attributeFilter: ['class', 'style']
    });
    setInterval(checkBoard, 2000);
  }

  function checkBoard() {
    if (!settings.enabled) return;
    const fen = extractFEN();
    if (fen && isValidFenShape(fen) && fen !== currentFen) {
      currentFen = fen;
      requestAnalysis(fen);
      updateTurnIndicator(fen);
    }
  }

  function debounce(fn, ms) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  function updateTurnIndicator(fen) {
    const parts = fen.split(' ');
    const turn = parts[1] || 'w';
    const colorEl = document.getElementById('aiTurnColor');
    const textEl  = document.getElementById('aiTurnText');
    if (colorEl) {
      colorEl.className = 'ai-turn-color ' + (turn === 'w' ? 'white' : 'black');
    }
    if (textEl) {
      textEl.textContent = (turn === 'w' ? 'White' : 'Black') + " to move";
    }
  }

  // ─── Analysis Result Handler ───────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'ANALYSIS_RESULT' && msg.data) {
      isAnalyzing = false;
      const data = msg.data;

      // Enrich with notation labels
      if (data.moves) {
        data.moves = data.moves.map(m => ({
          ...m,
          notation: uciToLabel(m.uci)
        }));
      }

      updateOverlay(data);
      if (settings.showArrows) drawArrows(data.moves || []);
    }

    if (msg.type === 'SET_PLAYER_COLOR') {
      playerColor = msg.color || 'w';
      currentFen = ''; // force re-analysis with new color
      checkBoard();
    }

    if (msg.type === 'FORCE_ANALYZE') {
      currentFen = '';
      checkBoard();
    }

    if (msg.type === 'SET_ENABLED') {
      settings.enabled = msg.enabled;
      if (!msg.enabled) { clearArrows(); }
    }

    if (msg.type === 'UPDATE_SETTINGS') {
      Object.assign(settings, msg.settings || {});
      if (!settings.showArrows) clearArrows();
      chrome.runtime.sendMessage({
        type: 'UPDATE_ENGINE_SETTINGS',
        settings: { depth: settings.depth, lines: settings.lines }
      }).catch(() => {});
    }
  });

  // ─── Overlay UI ────────────────────────────────────────────────────────────

  function createOverlay() {
    if (document.getElementById('chess-ai-overlay')) return;

    // Floating toggle button
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'chess-ai-toggle';
    toggleBtn.innerHTML = '♟';
    toggleBtn.title = 'Chess AI Assistant';
    toggleBtn.addEventListener('click', () => {
      overlayPanel.classList.remove('hidden');
      toggleBtn.classList.remove('visible');
    });
    document.body.appendChild(toggleBtn);

    // Main panel
    overlayPanel = document.createElement('div');
    overlayPanel.id = 'chess-ai-overlay';
    overlayPanel.innerHTML = `
      <div id="chess-ai-panel">

        <!-- Header -->
        <div class="ai-panel-header">
          <div class="ai-panel-logo">♟️</div>
          <div>
            <div class="ai-panel-title">Chess AI</div>
            <div class="ai-panel-subtitle">Stockfish Engine</div>
          </div>
          <button class="ai-close-btn" id="aiCloseBtn" title="Minimize">✕</button>
        </div>

        <!-- Feature badges -->
        <div class="ai-feature-badges">
          <span class="ai-badge ai-badge-green">⚡ Auto-detect</span>
          <span class="ai-badge ai-badge-purple">🎯 Arrows</span>
          <span class="ai-badge ai-badge-blue">📊 Eval Bar</span>
        </div>

        <!-- Turn indicator -->
        <div class="ai-turn-indicator" id="aiTurnIndicator">
          <div class="ai-turn-color white" id="aiTurnColor"></div>
          <span id="aiTurnText">Waiting for game...</span>
        </div>

        <!-- Best move (big) -->
        <div id="aiBestMove" class="ai-best-move" style="display:none">
          <div class="ai-best-move-label">⭐ Best Move</div>
          <div class="ai-best-move-notation" id="aiBestMoveNotation">—</div>
          <div class="ai-best-move-from-to" id="aiBestMoveFromTo"></div>
          <div class="ai-best-move-score" id="aiBestMoveScore"></div>
        </div>

        <!-- Thinking indicator -->
        <div id="aiThinking" class="ai-thinking">
          <div class="ai-thinking-dots">
            <span></span><span></span><span></span>
          </div>
          <span id="aiThinkingText">Waiting for position...</span>
        </div>

        <!-- Ranked move list -->
        <div id="aiLines" style="display:none">
          <div class="ai-lines-title">🏆 Ranked Moves</div>
          <div id="aiLinesList"></div>
        </div>

        <!-- Evaluation bar -->
        <div class="ai-eval-bar" id="aiEvalSection">
          <div class="ai-eval-label-row">
            <span class="ai-eval-side" style="color:#64748b">◼ Black</span>
            <span class="ai-eval-side" style="color:#94a3b8">◻ White</span>
          </div>
          <div class="ai-eval-bar-container">
            <div class="ai-eval-bar-white" id="aiEvalBar" style="width:50%"></div>
          </div>
          <div class="ai-eval-score-row" id="aiEvalScore">Equal position</div>
        </div>

      </div>`;

    document.body.appendChild(overlayPanel);
    document.getElementById('aiCloseBtn').addEventListener('click', () => {
      overlayPanel.classList.add('hidden');
      toggleBtn.classList.add('visible');
    });
  }

  function setThinking(on) {
    const thinkEl = document.getElementById('aiThinking');
    const bestEl  = document.getElementById('aiBestMove');
    const linesEl = document.getElementById('aiLines');
    const textEl  = document.getElementById('aiThinkingText');
    if (thinkEl) {
      thinkEl.style.display = on ? 'flex' : 'none';
      if (textEl && on) textEl.textContent = 'Analyzing position...';
    }
    if (!on) {
      if (bestEl)  bestEl.style.display  = 'block';
      if (linesEl) linesEl.style.display = 'block';
    }
  }

  function updateOverlay(data) {
    setThinking(false);
    if (!data || !data.moves || !data.moves.length) return;

    const best = data.moves[0];

    // ── Best move big display ──
    const notationEl   = document.getElementById('aiBestMoveNotation');
    const fromToEl     = document.getElementById('aiBestMoveFromTo');
    const bestScoreEl  = document.getElementById('aiBestMoveScore');

    if (notationEl) notationEl.textContent = best.notation || best.uci || '—';
    if (fromToEl && best.uci && best.uci.length >= 4) {
      fromToEl.textContent = best.uci.slice(0,2).toUpperCase() + ' → ' + best.uci.slice(2,4).toUpperCase();
    }
    if (bestScoreEl) {
      const s = best.score;
      bestScoreEl.textContent = typeof s === 'number'
        ? (s > 0 ? '+' : '') + s.toFixed(2) + ' pawns'
        : (s ? s + '' : '');
    }

    // ── Ranked move list (2nd, 3rd, ...) ──
    const listEl = document.getElementById('aiLinesList');
    if (listEl) {
      const rankEmoji = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
      listEl.innerHTML = data.moves.map((m, i) => {
        const s = m.score;
        const scoreStr = typeof s === 'number'
          ? (s > 0 ? '+' : '') + s.toFixed(2)
          : (s || '');
        const activeClass = i === 0 ? ' ai-line-best' : '';
        return `
          <div class="ai-move-line${activeClass}">
            <span class="ai-line-rank">${rankEmoji[i] || (i+1) + '.'}</span>
            <span class="ai-line-notation">${m.notation || m.uci || '?'}</span>
            <span class="ai-line-uci-small">${m.uci || ''}</span>
            <span class="ai-line-score">${scoreStr}</span>
          </div>`;
      }).join('');
    }

    // ── Evaluation bar ──
    const ev = typeof data.evaluation === 'number' ? data.evaluation : 0;
    const clamped = Math.max(-8, Math.min(8, ev));
    // White's bar: 50% + (ev / 16 * 100)
    const whitePct = 50 + (clamped / 16) * 100;
    const barEl   = document.getElementById('aiEvalBar');
    const scoreEl = document.getElementById('aiEvalScore');
    if (barEl) barEl.style.width = whitePct + '%';
    if (scoreEl) {
      const abs = Math.abs(ev);
      let label = 'Equal';
      if (abs >= 0.3 && abs < 1)  label = ev > 0 ? 'White ↑ Slight advantage' : 'Black ↑ Slight advantage';
      if (abs >= 1   && abs < 3)  label = ev > 0 ? 'White Winning'             : 'Black Winning';
      if (abs >= 3   && abs < 6)  label = ev > 0 ? 'White Clearly Better'      : 'Black Clearly Better';
      if (abs >= 6)               label = ev > 0 ? 'White Decisive'            : 'Black Decisive';
      if (typeof data.evaluation === 'string' && data.evaluation.startsWith('M')) {
        label = '☠️ Checkmate in ' + data.evaluation.slice(1);
      }
      const evStr = typeof ev === 'number'
        ? (ev > 0 ? '+' : '') + ev.toFixed(2) + ' · '
        : '';
      scoreEl.textContent = evStr + label;
    }
  }

  // ─── SVG Arrow Drawing ─────────────────────────────────────────────────────

  function drawArrows(moves) {
    clearArrows();
    if (!moves || !moves.length) return;

    const board = getBoardContainer();
    if (!board) return;

    const isFlipped = isBoardFlipped();

    arrowSVG = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrowSVG.setAttribute('id', 'chess-ai-arrows');
    arrowSVG.setAttribute('viewBox', '0 0 800 800');
    arrowSVG.style.cssText = [
      'position:absolute', 'top:0', 'left:0',
      'width:100%', 'height:100%',
      'pointer-events:none', 'z-index:9999'
    ].join(';');

    // Define arrowhead markers
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    moves.forEach((_, i) => {
      const color   = i === 0 ? settings.arrowColor : (i === 1 ? '#a855f7' : '#6366f1');
      const markerId = 'caim' + i;
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
      marker.setAttribute('id', markerId);
      marker.setAttribute('markerWidth', '6');
      marker.setAttribute('markerHeight', '6');
      marker.setAttribute('refX', '5');
      marker.setAttribute('refY', '2');
      marker.setAttribute('orient', 'auto');
      marker.setAttribute('markerUnits', 'strokeWidth');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M0,0 L0,4 L6,2 z');
      path.setAttribute('fill', color);
      marker.appendChild(path);
      defs.appendChild(marker);
    });
    arrowSVG.appendChild(defs);

    moves.forEach((move, i) => {
      if (!move.uci || move.uci.length < 4) return;
      const from = move.uci.slice(0, 2);
      const to   = move.uci.slice(2, 4);
      const fc = sqToXY(from, isFlipped);
      const tc = sqToXY(to,   isFlipped);
      if (!fc || !tc) return;

      const color     = i === 0 ? settings.arrowColor : (i === 1 ? '#a855f7' : '#6366f1');
      const opacity   = i === 0 ? 0.9 : Math.max(0.25, 0.6 - i * 0.1);
      const weight    = i === 0 ? 13 : 8;

      // Shorten arrow so it doesn't overlap the arrowhead
      const dx = tc.x - fc.x, dy = tc.y - fc.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const shrink = weight * 3;
      const ex = len > 0 ? tc.x - (dx / len) * shrink : tc.x;
      const ey = len > 0 ? tc.y - (dy / len) * shrink : tc.y;

      // Arrow line
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', fc.x); line.setAttribute('y1', fc.y);
      line.setAttribute('x2', ex);   line.setAttribute('y2', ey);
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', weight);
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('opacity', opacity);
      line.setAttribute('marker-end', 'url(#caim' + i + ')');
      arrowSVG.appendChild(line);

      // Source circle (best move only)
      if (i === 0 && settings.showHighlights) {
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', fc.x); circle.setAttribute('cy', fc.y);
        circle.setAttribute('r', 36);
        circle.setAttribute('fill', color);
        circle.setAttribute('opacity', 0.28);
        arrowSVG.appendChild(circle);

        // Target square fill
        const tRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const sqSize = 100;
        const tx = Math.round(tc.x / sqSize) * sqSize - sqSize / 2;
        const ty = Math.round(tc.y / sqSize) * sqSize - sqSize / 2;
        tRect.setAttribute('x', tx); tRect.setAttribute('y', ty);
        tRect.setAttribute('width', sqSize); tRect.setAttribute('height', sqSize);
        tRect.setAttribute('fill', color); tRect.setAttribute('opacity', 0.22);
        arrowSVG.appendChild(tRect);
      }
    });

    // Attach to board container
    const style = getComputedStyle(board);
    if (style.position === 'static') board.style.position = 'relative';
    board.appendChild(arrowSVG);
  }

  function clearArrows() {
    if (arrowSVG) { arrowSVG.remove(); arrowSVG = null; }
    document.querySelectorAll('#chess-ai-arrows').forEach(el => el.remove());
  }

  function sqToXY(sq, flipped) {
    if (!sq || sq.length < 2) return null;
    let file = sq.charCodeAt(0) - 97;
    let rank = parseInt(sq[1]) - 1;
    if (flipped) { file = 7 - file; rank = 7 - rank; }
    return { x: (file + 0.5) * 100, y: (7 - rank + 0.5) * 100 };
  }

  function getBoardContainer() {
    // For chess.com, arrows go on the board's PARENT wrapper, not shadow root
    const chessBoard = document.querySelector('chess-board');
    if (chessBoard) return chessBoard;

    return (
      document.querySelector('wc-chess-board') ||
      document.querySelector('.board-layout-chessboard') ||
      document.querySelector('cg-wrap') ||
      document.querySelector('cg-board') ||
      document.querySelector('.board') ||
      null
    );
  }

  function isBoardFlipped() {
    // DOM attribute detection (chess.com)
    const board = document.querySelector('chess-board');
    if (board) {
      if (board.getAttribute('flipped') !== null || board.classList.contains('flipped')) return true;
    }
    // Lichess
    if (document.querySelector('.cg-wrap.orientation-black')) return true;
    // Authoritative fallback: user told us which color they play.
    // When playing Black the board is always flipped.
    return playerColor === 'b';
  }

  // ─── Boot ──────────────────────────────────────────────────────────────────
  init();

})();
