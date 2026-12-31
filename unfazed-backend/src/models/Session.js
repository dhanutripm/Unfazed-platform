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

    startsAt: {
      type: Date,
      required: true
    },

    duration: {
      type: Number,
      default: 60
    },

    status: {
      type: String,
      default: 'booked',
      index: true
    },

    type: String,

    timezone: {
      type: String,
      default: 'Asia/Kolkata'
    },

    // Links a temporary booking reservation to its payment.
    payment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null
    },

    // Temporary reservation expiry. Used only for pending payments.
    holdExpiresAt: {
      type: Date,
      default: null
    },

    // Tracks whether a package session credit was consumed.
    clientPackage_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ClientPackage',
      default: null
    },

    packageCreditUsed: {
      type: Boolean,
      default: false
    },

    packageCreditRestoredAt: {
      type: Date,
      default: null
    },

    cancelledAt: {
      type: Date,
      default: null
    },

    completedAt: {
      type: Date,
      default: null
    },

    followUpSentAt: {
      type: Date,
      default: null
    },

    followUpStatus: {
      type: String,
      enum: ['pending', 'sending', 'sent', null],
      default: null
    },

    followUpClaimedAt: {
      type: Date,
      default: null
    },

    reminderSent: {
      type: Boolean,
      default: false
    },

    reminderSentAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

schema.index({
  therapist_id: 1,
  startsAt: 1,
  status: 1
});

schema.index({
  payment_id: 1
});

export default mongoose.model('Session', schema);
