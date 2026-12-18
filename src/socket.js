const socket = require('socket.io');
const allowedOrigins = require('./configs/allowedOrigins');
const crypto = require('crypto');

const getRoomName = (authorId, sendToUserId) => {
    return crypto.createHash('sha256').update([authorId, sendToUserId].sort().join('-')).digest('hex');
}

const initializeSocket = (server) => {
    const io = socket(server, {
        cors: {
            origin: allowedOrigins
        }
    });

    io.on('connection', (socket) => {
        console.log('A user connected:', socket.id);

        // The client emits ONE object: socket.emit('joinChat', {author, sendToUser}).
        // An uncaught error in a handler crashes the whole server, so the payload is validated first.
        socket.on("joinChat", (payload) => {
            const {author, sendToUser} = payload ?? {};
            const {userId: authorId, fullName: authorName} = author;
            const {userId: sendToUserId} = sendToUser;
            
            const roomName = getRoomName(authorId, sendToUserId);

            socket.join(roomName);
            console.log(`${authorName} joined room ${roomName}`);
        });

        socket.on("sendMessage", (message) => {
            console.log('Received message:', message);
            socket.to(getRoomName(message.author.id, message.sendToUser.id)).emit("receivedMessage", message);
        });

        socket.on('disconnect', () => {
            console.log('A user disconnected:', socket.id);
        });
    });
}

module.exports = initializeSocket;