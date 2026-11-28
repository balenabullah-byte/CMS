import db from '../connection.js';
import audit from './audit.module.js';
import notifications from './notification.module.js';
import requests from './maintenance.module.js';
import {found} from '../controller/common.js';
import {fail} from '../middleware/error.middleware.js';
import {campusDay,nextDate} from './preventive-calendar.js';

export const plans='preventive_maintenance_plans', occurrences='preventive_maintenance_occurrences', results='preventive_maintenance_checklist_results';
const parse=value=>typeof value==='string'?JSON.parse(value):value;
function dateFields(q,t) {
  return q.select(t+'.*',db.raw("DATE_FORMAT(??,'%Y-%m-%d') AS anchor_date",[t+'.anchor_date']),db.raw("DATE_FORMAT(??,'%Y-%m-%d') AS next_date",[t+'.next_date']));
}
async function paged(q,f) {
  const {total}=await q.clone().clearSelect().clearOrder().count('* as total').first();
  return {rows:await q.limit(f.limit).offset(f.offset),total:Number(total)};
}
class PreventiveModule {
  async list(f) {
    const q=dateFields(db(plans+' as p'),'p').join('assets as a','a.id','p.asset_id').select('a.asset_code','a.name as asset');
    if(f.status) q.where('p.status',f.status);
    if(f.search) q.where('p.title','like','%'+f.search+'%');
    const data=await paged(q.orderBy(['p.next_date','p.id']),f);
    return {...data,rows:data.rows.map(r=>({...r,checklist:parse(r.checklist)}))};
  }
  async agenda(f) {
    const q=db(occurrences+' as o').join(plans+' as p','p.id','o.plan_id').leftJoin('maintenance_requests as r','r.id','o.request_id')
      .select('o.id','o.plan_id','p.title','o.request_id','o.corrective_request_id','o.disposition','r.status','r.closed_at',
        db.raw("DATE_FORMAT(o.scheduled_date,'%Y-%m-%d') as scheduled_date"));
    if(f.plan_id) q.where('p.id',f.plan_id);
    if(f.scope==='overdue') q.where('scheduled_date','<',campusDay()).whereNotIn('r.status',['closed','rejected']);
    if(f.scope==='completed') q.where('r.status','closed');
    return paged(q.orderBy('o.scheduled_date','desc').orderBy('o.id','desc'),f);
  }
  async save(t,user,id,body) {
    const asset=found(await t('assets').where({id:body.asset_id}).forUpdate().first());
    if(asset.operational_status==='retired') fail(409,'Equipment is retired.');
    found(await t('maintenance_categories').where({id:body.category_id,is_active:1}).first());
    const old=id && found(await dateFields(t(plans),plans).where({id}).forUpdate().first());
    if(old && (old.status==='archived' || old.asset_id!==body.asset_id)) fail(409,'Archived plans and plan equipment cannot be changed.');
    const changed=!old || old.anchor_date!==body.anchor_date || old.recurrence_unit!==body.recurrence_unit || old.recurrence_interval!==body.recurrence_interval;
    const data={...body,checklist:JSON.stringify(body.checklist),updated_by_id:user};
    if(changed) {
      const last=id && await t(occurrences).where({plan_id:id}).first(t.raw("DATE_FORMAT(MAX(scheduled_date),'%Y-%m-%d') as last"));
      data.next_date=last?.last?nextDate(body.anchor_date,body.recurrence_unit,body.recurrence_interval,last.last):body.anchor_date;
      data.status=data.next_date?(old?.status==='paused'?'paused':'active'):'finished';
    }
    if(id) await t(plans).where({id}).update(data);
    else [id]=await t(plans).insert({...data,created_by_id:user});
    await audit.record(t,user,old?'plan_edited':'plan_created','preventive_plan',id,old||null,data);
    return {id};
  }
  async status(t,user,id,status) {
    const p=found(await t(plans).where({id}).forUpdate().first());
    if(p.status==='archived' || (status==='active' && (!p.next_date || (await t('assets').where({id:p.asset_id}).first()).operational_status==='retired'))) fail(409,'Plan cannot be resumed.');
    await t(plans).where({id}).update({status,updated_by_id:user,...(status==='archived'&&{archived_at:t.fn.now()})});
    await audit.record(t,user,'plan_'+status,'preventive_plan',id,p,{status});
    return {id,status};
  }
  async checklist(t,user,assignmentId,write) {
    const stub=found(await t('work_assignments').where({id:assignmentId}).first('request_id'));
    const request=await t('maintenance_requests').where({id:stub.request_id}).forUpdate().first();
    const job=found(await t('work_assignments').where({id:assignmentId}).forUpdate().first());
    if(user.roles.includes('technician') && job.technician_id!==user.id) fail(404,'Assignment unavailable.');
    const occurrence=await t(occurrences).where({request_id:request.id}).first();
    if(!occurrence) {if(write) fail(404,'Inspection unavailable.');return null;}
    const tasks=parse(occurrence.checklist);
    if(write) {
      if(job.ended_at || request.status!=='in_progress' || job.technician_id!==user.id) fail(409,'Start your active assignment before recording results.');
      if(write.item_index>=tasks.length) fail(400,'Unknown checklist item.');
      await t(results).insert({...write,assignment_id:job.id}).onConflict(['assignment_id','item_index']).merge({...write,updated_at:t.fn.now()});
    }
    return {instructions:occurrence.instructions,tasks,results:await t(results).where({assignment_id:job.id}).orderBy('item_index')};
  }
  async validateCompletion(t,request,job) {
    if(request.maintenance_type!=='preventive') return;
    const o=found(await t(occurrences).where({request_id:request.id}).first());
    const rows=await t(results).where({assignment_id:job.id});
    if(parse(o.checklist).some((item,i)=>item.required && !rows.some(r=>r.item_index===i && r.outcome!=='not_inspected')))
      fail(409,'Record a result for each required inspection task.');
    if(rows.some(r=>r.outcome==='failed')) await notifications.deliver(t,request,'inspection_failed','inspection-failed:'+job.id,job.technician_id,['coordinator']);
  }
  async corrective(t,user,id) {
    const o=found(await t(occurrences).where({id}).forUpdate().first());
    if(o.corrective_request_id) return {id:o.corrective_request_id};
    const failed=await t(results+' as c').join('work_assignments as a','a.id','c.assignment_id').where({'a.request_id':o.request_id,'a.end_reason':'completed','c.outcome':'failed'}).first();
    if(!failed) fail(409,'A completed inspection with a failed finding is required.');
    const original=await t('maintenance_requests').where({id:o.request_id}).first();
    const asset=await t('assets').where({id:original.asset_id}).forUpdate().first();
    const row=await requests.create({reporter_id:user,asset_id:asset.id,building_id:asset.building_id,room_id:asset.room_id,category_id:original.category_id,
      title:('Follow-up: '+original.title).slice(0,150),description:'Corrective work for inspection #'+id+'. '+(failed.observation||'')},t);
    await t(occurrences).where({id}).update({corrective_request_id:row.id});
    return {id:row.id};
  }
}
export default new PreventiveModule();
