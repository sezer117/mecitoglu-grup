import {isOwner} from '../lib/accounts.js';
import {getContent,addContent,setVisibility,getPhoto} from '../lib/content.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 try{
  if(req.method==='GET'){
   const admin=req.query?.admin==='1'&&(await isOwner(req));
   if(req.query?.admin==='1'&&!admin)return res.status(401).json({error:'unauthorized'});
   if(req.query?.photo){const file=await getPhoto(req.query.photo,admin);if(!file||file.statusCode!==200)return res.status(404).end();res.setHeader('Content-Type','image/jpeg');res.setHeader('X-Content-Type-Options','nosniff');return res.end(Buffer.from(await new Response(file.stream).arrayBuffer()))}
   return res.json({rows:await getContent(admin)});
  }
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  if(!(await isOwner(req)))return res.status(401).json({error:'unauthorized'});
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(body.action==='visibility'){if(!await setVisibility(body.id,body.hidden))return res.status(400).json({error:'invalid'});return res.json({ok:true})}
  const record=await addContent(body);return record?res.status(201).json({ok:true}):res.status(400).json({error:'invalid'});
 }catch{return res.status(503).json({error:'unavailable'})}
}
