import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true
    },

    client_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true
    },

    invitationTokenHash: {
      type: String,
      default: null,
      select: false
    },

    invitationExpiresAt: {
      type: Date,
      default: null
    },

    invitationRevokedAt: {
      type: Date,
      default: null
    },

    lastMessageAt: {
      type: Date,
      default: null
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

schema.index(
  { therapist_id: 1, client_id: 1 },
  { unique: true }
);

export default mongoose.model('Conversation', schema);
