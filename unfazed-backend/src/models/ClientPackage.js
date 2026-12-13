import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist'},client_id:{type:mongoose.Schema.Types.ObjectId,ref:'Client'},package_id:{type:mongoose.Schema.Types.ObjectId,ref:'Package'},remainingSessions:Number,expiresAt:Date},{timestamps:true});
export default mongoose.model('ClientPackage',schema);
