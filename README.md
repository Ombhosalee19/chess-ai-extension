<div align="center">

# ♟️ Chess AI Assistant

**A real-time AI chess coach built right into your browser.**  
Powered by the Stockfish engine — works on Chess.com, Lichess & Chess24.

<br/>

![Manifest V3](https://img.shields.io/badge/Manifest-V3-7c3aed?style=for-the-badge&logo=googlechrome&logoColor=white)
![Stockfish](https://img.shields.io/badge/Engine-Stockfish_16-10b981?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)
![Platforms](https://img.shields.io/badge/Works_on-Chrome_%7C_Edge-3b82f6?style=for-the-badge)

</div>

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎯 **Live Move Arrows** | SVG arrows drawn directly on the board for top moves |
| 🧠 **Stockfish Engine** | Runs the full Stockfish engine locally in your browser |
| 📊 **Evaluation Bar** | See who's winning with a real-time advantage bar |
| 🏆 **Multi-line Analysis** | Ranks up to 5 best candidate moves with scores |
| 🎮 **Play as Black or White** | Tell the extension which side you're on — arrows & eval always face *your* direction |
| 🔄 **Auto-detect Moves** | Board is watched via MutationObserver — no manual clicks needed |
| 🎨 **Fully Customizable** | Depth, lines, arrow color, highlights — all adjustable in the popup |
| 🕶️ **Sleek Dark UI** | Premium glassmorphism popup with smooth animations |

---

## 🌐 Supported Sites

| Site | Status |
|------|--------|
| ♟ [chess.com](https://www.chess.com) | ✅ Full support (Shadow DOM) |
| ♜ [lichess.org](https://lichess.org) | ✅ Full support |
| ♝ [chess24.com](https://chess24.com) | ✅ Basic support |

---

## 📦 Installation

> No Chrome Web Store required — load it directly in 30 seconds.

### Chrome / Edge

1. Download or clone this repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/chess-ai-extension.git
   ```

2. Generate the extension icons (one-time setup):
   ```bash
   python create_icons.py
   ```

3. Open your browser and go to:
   - Chrome → `chrome://extensions`
   - Edge → `edge://extensions`

4. Enable **Developer Mode** (toggle in the top-right corner)

5. Click **"Load unpacked"** and select the `chess-ai-extension/` folder

6. The ♟️ icon will appear in your toolbar — you're ready!

---

## 🎮 How to Use

1. Click the **♟️ toolbar icon** to open the popup
2. Select **♔ White** or **♚ Black** depending on which side you're playing
3. Navigate to **chess.com**, **lichess.org**, or **chess24.com**
4. Start or join a game — the AI panel and board arrows appear automatically
5. After every move, Stockfish re-analyzes and updates the suggestions

### Popup Controls

| Control | What it does |
|---|---|
| **♔ / ♚ Playing As** | Set your color — fixes arrow direction & eval perspective |
| **Enable toggle** | Turn the assistant on/off without uninstalling |
| **Depth (5–20)** | Higher depth = stronger analysis (but slower) |
| **Lines (1–5)** | Number of alternative moves shown |
| **Arrow Color** | Green / Purple / Gold / Blue / Red |
| **Show Arrows** | Toggle board arrows |
| **Highlight Squares** | Toggle source/target square highlights |
| **🔄 Analyze** | Force a re-analysis of the current position |

---

## 🔧 How It Works

```
chess site DOM
     │
     ▼
content.js  ──── MutationObserver watches board
     │            extracts FEN from DOM / Shadow DOM
     │
     ▼
background.js ── relays FEN to offscreen page
     │
     ▼
offscreen.js ─── runs Stockfish as a Web Worker
     │            pipes UCI commands, collects PV lines
     │
     ▼
content.js  ──── draws SVG arrows + overlay panel
popup.js    ──── shows ranked moves + eval bar
```

---

## 📁 Project Structure

```
chess-ai-extension/
├── manifest.json        # MV3 manifest — permissions & entry points
├── content.js           # Board detector, FEN extractor, overlay & arrows
├── background.js        # Service worker — routes messages
├── offscreen.html       # Offscreen document (needed for Web Workers in MV3)
├── offscreen.js         # Stockfish Web Worker host, UCI parser
├── popup.html           # Extension popup UI
├── popup.js             # Popup controller — settings, color picker
├── overlay.css          # Styles injected into chess sites
├── stockfish.js         # Stockfish 16 engine (JS/WASM bundle)
├── create_icons.py      # Script to generate PNG icons (run once)
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

---

## ⚙️ Settings Reference

| Setting | Default | Range | Notes |
|---------|---------|-------|-------|
| Player Color | White | White / Black | **Set this first!** Fixes arrows & eval direction |
| Engine Depth | 15 | 5 – 20 | 15 is strong; 20 is near-perfect but slow |
| Lines | 3 | 1 – 5 | More lines = slightly slower analysis |
| Arrow Color | Green | 5 choices | Your personal preference |
| Show Arrows | On | On / Off | Disable for cleaner look |
| Highlight Squares | On | On / Off | Highlights source + target squares |

---

## ⚠️ Fair Play Notice

> **This tool is intended for learning, analysis, and practice only.**  
> Using AI assistance during **rated or competitive games** violates the Terms of Service of chess platforms (chess.com, Lichess, etc.) and may result in account bans.  
> Please use responsibly. 🤝

---

## 🐛 Troubleshooting

**Board not detected?**
- Make sure you're on a supported site and a game is in progress
- Click **🔄 Analyze** in the popup to force a re-scan
- Try refreshing the page — the content script re-injects on reload

**Arrows in the wrong direction?**
- Open the popup and make sure **Playing As** is set to the correct color

**Analysis looks wrong?**
- Increase the **Depth** slider for stronger evaluation
- Click **🔄 Analyze** to force re-analysis

**Extension not loading after changes?**
- Go to `chrome://extensions` → find Chess AI Assistant → click the **↺ refresh icon**

---

## 🤝 Contributing

Pull requests are welcome! If you find a bug or want to add support for a new chess site:

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/new-site-support`
3. Commit your changes: `git commit -m 'feat: add support for XYZ'`
4. Push and open a PR 🚀

---

## 📄 License

MIT © 2024 — feel free to fork, modify, and share.

---

<div align="center">
  Made with ♟️ and a lot of coffee &nbsp;|&nbsp; Powered by <a href="https://stockfishchess.org/">Stockfish</a>
</div>
