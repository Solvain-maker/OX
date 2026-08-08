const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

function createBlankBoard() {
  return Array(9).fill(null);
}

function buildRoomSnapshot(room) {
  return {
    roomId: room.id,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      symbol: player.symbol,
    })),
    board: room.board,
    currentTurn: room.currentTurn,
    status: room.status,
    winner: room.winner,
    winningLine: room.winningLine,
  };
}

function checkWinner(board) {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  for (const line of lines) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }

  if (board.every((cell) => cell)) {
    return { winner: 'draw' };
  }

  return null;
}

function broadcastRoom(room) {
  io.to(room.id).emit('room-update', buildRoomSnapshot(room));
}

io.on('connection', (socket) => {
  socket.on('create-room', ({ name }) => {
    const roomId = Math.random().toString(36).slice(2, 7).toUpperCase();
    const room = {
      id: roomId,
      players: [],
      board: createBlankBoard(),
      currentTurn: 'X',
      status: 'waiting',
      winner: null,
      winningLine: null,
    };

    rooms.set(roomId, room);

    const player = { id: socket.id, name: name.trim() || 'Kitty Player', symbol: 'X' };
    room.players.push(player);
    socket.join(roomId);
    socket.data.roomId = roomId;

    socket.emit('room-created', {
      roomId,
      player,
      room: buildRoomSnapshot(room),
    });

    broadcastRoom(room);
  });

  socket.on('join-room', ({ roomId, name }) => {
    const normalizedRoomId = roomId.toUpperCase();
    const room = rooms.get(normalizedRoomId);

    if (!room) {
      socket.emit('message', { type: 'error', text: 'That room does not exist yet. Ask your friend to create it first.' });
      return;
    }

    if (room.players.length >= 2) {
      socket.emit('message', { type: 'error', text: 'This room is already full.' });
      return;
    }

    const player = { id: socket.id, name: name.trim() || 'Kitty Player', symbol: 'O' };
    room.players.push(player);
    room.status = 'playing';
    socket.join(normalizedRoomId);
    socket.data.roomId = normalizedRoomId;

    socket.emit('room-joined', {
      roomId: normalizedRoomId,
      player,
      room: buildRoomSnapshot(room),
    });

    broadcastRoom(room);
  });

  socket.on('make-move', ({ index }) => {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    const player = room.players.find((entry) => entry.id === socket.id);
    if (!player) return;

    if (room.status !== 'playing') {
      socket.emit('message', { type: 'error', text: 'The game is already over.' });
      return;
    }

    if (player.symbol !== room.currentTurn) {
      socket.emit('message', { type: 'error', text: 'It is not your turn yet.' });
      return;
    }

    if (room.board[index] !== null) {
      socket.emit('message', { type: 'error', text: 'That square is already taken.' });
      return;
    }

    room.board[index] = player.symbol;
    const result = checkWinner(room.board);

    if (result?.winner === 'draw') {
      room.status = 'draw';
      room.winner = 'draw';
      room.winningLine = null;
    } else if (result) {
      room.status = 'finished';
      room.winner = result.winner;
      room.winningLine = result.line;
    } else {
      room.currentTurn = room.currentTurn === 'X' ? 'O' : 'X';
    }

    broadcastRoom(room);
  });

  socket.on('restart-game', () => {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    room.board = createBlankBoard();
    room.currentTurn = 'X';
    room.status = room.players.length === 2 ? 'playing' : 'waiting';
    room.winner = null;
    room.winningLine = null;

    broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room) return;

    room.players = room.players.filter((player) => player.id !== socket.id);

    if (room.players.length === 0) {
      rooms.delete(roomId);
      return;
    }

    room.status = room.players.length === 1 ? 'waiting' : 'playing';
    room.currentTurn = 'X';
    room.winner = null;
    room.winningLine = null;
    room.board = createBlankBoard();

    broadcastRoom(room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Kitty XO server running at http://localhost:${PORT}`);
});
