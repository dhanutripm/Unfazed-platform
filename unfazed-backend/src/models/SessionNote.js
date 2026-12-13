import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist',required:true},client_id:{type:mongoose.Schema.Types.ObjectId,ref:'Client',required:true},session_id:{type:mongoose.Schema.Types.ObjectId,ref:'Session'},type:{type:String,enum:['private','shared'],default:'private'},format:{type:String,default:'freeform'},content:String},{timestamps:true});
export default mongoose.model('SessionNote',schema);
