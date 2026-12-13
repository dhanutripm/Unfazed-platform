import mongoose from 'mongoose';
const schema = new mongoose.Schema({therapist_id:{type:mongoose.Schema.Types.ObjectId,ref:'Therapist',required:true},weekly:[{day:Number,start:String,end:String}],overrides:[{date:Date,start:String,end:String,blocked:Boolean}],bufferMinutes:{type:Number,default:0},durations:[{type:Number,default:60}]},{timestamps:true});
export default mongoose.model('Availability',schema);
