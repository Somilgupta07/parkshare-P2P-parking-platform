import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { hmac, randomToken, safeEqual } from './crypto.js';

// Without RAZORPAY_KEY_ID/SECRET the app runs in TEST MODE: orders are fake and
// POST /payments/mock-pay confirms them (disabled in production).
export const razorpayEnabled = env.razorpayEnabled;
export const razorpayKeyId = env.RAZORPAY_KEY_ID || 'mock_key';

async function call(path, body) {
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay error ${res.status}`);
  return data;
}

export async function createOrder({ amountPaise, receipt }) {
  if (!razorpayEnabled) return { id: `order_mock_${randomToken(9)}` };
  return call('/orders', { amount: amountPaise, currency: 'INR', receipt });
}

export async function refund(paymentId, amountPaise) {
  if (!razorpayEnabled) return { id: `rfnd_mock_${randomToken(6)}` };
  return call(`/payments/${paymentId}/refund`, { amount: amountPaise });
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  if (!razorpayEnabled) return false;
  return safeEqual(hmac(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature || '');
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) return false;
  const expected = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
  return safeEqual(expected, signature || '');
}
