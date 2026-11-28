import db from '../connection.js';
import qr from '../module/qr.module.js';
import {publicOrigin} from '../config/public-origin.js';
function handle(fn) {
  return async (req,res,next) => {
    try { res.json({data:await fn(req.input,req.user)}); } catch(error) {next(error);}
  };
}
class QrController {
  generate=handle(async ({params,body},user)=>{
    const base=publicOrigin();
    const row=await db.transaction(t=>qr.generate(t,user.id,params.type,params.id,body.replace_id));
    return {id:row.id,resource:row.resource,url:base+'/scan/'+row.token,development:process.env.NODE_ENV!=='production'};
  });
  history=handle(({params})=>qr.history(params.type,params.id));
  revoke=handle(({params},user)=>db.transaction(t=>qr.revoke(t,user.id,params.id)));
  resolve=handle(({params})=>db.transaction(t=>qr.resolve(t,params.token)));
  analytics=handle(()=>qr.analytics());
}
export default new QrController();
