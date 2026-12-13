
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true
    },

    email: String,
    phone: String,

    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true
    },

    status: {
      type: String,
      default: 'active'
    },

    tags: [String],

    // Client intake information
    intake: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },

    intakeTokenHash: {
      type: String,
      default: null
    },

    intakeTokenExpiresAt: {
      type: Date,
      default: null
    },

    intakeSubmittedAt: {
      type: Date,
      default: null
    },

    // Digital consent record
    consent: {
      accepted: {
        type: Boolean,
        default: false
      },
      at: {
        type: Date,
        default: null
      }
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Client', schema);
