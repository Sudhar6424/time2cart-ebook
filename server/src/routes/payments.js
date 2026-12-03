import { Router } from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { config } from '../config.js';
import { User, SubscriptionPlan, Subscription, Payment } from '../models/index.js';
import { wrap, HttpError, str, newAccessToken, sha256, accessLink, sign, notify } from '../utils/helpers.js';

const r = Router();
const rzp = config.razorpayEnabled ? new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret }) : null;
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); };

r.get('/config', (_req, res) => res.json({ keyId: config.razorpay.keyId || null, mock: config.mockPayments, enabled: config.razorpayEnabled || config.mockPayments }));

r.post('/order', wrap(async (req, res) => {
  if (!config.razorpayEnabled && !config.mockPayments) throw new HttpError(503, 'Payments are not configured.');
  const name = str(req.body.name, 100), email = str(req.body.email, 150).toLowerCase(), phone = str(req.body.phone, 20);
  if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Please enter your name and a valid email address.');
  const plan = await SubscriptionPlan.findOne({ _id: str(req.body.planId, 30), active: true }).catch(() => null);
  if (!plan) throw new HttpError(404, 'Plan not available');
  let user = await User.findOne({ email });
  if (user?.blocked) throw new HttpError(403, 'This account has been blocked. Please contact support.');
  if (!user) user = await User.create({ name, email, phone, source: 'checkout' });
  let orderId, mock = false;
  if (rzp) {
    const o = await rzp.orders.create({ amount: Math.round(plan.price * 100), currency: 'INR', receipt: `t2c_${Date.now()}`, notes: { plan: String(plan._id), user: String(user._id) } });
    orderId = o.id;
  } else { orderId = 'order_mock_' + crypto.randomBytes(8).toString('hex'); mock = true; }
  await Payment.create({ user: user._id, plan: plan._id, planName: plan.name, amount: plan.price, orderId, mock });
  res.json({ orderId, amount: Math.round(plan.price * 100), currency: 'INR', keyId: config.razorpay.keyId || null, mock, planName: plan.name, prefill: { name, email, contact: phone } });
}));

// Activate subscription for a verified payment (idempotent)
export async function activatePayment(orderId, paymentId, signature, method) {
  const pay = await Payment.findOneAndUpdate({ orderId, status: { $ne: 'success' } }, {
    status: 'success', paymentId, signature: signature || '', method: method || '',
    invoiceNo: 'T2C-' + new Date().getFullYear() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
  }, { new: true });
  if (!pay) return Payment.findOne({ orderId }); // already processed
  const plan = await SubscriptionPlan.findById(pay.plan);
  const now = new Date();
  const current = await Subscription.findOne({ user: pay.user, status: 'active', expiryDate: { $gt: now } }).sort({ expiryDate: -1 });
  const start = current ? current.expiryDate : now;
  const expiry = new Date(start.getTime() + (plan?.durationDays || 30) * 86400000);
  await Subscription.create({
    user: pay.user, plan: plan?._id, planName: pay.planName, planType: plan?.type, amount: pay.amount, startDate: start, expiryDate: expiry,
    downloadLimit: plan?.downloadLimit || 0, allowedCategories: plan?.allowedCategories || [], payment: pay._id, source: 'payment',
  });
  const fmt = expiry.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  await notify(pay.user, 'payment_success', 'Payment successful', `₹${pay.amount} received for ${pay.planName}. Invoice ${pay.invoiceNo}.`, '/library/payments');
  await notify(pay.user, 'subscription_success', 'Subscription activated', `${pay.planName} is active until ${fmt}.`, '/library/subscription');
  return pay;
}

async function finish(pay, res, message) {
  let accessToken = null, link = null;
  const user = await User.findById(pay.user);
  // Reveal an access link only when this user has none yet, so paying with someone else's
  // email can never take over their account.
  if (!pay.linkIssued && !user.accessTokenHash) {
    const raw = newAccessToken();
    user.accessTokenHash = sha256(raw); await user.save();
    await Payment.updateOne({ _id: pay._id }, { linkIssued: true });
    accessToken = sign({ sub: String(user._id) }, 'user', '30d');
    link = accessLink(raw);
  }
  res.json({ success: true, invoiceNo: pay.invoiceNo, planName: pay.planName, amount: pay.amount, accessToken, accessLink: link, email: user.email, message });
}

r.post('/verify', wrap(async (req, res) => {
  const orderId = str(req.body.razorpay_order_id, 80), paymentId = str(req.body.razorpay_payment_id, 80), signature = str(req.body.razorpay_signature, 200);
  const pay = await Payment.findOne({ orderId });
  if (!pay || pay.mock || !rzp) throw new HttpError(400, 'Invalid payment');
  if (!safeEq(hmac(config.razorpay.keySecret, `${orderId}|${paymentId}`), signature)) {
    await Payment.updateOne({ _id: pay._id, status: 'created' }, { status: 'failed', failureReason: 'Signature verification failed' });
    throw new HttpError(400, 'Payment verification failed');
  }
  let method = '';
  try { method = (await rzp.payments.fetch(paymentId)).method || ''; } catch { /* optional */ }
  await finish(await activatePayment(orderId, paymentId, signature, method), res, 'Payment verified and subscription activated.');
}));

r.post('/failed', wrap(async (req, res) => {
  const pay = await Payment.findOneAndUpdate({ orderId: str(req.body.orderId, 80), status: 'created' }, { status: 'failed', failureReason: str(req.body.reason, 200) || 'Payment failed or cancelled' });
  if (pay) await notify(pay.user, 'payment_failed', 'Payment failed', `Your payment of ₹${pay.amount} for ${pay.planName} was not completed.`, '/plans');
  res.json({ ok: true });
}));

// Development-only mock gateway (disabled when Razorpay keys exist or in production)
r.post('/mock-pay', wrap(async (req, res) => {
  if (!config.mockPayments) throw new HttpError(404, 'Not found');
  const pay = await Payment.findOne({ orderId: str(req.body.orderId, 80), mock: true });
  if (!pay) throw new HttpError(404, 'Order not found');
  if (req.body.outcome !== 'success') {
    await Payment.updateOne({ _id: pay._id, status: 'created' }, { status: 'failed', failureReason: 'Mock payment declined' });
    await notify(pay.user, 'payment_failed', 'Payment failed', `Your payment of ₹${pay.amount} for ${pay.planName} was declined.`, '/plans');
    return res.status(402).json({ success: false, message: 'Payment declined' });
  }
  await finish(await activatePayment(pay.orderId, 'pay_mock_' + crypto.randomBytes(6).toString('hex'), 'mock', 'upi'), res, 'Mock payment completed.');
}));

// Razorpay webhook (raw body; mounted before express.json)
export const webhookHandler = wrap(async (req, res) => {
  const secret = config.razorpay.webhookSecret;
  if (!secret) throw new HttpError(404, 'Not found');
  if (!safeEq(hmac(secret, req.body), req.headers['x-razorpay-signature'])) throw new HttpError(400, 'Bad signature');
  const ev = JSON.parse(req.body.toString());
  const p = ev.payload?.payment?.entity;
  if (ev.event === 'payment.captured' && p) await activatePayment(p.order_id, p.id, '', p.method);
  if (ev.event === 'payment.failed' && p) {
    const pay = await Payment.findOneAndUpdate({ orderId: p.order_id, status: 'created' }, { status: 'failed', failureReason: p.error_description || 'Payment failed' });
    if (pay) await notify(pay.user, 'payment_failed', 'Payment failed', `Your payment for ${pay.planName} failed.`, '/plans');
  }
  res.json({ ok: true });
});

export default r;
