import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist'},name:String,email:String,phone:String,concern:String,source:{type:String,default:'website'},status:{type:String,default:'new'}},{timestamps:true});
export default mongoose.model('Lead',schema);
