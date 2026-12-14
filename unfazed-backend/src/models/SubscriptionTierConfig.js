
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 2,
      maxlength: 30
    },

    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50
    },

    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },

    monthlyPrice: {
      type: Number,
      default: 0,
      min: 0
    },

    caps: {
      activeClients: {
        type: Number,
        default: 5,
        min: -1,
        validate: {
          validator: value =>
            Number.isInteger(value) && value >= -1,
          message: 'Active client limit must be a non-negative integer or -1 for unlimited.'
        }
      }
    },

    features: {
      analytics: {
        type: Boolean,
        default: false
      },
      templates: {
        type: Boolean,
        default: false
      },
      chat: {
        type: Boolean,
        default: false
      },
      packages: {
        type: Boolean,
        default: true
      }
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('SubscriptionTierConfig', schema);
