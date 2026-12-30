
import mongoose from 'mongoose';

const consentHistorySchema = new mongoose.Schema(
  {
    accepted: {
      type: Boolean,
      required: true
    },
    acceptedAt: {
      type: Date,
      required: true
    },
    version: {
      type: String,
      required: true,
      default: '1.0'
    },
    consentText: {
      type: String,
      required: true
    },
    source: {
      type: String,
      default: 'public-intake'
    }
  },
  {
    _id: true,
    timestamps: false
  }
);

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

    // Separate access token for the client's shared clinical notes.
    sharedNotesTokenHash: {
      type: String,
      default: null,
      select: false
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
    },

    consentHistory: {
      type: [consentHistorySchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

// Each therapist can have only one client per non-empty email address.
schema.index(
  { therapist_id: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      email: { $type: 'string', $gt: '' }
    },
    name: 'unique_client_email_per_therapist'
  }
);

export default mongoose.model('Client', schema);
