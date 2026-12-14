const express = require('express');
const userAuth = require('../middlewares/userAuth');
const Payment = require('../models/payment');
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

module.exports = paymentRouter;
