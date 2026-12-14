const Razorpay = require('razorpay');

let instance;

// Created lazily so the server can still boot (and non-payment routes work) when the keys are not set.
function getRazorpay() {
    if (!instance) {
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keyId || !keySecret) {
            throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set. Add them to your .env file.');
        }
        instance = new Razorpay({key_id: keyId, key_secret: keySecret});
    }
    return instance;
}

module.exports = getRazorpay;
