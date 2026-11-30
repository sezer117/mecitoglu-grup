import {createHmac,timingSafeEqual} from 'node:crypto';
const equal=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)};
export function validPassword(password,username){return typeof username==='string'&&equal(username,process.env.ADMIN_USERNAME||'mecitogluadmin')&& !!process.env.ADMIN_PASSWORD&&process.env.ADMIN_PASSWORD.length>=16&&typeof password==='string'&&equal(password,process.env.ADMIN_PASSWORD)}
const sign=(value)=>createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update(value).digest('hex');
export function token(){if(!process.env.ADMIN_SESSION_SECRET||process.env.ADMIN_SESSION_SECRET.length<32)throw new Error('secret not configured');const stamp=String(Date.now()+8*3600000);return stamp+'.'+sign(stamp)}
export function authorized(req){if(!process.env.ADMIN_SESSION_SECRET)return false;const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('mg_session='));if(!cookie)return false;const [stamp,sig]=cookie.slice(11).split('.');return !!sig&&Number(stamp)>Date.now()&&equal(sig,sign(stamp))}
