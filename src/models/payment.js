const {mongoose} = require('mongoose');

// One document per Razorpay order. Created when the order is created, updated when payment is confirmed.
const paymentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    },
    orderId: {
        type: String,
        required: true,
        unique: true
    },
    // Set once the payment is confirmed (verify endpoint / webhook).
    paymentId: {
        type: String
    },
    planId: {
        type: String,
        required: true
    },
    // In paise, copied from the plan at order time so later price changes do not rewrite history.
    amount: {
        type: Number,
        required: true
    },
    currency: {
        type: String,
        required: true
    },
    receipt: {
        type: String
    },
    status: {
        type: String,
        enum: ['created', 'paid', 'failed'],
        default: 'created'
    }
}, {
    timestamps: true
});

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = Payment;
