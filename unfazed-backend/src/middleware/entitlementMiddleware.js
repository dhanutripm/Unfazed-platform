import { assertFeature } from '../services/entitlementService.js';
export const requireFeature = key => async (req,res,next) => {
 try { await assertFeature(req.therapist._id,key); next(); }
 catch(e) { res.status(e.status || 403).json({message:e.message,upgradeRequired:true}); }
};
