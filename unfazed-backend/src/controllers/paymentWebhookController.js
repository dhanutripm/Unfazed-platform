import mongoose from 'mongoose';
import Payment from '../models/Payment.js';
import PaymentWebhookEvent from '../models/PaymentWebhookEvent.js';
import { verifyWebhookSignature } from '../services/paymentService.js';
import { fulfilPaidPayment } from '../services/paymentFulfilmentService.js';

export const handleRazorpayWebhook = async (req, res) => {
  const rawBody = req.body;
  const signature = req.get('x-razorpay-signature');
  const eventId = req.get('x-razorpay-event-id');

  if (
    !Buffer.isBuffer(rawBody) ||
    !verifyWebhookSignature(rawBody, signature)
  ) {
    return res.status(400).json({
      message: 'Invalid Razorpay webhook signature.'
    });
  }

  if (!eventId || eventId.length > 200) {
    return res.status(400).json({
      message: 'Missing or invalid Razorpay event ID.'
    });
  }

  let body;

  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({
      message: 'Invalid webhook JSON payload.'
    });
  }

  const eventName = body?.event;
  const supportedEvents = ['payment.captured', 'payment.failed'];
  const paymentEntity = body?.payload?.payment?.entity;

  if (
    supportedEvents.includes(eventName) &&
    (!paymentEntity?.order_id || !paymentEntity?.id)
  ) {
    return res.status(400).json({
      message: 'Webhook payment details are incomplete.'
    });
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      let payment = null;

      if (supportedEvents.includes(eventName)) {
        payment = await Payment.findOne({
          gateway: 'razorpay',
          gateway_order_id: paymentEntity.order_id
        }).session(session);

        if (!payment) {
          const error = new Error('Matching payment order was not found.');
          error.statusCode = 404;
          throw error;
        }

        if (
          Number(paymentEntity.amount) !== Math.round(payment.amount * 100) ||
          String(paymentEntity.currency).toUpperCase() !== payment.currency
        ) {
          const error = new Error('Webhook amount or currency does not match.');
          error.statusCode = 400;
          throw error;
        }
      }

      // Claim the event in the same transaction as the payment update.
      await PaymentWebhookEvent.create([{
        eventId,
        event: eventName || 'unknown',
        payment_id: payment?._id || null
      }], { session });

      if (!supportedEvents.includes(eventName)) {
        return;
      }

      if (eventName === 'payment.captured') {
        if (paymentEntity.status !== 'captured') {
          const error = new Error('Payment is not captured.');
          error.statusCode = 400;
          throw error;
        }

        const result = await Payment.updateOne(
          {
            _id: payment._id,
            gateway: 'razorpay',
            status: { $in: ['pending', 'failed', 'paid'] },
            $or: [
              { gateway_transaction_id: null },
              { gateway_transaction_id: paymentEntity.id }
            ]
          },
          {
            $set: {
              status: 'paid',
              gateway_transaction_id: paymentEntity.id,
              verificationSource: 'razorpay_webhook',
              paidAt: payment.paidAt || new Date()
            }
          },
          { session }
        );

        if (result.matchedCount === 0) {
          const error = new Error(
            'Captured payment conflicts with the stored transaction.'
          );
          error.statusCode = 409;
          throw error;
        }

        // Reload the paid record inside this transaction, then fulfil it.
        // Checkout verification uses this same service for idempotency.
        payment = await Payment.findById(payment._id).session(session);

        await fulfilPaidPayment({
          payment,
          transaction: session,
          paidAt: payment.paidAt || new Date()
        });
      }

      if (eventName === 'payment.failed') {
        const result = await Payment.updateOne(
          {
            _id: payment._id,
            gateway: 'razorpay',
            status: 'pending',
            gateway_transaction_id: null
          },
          {
            $set: { status: 'failed' }
          },
          { session }
        );

        if (result.matchedCount === 0) {
          const latest = await Payment.findById(payment._id)
            .session(session)
            .select('status gateway_transaction_id');

          // A late failure must never downgrade a paid payment.
          // Already-terminal states can safely acknowledge the event.
          if (!latest || latest.status === 'pending') {
            const error = new Error(
              'Payment state could not be updated safely.'
            );
            error.statusCode = 409;
            throw error;
          }
        }
      }
    });

    return res.status(200).json({
      received: true,
      ignored: !supportedEvents.includes(eventName)
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(200).json({
        received: true,
        duplicate: true
      });
    }

    console.error('Razorpay webhook processing error:', error);

    return res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : 'Webhook processing failed.'
    });
  } finally {
    await session.endSession();
  }
};
