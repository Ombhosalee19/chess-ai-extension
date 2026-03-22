// popup.js — Extension popup controller

document.addEventListener('DOMContentLoaded', async () => {
  const enableToggle  = document.getElementById('enableToggle');
  const statusDot     = document.getElementById('statusDot');
  const statusText    = document.getElementById('statusText');
  const depthSlider   = document.getElementById('depthSlider');
  const depthValue    = document.getElementById('depthValue');
  const linesSlider   = document.getElementById('linesSlider');
  const linesValue    = document.getElementById('linesValue');
  const arrowColor    = document.getElementById('arrowColor');
  const showArrows    = document.getElementById('showArrows');
  const showHighlights = document.getElementById('showHighlights');
  const refreshBtn    = document.getElementById('refreshBtn');
  const movesList     = document.getElementById('movesList');
  const evalBar       = document.getElementById('evalBar');
  const evalScore     = document.getElementById('evalScore');
  const btnWhite      = document.getElementById('btnWhite');
  const btnBlack      = document.getElementById('btnBlack');

  let playerColor = 'w'; // default

  // ── Load persisted settings ──
  const s = await chrome.storage.local.get([
    'enabled','depth','lines','arrowColor','showArrows','showHighlights','lastAnalysis','playerColor'
  ]);

  enableToggle.checked   = s.enabled !== false;
  depthSlider.value      = s.depth  || 15;
  depthValue.textContent = s.depth  || 15;
  linesSlider.value      = s.lines  || 3;
  linesValue.textContent = s.lines  || 3;
  if (s.arrowColor)   arrowColor.value   = s.arrowColor;
  showArrows.checked    = s.showArrows    !== false;
  showHighlights.checked = s.showHighlights !== false;

  // ── Restore player color ──
  playerColor = s.playerColor || 'w';
  applyColorBtn(playerColor);

  updateStatus(s.enabled !== false);
  markActiveSite();

  if (s.lastAnalysis) displayAnalysis(s.lastAnalysis);

  // ── Color picker buttons ──
  function applyColorBtn(color) {
    btnWhite.className = 'color-btn' + (color === 'w' ? ' active-white' : '');
    btnBlack.className = 'color-btn' + (color === 'b' ? ' active-black' : '');
  }

  btnWhite.addEventListener('click', async () => {
    playerColor = 'w';
    applyColorBtn('w');
    await chrome.storage.local.set({ playerColor: 'w' });
    sendToActiveTab({ type: 'SET_PLAYER_COLOR', color: 'w' });
  });

  btnBlack.addEventListener('click', async () => {
    playerColor = 'b';
    applyColorBtn('b');
    await chrome.storage.local.set({ playerColor: 'b' });
    sendToActiveTab({ type: 'SET_PLAYER_COLOR', color: 'b' });
  });

  // ── Enable toggle ──
  enableToggle.addEventListener('change', async () => {
    const on = enableToggle.checked;
    await chrome.storage.local.set({ enabled: on });
    updateStatus(on);
    sendToActiveTab({ type: 'SET_ENABLED', enabled: on });
  });

  // ── Depth ──
  depthSlider.addEventListener('input', () => depthValue.textContent = depthSlider.value);
  depthSlider.addEventListener('change', async () => {
    const d = parseInt(depthSlider.value);
    await chrome.storage.local.set({ depth: d });
    pushSettings();
  });

  // ── Lines ──
  linesSlider.addEventListener('input', () => linesValue.textContent = linesSlider.value);
  linesSlider.addEventListener('change', async () => {
    const l = parseInt(linesSlider.value);
    await chrome.storage.local.set({ lines: l });
    pushSettings();
  });

  // ── Arrow color ──
  arrowColor.addEventListener('change', async () => {
    await chrome.storage.local.set({ arrowColor: arrowColor.value });
    pushSettings();
  });

  // ── Arrow / highlight toggles ──
  showArrows.addEventListener('change', async () => {
    await chrome.storage.local.set({ showArrows: showArrows.checked });
    pushSettings();
  });
  showHighlights.addEventListener('change', async () => {
    await chrome.storage.local.set({ showHighlights: showHighlights.checked });
    pushSettings();
  });

  // ── Refresh / Analyze ──
  refreshBtn.addEventListener('click', () => {
    refreshBtn.textContent = '⏳ Analyzing...';
    refreshBtn.disabled = true;
    sendToActiveTab({ type: 'FORCE_ANALYZE' });
    setTimeout(() => { refreshBtn.textContent = '🔄 Analyze'; refreshBtn.disabled = false; }, 3500);
  });

  // ── Listen for results ──
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'ANALYSIS_RESULT' && msg.data) {
      displayAnalysis(msg.data);
      chrome.storage.local.set({ lastAnalysis: msg.data });
    }
  });

  // ── Helpers ──

  function updateStatus(on) {
    statusDot.className = 'status-dot' + (on ? ' active' : '');
    statusText.textContent = on ? 'Active' : 'Inactive';
  }

  function markActiveSite() {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) return;
      const url = tab.url || '';
      document.querySelectorAll('.site-badge').forEach(b => {
        b.classList.toggle('active-site', url.includes(b.dataset.site));
      });
    });
  }

  function pushSettings() {
    const settings = {
      depth: parseInt(depthSlider.value),
      lines: parseInt(linesSlider.value),
      arrowColor: arrowColor.value,
      showArrows: showArrows.checked,
      showHighlights: showHighlights.checked
    };
    sendToActiveTab({ type: 'UPDATE_SETTINGS', settings });
  }

  async function sendToActiveTab(message) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) chrome.tabs.sendMessage(tab.id, message).catch(() => {});
  }

  // ── Display analysis in popup ──
  function displayAnalysis(data) {
    if (!data || !data.moves || !data.moves.length) {
      movesList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⚠️</div>
          <p>No position detected yet.<br>Start a game and click Analyze.</p>
        </div>`;
      return;
    }

    // Eval bar — flip perspective for Black
    const rawEv = typeof data.evaluation === 'number' ? data.evaluation : 0;
    const ev = playerColor === 'b' ? -rawEv : rawEv;
    const pct = 50 + Math.max(-8, Math.min(8, ev)) / 16 * 100;
    if (evalBar)   evalBar.style.width = pct + '%';
    if (evalScore) {
      const abs = Math.abs(ev);
      let lbl = 'Equal';
      if (abs >= 0.3 && abs < 1)  lbl = ev > 0 ? 'You ↑ Slight edge' : 'Opponent ↑ Slight edge';
      if (abs >= 1   && abs < 3)  lbl = ev > 0 ? 'You are Winning'   : 'Opponent Winning';
      if (abs >= 3)               lbl = ev > 0 ? 'You are Decisive'  : 'Opponent Decisive';
      evalScore.textContent = (ev > 0 ? '+' : '') + (typeof ev === 'number' ? ev.toFixed(2) : ev);
      document.getElementById('evalLabel').textContent = lbl;
    }

    // Move list
    const rankEmoji = ['⭐ Best', '2nd', '3rd', '4th', '5th'];
    movesList.innerHTML = data.moves.map((m, i) => {
      const label = m.notation || m.uci || '?';
      const s = m.score;
      const scoreStr = typeof s === 'number'
        ? (s > 0 ? '+' : '') + s.toFixed(2)
        : (s || '');
      return `
        <div class="move-item${i === 0 ? '' : ''}">
          <span class="move-rank">${rankEmoji[i] || (i+1)+'.'}</span>
          <span class="move-notation">${label}</span>
          <span class="move-score">${scoreStr}</span>
        </div>`;
    }).join('');
  }
});
