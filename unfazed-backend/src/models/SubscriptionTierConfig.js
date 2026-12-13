import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    displayName: {
      type: String,
      required: true
    },

    description: {
      type: String,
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
        default: 5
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
