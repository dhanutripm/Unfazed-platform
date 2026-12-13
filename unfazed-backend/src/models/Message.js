import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    conversation_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true
    },

    senderRole: {
      type: String,
      enum: ['therapist', 'client'],
      required: true
    },

    sender_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },

    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000
    },

    readAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

schema.index({ conversation_id: 1, createdAt: 1 });

export default mongoose.model('Message', schema);
