import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import { protect } from '../middleware/authMiddleware.js';

import {
  updateProfile,
  publicProfile,
  publicAvailability,
  publicIntakeRegistration,
  createPublicSessionPaymentOrder,
  verifyPublicSessionPayment
} from '../controllers/therapistController.js';

const r = Router();

const publicBookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many booking attempts. Please try again after 15 minutes.'
  }
});

r.get('/public/:slug', publicProfile);
r.get('/public/:slug/availability', publicAvailability);
r.post('/public/:slug/intake-registration', publicBookingLimiter, publicIntakeRegistration);
r.post('/public/:slug/checkout', publicBookingLimiter, createPublicSessionPaymentOrder);
r.post('/public/:slug/checkout/verify', publicBookingLimiter, verifyPublicSessionPayment);

r.put('/profile', protect, updateProfile);

export default r;
