const socket = io();

const setupPanel = document.getElementById('setupPanel');
const gamePanel = document.getElementById('gamePanel');
const nameInput = document.getElementById('nameInput');
const roomInput = document.getElementById('roomInput');
const createBtn = document.getElementById('createBtn');
const joinBtn = document.getElementById('joinBtn');
const restartBtn = document.getElementById('restartBtn');
const statusMessage = document.getElementById('statusMessage');
const boardEl = document.getElementById('board');
const roomCodeLabel = document.getElementById('roomCodeLabel');
const turnBanner = document.getElementById('turnBanner');
const shareLink = document.getElementById('shareLink');
const playerOneCard = document.getElementById('playerOneCard');
const playerTwoCard = document.getElementById('playerTwoCard');

let currentPlayerId = null;
let currentRoom = null;

function setMessage(text, isError = false) {
  statusMessage.textContent = text;
  statusMessage.style.color = isError ? '#c94c74' : '#865b76';
}

function showGameView() {
  setupPanel.classList.add('hidden');
  gamePanel.classList.remove('hidden');
}

function renderPlayers() {
  const players = currentRoom?.players || [];
  const [playerOne, playerTwo] = players;

  playerOneCard.innerHTML = playerOne
    ? `<div>🌸 ${playerOne.name}</div><div>${playerOne.symbol}</div>`
    : '<div>Waiting...</div>';
  playerTwoCard.innerHTML = playerTwo
    ? `<div>💖 ${playerTwo.name}</div><div>${playerTwo.symbol}</div>`
    : '<div>Waiting...</div>';

  if (playerOne) {
    playerOneCard.classList.toggle('active', currentPlayerId && playerOne.id === currentPlayerId);
  }
  if (playerTwo) {
    playerTwoCard.classList.toggle('active', currentPlayerId && playerTwo.id === currentPlayerId);
  }
}

function renderBoard() {
  boardEl.innerHTML = '';
  const board = currentRoom?.board || [];

  board.forEach((cell, index) => {
    const button = document.createElement('button');
    button.className = 'cell';
    button.textContent = cell || '';
    button.disabled = Boolean(cell) || currentRoom?.status !== 'playing' || currentRoom?.players.length < 2;

    const isMyTurn = currentRoom?.currentTurn === 'X' || currentRoom?.currentTurn === 'O';
    const mySymbol = currentRoom?.players.find((player) => player.id === currentPlayerId)?.symbol;

    if (currentRoom?.status === 'playing' && mySymbol && currentRoom?.currentTurn === mySymbol) {
      button.disabled = false;
    }

    if (button.disabled) {
      button.style.opacity = '0.8';
    }

    button.addEventListener('click', () => {
      socket.emit('make-move', { index });
    });

    boardEl.appendChild(button);
  });
}

function renderGame() {
  if (!currentRoom) return;

  roomCodeLabel.textContent = `Room ${currentRoom.roomId}`;
  const myPlayer = currentRoom.players.find((player) => player.id === currentPlayerId);
  const opponent = currentRoom.players.find((player) => player.id !== currentPlayerId);

  if (currentRoom.status === 'waiting') {
    turnBanner.textContent = 'Waiting for your friend to join...';
  } else if (currentRoom.status === 'playing') {
    if (!myPlayer) {
      turnBanner.textContent = 'You are watching the cute battle.';
    } else if (currentRoom.currentTurn === myPlayer.symbol) {
      turnBanner.textContent = `Your turn, ${myPlayer.name}! ✨`;
    } else {
      turnBanner.textContent = `Waiting for ${opponent?.name || 'your friend'}...`;
    }
  } else if (currentRoom.status === 'finished') {
    turnBanner.textContent = currentRoom.winner === myPlayer?.symbol ? 'You won! 🌸' : 'The other player won. 💖';
  } else if (currentRoom.status === 'draw') {
    turnBanner.textContent = 'It is a sweet draw! 🌼';
  }

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${currentRoom.roomId}`;
  shareLink.innerHTML = `Share this link: <a href="${shareUrl}" target="_blank" rel="noreferrer">${shareUrl}</a>`;

  renderPlayers();
  renderBoard();
}

createBtn.addEventListener('click', () => {
  const name = nameInput.value.trim();
  if (!name) {
    setMessage('Please enter a cute name first.', true);
    return;
  }

  socket.emit('create-room', { name });
  setMessage('Creating your magical room...');
});

joinBtn.addEventListener('click', () => {
  const name = nameInput.value.trim();
  const roomId = roomInput.value.trim().toUpperCase();
  if (!name) {
    setMessage('Please enter a cute name first.', true);
    return;
  }
  if (!roomId) {
    setMessage('Please enter the room code.', true);
    return;
  }

  socket.emit('join-room', { roomId, name });
  setMessage(`Joining room ${roomId}...`);
});

restartBtn.addEventListener('click', () => {
  socket.emit('restart-game');
});

socket.on('room-created', ({ roomId, player, room }) => {
  currentPlayerId = player.id;
  currentRoom = room;
  showGameView();
  roomInput.value = roomId;
  setMessage(`Room ready! Share it with your friend.`, false);
  renderGame();
});

socket.on('room-joined', ({ roomId, player, room }) => {
  currentPlayerId = player.id;
  currentRoom = room;
  showGameView();
  roomInput.value = roomId;
  setMessage(`${player.name} joined the room.`, false);
  renderGame();
});

socket.on('room-update', (room) => {
  currentRoom = room;
  renderGame();
});

socket.on('message', ({ type, text }) => {
  setMessage(text, type === 'error');
});

const initialRoom = new URLSearchParams(window.location.search).get('room');
if (initialRoom) {
  roomInput.value = initialRoom;
}
