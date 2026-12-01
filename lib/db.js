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
  const rows=[];let cursor;do{const page=await list({prefix:prefix(),limit:100,cursor});for(let i=0;i<page.blobs.length;i+=15)rows.push(...await Promise.all(page.blobs.slice(i,i+15).map(b=>read(b.pathname))));cursor=page.hasMore?page.cursor:undefined;}while(cursor);
  return rows.filter(r=>r&&!r.deleted_at).sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
export async function setFeedbackStatus(id,status) {
  if(!validId(id))return false;
  const record=await read(key(id));
  if(!record||record.deleted_at)return false;
  await put(key(id),JSON.stringify({...record,status}),{...options,allowOverwrite:true});
  return true;
}

export async function deleteFeedback(id){if(typeof id!=='string'||!validId(id))return false;const record=await read(key(id));if(!record||record.deleted_at)return false;await put(key(id),JSON.stringify({...record,deleted_at:new Date().toISOString()}),{...options,allowOverwrite:true});return true;}
