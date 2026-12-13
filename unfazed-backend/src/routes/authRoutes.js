
import { Router } from 'express';

import {
  register,
  login,
  me,
  forgotPassword,
  resetPassword
} from '../controllers/authController.js';

import { protect } from '../middleware/authMiddleware.js';

const r = Router();

r.post('/register', register);
r.post('/login', login);
r.get('/me', protect, me);

// Password reset routes
r.post('/forgot-password', forgotPassword);
r.post('/reset-password/:token', resetPassword);

export default r;
