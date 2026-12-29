
import mongoose from 'mongoose';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const schema = new mongoose.Schema(
  {
    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true
    },

    // Recurring weekly availability.
    weekly: [{
      day: {
        type: Number,
        min: 0,
        max: 6
      },
      start: {
        type: String,
        match: timePattern
      },
      end: {
        type: String,
        match: timePattern
      }
    }],

    // One-time date overrides and holidays.
    overrides: [{
      date: Date,
      start: String,
      end: String,
      blocked: {
        type: Boolean,
        default: false
      }
    }],

    // Individual blocked periods on specific dates.
    blockedSlots: [{
      date: {
        type: Date,
        required: true
      },
      start: {
        type: String,
        required: true,
        match: timePattern
      },
      end: {
        type: String,
        required: true,
        match: timePattern
      }
    }],

    // IANA timezone used for weekly availability.
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true
    },

    bufferMinutes: {
      type: Number,
      default: 0,
      min: 0,
      max: 1440
    },

    durations: {
      type: [Number],
      default: [30, 45, 60, 90]
    },

    // Incremented during serialized booking operations.
    revision: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Availability', schema);
