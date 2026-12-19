const {mongoose} = require('mongoose');

// A single message inside a chat. Only the sender is stored: the recipient is the other participant of the chat,
// and names are looked up with populate() so they never go stale when a user edits their profile.
const messageSchema = new mongoose.Schema({
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
    }
}, {
    timestamps: true
});

// One chat document per pair of users.
const chatSchema = new mongoose.Schema({
    participants: {
        type: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }],
        validate: {
            validator: (value) => value.length === 2 && value[0].toString() !== value[1].toString(),
            message: 'A chat must have exactly two different participants.'
        }
    },
    messages: [messageSchema]
}, {
    timestamps: true
});

// Fast lookup of "all chats for this user" and "the chat between these two users".
chatSchema.index({participants: 1});

const Chat = mongoose.model('Chat', chatSchema);

module.exports = Chat;
