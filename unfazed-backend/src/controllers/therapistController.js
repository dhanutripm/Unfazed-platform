import Therapist from '../models/Therapist.js';
import { makeSlug } from '../utils/slug.js';
export async function updateProfile(req,res) {
 const allowed=['name','bio','headline','avatar','specializations','languages','sessionFee','experience','qualifications','location','services','isPublished'];
 for(const k of allowed) if(req.body[k]!==undefined) req.therapist[k]=req.body[k];
 if(req.body.name && req.body.name!==req.therapist.name) {
  let slug=makeSlug(req.body.name),base=slug,n=1;
  while(await Therapist.findOne({slug,_id:{$ne:req.therapist._id}})) slug=`${base}-${++n}`;
  req.therapist.slug=slug;
 }
 await req.therapist.save(); res.json({therapist:req.therapist});
}
export async function publicProfile(req,res){
 const t=await Therapist.findOne({slug:req.params.slug,isPublished:true}).select('-password_hash -email');
 if(!t)return res.status(404).json({message:'Therapist not found'}); res.json({therapist:t});
}
