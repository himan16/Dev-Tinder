const express = require('express');
const mongoose = require('mongoose');
const userAuth = require('../middlewares/userAuth');
const Chat = require('../models/chat');
const User = require('../models/user');

const chatRouter = express.Router();

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// History of the chat between the logged-in user and :toUserId, newest page first.
//   GET /chat/:toUserId                     -> the newest 10 messages (DEFAULT_LIMIT; at most MAX_LIMIT)
//   GET /chat/:toUserId?limit=30            -> the newest 30 messages
//   GET /chat/:toUserId?limit=30&before=<messageId> -> the 30 messages sent before that message (to scroll up)
// Messages are returned oldest first inside a page, so the client can render them in order.
chatRouter.get('/chat/:toUserId', userAuth, async (req, res) => {
    const loggedInUserId = req.user._id;
    const {toUserId} = req.params;
    const {before} = req.query;
    const limit = Math.min(parseInt(req.query.limit) || DEFAULT_LIMIT, MAX_LIMIT);

    if (!mongoose.isObjectIdOrHexString(toUserId)) {
        return res.status(400).send({message: 'Invalid user id.'});
    }
    if (loggedInUserId.equals(toUserId)) {
        return res.status(400).send({message: 'You cannot chat with yourself.'});
    }
    if (before !== undefined && !mongoose.isObjectIdOrHexString(before)) {
        return res.status(400).send({message: 'Invalid before id.'});
    }

    try {
        const chatPartner = await User.findById(toUserId).select('firstName lastName avtar');
        if (!chatPartner) {
            return res.status(404).send({message: 'The user you are trying to chat with does not exist.'});
        }

        // One chat document per pair; $all matches the two ids in either order.
        const pairFilter = {participants: {$all: [loggedInUserId, toUserId]}};
        let messages = [];
        let hasMore = false;

        if (before === undefined) {
            // Newest page: a negative $slice returns the last `limit` elements, and only those leave the database.
            // One extra element is asked for, so we know whether older messages exist without a second query.
            const chat = await Chat.findOne(pairFilter, {messages: {$slice: -(limit + 1)}});
            const found = chat?.messages ?? [];
            hasMore = found.length > limit;
            messages = hasMore ? found.slice(1) : found;
        } else {
            // Older page: messages are stored oldest first, so everything before a message has a smaller array index.
            // Find the index of `before`, then take the `limit` (+1) messages that sit just in front of it.
            const chat = await Chat.findOne({...pairFilter, 'messages._id': before}, {'messages._id': 1});
            const index = chat?.messages.findIndex((message) => message._id.equals(before)) ?? -1;
            if (index === -1) {
                return res.status(404).send({message: 'Message not found in this chat.'});
            }
            const start = Math.max(index - limit, 0);
            const page = await Chat.findOne(pairFilter, {messages: {$slice: [start, index - start]}});
            messages = page?.messages ?? [];
            hasMore = start > 0;
        }

        res.send({
            message: 'Chat fetched successfully ...',
            chatPartner,
            // Same shape the socket sends: {_id, senderId, text, createdAt}
            messages: messages.map(({_id, senderId, text, createdAt}) => ({_id, senderId, text, createdAt})),
            hasMore
        });
    } catch (error) {
        console.error('fetch chat failed:', error.message);
        res.status(500).send({message: 'Error fetching chat ...'});
    }
});

module.exports = chatRouter;
