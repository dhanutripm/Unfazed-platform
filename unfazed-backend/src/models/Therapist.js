
import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },

  password_hash: {
    type: String,
    required: true
  },

  passwordResetToken: {
    type: String,
    select: false
  },

  passwordResetExpires: {
    type: Date,
    select: false
  },

  slug: {
    type: String,
    unique: true
  },

  bio: String,
  headline: String,
  avatar: String,
  specializations: [String],
  languages: [String],

  sessionFee: {
    type: Number,
    default: 1500
  },

  currency: {
    type: String,
    default: 'INR'
  },

  experience: {
    type: Number,
    default: 0
  },

  qualifications: [String],
  location: String,

  services: [{
    name: String,
    description: String,
    duration: Number,
    price: Number
  }],

  subscriptionTier: {
    type: String,
    default: 'free'
  },

  isPublished: {
    type: Boolean,
    default: true
  }

}, {
  timestamps: true
});

export default mongoose.model('Therapist', schema);
