import { assertFeature } from '../services/entitlementService.js';

export const requireFeature = key => async (req, res, next) => {
  try {
    await assertFeature(req.therapist._id, key);
    next();
  } catch (error) {
    const status = error.status || 500;

    res.status(status).json({
      message: error.message || 'Could not verify feature access.',
      ...(error.upgradeRequired ? { upgradeRequired: true } : {})
    });
  }
};
