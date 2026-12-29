import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import { protect } from '../middleware/authMiddleware.js';

import {
  updateProfile,
  publicProfile,
  publicAvailability,
  publicBookSession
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
r.post('/public/:slug/book', publicBookingLimiter, publicBookSession);

r.put('/profile', protect, updateProfile);

export default r;
