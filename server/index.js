const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

const PORT = process.env.PORT || 5000;

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-room', (roomId, userId) => {
        console.log(`User ${userId} joined room ${roomId}`);
        socket.join(roomId);
        socket.to(roomId).emit('user-connected', userId);

        socket.on('disconnect', () => {
            console.log(`User ${userId} disconnected`);
            socket.to(roomId).emit('user-disconnected', userId);
        });
    });

    // Signaling for WebRTC
    socket.on('signal', (data) => {
        // data: { to: targetSocketId, signal: signalData, from: myId }
        io.to(data.to).emit('signal', { signal: data.signal, from: data.from });
    });
    
    // Playback Sync Events
    socket.on('sync-action', (data) => {
        // data: { roomId, action: 'play'|'pause'|'seek', time: number }
        socket.to(data.roomId).emit('sync-action', data);
    });
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
