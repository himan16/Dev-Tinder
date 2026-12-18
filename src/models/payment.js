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
    // Set once the payment is confirmed by POST /payment/verify.
    paymentId: {
        type: String
    },
    planId: {
        type: String,
        required: true
    },
    // In rupees (the order amount in paise divided by 100), copied from the plan at order time so later
    // price changes do not rewrite history.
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
        // 'processing' is held for a moment while a verify call saves the membership.
        enum: ['created', 'processing', 'paid', 'failed'],
        default: 'created'
    }
}, {
    timestamps: true
});

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = Payment;
