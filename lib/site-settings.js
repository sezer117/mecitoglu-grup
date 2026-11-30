import {get,put} from '@vercel/blob';
import {validateSettings} from '../editor-fields.js';
const pathname=()=> 'site-settings/'+(process.env.VERCEL_ENV==='production'?'production':'preview')+'/settings.json';
export async function readSettings(){const result=await get(pathname(),{access:'private',useCache:false});if(!result||result.statusCode!==200)return {};return validateSettings(await new Response(result.stream).json())||{}}
export async function saveSettings(input){const data=validateSettings(input);if(!data)return false;await put(pathname(),JSON.stringify(data),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json',cacheControlMaxAge:60});return true}
