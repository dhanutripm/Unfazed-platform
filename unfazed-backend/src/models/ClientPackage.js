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
      required: true,
      index: true
    },

    package_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Package',
      required: true
    },

    payment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
      unique: true
    },

    totalSessions: {
      type: Number,
      required: true,
      min: 1
    },

    remainingSessions: {
      type: Number,
      required: true,
      min: 0
    },

    usedSessions: {
      type: Number,
      default: 0,
      min: 0
    },

    purchasedPrice: {
      type: Number,
      required: true,
      min: 0
    },

    activatedAt: {
      type: Date,
      default: Date.now
    },

    expiresAt: {
      type: Date,
      required: true
    },

    status: {
      type: String,
      enum: ['active', 'exhausted', 'expired', 'refunded'],
      default: 'active',
      index: true
    }
  },
  {
    timestamps: true
  }
);

schema.index({
  therapist_id: 1,
  client_id: 1,
  status: 1,
  expiresAt: 1
});

export default mongoose.model('ClientPackage', schema);
