const socket = require('socket.io');
const jwt = require('jsonwebtoken');
const {parseCookie} = require('cookie');
const mongoose = require('mongoose');
const crypto = require('crypto');
const allowedOrigins = require('./configs/allowedOrigins');
const JWT_SECRET_KEY = require('./configs/jwt');
const User = require('./models/user');
const Chat = require('./models/chat');

// A user's own room. Every connection of that user joins it on connect, so a message can reach them even while
// they have no chat open (and therefore never emitted joinChat for that pair).
const getPersonalRoomName = (userId) => `user:${userId}`;

// The room of a pair of users. Sorting the ids means both users get the same room whoever joins first.
const getRoomName = (userIdA, userIdB) => {
    return crypto.createHash('sha256').update([userIdA, userIdB].sort().join('-')).digest('hex');
}

const initializeSocket = (server) => {
    const io = socket(server, {
        cors: {
            origin: allowedOrigins,
            // Lets the browser send the login cookie with the socket handshake (the client must use withCredentials: true too).
            credentials: true
        }
    });

    // Runs once for every new connection, before the "connection" event. It reads the same JWT cookie the REST API
    // uses, and works out WHO is connecting. Everything after this trusts socket.data.userId, never the client's payload.
    io.use(async (socket, next) => {
        try {
            const {token} = parseCookie(socket.handshake.headers.cookie ?? '');
            if (!token) {
                return next(new Error('Unauthorized: token not found'));
            }
            const {userId} = jwt.verify(token, JWT_SECRET_KEY);
            const user = await User.findById(userId).select('_id');
            if (!user) {
                return next(new Error('Unauthorized: user not found'));
            }
            socket.data.userId = user._id.toString();
            next();
        } catch (error) {
            next(new Error('Unauthorized'));
        }
    });

    io.on('connection', (socket) => {
        const userId = socket.data.userId;
        console.log('A user connected:', socket.id, 'userId:', userId);
        socket.join(getPersonalRoomName(userId));

        // Client sends: socket.emit('joinChat', {toUserId})
        // An error thrown inside a handler crashes the whole server, so every payload is validated before use.
        socket.on('joinChat', (payload) => {
            const toUserId = payload?.toUserId;
            if (!mongoose.isObjectIdOrHexString(toUserId) || toUserId.toString() === userId) {
                console.log('joinChat ignored, invalid payload:', payload);
                return;
            }
            const roomName = getRoomName(userId, toUserId.toString());
            socket.join(roomName);
            console.log(`${userId} joined room ${roomName}`);
        });

        // Client sends: socket.emit('sendMessage', {toUserId, text}, ackCallback)
        // The sender is socket.data.userId (from the cookie), so a client cannot send a message as someone else.
        // The ack callback is optional: the client gets {ok: true, message} or {ok: false, error}.
        socket.on('sendMessage', async (payload, ack) => {
            const reply = typeof ack === 'function' ? ack : () => {};

            // This handler is async, so a throw would become an unhandled rejection and crash the server.
            // Everything therefore runs inside try/catch.
            try {
                const toUserId = payload?.toUserId;
                const text = payload?.text;
                if (!mongoose.isObjectIdOrHexString(toUserId) || typeof text !== 'string') {
                    return reply({ok: false, error: 'Invalid message.'});
                }
                // With the same id twice, the $all lookup below would match ANY chat that user is in.
                if (toUserId.toString() === userId) {
                    return reply({ok: false, error: 'You cannot message yourself.'});
                }

                // One chat document per pair of users. $all matches the two ids in either order.
                let chat = await Chat.findOne({participants: {$all: [userId, toUserId]}});
                if (!chat) {
                    chat = new Chat({participants: [userId, toUserId], messages: []});
                }
                // Only the sender is stored per message. save() runs the schema rules (text required, trimmed, max 2000,
                // two different participants).
                chat.messages.push({senderId: userId, text});
                await chat.save();

                // The saved message (with its _id and createdAt). The text is the trimmed one that is stored,
                // so the live message matches what is shown when history is loaded later.
                const saved = chat.messages[chat.messages.length - 1];
                const message = {_id: saved._id, senderId: userId, text: saved.text, createdAt: saved.createdAt};

                // Relay only after the save succeeded, so the receiver never sees a message that was not stored.
                // socket.to() reaches everyone in the rooms except this socket, who gets the same message in the ack.
                // Naming both rooms in one call delivers to a socket that is in both only once. The personal room
                // covers a recipient whose chat dialog is shut. The sender's other tabs are not in the recipient's
                // personal room, so they still do not get an echo of their own message.
                socket.to(getRoomName(userId, toUserId.toString())).to(getPersonalRoomName(toUserId.toString())).emit('receivedMessage', message);
                reply({ok: true, message});
            } catch (error) {
                console.error('sendMessage failed:', error.message);
                // Validation errors (empty text, too long) are safe to show; anything else gets a generic message.
                reply({ok: false, error: error.name === 'ValidationError' ? 'Message is empty or too long.' : 'Could not send the message.'});
            }
        });

        socket.on('disconnect', () => {
            console.log('A user disconnected:', socket.id);
        });
    });
}

module.exports = initializeSocket;
