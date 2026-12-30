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

    session_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      default: null
    },

    type: {
      type: String,
      enum: ['private', 'shared'],
      default: 'private',
      required: true
    },

    format: {
      type: String,
      enum: ['freeform', 'SOAP', 'DAP'],
      default: 'freeform'
    },

    // Plain text retained for compatibility with existing notes.
    content: {
      type: String,
      default: ''
    },

    // TipTap document JSON; never store executable HTML.
    contentJson: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },

    // Optional structured SOAP/DAP fields.
    structured: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
  },
  {
    timestamps: true
  }
);

schema.index({
  therapist_id: 1,
  client_id: 1,
  type: 1,
  createdAt: -1
});

export default mongoose.model('SessionNote', schema);
