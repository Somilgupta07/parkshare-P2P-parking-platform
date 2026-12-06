import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { randomToken } from '../../utils/crypto.js';
import { razorpayEnabled, verifyCheckoutSignature, verifyWebhookSignature } from '../../utils/razorpay.js';
import * as bookings from '../bookings/bookings.service.js';

const router = Router();

// Called by the browser after Razorpay Checkout succeeds. The signature proves the payment is genuine.
router.post('/verify', authenticate, validate({ body: z.object({
  razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string(),
}) }), asyncHandler(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  if (!verifyCheckoutSignature({ orderId, paymentId, signature })) throw ApiError.badRequest('Invalid payment signature');
  const r = await bookings.confirmPayment({ orderId, paymentId, expectSeekerId: req.user.id });
  res.json({ success: true, data: await bookings.getBooking(r.bookingId, req.user) });
}));

// TEST MODE ONLY (no Razorpay keys, not production): marks the booking as paid.
router.post('/mock-pay', authenticate, validate({ body: z.object({ bookingId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  if (razorpayEnabled || env.isProd) throw ApiError.forbidden('Test payments are disabled');
  const orderId = await bookings.orderForBooking(req.body.bookingId, req.user.id);
  const r = await bookings.confirmPayment({ orderId, paymentId: `pay_mock_${randomToken(9)}`, expectSeekerId: req.user.id });
  res.json({ success: true, data: await bookings.getBooking(r.bookingId, req.user) });
}));

// Razorpay webhook. Mounted in app.js with a RAW body parser (signature is computed over the raw bytes).
export const webhookHandler = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (!Buffer.isBuffer(req.body) || !verifyWebhookSignature(req.body, signature)) throw ApiError.badRequest('Invalid webhook signature');
  const event = JSON.parse(req.body.toString('utf8'));
  if (event.event === 'payment.captured') {
    const pay = event.payload?.payment?.entity;
    try {
      await bookings.confirmPayment({ orderId: pay.order_id, paymentId: pay.id });
    } catch (err) {
      if (err.status === 409 || err.status === 404) logger.warn({ err: err.message }, 'webhook: payment not applied');
      else throw err; // 5xx -> Razorpay retries
    }
  }
  res.json({ received: true });
});

export default router;
