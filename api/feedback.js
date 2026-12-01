import {resolveCode} from '../lib/branch-qr.js';
import {saveFeedback} from '../lib/db.js';
import {branchValid,branches} from '../lib/management.js';
import {createHmac} from 'node:crypto';
import {put} from '@vercel/blob';
import {validate} from '../lib/validation.js';
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  try{
    const raw=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(req.query && 'q' in req.query){
      const row=resolveCode(await branches(),req.query.q);
      if(!row || raw?.city!==row.city || raw?.branch!==row.branch)return res.status(400).json({error:'branch_mismatch'});
    }
    const data=validate(raw,()=>true);
    if(!data||!await branchValid(data.city,data.branch))return res.status(400).json({error:'invalid'});
    const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();const hash=createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update(JSON.stringify([ip,data.city,data.branch,data.kind,data.message,data.ratings])).digest('hex');const scope=process.env.VERCEL_ENV==='production'?'production':'preview';try{await put('feedback-throttle/'+scope+'/'+Math.floor(Date.now()/600000)+'-'+hash,'1',{access:'private',addRandomSuffix:false,allowOverwrite:false,cacheControlMaxAge:60});}catch(e){if(/already exists|overwrite/i.test(String(e.message)))return res.status(429).json({error:'duplicate'});throw e}await saveFeedback(data);
    return res.status(201).json({ok:true});
  }catch{return res.status(503).json({error:'unavailable'})}
}
