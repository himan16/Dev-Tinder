const express = require('express');
const {validatePaymentVerification} = require('razorpay/dist/utils/razorpay-utils');
const userAuth = require('../middlewares/userAuth');
const Payment = require('../models/payment');
const User = require('../models/user');
const getRazorpay = require('../configs/razorpay');
const {PLANS, CURRENCY} = require('../configs/plans');

const paymentRouter = express.Router();

paymentRouter.post('/payment/create-order', userAuth, async (req, res) => {
    const {planId} = req.body;
    const user = req.user;

    // Own-property check so values like "constructor" or "__proto__" are not treated as plan ids.
    if (typeof planId !== 'string' || !Object.hasOwn(PLANS, planId)) {
        return res.status(400).send({message: `Invalid plan. Allowed values are ${Object.keys(PLANS).join(', ')}.`});
    }
    // The amount always comes from the server-side plan, never from the request.
    const plan = PLANS[planId];

    try {
        // Razorpay receipts are limited to 40 characters.
        const receipt = `rcpt_${user._id.toString().slice(-8)}_${Date.now()}`;

        const order = await getRazorpay().orders.create({
            amount: plan.amountInPaise,
            currency: CURRENCY,
            receipt,
            notes: {userId: user._id.toString(), planId: plan.id}
        });

        await new Payment({
            userId: user._id,
            orderId: order.id,
            planId: plan.id,
            amount: order.amount/100,
            currency: order.currency,
            receipt: order.receipt,
            status: 'created'
        }).save();

        // keyId is the public key, safe to send. The checkout modal needs it together with orderId.
        res.send({
            message: 'Order created successfully ...',
            orderId: order.id,
            amount: order.amount/100,
            currency: order.currency,
            keyId: process.env.RAZORPAY_KEY_ID,
            plan: {id: plan.id, name: plan.name, durationDays: plan.durationDays}
        });
    } catch (error) {
        // Razorpay SDK errors carry the reason in error.error.description; log it server-side only.
        console.error('create-order failed:', error?.error?.description || error.message);
        res.status(500).send({message: 'Could not create the order. Please try again.'});
    }
});

// Called by the browser after Razorpay's checkout window reports success. The browser cannot be trusted
// to say "I paid", so the signature Razorpay gave it is checked here with the API key secret.
paymentRouter.post('/payment/verify', userAuth, async (req, res) => {
    const {razorpay_order_id, razorpay_payment_id, razorpay_signature} = req.body;
    const user = req.user;

    if ([razorpay_order_id, razorpay_payment_id, razorpay_signature].some(value => typeof value !== 'string' || !value)) {
        return res.status(400).send({message: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required.'});
    }

    try {
        // Looking the order up by user as well means nobody can claim an order that is not theirs.
        const payment = await Payment.findOne({orderId: razorpay_order_id, userId: user._id});
        if (!payment) {
            return res.status(404).send({message: 'Order not found.'});
        }

        const isSignatureValid = validatePaymentVerification(
            {order_id: razorpay_order_id, payment_id: razorpay_payment_id},
            razorpay_signature,
            process.env.RAZORPAY_KEY_SECRET
        );
        if (!isSignatureValid) {
            return res.status(400).send({message: 'Payment verification failed.'});
        }

        // Only one request can claim the payment. The claim is an atomic "created" -> "processing" switch, so two
        // verify calls arriving together cannot both extend the membership. "paid" is set only after the
        // membership is saved, so a caller that sees "paid" can rely on the membership already being there.
        const claimed = await Payment.findOneAndUpdate(
            {_id: payment._id, status: 'created'},
            {status: 'processing', paymentId: razorpay_payment_id},
            {new: true}
        );

        if (claimed) {
            const plan = PLANS[claimed.planId];
            try {
                // Read the user again here: req.user was loaded before the checks above, and a second paid order
                // finishing in between would otherwise be overwritten with an older expiry.
                const freshUser = await User.findById(user._id);
                // Extend from the current expiry if the user is still a member, otherwise start from now.
                const currentExpiry = freshUser.membership?.expiresAt;
                const startsAt = currentExpiry && currentExpiry > new Date() ? currentExpiry : new Date();
                const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
                // $set on the membership field only, so nothing else on the user is touched.
                await User.updateOne({_id: user._id}, {$set: {membership: {plan: plan.id, expiresAt}}});
                await Payment.updateOne({_id: payment._id}, {status: 'paid'});
            } catch (error) {
                // Give the claim back so the user's retry can complete the job instead of being stuck.
                await Payment.updateOne({_id: payment._id, status: 'processing'}, {status: 'created'});
                throw error;
            }
        } else if (payment.status !== 'paid') {
            // Someone else holds the claim right now (status "processing"). Ask the client to try again in a
            // moment instead of answering with a membership that has not been saved yet.
            const current = await Payment.findById(payment._id);
            if (current.status !== 'paid') {
                return res.status(409).send({message: 'Your payment is being confirmed. Please try again in a moment.'});
            }
        }
        // If it was already paid, this is a repeat call (retry, double click): return the same result
        // without extending anything.

        const updatedUser = await User.findById(user._id);
        res.send({message: claimed ? 'Payment verified successfully ...' : 'Payment was already verified ...', user: updatedUser});
    } catch (error) {
        console.error('verify failed:', error?.error?.description || error.message);
        res.status(500).send({message: 'Could not verify the payment. Please try again.'});
    }
});

module.exports = paymentRouter;
