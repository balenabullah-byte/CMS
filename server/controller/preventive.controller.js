import db from '../connection.js';
import pm from '../module/preventive.module.js';
function handle(action,status=200) {return async(req,res,next)=>{try{res.status(status).json({data:await action(req.input,req.user)})}catch(e){next(e)}}}
class PreventiveController {
  list=handle(({query})=>pm.list(query));
  agenda=handle(({query})=>pm.agenda(query));
  save=handle(({params,body},u)=>db.transaction(t=>pm.save(t,u.id,params?.id,body)));
  status=handle(({params,body},u)=>db.transaction(t=>pm.status(t,u.id,params.id,body.status)));
  corrective=handle(({params},u)=>db.transaction(t=>pm.corrective(t,u.id,params.id)));
  inspection=handle(({params},u)=>db.transaction(t=>pm.checklist(t,u,params.id)));
  result=handle(({params,body},u)=>db.transaction(t=>pm.checklist(t,u,params.id,body)));
}
export default new PreventiveController();
