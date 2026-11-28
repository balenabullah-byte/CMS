import {J,id,str,page} from './common.js';
import {calendarDay} from './reporting.validation.js';
const params=J.object({id:id.required()});
const plan=J.object({asset_id:id.required(),category_id:id.required(),title:str(150).required(),description:str(4000).allow('',null),
  instructions:str(8000).required(),priority:J.string().valid('low','normal','high').default('normal'),
  recurrence_unit:J.string().valid('once','day','week','month','year').required(),recurrence_interval:id.max(365).default(1),
  anchor_date:calendarDay.required(),checklist:J.array().items(J.object({text:str(500).required(),required:J.boolean().default(true)})).min(1).max(50).required()});
class PreventiveValidation {
  list={query:page.keys({status:J.string().valid('active','paused','archived','finished'),search:str(100)})};
  agenda={query:page.keys({scope:J.string().valid('completed','overdue'),plan_id:id})};
  create={body:plan};
  edit={params,body:plan};
  detail={params};
  status={params,body:J.object({status:J.string().valid('paused','active','archived').required()})};
  result={params,body:J.object({item_index:J.number().integer().min(0).max(49).required(),
    outcome:J.string().valid('passed','failed','not_applicable','not_inspected').required(),
    observation:str(2000).allow('',null).when('outcome',{is:J.valid('failed','not_applicable','not_inspected'),then:str(2000).disallow('',null).required()})})};
}
export default new PreventiveValidation();
