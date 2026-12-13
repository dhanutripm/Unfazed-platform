import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist',required:true},name:String,sessions:Number,price:Number,validityDays:Number,description:String,active:{type:Boolean,default:true}},{timestamps:true});
export default mongoose.model('Package',schema);
