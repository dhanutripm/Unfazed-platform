import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    therapist_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Therapist',
      required: true,
      index: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },

    sessions: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      validate: {
        validator: Number.isInteger,
        message: 'Number of sessions must be a whole number.'
      }
    },

    price: {
      type: Number,
      required: true,
      min: 0.01
    },

    validityDays: {
      type: Number,
      required: true,
      min: 1,
      max: 3650,
      validate: {
        validator: Number.isInteger,
        message: 'Validity must be a whole number of days.'
      }
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },

    active: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

schema.index({
  therapist_id: 1,
  active: 1
});

export default mongoose.model('Package', schema);
