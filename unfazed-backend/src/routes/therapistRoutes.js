import {Router} from 'express'; import {protect} from '../middleware/authMiddleware.js'; import {updateProfile,publicProfile} from '../controllers/therapistController.js';
const r=Router(); r.get('/public/:slug',publicProfile); r.put('/profile',protect,updateProfile); export default r;
