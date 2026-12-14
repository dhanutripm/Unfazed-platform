
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Therapist from '../models/Therapist.js';

export async function protect(req, res, next) {
  try {
    // Check whether JWT configuration exists.
    if (!process.env.JWT_SECRET) {
      console.error('JWT_SECRET is not configured.');
      return res.status(500).json({
        message: 'Authentication service is not configured.'
      });
    }

    // Read and validate the Authorization header.
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Authentication required.'
      });
    }

    const token = authHeader.slice(7).trim();

    if (!token || token.split(' ').length !== 1) {
      return res.status(401).json({
        message: 'Invalid authentication token.'
      });
    }

    // Verify the JWT signature and expiry.
    let decoded;

    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256']
      });
    } catch (error) {
      if (
        error.name === 'TokenExpiredError' ||
        error.name === 'JsonWebTokenError' ||
        error.name === 'NotBeforeError'
      ) {
        return res.status(401).json({
          message: 'Invalid or expired token.'
        });
      }

      throw error;
    }

    // Ensure the token contains a valid therapist ID.
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      typeof decoded.id !== 'string' ||
      !mongoose.isValidObjectId(decoded.id)
    ) {
      return res.status(401).json({
        message: 'Invalid authentication token.'
      });
    }

    // Load the authenticated therapist.
    const therapist = await Therapist.findById(decoded.id);

    if (!therapist) {
      return res.status(401).json({
        message: 'Account not found.'
      });
    }

    req.therapist = therapist;

    next();
  } catch (error) {
    next(error);
  }
}
