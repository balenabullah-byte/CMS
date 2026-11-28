import db from '../connection.js';
import deadlines from './deadline.module.js';
import {dimensions,period,elapsed} from './report-filters.js';
import {fail} from '../middleware/error.middleware.js';
import {campusDay} from './preventive-calendar.js';
import {reportTitles} from '../../shared/report-center.js';
import {plans,occurrences,results} from './preventive.module.js';

const grouped=(rows,key)=>{const counts=new Map();for(const row of rows){const v=row[key]??'Unrecorded';counts.set(v,(counts.get(v)||0)+1)}return [...counts].sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value}))};
const sum=(rows,key)=>{const values=rows.map(r=>r[key]).filter(v=>v!=null);return values.length?values.reduce((a,b)=>a+Number(b),0):null};
const avg=(rows,key)=>{const n=rows.filter(r=>r[key]!=null).length;return n?Math.round(sum(rows,key)/n):null};
function stats(kind,rows) {
  const count=(key,val)=>rows.filter(r=>r[key]===val).length;
  const metrics={},series={};
  if(kind==='maintenance') {
    Object.assign(metrics,{'Requests':rows.length,'Awaiting verification':count('status','completed'),'Verified closed':count('status','closed'),'Rejected':count('status','rejected'),
      'Ever reopened':rows.filter(r=>r.reopened).length,'Mean response minutes':avg(rows,'response_minutes'),'Mean resolution minutes':avg(rows,'resolution_minutes')});
    for(const k of ['status','priority','category','building','room','reporting_source','maintenance_type'])series[k]=grouped(rows,k);
  } else if(kind==='preventive') {
    const verified=rows.filter(r=>r.status==='closed' && r.closed_at);
    const eligible=rows.filter(r=>r.disposition==='generated' && r.status!=='rejected' && (r.scheduled_date<=campusDay() || r.status==='closed'));
    const ontime=verified.filter(r=>campusDay(new Date(r.closed_at))<=r.scheduled_date).length;
    const overdue=rows.filter(r=>r.disposition==='generated' && !['closed','rejected'].includes(r.status) && r.scheduled_date<campusDay());
    Object.assign(metrics,{'Scheduled occurrences':rows.length,'Generated':count('disposition','generated'),'Skipped':count('disposition','skipped'),
      'Cancelled or rejected':count('status','rejected'),'Verified':verified.length,'On time':ontime,'Due or verified':eligible.length,
      'On-time percent':eligible.length?Math.round(100*ontime/eligible.length):null,'Overdue':overdue.length,
      'Assets with overdue inspections':new Set(overdue.map(r=>r.asset_code)).size,'Failed findings':sum(rows,'failed_findings')||0,'Recorded labor minutes':sum(rows,'labor_minutes')});
  } else if(kind==='deadlines'){
    metrics['Requests']=rows.length;metrics['Without policy']=rows.filter(r=>r.response_state==null).length;
    for(const k of ['response','resolution']){series[k]=grouped(rows.filter(r=>r[k+'_state']!=null),k+'_state');const met=count(k+'_state','met'), missed=count(k+'_state','missed');metrics[k+' met percent (observed)']=met+missed?Math.round(100*met/(met+missed)):null}
    series.priority=grouped(rows,'priority');
  } else {
    const completed=rows.filter(r=>r.end_reason==='completed');
    metrics['Distinct requests']=new Set(rows.map(r=>r.request_id)).size;
    metrics['Completed repairs']=completed.length;
    const minutes=sum(completed,'labor_minutes');metrics['Recorded labor hours']=minutes==null?null:Math.round(minutes/60*100)/100;
    if(kind==='technicians'){metrics['Active assignments']=count('end_reason',null);metrics.Reassigned=count('end_reason','reassigned');metrics.Cancelled=count('end_reason','cancelled');metrics['Mean completed repair minutes']=avg(completed,'repair_minutes');series.technician=grouped(rows,'technician')}
    if(kind==='causes'){series.root_cause=grouped(completed,'root_cause');series.category=grouped(completed,'category');series.materials=grouped(completed,'materials_used');
      const unique=[...new Map(rows.map(r=>[r.request_id,r])).values()];series['Equipment reports']=grouped(unique.filter(r=>r.asset_code),'asset_code');series['Repeated issue titles']=grouped(unique,'title').filter(x=>x.value>1)}
  }
  return {metrics,series};
}
class ReportCenter {
  async report(kind,f) {
    const pm=kind==='preventive', assignment=['technicians','assets','causes'].includes(kind);
    const q=pm?db(occurrences+' as o').join(plans+' as p','p.id','o.plan_id').leftJoin('maintenance_requests as r','r.id','o.request_id'):db('maintenance_requests as r');
    q.leftJoin('assets as e','e.id',pm?'p.asset_id':'r.asset_id').leftJoin('buildings as b','b.id','r.building_id')
      .leftJoin('rooms as rm','rm.id','r.room_id').leftJoin('maintenance_categories as c','c.id','r.category_id');
    dimensions(q,f);
    if(f.asset_id)q.where('e.id',f.asset_id);
    if(f.asset_category_id)q.where('e.asset_category_id',f.asset_category_id);
    for(const k of ['maintenance_type','reporting_source'])if(f[k])q.where('r.'+k,f[k]);
    if(f.technician_id && !assignment)q.whereIn('r.id',db('work_assignments').where({technician_id:f.technician_id}).select('request_id'));
    if(assignment){
      q.leftJoin('work_assignments as a','a.request_id','r.id').leftJoin('users as tech','tech.id','a.technician_id');
      if(f.technician_id)q.where('a.technician_id',f.technician_id);
      if(kind==='technicians')q.whereNotNull('a.id');
      if(kind==='causes')q.where('a.end_reason','completed');
      if(kind==='assets')q.whereNotNull('e.id');
    }
    period(q,pm?'o.scheduled_date':kind==='technicians'?'a.assigned_at':kind==='causes'?'a.completed_at':'r.created_at',f);
    q.select('r.id as request_id','r.title','r.status','r.priority','c.name as category','b.name as building','rm.room_code as room','r.maintenance_type','r.reporting_source');
    if(assignment)q.select('e.asset_code','a.id as assignment_id','tech.full_name as technician','a.end_reason','a.assigned_at','a.completed_at','a.labor_minutes','a.root_cause','a.materials_used',db.raw(elapsed+' as repair_minutes'));
    if(kind==='assets')q.leftJoin('asset_categories as ac','ac.id','e.asset_category_id').leftJoin('buildings as cb','cb.id','e.building_id').leftJoin('rooms as cr','cr.id','e.room_id')
      .leftJoin(occurrences+' as o','o.request_id','r.id').select('e.name as equipment','ac.name as asset_category','e.operational_status','cb.name as current_building','cr.room_code as current_room',
        db.raw("DATE_FORMAT(e.warranty_expires_at,'%Y-%m-%d') as warranty_expires"),'o.plan_id','a.completion_note');
    if(kind==='maintenance')q.select('r.created_at','r.closed_at',db.raw("EXISTS(SELECT 1 FROM request_history h WHERE h.request_id=r.id AND h.new_status='reopened') AS reopened"),
      db.raw('TIMESTAMPDIFF(MINUTE,r.created_at,(SELECT MIN(started_at) FROM work_assignments WHERE request_id=r.id)) as response_minutes'),
      db.raw('TIMESTAMPDIFF(MINUTE,r.created_at,r.closed_at) as resolution_minutes'));
    if(pm)q.select('p.title as plan','p.id as plan_id','o.disposition','e.asset_code','r.closed_at',db.raw("DATE_FORMAT(o.scheduled_date,'%Y-%m-%d') as scheduled_date"),
      db.raw("(SELECT SUM(labor_minutes) FROM work_assignments a WHERE a.request_id=r.id AND a.end_reason='completed') AS labor_minutes"),
      db.raw("(SELECT COUNT(*) FROM ?? cr JOIN work_assignments a ON a.id=cr.assignment_id WHERE a.request_id=r.id AND cr.outcome='failed') AS failed_findings",[results]));
    if(kind==='deadlines')q.leftJoin(deadlines.states().as('d'),'d.request_id','r.id').select('d.response_target_minutes','d.response_due_at','d.response_met_at','d.response_state',
      'd.resolution_target_minutes','d.resolution_due_at','d.resolution_met_at','d.resolution_state');
    const rows=await q.orderBy(pm?'o.id':'r.id','desc').modify(q=>{if(assignment)q.orderBy('a.id')}).limit(501).timeout(10000);
    if(rows.length>500 || Buffer.byteLength(JSON.stringify(rows))>1500000)fail(422,'Narrow the filters. Reports support 500 rows and 1.5 MB of detail.');
    const summary=stats(kind,rows);
    if(pm){
      const current=db(plans+' as p').join('assets as e','e.id','p.asset_id').where('p.status','active');
      for(const key of ['asset_id','category_id','priority'])if(f[key])current.where('p.'+key,f[key]);
      for(const key of ['building_id','room_id','asset_category_id'])if(f[key])current.where('e.'+key,f[key]);
      const totals=await current.count('* as active').select(db.raw('COUNT(CASE WHEN p.next_date > ? THEN 1 END) as upcoming',[campusDay()])).first();
      summary.metrics['Currently active plans']=Number(totals.active);
      summary.metrics['Active plans with a future date']=Number(totals.upcoming);
    }
    return {title:reportTitles[kind],filters:f,generated:new Date().toISOString(),timezone:process.env.CAMPUS_TIME_ZONE||'Asia/Baghdad',
      columns:Object.keys(rows[0]||{request_id:0,title:''}),...summary,rows};
  }
}
export default new ReportCenter();
