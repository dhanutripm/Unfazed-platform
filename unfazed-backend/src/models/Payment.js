import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist',required:true},client_id:{type:mongoose.Schema.Types.ObjectId,ref:'Client'},session_id:{type:mongoose.Schema.Types.ObjectId,ref:'Session'},gateway_transaction_id:String,amount:{type:Number,required:true},platform_fee:{type:Number,default:0},net_amount:Number,status:{type:String,default:'pending'},currency:{type:String,default:'INR'}},{timestamps:true});
export default mongoose.model('Payment',schema);
