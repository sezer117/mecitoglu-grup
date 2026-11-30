import { put, get, list } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
const scope = () => process.env.VERCEL_ENV === 'production' ? 'production' : 'preview';
const prefix = () => 'feedback/' + scope() + '/';
const key = id => prefix() + id + '.json';
const validId = id => /^[0-9]{13}-[a-f0-9-]{36}$/.test(id);
const options = {access:'private',contentType:'application/json',addRandomSuffix:false,cacheControlMaxAge:60};
async function read(pathname) {
  const file=await get(pathname,{access:'private',useCache:false});
  if(!file || file.statusCode!==200 || !file.stream) return null;
  return new Response(file.stream).json();
}
export async function saveFeedback(data) {
  const id=String(9999999999999-Date.now()).padStart(13,'0')+'-'+randomUUID();
  const record={id,created_at:new Date().toISOString(),...data,status:'new'};
  await put(key(id),JSON.stringify(record),options);
  return record;
}
export async function listFeedback() {
  const page=await list({prefix:prefix(),limit:100});
  const rows=await Promise.all(page.blobs.map(b=>read(b.pathname)));
  return rows.filter(Boolean).sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
export async function setFeedbackStatus(id,status) {
  if(!validId(id))return false;
  const record=await read(key(id));
  if(!record)return false;
  await put(key(id),JSON.stringify({...record,status}),{...options,allowOverwrite:true});
  return true;
}
