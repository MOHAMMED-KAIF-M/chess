(() => {
  const FILES = "abcdefgh";
  const PIECE_UNICODE = {
    K: "\u2654",
    Q: "\u2655",
    R: "\u2656",
    B: "\u2657",
    N: "\u2658",
    P: "\u2659",
    k: "\u265A",
    q: "\u265B",
    r: "\u265C",
    b: "\u265D",
    n: "\u265E",
    p: "\u265F",
  };
  const PIECE_VALUE = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000,
  };
  const KNIGHT_STEPS = [
    [-2, -1], [-2, 1],
    [-1, -2], [-1, 2],
    [1, -2], [1, 2],
    [2, -1], [2, 1],
  ];
  const KING_STEPS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];
  const MAX_SCORE = 1_000_000;
  const FLOWER_SYMBOLS = [
    "\uD83C\uDF38",
    "\uD83C\uDF3A",
    "\uD83C\uDF3B",
    "\uD83C\uDF37",
    "\uD83C\uDF39",
    "\uD83C\uDF3C",
  ];

  const boardEl = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const modeEl = document.getElementById("mode");
  const humanColorEl = document.getElementById("human-color");
  const depthEl = document.getElementById("ai-depth");
  const humanColorRowEl = document.getElementById("human-color-row");
  const aiDepthRowEl = document.getElementById("ai-depth-row");
  const modeHelpEl = document.getElementById("mode-help");
  const newGameEl = document.getElementById("new-game");
  const undoEl = document.getElementById("undo");
  const moveLogEl = document.getElementById("move-log");
  const winnerBannerEl = document.getElementById("winner-banner");
  const celebrationLayerEl = document.getElementById("celebration-layer");

  let gameState = createInitialState();
  let selectedSquare = null;
  let selectedMoves = [];
  let turnLegalMoves = [];
  let moveLog = [];
  let undoStack = [];
  let aiThinking = false;
  let aiRequestId = 0;
  let celebrationTimers = [];
  let lastCelebrationKey = null;

  modeEl.addEventListener("change", () => {
    updateControlStates();
    startNewGame();
  });
  humanColorEl.addEventListener("change", () => startNewGame());
  newGameEl.addEventListener("click", () => startNewGame());
  undoEl.addEventListener("click", () => undoMove());

  startNewGame();

  function createInitialState() {
    return {
      board: createInitialBoard(),
      turn: "w",
      castling: {
        wK: true,
        wQ: true,
        bK: true,
        bQ: true,
      },
      enPassant: null,
      halfmove: 0,
      fullmove: 1,
      gameOver: false,
      result: null,
      winner: null,
    };
  }

  function createInitialBoard() {
    const rows = [
      "rnbqkbnr",
      "pppppppp",
      "........",
      "........",
      "........",
      "........",
      "PPPPPPPP",
      "RNBQKBNR",
    ];
    return rows.join("").split("").map((cell) => (cell === "." ? null : cell));
  }

  function cloneState(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: { ...state.castling },
      enPassant: state.enPassant,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      gameOver: state.gameOver,
      result: state.result,
      winner: state.winner,
    };
  }

  function updateControlStates() {
    const vsComputer = modeEl.value === "hvc";
    humanColorEl.disabled = false;
    depthEl.disabled = false;
    humanColorRowEl.classList.toggle("inactive", !vsComputer);
    aiDepthRowEl.classList.toggle("inactive", !vsComputer);
    modeHelpEl.textContent = vsComputer
      ? "Computer mode: choose your color and strength."
      : "Human mode: color and strength are optional and ignored.";
  }

  function startNewGame() {
    updateControlStates();
    aiRequestId += 1;
    clearCelebrationState();
    gameState = createInitialState();
    selectedSquare = null;
    selectedMoves = [];
    moveLog = [];
    undoStack = [];
    aiThinking = false;

    refreshTurnState();
    renderAll();
    maybeRunAI();
  }

  function refreshTurnState() {
    gameState.gameOver = false;
    gameState.result = null;
    gameState.winner = null;
    turnLegalMoves = generateLegalMoves(gameState, gameState.turn);

    if (turnLegalMoves.length === 0) {
      if (isInCheck(gameState, gameState.turn)) {
        gameState.gameOver = true;
        gameState.winner = oppositeColor(gameState.turn);
        gameState.result = `${colorName(gameState.winner)} wins by checkmate.`;
      } else {
        gameState.gameOver = true;
        gameState.result = "Draw by stalemate.";
      }
      return;
    }

    if (gameState.halfmove >= 100) {
      gameState.gameOver = true;
      gameState.result = "Draw by 50-move rule.";
      return;
    }

    if (hasInsufficientMaterial(gameState.board)) {
      gameState.gameOver = true;
      gameState.result = "Draw by insufficient material.";
    }
  }

  function renderAll() {
    renderBoard();
    renderStatus();
    renderMoveLog();
    syncWinnerEffects();
  }

  function renderStatus() {
    if (gameState.gameOver) {
      statusEl.textContent = gameState.result;
      return;
    }

    if (aiThinking) {
      statusEl.textContent = "Computer is thinking...";
      return;
    }

    const checkText = isInCheck(gameState, gameState.turn) ? " (check)" : "";
    if (modeEl.value === "hvc") {
      const you = humanColorEl.value === "w" ? "White" : "Black";
      statusEl.textContent = `${colorName(gameState.turn)} to move${checkText}. You are ${you}.`;
      return;
    }
    statusEl.textContent = `${colorName(gameState.turn)} to move${checkText}.`;
  }

  function renderMoveLog() {
    if (moveLog.length === 0) {
      moveLogEl.textContent = "No moves yet.";
      return;
    }
    const lines = [];
    for (let i = 0; i < moveLog.length; i += 2) {
      const whiteMove = moveLog[i];
      const blackMove = moveLog[i + 1] || "";
      lines.push(`${Math.floor(i / 2) + 1}. ${whiteMove}  ${blackMove}`.trimEnd());
    }
    moveLogEl.textContent = lines.join("\n");
    moveLogEl.scrollTop = moveLogEl.scrollHeight;
  }

  function clearCelebrationTimers() {
    for (const timerId of celebrationTimers) {
      window.clearTimeout(timerId);
    }
    celebrationTimers = [];
  }

  function clearCelebrationState() {
    clearCelebrationTimers();
    lastCelebrationKey = null;
    celebrationLayerEl.innerHTML = "";
    winnerBannerEl.classList.remove("show");
    winnerBannerEl.textContent = "";
  }

  function syncWinnerEffects() {
    if (!gameState.gameOver || !gameState.winner) {
      winnerBannerEl.classList.remove("show");
      winnerBannerEl.textContent = "";
      return;
    }

    const celebrationKey = `${moveLog.length}:${gameState.winner}:${gameState.result}`;
    if (lastCelebrationKey === celebrationKey) {
      return;
    }
    lastCelebrationKey = celebrationKey;
    runWinnerCelebration(colorName(gameState.winner));
  }

  function runWinnerCelebration(winnerName) {
    clearCelebrationTimers();
    celebrationLayerEl.innerHTML = "";
    winnerBannerEl.classList.remove("show");
    winnerBannerEl.textContent = "";

    for (let wave = 0; wave < 4; wave += 1) {
      const waveTimer = window.setTimeout(() => {
        shootFlowerWave(26);
      }, wave * 190);
      celebrationTimers.push(waveTimer);
    }

    const bannerTimer = window.setTimeout(() => {
      winnerBannerEl.textContent = `${winnerName} wins!`;
      winnerBannerEl.classList.add("show");
    }, 1150);
    celebrationTimers.push(bannerTimer);

    const cleanupTimer = window.setTimeout(() => {
      celebrationLayerEl.innerHTML = "";
    }, 3300);
    celebrationTimers.push(cleanupTimer);
  }

  function shootFlowerWave(count) {
    for (let i = 0; i < count; i += 1) {
      const flower = document.createElement("span");
      flower.className = "flower-shot";
      flower.textContent = FLOWER_SYMBOLS[Math.floor(Math.random() * FLOWER_SYMBOLS.length)];
      flower.style.left = `${10 + (Math.random() * 80)}%`;
      flower.style.setProperty("--dx", `${Math.round((Math.random() * 440) - 220)}px`);
      flower.style.setProperty("--rot", `${Math.round((Math.random() * 1080) - 540)}deg`);

      const duration = 1400 + Math.round(Math.random() * 1200);
      const delay = Math.round(Math.random() * 140);
      flower.style.animationDuration = `${duration}ms`;
      flower.style.animationDelay = `${delay}ms`;

      celebrationLayerEl.appendChild(flower);

      const removeTimer = window.setTimeout(() => {
        flower.remove();
      }, duration + delay + 120);
      celebrationTimers.push(removeTimer);
    }
  }

  function renderBoard() {
    boardEl.innerHTML = "";
    const orientation = getOrientation();
    const checkKingIndex = isInCheck(gameState, gameState.turn)
      ? findKingIndex(gameState.board, gameState.turn)
      : -1;

    for (let displayRow = 0; displayRow < 8; displayRow += 1) {
      for (let displayCol = 0; displayCol < 8; displayCol += 1) {
        const boardIndex = orientation === "w"
          ? (displayRow * 8 + displayCol)
          : ((7 - displayRow) * 8 + (7 - displayCol));

        const square = document.createElement("button");
        square.type = "button";
        square.className = `square ${((displayRow + displayCol) % 2 === 0) ? "light" : "dark"}`;
        square.dataset.index = String(boardIndex);

        if (boardIndex === selectedSquare) {
          square.classList.add("selected");
        }
        if (selectedMoves.some((move) => move.to === boardIndex)) {
          square.classList.add("target");
        }
        if (boardIndex === checkKingIndex && !gameState.gameOver) {
          square.classList.add("check");
        }

        const piece = gameState.board[boardIndex];
        square.textContent = piece ? PIECE_UNICODE[piece] : "";
        square.addEventListener("click", onSquareClick);

        if (displayCol === 0) {
          const rank = document.createElement("span");
          rank.className = "coord-rank";
          rank.textContent = orientation === "w"
            ? String(8 - displayRow)
            : String(displayRow + 1);
          square.appendChild(rank);
        }
        if (displayRow === 7) {
          const file = document.createElement("span");
          file.className = "coord-file";
          file.textContent = orientation === "w"
            ? FILES[displayCol]
            : FILES[7 - displayCol];
          square.appendChild(file);
        }

        boardEl.appendChild(square);
      }
    }
  }

  function onSquareClick(event) {
    if (gameState.gameOver || aiThinking || isAITurn()) {
      return;
    }

    const index = Number(event.currentTarget.dataset.index);
    if (Number.isNaN(index)) {
      return;
    }

    const piece = gameState.board[index];

    if (selectedSquare === null) {
      if (piece && getPieceColor(piece) === gameState.turn) {
        selectedSquare = index;
        selectedMoves = turnLegalMoves.filter((move) => move.from === index);
        renderBoard();
      }
      return;
    }

    if (selectedSquare === index) {
      clearSelection();
      return;
    }

    const moveOptions = selectedMoves.filter((move) => move.to === index);
    if (moveOptions.length === 0) {
      if (piece && getPieceColor(piece) === gameState.turn) {
        selectedSquare = index;
        selectedMoves = turnLegalMoves.filter((move) => move.from === index);
        renderBoard();
      } else {
        clearSelection();
      }
      return;
    }

    const chosenMove = chooseHumanMove(moveOptions);
    if (!chosenMove) {
      return;
    }
    makeMove(chosenMove);
  }

  function chooseHumanMove(moveOptions) {
    const promotionMoves = moveOptions.filter((move) => Boolean(move.promotion));
    if (promotionMoves.length === 0) {
      return moveOptions[0];
    }
    const answer = window.prompt("Promote to: q, r, b, or n", "q");
    if (answer === null) {
      return null;
    }
    const piece = answer.trim().toLowerCase().charAt(0);
    const pick = ["q", "r", "b", "n"].includes(piece) ? piece : "q";
    return promotionMoves.find((move) => move.promotion === pick)
      || promotionMoves.find((move) => move.promotion === "q")
      || promotionMoves[0];
  }

  function clearSelection() {
    selectedSquare = null;
    selectedMoves = [];
    renderBoard();
  }

  function makeMove(move) {
    const before = cloneState(gameState);
    undoStack.push({
      state: before,
      moveLog: moveLog.slice(),
    });

    const notation = formatMove(move, before);
    gameState = applyMove(gameState, move);
    moveLog.push(notation);
    clearSelection();
    refreshTurnState();
    renderAll();
    maybeRunAI();
  }

  function undoMove() {
    if (aiThinking || undoStack.length === 0) {
      return;
    }
    aiRequestId += 1;
    clearCelebrationState();

    if (modeEl.value === "hvc" && undoStack.length >= 2) {
      const target = undoStack[undoStack.length - 2];
      undoStack = undoStack.slice(0, -2);
      gameState = cloneState(target.state);
      moveLog = target.moveLog.slice();
    } else {
      const target = undoStack.pop();
      gameState = cloneState(target.state);
      moveLog = target.moveLog.slice();
    }

    selectedSquare = null;
    selectedMoves = [];
    aiThinking = false;
    refreshTurnState();
    renderAll();
    maybeRunAI();
  }

  function maybeRunAI() {
    if (!isAITurn() || gameState.gameOver) {
      aiThinking = false;
      renderStatus();
      return;
    }

    const requestId = ++aiRequestId;
    aiThinking = true;
    renderStatus();

    window.setTimeout(() => {
      if (requestId !== aiRequestId) {
        return;
      }
      if (!isAITurn() || gameState.gameOver) {
        aiThinking = false;
        renderStatus();
        return;
      }
      const depth = Math.max(1, Math.min(4, Number(depthEl.value) || 2));
      const bestMove = findBestMove(gameState, depth);
      aiThinking = false;
      if (!bestMove) {
        refreshTurnState();
        renderAll();
        return;
      }
      makeMove(bestMove);
    }, 120);
  }

  function isAITurn() {
    return modeEl.value === "hvc" && gameState.turn !== humanColorEl.value;
  }

  function getOrientation() {
    if (modeEl.value === "hvc" && humanColorEl.value === "b") {
      return "b";
    }
    return "w";
  }

  function colorName(color) {
    return color === "w" ? "White" : "Black";
  }

  function oppositeColor(color) {
    return color === "w" ? "b" : "w";
  }

  function getPieceColor(piece) {
    if (!piece) {
      return null;
    }
    return piece === piece.toUpperCase() ? "w" : "b";
  }

  function isInsideBoard(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
  }

  function indexToCoord(index) {
    const row = Math.floor(index / 8);
    const col = index % 8;
    return `${FILES[col]}${8 - row}`;
  }

  function findKingIndex(board, color) {
    const king = color === "w" ? "K" : "k";
    return board.indexOf(king);
  }

  function generateLegalMoves(state, color) {
    const pseudoMoves = generatePseudoMoves(state, color);
    const legal = [];
    for (const move of pseudoMoves) {
      const next = applyMove(state, move);
      if (!isInCheck(next, color)) {
        legal.push(move);
      }
    }
    return legal;
  }

  function generatePseudoMoves(state, color) {
    const moves = [];
    for (let from = 0; from < 64; from += 1) {
      const piece = state.board[from];
      if (!piece || getPieceColor(piece) !== color) {
        continue;
      }
      const kind = piece.toLowerCase();
      if (kind === "p") {
        generatePawnMoves(state, from, color, moves);
      } else if (kind === "n") {
        generateKnightMoves(state, from, color, moves);
      } else if (kind === "b") {
        generateSlidingMoves(state, from, color, moves, [
          [-1, -1], [-1, 1], [1, -1], [1, 1],
        ]);
      } else if (kind === "r") {
        generateSlidingMoves(state, from, color, moves, [
          [-1, 0], [1, 0], [0, -1], [0, 1],
        ]);
      } else if (kind === "q") {
        generateSlidingMoves(state, from, color, moves, [
          [-1, -1], [-1, 1], [1, -1], [1, 1],
          [-1, 0], [1, 0], [0, -1], [0, 1],
        ]);
      } else if (kind === "k") {
        generateKingMoves(state, from, color, moves);
      }
    }
    return moves;
  }

  function generatePawnMoves(state, from, color, outMoves) {
    const board = state.board;
    const row = Math.floor(from / 8);
    const col = from % 8;
    const step = color === "w" ? -1 : 1;
    const startRow = color === "w" ? 6 : 1;
    const promotionRow = color === "w" ? 0 : 7;
    const oneRow = row + step;

    if (isInsideBoard(oneRow, col)) {
      const oneStep = oneRow * 8 + col;
      if (!board[oneStep]) {
        if (oneRow === promotionRow) {
          for (const promotion of ["q", "r", "b", "n"]) {
            outMoves.push({ from, to: oneStep, promotion });
          }
        } else {
          outMoves.push({ from, to: oneStep });
        }

        if (row === startRow) {
          const twoRow = row + (2 * step);
          const twoStep = twoRow * 8 + col;
          if (!board[twoStep]) {
            outMoves.push({ from, to: twoStep });
          }
        }
      }
    }

    for (const deltaCol of [-1, 1]) {
      const targetRow = row + step;
      const targetCol = col + deltaCol;
      if (!isInsideBoard(targetRow, targetCol)) {
        continue;
      }
      const to = targetRow * 8 + targetCol;
      const target = board[to];

      if (target && getPieceColor(target) !== color) {
        if (targetRow === promotionRow) {
          for (const promotion of ["q", "r", "b", "n"]) {
            outMoves.push({ from, to, promotion });
          }
        } else {
          outMoves.push({ from, to });
        }
      }

      if (to === state.enPassant) {
        const capturedIndex = to + (color === "w" ? 8 : -8);
        const capturedPiece = board[capturedIndex];
        if (
          capturedPiece
          && capturedPiece.toLowerCase() === "p"
          && getPieceColor(capturedPiece) !== color
        ) {
          outMoves.push({
            from,
            to,
            isEnPassant: true,
            capturedIndex,
          });
        }
      }
    }
  }

  function generateKnightMoves(state, from, color, outMoves) {
    const board = state.board;
    const row = Math.floor(from / 8);
    const col = from % 8;

    for (const [dr, dc] of KNIGHT_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!isInsideBoard(r, c)) {
        continue;
      }
      const to = r * 8 + c;
      const target = board[to];
      if (!target || getPieceColor(target) !== color) {
        outMoves.push({ from, to });
      }
    }
  }

  function generateSlidingMoves(state, from, color, outMoves, directions) {
    const board = state.board;
    const row = Math.floor(from / 8);
    const col = from % 8;

    for (const [dr, dc] of directions) {
      let r = row + dr;
      let c = col + dc;
      while (isInsideBoard(r, c)) {
        const to = r * 8 + c;
        const target = board[to];
        if (!target) {
          outMoves.push({ from, to });
        } else {
          if (getPieceColor(target) !== color) {
            outMoves.push({ from, to });
          }
          break;
        }
        r += dr;
        c += dc;
      }
    }
  }

  function generateKingMoves(state, from, color, outMoves) {
    const board = state.board;
    const row = Math.floor(from / 8);
    const col = from % 8;
    for (const [dr, dc] of KING_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!isInsideBoard(r, c)) {
        continue;
      }
      const to = r * 8 + c;
      const target = board[to];
      if (!target || getPieceColor(target) !== color) {
        outMoves.push({ from, to });
      }
    }

    if (color === "w" && from === 60) {
      if (canCastleKingSide(state, "w")) {
        outMoves.push({
          from: 60,
          to: 62,
          isCastling: true,
          rookFrom: 63,
          rookTo: 61,
        });
      }
      if (canCastleQueenSide(state, "w")) {
        outMoves.push({
          from: 60,
          to: 58,
          isCastling: true,
          rookFrom: 56,
          rookTo: 59,
        });
      }
    } else if (color === "b" && from === 4) {
      if (canCastleKingSide(state, "b")) {
        outMoves.push({
          from: 4,
          to: 6,
          isCastling: true,
          rookFrom: 7,
          rookTo: 5,
        });
      }
      if (canCastleQueenSide(state, "b")) {
        outMoves.push({
          from: 4,
          to: 2,
          isCastling: true,
          rookFrom: 0,
          rookTo: 3,
        });
      }
    }
  }

  function canCastleKingSide(state, color) {
    const board = state.board;
    if (color === "w") {
      return Boolean(
        state.castling.wK
        && board[60] === "K"
        && board[63] === "R"
        && !board[61]
        && !board[62]
        && !isInCheck(state, "w")
        && !isSquareAttacked(board, 61, "b")
        && !isSquareAttacked(board, 62, "b")
      );
    }
    return Boolean(
      state.castling.bK
      && board[4] === "k"
      && board[7] === "r"
      && !board[5]
      && !board[6]
      && !isInCheck(state, "b")
      && !isSquareAttacked(board, 5, "w")
      && !isSquareAttacked(board, 6, "w")
    );
  }

  function canCastleQueenSide(state, color) {
    const board = state.board;
    if (color === "w") {
      return Boolean(
        state.castling.wQ
        && board[60] === "K"
        && board[56] === "R"
        && !board[59]
        && !board[58]
        && !board[57]
        && !isInCheck(state, "w")
        && !isSquareAttacked(board, 59, "b")
        && !isSquareAttacked(board, 58, "b")
      );
    }
    return Boolean(
      state.castling.bQ
      && board[4] === "k"
      && board[0] === "r"
      && !board[3]
      && !board[2]
      && !board[1]
      && !isInCheck(state, "b")
      && !isSquareAttacked(board, 3, "w")
      && !isSquareAttacked(board, 2, "w")
    );
  }

  function isInCheck(state, color) {
    const kingIndex = findKingIndex(state.board, color);
    if (kingIndex < 0) {
      return true;
    }
    return isSquareAttacked(state.board, kingIndex, oppositeColor(color));
  }

  function isSquareAttacked(board, square, byColor) {
    const row = Math.floor(square / 8);
    const col = square % 8;

    const pawn = byColor === "w" ? "P" : "p";
    const pawnRow = byColor === "w" ? row + 1 : row - 1;
    for (const deltaCol of [-1, 1]) {
      const pawnCol = col + deltaCol;
      if (!isInsideBoard(pawnRow, pawnCol)) {
        continue;
      }
      const idx = pawnRow * 8 + pawnCol;
      if (board[idx] === pawn) {
        return true;
      }
    }

    const knight = byColor === "w" ? "N" : "n";
    for (const [dr, dc] of KNIGHT_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!isInsideBoard(r, c)) {
        continue;
      }
      if (board[r * 8 + c] === knight) {
        return true;
      }
    }

    const king = byColor === "w" ? "K" : "k";
    for (const [dr, dc] of KING_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (!isInsideBoard(r, c)) {
        continue;
      }
      if (board[r * 8 + c] === king) {
        return true;
      }
    }

    if (isAttackedBySlider(board, row, col, byColor, [
      [-1, 0], [1, 0], [0, -1], [0, 1],
    ], ["r", "q"])) {
      return true;
    }
    if (isAttackedBySlider(board, row, col, byColor, [
      [-1, -1], [-1, 1], [1, -1], [1, 1],
    ], ["b", "q"])) {
      return true;
    }
    return false;
  }

  function isAttackedBySlider(board, row, col, byColor, directions, types) {
    for (const [dr, dc] of directions) {
      let r = row + dr;
      let c = col + dc;
      while (isInsideBoard(r, c)) {
        const piece = board[r * 8 + c];
        if (piece) {
          if (getPieceColor(piece) === byColor && types.includes(piece.toLowerCase())) {
            return true;
          }
          break;
        }
        r += dr;
        c += dc;
      }
    }
    return false;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const board = next.board;
    const movingPiece = board[move.from];
    const movingColor = getPieceColor(movingPiece);
    const targetPiece = move.isEnPassant ? null : board[move.to];

    board[move.from] = null;
    if (move.isEnPassant) {
      const capturedIndex = move.capturedIndex ?? (move.to + (movingColor === "w" ? 8 : -8));
      board[capturedIndex] = null;
    }

    let placedPiece = movingPiece;
    if (move.promotion) {
      placedPiece = movingColor === "w"
        ? move.promotion.toUpperCase()
        : move.promotion.toLowerCase();
    }
    board[move.to] = placedPiece;

    if (move.isCastling) {
      board[move.rookFrom] = null;
      board[move.rookTo] = movingColor === "w" ? "R" : "r";
    }

    if (movingPiece.toLowerCase() === "k") {
      if (movingColor === "w") {
        next.castling.wK = false;
        next.castling.wQ = false;
      } else {
        next.castling.bK = false;
        next.castling.bQ = false;
      }
    }

    if (movingPiece.toLowerCase() === "r") {
      disableRookCastling(next.castling, move.from);
    }
    if (targetPiece && targetPiece.toLowerCase() === "r") {
      disableRookCastling(next.castling, move.to);
    }

    next.enPassant = null;
    if (movingPiece.toLowerCase() === "p" && Math.abs(move.to - move.from) === 16) {
      next.enPassant = (move.to + move.from) / 2;
    }

    const isCapture = Boolean(targetPiece) || Boolean(move.isEnPassant);
    if (movingPiece.toLowerCase() === "p" || isCapture) {
      next.halfmove = 0;
    } else {
      next.halfmove = state.halfmove + 1;
    }
    next.turn = oppositeColor(movingColor);
    next.fullmove = state.fullmove + (movingColor === "b" ? 1 : 0);
    next.gameOver = false;
    next.result = null;
    next.winner = null;
    return next;
  }

  function disableRookCastling(castling, square) {
    if (square === 63) {
      castling.wK = false;
    } else if (square === 56) {
      castling.wQ = false;
    } else if (square === 7) {
      castling.bK = false;
    } else if (square === 0) {
      castling.bQ = false;
    }
  }

  function formatMove(move, stateBefore) {
    if (move.isCastling) {
      return move.to > move.from ? "O-O" : "O-O-O";
    }
    const from = indexToCoord(move.from);
    const to = indexToCoord(move.to);
    const capture = move.isEnPassant || Boolean(stateBefore.board[move.to]);
    const promotion = move.promotion ? `=${move.promotion.toUpperCase()}` : "";
    return `${from}${capture ? "x" : "-"}${to}${promotion}`;
  }

  function findBestMove(state, depth) {
    const legal = generateLegalMoves(state, state.turn);
    if (legal.length === 0) {
      return null;
    }

    const ordered = orderMoves(legal, state);
    let bestScore = -MAX_SCORE;
    let bestMoves = [];
    for (const move of ordered) {
      const child = applyMove(state, move);
      const score = -negamax(child, depth - 1, -MAX_SCORE, MAX_SCORE, 1);
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function negamax(state, depth, alpha, beta, ply) {
    const legal = generateLegalMoves(state, state.turn);

    if (legal.length === 0) {
      if (isInCheck(state, state.turn)) {
        return -900_000 + ply;
      }
      return 0;
    }

    if (depth <= 0) {
      const score = evaluatePosition(state);
      return state.turn === "w" ? score : -score;
    }

    let best = -MAX_SCORE;
    const ordered = orderMoves(legal, state);
    for (const move of ordered) {
      const next = applyMove(state, move);
      const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1);
      if (score > best) {
        best = score;
      }
      if (best > alpha) {
        alpha = best;
      }
      if (alpha >= beta) {
        break;
      }
    }
    return best;
  }

  function orderMoves(moves, state) {
    return moves.slice().sort((a, b) => scoreMove(b, state) - scoreMove(a, state));
  }

  function scoreMove(move, state) {
    let score = 0;
    const piece = state.board[move.from];
    const attackerValue = piece ? PIECE_VALUE[piece.toLowerCase()] : 0;

    let captured = state.board[move.to];
    if (move.isEnPassant) {
      const captureIndex = move.capturedIndex ?? (move.to + (getPieceColor(piece) === "w" ? 8 : -8));
      captured = state.board[captureIndex];
    }

    if (captured) {
      score += 1000 + PIECE_VALUE[captured.toLowerCase()] - attackerValue;
    }
    if (move.promotion) {
      score += 700 + PIECE_VALUE[move.promotion];
    }
    if (move.isCastling) {
      score += 60;
    }
    return score;
  }

  function evaluatePosition(state) {
    let total = 0;
    for (let i = 0; i < 64; i += 1) {
      const piece = state.board[i];
      if (!piece) {
        continue;
      }
      const color = getPieceColor(piece);
      const kind = piece.toLowerCase();
      const material = PIECE_VALUE[kind];
      const placement = pieceSquareValue(kind, i, color);
      if (color === "w") {
        total += material + placement;
      } else {
        total -= material + placement;
      }
    }
    return total;
  }

  function pieceSquareValue(kind, index, color) {
    let row = Math.floor(index / 8);
    const col = index % 8;
    if (color === "b") {
      row = 7 - row;
    }
    const centerDistance = Math.abs(row - 3.5) + Math.abs(col - 3.5);

    if (kind === "p") {
      return Math.round(((6 - row) * 9) - (Math.abs(col - 3.5) * 2));
    }
    if (kind === "n") {
      return Math.round(28 - (centerDistance * 8));
    }
    if (kind === "b") {
      return Math.round(20 - (centerDistance * 5));
    }
    if (kind === "r") {
      return Math.round((6 - row) * 2 - (Math.abs(col - 3.5) * 1.5));
    }
    if (kind === "q") {
      return Math.round(14 - (centerDistance * 3.2));
    }
    return Math.round(-centerDistance * 3.5);
  }

  function hasInsufficientMaterial(board) {
    const pieces = [];
    for (const piece of board) {
      if (!piece) {
        continue;
      }
      const kind = piece.toLowerCase();
      if (kind !== "k") {
        pieces.push(piece);
      }
    }

    if (pieces.length === 0) {
      return true;
    }

    if (pieces.some((piece) => ["p", "r", "q"].includes(piece.toLowerCase()))) {
      return false;
    }

    if (pieces.length === 1) {
      return true;
    }

    if (pieces.length === 2) {
      const kinds = pieces.map((piece) => piece.toLowerCase()).sort().join("");
      if (kinds === "bb" || kinds === "nn") {
        return true;
      }
    }

    return false;
  }
})();
