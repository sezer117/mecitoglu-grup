import {put,get,list} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
const prefix=()=> 'site-content/'+(process.env.VERCEL_ENV==='production'?'production':'preview')+'/';
const validId=id=>typeof id==='string'&&/^[0-9]{13}-[a-f0-9-]{36}$/.test(id);
const metadata=id=>prefix()+'meta/'+id+'.json';
const image=id=>prefix()+'images/'+id+'.jpg';
const options={access:'private',addRandomSuffix:false,cacheControlMaxAge:60};
async function readJSON(path){const b=await get(path,{access:'private',useCache:false});if(!b||b.statusCode!==200)return null;return new Response(b.stream).json()}
async function writeJSON(path,data,overwrite=false){return put(path,JSON.stringify(data),{...options,contentType:'application/json',allowOverwrite:overwrite})}
export async function getContent(admin=false){const page=await list({prefix:prefix()+'meta/',limit:100});const rows=(await Promise.all(page.blobs.map(b=>readJSON(b.pathname)))).filter(Boolean);return rows.filter(r=>admin||!r.hidden).sort((a,b)=>b.created_at.localeCompare(a.created_at))}
export async function addContent(body){
 const title=typeof body.title==='string'?body.title.trim():'';
 if(!title||title.length>120)return null;
 const id=String(9999999999999-Date.now()).padStart(13,'0')+'-'+randomUUID(),record={id,title,created_at:new Date().toISOString(),hidden:false};
 if(body.action==='photo'){
   if(typeof body.image!=='string'||body.image.length>2300000||!/^[A-Za-z0-9+/=]+$/.test(body.image))return null;
   const bytes=Buffer.from(body.image,'base64');if(bytes.length<10||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
   await put(image(id),bytes,{...options,contentType:'image/jpeg'});record.kind='photo';
 }else if(body.action==='news'){
   const description=typeof body.description==='string'?body.description.trim():'';
   if(!description||description.length>1500)return null;record.kind='news';record.description=description;
 }else return null;
 await writeJSON(metadata(id),record);return record;
}
export async function setVisibility(id,hidden){if(!validId(id)||typeof hidden!=='boolean')return false;const record=await readJSON(metadata(id));if(!record)return false;await writeJSON(metadata(id),{...record,hidden},true);return true}
export async function getPhoto(id,admin=false){if(!validId(id))return null;const record=await readJSON(metadata(id));if(!record||record.kind!=='photo'||(record.hidden&&!admin))return null;return get(image(id),{access:'private',useCache:false})}
