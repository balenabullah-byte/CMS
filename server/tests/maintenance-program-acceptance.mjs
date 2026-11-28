import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {reportTitles} from '../../shared/report-center.js';

export async function acceptance({admin,coord,a,b,student,call,origin,base,page,cat,building,oldRoom,newRoom,maintenance,layout}) {
  const {default:db}=await import('../connection.js');
  const {processDue}=await import('../module/preventive-worker.js');
  const {reportPdf}=await import('../module/report-export.js');
  const clock=d=>new Date(d+'T09:00:00Z');
  const planPath='/preventive/plans';
  const asset=await call(admin,'/assets','POST',{name:'TEST air conditioner',building_id:building.id,room_id:oldRoom.id,asset_category_id:cat.id},201);
  const form={asset_id:asset.id,category_id:maintenance.id,title:'TEST AC inspection',description:'Scheduled inspection',instructions:'Check filter and coils',
    priority:'normal',recurrence_unit:'month',recurrence_interval:1,anchor_date:'2024-01-31',checklist:[{text:'Inspect filter',required:true},{text:'Check cover',required:false}]};
  const post=(u,p,data,status=200)=>call(u,p,'POST',data,status);
  await post(admin,planPath,form,403);
  for(const u of [a,b,student])await call(u,planPath,'GET',undefined,403);
  const {id}=await post(coord,planPath,form);
  const plan=planPath+'/'+id;
  await call(coord,plan+'/status','PATCH',{status:'paused'});
  await processDue(clock('2024-01-31'));
  const agenda=async()=>(await call(coord,'/preventive/agenda?plan_id='+id)).rows;
  assert.equal((await agenda()).length,0);
  await call(coord,plan+'/status','PATCH',{status:'active'});
  await db.raw("CREATE TRIGGER test_occurrence_rollback BEFORE INSERT ON preventive_maintenance_occurrences FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fixture rollback'");
  try {
    await assert.rejects(processDue(clock('2024-01-31')));
    assert.equal(await db('maintenance_requests').where({maintenance_type:'preventive'}).first(),undefined);
    assert.equal((await agenda()).length,0);
  } finally {await db.raw('DROP TRIGGER test_occurrence_rollback')}
  await Promise.all([processDue(clock('2024-01-31')),processDue(clock('2024-01-31'))]);
  await processDue(clock('2024-01-31'));
  const [o]=await agenda();assert.equal((await agenda()).length,1);
  const path='/maintenance-requests/'+o.request_id;
  const request=await call(coord,path);
  assert.equal(request.reporting_source,'scheduled');assert.equal(request.maintenance_type,'preventive');
  const system=await db('users').where({id:request.reporter_id}).first();
  assert.equal(system.is_active,0);assert.equal(system.system_identity,'preventive_scheduler');
  await call(coord,plan,'PUT',{...form,checklist:[{text:'Replacement task',required:true}]});
  for(const u of [a,b])await call(u,path,'GET',undefined,404);
  await call(coord,path+'/approve','PATCH',{});
  for(const u of [a,b])await call(u,path,'GET',undefined,404);
  const job=await post(coord,path+'/assignments',{technician_id:a.id},201);
  const assignment='/assignments/'+job.id;
  await call(b,assignment+'/inspection','GET',undefined,404);
  for(const suffix of ['/comments','/attachments','/equipment'])await call(b,path+suffix,'GET',undefined,404);
  const checklist=await call(a,assignment+'/inspection');assert.equal(checklist.tasks[0].text,'Inspect filter');
  await call(a,assignment+'/start','PATCH',{});
  const completion={completion_note:'Serviced filter',root_cause:'routine_service',labor_minutes:25,materials_used:'=synthetic, filter'};
  await call(a,assignment+'/complete','PATCH',completion,409);
  await call(a,assignment+'/inspection','PUT',{item_index:0,outcome:'failed'},400);
  await call(a,assignment+'/inspection','PUT',{item_index:0,outcome:'failed',observation:'Cracked filter'});
  await a.page.goto(origin+'/technician/assignments/'+job.id);
  await a.page.getByRole('heading',{name:'Inspection checklist',exact:true}).waitFor();
  await layout(a.page,'pm-inspection');
  await call(a,assignment+'/complete','PATCH',completion);
  await call(a,assignment+'/inspection','PUT',{item_index:0,outcome:'passed'},409);
  await processDue(clock('2024-02-29'));
  assert.equal((await agenda())[0].disposition,'skipped');
  await call(coord,path+'/close','PATCH',{});
  assert.equal((await call(coord,'/assets/'+asset.id+'/history')).rows[0].labor_minutes,25);
  const next=(await call(coord,planPath)).rows.find(p=>p.id===id);assert.equal(next.next_date,'2024-03-31');
  await post(admin,'/assets/'+asset.id+'/transfer',{building_id:building.id,room_id:newRoom.id,reason:'Test move'});
  const follow='/preventive/occurrences/'+o.id+'/corrective';
  const followup=await post(coord,follow,{});assert.equal((await post(coord,follow,{})).id,followup.id);
  await promisify(execFile)(process.execPath,['--input-type=module','-e',
    "import {processDue} from './server/module/preventive-worker.js';import db from './server/connection.js';try{await processDue(new Date('2024-06-11T09:00Z'))}finally{await db.destroy()}"]);
  await processDue(clock('2024-06-11'));
  const later=(await agenda())[0];assert.equal(later.scheduled_date,'2024-03-31');
  assert.equal((await call(coord,'/maintenance-requests/'+later.request_id)).room_id,newRoom.id);
  assert.equal((await call(coord,path)).room_id,oldRoom.id);
  const audits=await db('audit_logs').where({entity_type:'preventive_plan',entity_id:String(id)});assert.ok(audits.length>=4 && audits.every(e=>e.actor_id===coord.id));
  const notices=await db('notifications').where({request_id:o.request_id,event_type:'submitted'});
  assert.equal(notices.length,1);assert.equal(notices[0].portal,'coordinator');
  await call(coord,'/maintenance-requests/'+later.request_id+'/reject','PATCH',{note:'Fixture complete'});
  await call(coord,'/maintenance-requests/'+followup.id+'/reject','PATCH',{note:'Fixture complete'});
  await post(admin,'/assets/'+asset.id+'/retire',{reason:'Fixture retired'});
  assert.equal((await call(coord,planPath)).rows.find(p=>p.id===id).status,'paused');
  await call(coord,plan+'/status','PATCH',{status:'active'},409);
  await post(coord,planPath,form,409);
  const second=await post(admin,'/assets',{name:'TEST projector inspection',asset_category_id:cat.id,building_id:building.id},201);
  const one=await post(coord,planPath,{...form,title:'TEST one-time projector inspection',asset_id:second.id,recurrence_unit:'once',anchor_date:'2025-01-02'});
  await processDue(clock('2025-01-01'));await processDue(clock('2025-01-01'));await processDue(clock('2025-01-02'));await processDue(clock('2025-02-01'));
  assert.equal((await call(coord,'/preventive/agenda?plan_id='+one.id)).total,1);
  assert.equal((await db('notifications').where({deduplication_key:'upcoming:'+one.id+':2025-01-02'})).length,1);
  await call(coord,planPath+'/'+one.id+'/status','PATCH',{status:'archived'});
  await call(coord,planPath+'/'+one.id+'/status','PATCH',{status:'active'},409);
  await coord.page.goto(origin+'/coordinator/preventive');
  await coord.page.getByText(form.title,{exact:true}).waitFor();await layout(coord.page,'pm-plans');
  await coord.page.getByRole('button',{name:'New plan'}).click();await layout(coord.page,'pm-form');
  await coord.page.getByRole('button',{name:'Cancel',exact:true}).click();
  await coord.page.getByRole('button',{name:'Inspection agenda'}).click();await coord.page.getByText('Request #'+o.request_id,{exact:true}).waitFor();await layout(coord.page,'pm-agenda');

  if(process.env.PROGRAM_ARTIFACTS)await mkdir(process.env.PROGRAM_ARTIFACTS,{recursive:true});
  // Distinct test stage for report preview and downloadable formats.
  for(const kind of Object.keys(reportTitles)){
    const endpoint='/reports/'+kind+'/';
    for(const format of ['preview','pdf','csv'])for(const user of [a,student])await call(user,endpoint+format,'GET',undefined,403);
    const r=await call(coord,endpoint+'preview?asset_id='+asset.id);
    if(process.env.PROGRAM_ARTIFACTS)await writeFile(join(process.env.PROGRAM_ARTIFACTS,kind+'.json'),JSON.stringify(r));
    assert.equal(r.title,reportTitles[kind]);assert.ok(r.rows.length);
    assert.equal((await call(admin,endpoint+'preview?to=1901-01-01')).rows.length,0);
    for(const extension of ['pdf','csv']){
      const resp=await coord.context.request.get(base+endpoint+extension+'?asset_id='+asset.id,{headers:{'X-Campus-Role':'coordinator'}});
      assert.equal(resp.status(),200);
      const content=await resp.body();
      if(process.env.PROGRAM_ARTIFACTS)await writeFile(join(process.env.PROGRAM_ARTIFACTS,kind+'.'+extension),content);
      if(extension==='pdf')assert.ok(content.subarray(0,5).equals(Buffer.from('%PDF-')));
      else {assert.ok(content.toString().includes('"Detail"'));if(kind==='causes')assert.ok(content.toString().includes("'=synthetic, filter"))}
    }
    if(kind==='preventive'){assert.equal(r.metrics['Generated'],2);assert.equal(r.metrics['Skipped'],1);assert.equal(r.metrics['Verified'],1);assert.equal(r.metrics['Failed findings'],1)}
    if(kind==='assets')assert.equal(r.rows.find(row=>row.request_id===o.request_id).labor_minutes,25);
  }
  await coord.page.goto(origin+'/coordinator/reports');await coord.page.getByLabel('Report',{exact:true}).selectOption('preventive');
  await coord.page.getByRole('heading',{name:'Preventive maintenance compliance'}).waitFor();await layout(coord.page,'report-center');
  const download=coord.page.waitForEvent('download');await coord.page.getByRole('button',{name:'Download PDF'}).click();
  assert.equal((await download).suggestedFilename(),'preventive.pdf');
  const sample=await call(admin,'/reports/assets/preview?asset_id='+asset.id);
  const pdf=await reportPdf({...sample,rows:Array.from({length:35},()=>sample.rows[0])});
  assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length>1);
  if(process.env.PROGRAM_ARTIFACTS){await mkdir(process.env.PROGRAM_ARTIFACTS,{recursive:true});await writeFile(join(process.env.PROGRAM_ARTIFACTS,'asset-history-synthetic.pdf'),pdf)}
  const once=(await call(coord,'/preventive/agenda?plan_id='+one.id)).rows[0];
  const oncePath='/maintenance-requests/'+once.request_id;
  await call(coord,oncePath+'/approve','PATCH',{});
  const firstJob=await post(coord,oncePath+'/assignments',{technician_id:a.id},201);
  const first='/assignments/'+firstJob.id;
  await call(a,first+'/start','PATCH',{});
  await call(a,first+'/inspection','PUT',{item_index:0,outcome:'failed',observation:'Fixture first attempt'});
  const replacement=await post(coord,oncePath+'/reassign',{technician_id:b.id,note:'Fixture shift change'},201);
  const secondPath='/assignments/'+replacement.id;
  await call(a,oncePath,'GET',undefined,404);
  await call(a,secondPath+'/inspection','GET',undefined,404);
  await call(b,first+'/inspection','GET',undefined,404);
  assert.equal((await call(a,first+'/inspection')).results[0].observation,'Fixture first attempt');
  assert.equal((await call(b,secondPath+'/inspection')).results.length,0);
  await call(b,secondPath+'/start','PATCH',{});
  await call(b,secondPath+'/inspection','PUT',{item_index:0,outcome:'passed'});
  await call(b,secondPath+'/complete','PATCH',completion);
  await call(coord,oncePath+'/close','PATCH',{});
  await call(coord,oncePath+'/reopen','PATCH',{note:'Fixture second inspection'});
  assert.equal((await call(coord,first+'/inspection')).results[0].outcome,'failed');
  assert.equal((await call(coord,secondPath+'/inspection')).results[0].outcome,'passed');
  console.log('Preventive maintenance and six-report acceptance passed.');
}
