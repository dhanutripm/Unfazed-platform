
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: ''
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 10,
      default: '',
      validate: {
        validator: value => !value || /^\d{10}$/.test(value),
        message: 'Phone number must contain exactly 10 digits.'
      }
    },

    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true,
      immutable: true
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    },

    tags: {
      type: [String],
      default: []
    },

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
