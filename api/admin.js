import {listFeedback,setFeedbackStatus,deleteFeedback} from '../lib/db.js';
import {validPassword,token,authorized} from '../lib/auth.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
    if(req.method==='POST'&&body.action==='login'){
      if(!validPassword(body.password,body.username))return res.status(401).json({error:'unauthorized'});
      res.setHeader('Set-Cookie','mg_session='+token()+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800');
      return res.json({ok:true});
    }
    if(req.method==='POST'&&body.action==='logout'){
      res.setHeader('Set-Cookie','mg_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
      return res.json({ok:true});
    }
    if(!authorized(req))return res.status(401).json({error:'unauthorized'});
    if(req.method==='GET')return res.json({rows:await listFeedback()});
    if(req.method==='POST'&&body.action==='delete'){if(!await deleteFeedback(body.id))return res.status(404).json({error:'not found'});return res.json({ok:true});}
    if(req.method==='POST'&&body.action==='status'){
      if(!['new','review','resolved'].includes(body.status)||typeof body.id!=='string')return res.status(400).json({error:'invalid'});
      if(!await setFeedbackStatus(body.id,body.status))return res.status(404).json({error:'not found'});
      return res.json({ok:true});
    }
    return res.status(405).json({error:'method'});
  }catch{return res.status(503).json({error:'unavailable'})}
}
