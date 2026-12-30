import { createHmac, timingSafeEqual } from 'node:crypto';
import razorpay from '../config/razorpay.js';

function safeCompareHex(expected, received) {
  if (
    typeof received !== 'string' ||
    !/^[a-f0-9]+$/i.test(received) ||
    expected.length !== received.length
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(received, 'hex')
  );
}

export function isRazorpayConfigured() {
  return Boolean(
    razorpay &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  );
}

export function getRazorpayKeyId() {
  return process.env.RAZORPAY_KEY_ID || null;
}

export async function createRazorpayOrder({
  amount,
  currency = 'INR',
  receipt,
  notes = {}
}) {
  if (!isRazorpayConfigured()) {
    throw new Error('Razorpay is not configured.');
  }

  const amountInPaise = Math.round(Number(amount) * 100);

  if (
    !Number.isSafeInteger(amountInPaise) ||
    amountInPaise <= 0
  ) {
    throw new Error('Invalid payment amount.');
  }

  return razorpay.orders.create({
    amount: amountInPaise,
    currency: String(currency).toUpperCase(),
    receipt: String(receipt).slice(0, 40),
    notes
  });
}

export async function fetchRazorpayPayment(paymentId) {
  if (!isRazorpayConfigured()) {
    throw new Error('Razorpay is not configured.');
  }

  if (!paymentId || typeof paymentId !== 'string') {
    throw new Error('Invalid Razorpay payment ID.');
  }

  return razorpay.payments.fetch(paymentId);
}

export function verifyCheckoutSignature({
  orderId,
  paymentId,
  signature
}) {
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (
    !secret ||
    !orderId ||
    !paymentId ||
    typeof signature !== 'string'
  ) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return safeCompareHex(expected, signature);
}

export function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (
    !secret ||
    !Buffer.isBuffer(rawBody) ||
    typeof signature !== 'string'
  ) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  return safeCompareHex(expected, signature);
}

export default {
  isRazorpayConfigured,
  getRazorpayKeyId,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyCheckoutSignature,
  verifyWebhookSignature
};
