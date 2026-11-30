import {saveFeedback} from '../lib/db.js';
import {validate} from '../lib/validation.js';
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  try{
    const raw=typeof req.body==='string'?JSON.parse(req.body):req.body;
    const data=validate(raw);
    if(!data)return res.status(400).json({error:'invalid'});
    await saveFeedback(data);
    return res.status(201).json({ok:true});
  }catch{return res.status(503).json({error:'unavailable'})}
}
