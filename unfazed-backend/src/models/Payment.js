import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true,
      index: true
    },

    client_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null
    },

    session_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      default: null
    },

    package_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Package',
      default: null
    },

    purpose: {
      type: String,
      enum: ['session', 'package', 'manual'],
      default: 'manual',
      index: true
    },

    gateway: {
      type: String,
      enum: ['razorpay', 'manual', 'demo'],
      default: 'manual'
    },

    gateway_order_id: {
      type: String,
      default: null
    },

    gateway_transaction_id: {
      type: String,
      default: null
    },

    gateway_signature: {
      type: String,
      default: null,
      select: false
    },

    webhook_event_id: {
      type: String,
      default: null
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01
    },

    platform_fee: {
      type: Number,
      default: 0,
      min: 0
    },

    net_amount: {
      type: Number,
      default: 0,
      min: 0
    },

    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 3
    },

    status: {
      type: String,
      enum: [
        'pending',
        'paid',
        'failed',
        'refunded',
        'expired'
      ],
      default: 'pending',
      index: true
    },

    verificationSource: {
      type: String,
      enum: ['razorpay_checkout', 'razorpay_webhook', 'manual', 'demo', null],
      default: null
    },

    paidAt: {
      type: Date,
      default: null
    },

    paymentConfirmationStatus: {
      type: String,
      enum: ['pending', 'sending', 'sent', null],
      default: null
    },

    paymentConfirmationSentAt: {
      type: Date,
      default: null
    },

    paymentConfirmationClaimedAt: {
      type: Date,
      default: null
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate Razorpay orders or transactions.
schema.index(
  { gateway_order_id: 1 },
  {
    unique: true,
    partialFilterExpression: {
      gateway_order_id: { $type: 'string' }
    }
  }
);

schema.index(
  { gateway_transaction_id: 1 },
  {
    unique: true,
    partialFilterExpression: {
      gateway_transaction_id: { $type: 'string' }
    }
  }
);

// Support payment history and therapist-specific queries.
schema.index({
  therapist_id: 1,
  createdAt: -1
});

export default mongoose.model('Payment', schema);
