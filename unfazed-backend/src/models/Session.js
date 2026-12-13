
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
      ref: 'Client'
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
      default: 'booked'
    },

    type: String,

    timezone: {
      type: String,
      default: 'Asia/Kolkata'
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

export default mongoose.model('Session', schema);
