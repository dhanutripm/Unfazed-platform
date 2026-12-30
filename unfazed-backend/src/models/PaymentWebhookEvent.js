import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  eventId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  event: {
    type: String,
    required: true
  },
  payment_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Payment',
    default: null
  }
}, { timestamps: true });

export default mongoose.model('PaymentWebhookEvent', schema);
