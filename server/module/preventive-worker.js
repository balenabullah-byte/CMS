import db from '../connection.js';
import requests from './maintenance.module.js';
import {plans,occurrences} from './preventive.module.js';
import {campusDay,nextDate} from './preventive-calendar.js';

async function systemActor(t) {
  const system_identity='preventive_scheduler';
  let row=await t('users').where({system_identity}).first('id');
  if(!row) {
    // Duplicate email belonging to an existing person must never become a system identity.
    await t('users').insert({system_identity,email:'preventive-scheduler@system.invalid',full_name:'Preventive maintenance scheduler',
      member_type:'staff',is_active:0,password_hash:'disabled'}).onConflict().ignore();
    row=await t('users').where({system_identity,is_active:0}).first('id');
    if(!row) throw Error('Scheduler identity unavailable');
  }
  return row.id;
}
export async function processDue(now=new Date()) {
  const today=campusDay(now), tomorrow=nextDate(today,'day',1,today);
  const due=await db(plans).where({status:'active'}).where('next_date','<=',today).orderBy(['next_date','id']).limit(20).select('id','asset_id');
  const failures=[];
  for(const candidate of due) await db.transaction(async t=>{
    const asset=await t('assets').where({id:candidate.asset_id}).forUpdate().first();
    const p=await t(plans).where({id:candidate.id,status:'active'}).where('next_date','<=',today).forUpdate().first('*',
      t.raw("DATE_FORMAT(next_date,'%Y-%m-%d') as due, DATE_FORMAT(anchor_date,'%Y-%m-%d') as anchor"));
    if(!p)return;
    if(asset.operational_status==='retired'){await t(plans).where({id:p.id}).update({status:'paused'});return;}
    const open=await t(occurrences+' as o').join('maintenance_requests as r','r.id','o.request_id')
      .where('o.plan_id',p.id).whereNotIn('r.status',['closed','rejected']).first('r.id');
    const location=await t('buildings').where({id:asset.building_id,is_active:1}).forShare().first('id');
    const roomOk=!asset.room_id || await t('rooms').where({id:asset.room_id,is_active:1,building_id:asset.building_id}).forShare().first('id');
    const category=await t('maintenance_categories').where({id:p.category_id,is_active:1}).forShare().first('id');
    let request;
    if(!open && location && roomOk && category) request=await requests.insertRequest(t,{
      reporter_id:await systemActor(t),maintenance_type:'preventive',reporting_source:'scheduled',priority:p.priority,
      category_id:p.category_id,asset_id:asset.id,building_id:asset.building_id,room_id:asset.room_id,
      title:p.title,description:[p.description,p.instructions].filter(Boolean).join('\n\n')});
    await t(occurrences).insert({plan_id:p.id,scheduled_date:p.due,disposition:request?'generated':'skipped',
      request_id:request?.id,checklist:typeof p.checklist==='string'?p.checklist:JSON.stringify(p.checklist),instructions:p.instructions});
    const next=nextDate(p.anchor,p.recurrence_unit,p.recurrence_interval,today);
    await t(plans).where({id:p.id}).update({next_date:next,status:next?'active':'finished'});
  }).catch(error=>failures.push(error));
  // Select only undelivered items per coordinator, so an old notified row cannot starve later rows.
  for(const [event,query] of [
    ['preventive_upcoming',db(plans+' as p').where({'p.status':'active'}).where('p.next_date',tomorrow)
      .select(db.raw("CONCAT('upcoming:',p.id,':',p.next_date) as delivery_key"),db.raw('NULL as request_id'))],
    ['preventive_overdue',db(occurrences+' as o').join('maintenance_requests as r','r.id','o.request_id')
      .where('o.scheduled_date','<',today).whereNotIn('r.status',['closed','rejected'])
      .select(db.raw("CONCAT('overdue:',o.id) as delivery_key"),'r.id as request_id')]
  ]) {
    const deliveries=await db.from(query.as('items')).crossJoin('user_roles as ur').join('roles as role','role.id','ur.role_id')
      .join('users as u','u.id','ur.user_id').where({'role.code':'coordinator','u.is_active':1})
      .whereNotExists(function(){this.select(1).from('notifications as n').whereRaw('n.user_id=u.id AND n.deduplication_key=items.delivery_key')})
      .select('u.id as user_id','items.request_id','items.delivery_key').limit(100);
    if(deliveries.length) await db('notifications').insert(deliveries.map(r=>({user_id:r.user_id,request_id:r.request_id,portal:'coordinator',event_type:event,deduplication_key:r.delivery_key}))).onConflict().ignore();
  }
  if(failures.length)throw failures[0];
}
export function startPreventiveWorker() {
  let stopped=false,timer,inFlight;
  const interval=Math.max(5000,Number(process.env.PREVENTIVE_INTERVAL_MS)||60000);
  function tick(){inFlight=processDue().catch(e=>console.error('Preventive worker:',e.code||e.name)).finally(()=>{if(!stopped)timer=setTimeout(tick,interval)});}
  tick();
  return async()=>{stopped=true;clearTimeout(timer);await inFlight;};
}
