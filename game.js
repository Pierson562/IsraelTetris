(() => {
  "use strict";

  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;
  const COLORS = {
    I: "#4ca9cf",
    J: "#3769a4",
    L: "#d68a36",
    O: "#d5b943",
    S: "#71a85b",
    T: "#8a65a7",
    Z: "#bd5148",
  };
  const SHAPES = {
    I: [[1, 1, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]],
    L: [[0, 0, 1], [1, 1, 1]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0]],
    T: [[0, 1, 0], [1, 1, 1]],
    Z: [[1, 1, 0], [0, 1, 1]],
  };
  const boardCanvas = document.querySelector("#game-board");
  const boardContext = boardCanvas.getContext("2d");
  const previewCanvas = document.querySelector("#next-piece");
  const previewContext = previewCanvas.getContext("2d");
  const scoreElement = document.querySelector("#score");
  const linesElement = document.querySelector("#lines");
  const levelElement = document.querySelector("#level");
  const statusElement = document.querySelector("#game-status");
  const bestElement = document.querySelector("#best-score");
  const startButton = document.querySelector("#start-button");
  const pauseButton = document.querySelector("#pause-button");
  const gameNumberElement = document.querySelector("#game-number");
  const gameShell = document.querySelector(".game-shell");
  const fullscreenButton = document.querySelector("#fullscreen-button");

  let board = [];
  let current = null;
  let nextType = null;
  let bag = [];
  let score = 0;
  let lines = 0;
  let level = 1;
  let best = readBestScore();
  let gameNumber = 0;
  let timer = null;
  let playing = false;
  let paused = false;
  let ended = false;

  function readBestScore() {
    try {
      const saved = Number(window.localStorage.getItem("israelTetrisBest") || 0);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  function writeBestScore() {
    try {
      window.localStorage.setItem("israelTetrisBest", String(best));
      return true;
    } catch {
      return false;
    }
  }

  function formatScore(value) {
    return String(value).padStart(6, "0");
  }

  function updateScoreboard() {
    scoreElement.textContent = formatScore(score);
    linesElement.textContent = String(lines).padStart(2, "0");
    levelElement.textContent = String(level).padStart(2, "0");
    bestElement.textContent = `PERSONAL BEST: ${formatScore(best)}`;
    gameNumberElement.textContent = String(gameNumber).padStart(3, "0");
  }

  function refillBag() {
    bag = Object.keys(SHAPES);
    for (let index = bag.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
    }
  }

  function drawFromBag() {
    if (bag.length === 0) refillBag();
    return bag.pop();
  }

  function createPiece(type) {
    const shape = SHAPES[type].map((row) => row.slice());
    return {
      type,
      shape,
      x: Math.floor((COLS - shape[0].length) / 2),
      y: 0,
    };
  }

  function spawnPiece() {
    current = createPiece(nextType || drawFromBag());
    nextType = drawFromBag();
    drawPreview();
    if (collides(current, 0, 0, current.shape)) finishGame();
  }

  function collides(piece, offsetX, offsetY, shape) {
    for (let row = 0; row < shape.length; row += 1) {
      for (let column = 0; column < shape[row].length; column += 1) {
        if (!shape[row][column]) continue;
        const x = piece.x + column + offsetX;
        const y = piece.y + row + offsetY;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && board[y][x]) return true;
      }
    }
    return false;
  }

  function rotate(shape) {
    return shape[0].map((_, column) => shape.map((row) => row[column]).reverse());
  }

  function tryRotate() {
    if (!playing || paused || !current) return;
    const rotated = rotate(current.shape);
    for (const offset of [0, -1, 1, -2, 2]) {
      if (!collides(current, offset, 0, rotated)) {
        current.x += offset;
        current.shape = rotated;
        drawBoard();
        return;
      }
    }
  }

  function movePiece(offsetX, offsetY) {
    if (!playing || paused || !current) return false;
    if (!collides(current, offsetX, offsetY, current.shape)) {
      current.x += offsetX;
      current.y += offsetY;
      drawBoard();
      return true;
    }
    return false;
  }

  function lockPiece() {
    for (let row = 0; row < current.shape.length; row += 1) {
      for (let column = 0; column < current.shape[row].length; column += 1) {
        if (!current.shape[row][column]) continue;
        const y = current.y + row;
        const x = current.x + column;
        if (y < 0) {
          finishGame();
          return;
        }
        board[y][x] = current.type;
      }
    }
    clearLines();
    spawnPiece();
    drawBoard();
  }

  function clearLines() {
    let cleared = 0;
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (board[row].every(Boolean)) {
        board.splice(row, 1);
        board.unshift(Array(COLS).fill(null));
        cleared += 1;
        row += 1;
      }
    }
    if (cleared > 0) {
      const points = [0, 100, 300, 500, 800][cleared];
      score += points * level;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
      updateScoreboard();
      resetTimer();
      statusElement.textContent = cleared === 4 ? "TETRIS! Four lines cleared!" : `${cleared} line${cleared === 1 ? "" : "s"} cleared!`;
    }
  }

  function hardDrop() {
    if (!playing || paused || !current) return;
    let distance = 0;
    while (!collides(current, 0, 1, current.shape)) {
      current.y += 1;
      distance += 1;
    }
    score += distance * 2;
    updateScoreboard();
    lockPiece();
  }

  function drawCell(context, x, y, size, color, gap = 1) {
    context.fillStyle = color;
    context.fillRect(x * size + gap, y * size + gap, size - gap * 2, size - gap * 2);
    context.fillStyle = "rgba(255,255,255,.18)";
    context.fillRect(x * size + gap, y * size + gap, size - gap * 2, Math.max(2, size * .1));
    context.strokeStyle = "rgba(0,0,0,.35)";
    context.lineWidth = 1;
    context.strokeRect(x * size + gap + .5, y * size + gap + .5, size - gap * 2 - 1, size - gap * 2 - 1);
  }

  function drawBoard() {
    boardContext.fillStyle = "#070b12";
    boardContext.fillRect(0, 0, boardCanvas.width, boardCanvas.height);
    boardContext.strokeStyle = "rgba(232,220,194,.08)";
    boardContext.lineWidth = 1;
    for (let x = 0; x <= COLS; x += 1) {
      boardContext.beginPath();
      boardContext.moveTo(x * CELL + .5, 0);
      boardContext.lineTo(x * CELL + .5, boardCanvas.height);
      boardContext.stroke();
    }
    for (let y = 0; y <= ROWS; y += 1) {
      boardContext.beginPath();
      boardContext.moveTo(0, y * CELL + .5);
      boardContext.lineTo(boardCanvas.width, y * CELL + .5);
      boardContext.stroke();
    }
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (board[y]?.[x]) drawCell(boardContext, x, y, CELL, COLORS[board[y][x]], 2);
      }
    }
    if (current) {
      for (let row = 0; row < current.shape.length; row += 1) {
        for (let column = 0; column < current.shape[row].length; column += 1) {
          if (current.shape[row][column] && current.y + row >= 0) {
            drawCell(boardContext, current.x + column, current.y + row, CELL, COLORS[current.type], 2);
          }
        }
      }
    }
    if (!playing || paused || ended) drawOverlay();
  }

  function drawOverlay() {
    const title = ended ? "GAME OVER" : paused ? "PAUSED" : "READY?";
    boardContext.fillStyle = "rgba(0,0,0,.66)";
    boardContext.fillRect(0, 0, boardCanvas.width, boardCanvas.height);
    boardContext.fillStyle = "#f2ecd9";
    boardContext.textAlign = "center";
    boardContext.font = "bold 23px 'Courier New', monospace";
    boardContext.fillText(title, boardCanvas.width / 2, boardCanvas.height / 2 - 5);
    boardContext.fillStyle = "#b8d0ee";
    boardContext.font = "12px 'Courier New', monospace";
    const subtitle = ended ? "START A NEW GAME" : paused ? "PRESS P TO RESUME" : "PRESS START TO PLAY";
    boardContext.fillText(subtitle, boardCanvas.width / 2, boardCanvas.height / 2 + 19);
  }

  function drawPreview() {
    const width = previewCanvas.width;
    const height = previewCanvas.height;
    previewContext.clearRect(0, 0, width, height);
    if (!nextType) return;
    const shape = SHAPES[nextType];
    const size = 20;
    const offsetX = Math.floor((width - shape[0].length * size) / 2);
    const offsetY = Math.floor((height - shape.length * size) / 2);
    previewContext.setTransform(1, 0, 0, 1, offsetX, offsetY);
    for (let row = 0; row < shape.length; row += 1) {
      for (let column = 0; column < shape[row].length; column += 1) {
        if (!shape[row][column]) continue;
        drawCell(previewContext, column, row, size, COLORS[nextType], 1);
      }
    }
    previewContext.setTransform(1, 0, 0, 1, 0, 0);
  }

  function tick() {
    if (!playing || paused || !current) return;
    if (!movePiece(0, 1)) lockPiece();
  }

  function resetTimer() {
    if (timer !== null) window.clearInterval(timer);
    timer = window.setInterval(tick, Math.max(90, 800 - (level - 1) * 65));
  }

  function startGame() {
    if (timer !== null) window.clearInterval(timer);
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    score = 0;
    lines = 0;
    level = 1;
    bag = [];
    nextType = drawFromBag();
    playing = true;
    paused = false;
    ended = false;
    gameNumber += 1;
    statusElement.textContent = "Game on! Clear some lines.";
    startButton.textContent = "RESTART GAME";
    pauseButton.disabled = false;
    pauseButton.textContent = "PAUSE P";
    updateScoreboard();
    spawnPiece();
    drawBoard();
    resetTimer();
    boardCanvas.focus({ preventScroll: true });
  }

  function finishGame() {
    playing = false;
    paused = false;
    ended = true;
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    if (score > best) {
      best = score;
      const saved = writeBestScore();
      statusElement.textContent = saved
        ? "New personal best! The committee recognizes your achievement."
        : "New personal best, but this browser can't save it for next time.";
    } else {
      statusElement.textContent = "Game over. The rematch is always open.";
    }
    pauseButton.disabled = true;
    pauseButton.textContent = "PAUSE P";
    updateScoreboard();
    drawBoard();
  }

  function togglePause() {
    if (!playing) return;
    paused = !paused;
    pauseButton.textContent = paused ? "RESUME P" : "PAUSE P";
    statusElement.textContent = paused ? "Paused. Press P or resume when you're ready." : "Game on! Clear some lines.";
    drawBoard();
  }

  function updateFullscreenButton() {
    const isFullscreen = document.fullscreenElement === gameShell;
    fullscreenButton.textContent = isFullscreen ? "EXIT FULLSCREEN" : "FULLSCREEN";
    fullscreenButton.setAttribute("aria-label", isFullscreen ? "Exit fullscreen" : "Enter fullscreen");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === gameShell) {
        await document.exitFullscreen();
      } else {
        await gameShell.requestFullscreen();
      }
    } catch {
      statusElement.textContent = "Fullscreen could not be opened. Check your browser settings and try again.";
    }
  }

  function performAction(action) {
    if (action === "left") movePiece(-1, 0);
    if (action === "right") movePiece(1, 0);
    if (action === "down" && movePiece(0, 1)) {
      score += 1;
      updateScoreboard();
    } else if (action === "down" && playing && !paused) {
      lockPiece();
    }
    if (action === "rotate") tryRotate();
    if (action === "drop") hardDrop();
  }

  startButton.addEventListener("click", startGame);
  pauseButton.addEventListener("click", togglePause);
  if (gameShell.requestFullscreen && document.exitFullscreen) {
    fullscreenButton.addEventListener("click", toggleFullscreen);
    document.addEventListener("fullscreenchange", updateFullscreenButton);
  } else {
    fullscreenButton.hidden = true;
  }
  document.querySelectorAll(".touch-controls [data-action]").forEach((button) => {
    button.addEventListener("click", () => performAction(button.dataset.action));
  });
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    const controls = ["arrowleft", "arrowright", "arrowdown", "arrowup", " ", "x", "p"];
    if (!controls.includes(key)) return;
    if (key === "p") {
      event.preventDefault();
      togglePause();
      return;
    }
    if (!playing || paused) return;
    event.preventDefault();
    if (key === "arrowleft") performAction("left");
    if (key === "arrowright") performAction("right");
    if (key === "arrowdown") performAction("down");
    if (key === "arrowup" || key === "x") performAction("rotate");
    if (key === " ") performAction("drop");
  });

  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  updateScoreboard();
  drawBoard();
  drawPreview();
})();
