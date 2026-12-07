import {get,list} from '@vercel/blob';
const options={access:'private',useCache:false};
function safeError(e){const m=String(e?.message||'');return {name:String(e?.name||'Error').replace(/[^A-Za-z0-9_]/g,'').slice(0,50),status:Number(e?.statusCode||e?.status)||0,kind:/limit|quota|exceed|spend|usage/i.test(m)?'quota':/403|forbidden|denied/i.test(m)?'forbidden':/401|unauthoriz|token/i.test(m)?'authorization':/429|rate.?limit/i.test(m)?'rate-limit':/timeout|fetch|network|connect/i.test(m)?'network':/JSON|unexpected token/i.test(m)?'invalid-json':'other'};}
async function decode(r){if(!r||r.statusCode===404)return {missing:true};if(r.statusCode!==200||!r.stream){const e=Error('private blob response');e.status=r.statusCode;throw e}return {data:await new Response(r.stream).json()}}
export async function readPrivateJSON(path,fallback){let first;try{const r=await decode(await get(path,options));if(!r.missing)return r.data;first={kind:'missing'}}catch(e){first=safeError(e)}
// Resolve an exact pathname with the authenticated Blob listing. Never substitute a different file or bypass account authorization.
try{let cursor;let match;do{const page=await list({prefix:path,limit:100,cursor});match=page.blobs.find(b=>b.pathname===path);cursor=page.hasMore?page.cursor:undefined}while(!match&&cursor);
if(!match){if(first.kind==='missing')return fallback;throw Error('private record read failed and listing did not confirm record')}
const r=await decode(await get(match.url,options));if(r.missing)throw Error('listed private record unavailable');return r.data;
}catch(e){console.error('private-json read failed',path.endsWith('/accounts.json')?'accounts':path.endsWith('/branches.json')?'branches':'management',JSON.stringify(first),JSON.stringify(safeError(e)));throw e}}
