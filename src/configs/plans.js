// Membership plans. This is the only place prices live: the client sends a planId and the
// server looks up the amount, so a tampered request can never change what gets charged.
// Razorpay amounts are in paise (1 rupee = 100 paise). The minimum order amount is 100 paise.
const PLANS = {
    silver: {id: 'silver', name: 'Silver', amountInPaise: 100, durationDays: 7},
    gold: {id: 'gold', name: 'Gold', amountInPaise: 200, durationDays: 7},
};

module.exports = {PLANS, CURRENCY: 'INR'};
