<script setup>
import {ref,watch} from 'vue'
import {api} from '../lib/api'
import {assetOptions} from '../lib/assets'
import {useWorkspace,usePage,useAction} from '../lib/workspace'
import LoadState from '../components/LoadState.vue'
import ReportPager from '../components/ReportPager.vue'
const w=useWorkspace(), tab=ref('plans'), scope=ref(''), page=ref(1), form=ref(null), search=ref('')
const {busy,error:failure,run}=useAction()
const options=usePage(async signal=>({assets:await assetOptions('/assets',{},signal),categories:(await w.catalog()).categories}))
watch([tab,scope,search],()=>{page.value=1})
function selectTab(value){scope.value='';tab.value=value}
const {data,loading,error,refresh}=usePage(signal=>{
  const q=new URLSearchParams({limit:20,offset:(page.value-1)*20})
  if(scope.value)q.set(tab.value==='plans'?'status':'scope',scope.value)
  if(search.value && tab.value==='plans')q.set('search',search.value)
  return api('/preventive/'+tab.value+'?'+q,{signal})
},()=>[tab.value,scope.value,page.value,search.value])
function edit(p){
  form.value=p?{id:p.id,asset_id:p.asset_id,category_id:p.category_id,title:p.title,description:p.description,instructions:p.instructions,
    priority:p.priority,recurrence_unit:p.recurrence_unit,recurrence_interval:p.recurrence_interval,anchor_date:p.anchor_date,checklist:p.checklist.map(i=>({...i}))}:
    {asset_id:'',category_id:'',title:'',instructions:'',priority:'normal',recurrence_unit:'month',recurrence_interval:1,anchor_date:'',checklist:[{text:'',required:true}]}
}
function save(){run(async()=>{const {id,...body}=form.value;await api('/preventive/plans'+(id?'/'+id:''),{method:id?'PUT':'POST',body});form.value=null;await refresh()})}
function status(p,value){if(value==='archived' && !confirm('Archive this plan permanently?'))return
run(async()=>{await api('/preventive/plans/'+p.id+'/status',{method:'PATCH',body:{status:value}});await refresh()})}
function corrective(row){run(async()=>{const r=await api('/preventive/occurrences/'+row.id+'/corrective',{method:'POST',body:{}});w.notice='Corrective request #'+r.id;await refresh()})}
</script>
<template><div class="stack"><section class="panel"><div class="split"><h2>Preventive maintenance</h2><button v-if="w.has('coordinator')" class="primary" @click="edit()">New plan</button></div>
<div class="actions"><button @click="selectTab('plans')">Plans and upcoming dates</button><button @click="selectTab('agenda')">Inspection agenda</button></div></section>
<form v-if="form" class="panel narrow" @submit.prevent="save"><h2>{{form.id?'Edit plan':'Create plan'}}</h2>
<LoadState :loading="options.loading.value" :error="options.error.value" @retry="options.refresh"><template v-if="options.data.value">
<label>Equipment<select v-model="form.asset_id" :disabled="!!form.id" required><option disabled value="">Select equipment</option><option v-for="a in options.data.value.assets.filter(a=>a.operational_status!=='retired')" :value="a.id">{{a.asset_code}} · {{a.name}}</option></select></label>
<label>Maintenance category<select required v-model="form.category_id"><option disabled value="">Select category</option><option v-for="c in options.data.value.categories.filter(c=>c.is_active)" :value="c.id">{{c.name}}</option></select></label>
<label>Plan title<input v-model.trim="form.title" required maxlength="150"></label><label>Description<textarea v-model="form.description" maxlength="4000"/></label><label>Maintenance instructions<textarea required v-model="form.instructions" maxlength="8000"/></label>
<label>Priority<select v-model="form.priority"><option v-for="s in ['low','normal','high']">{{s}}</option></select></label>
<div class="form-pair"><label>First scheduled date<input type="date" required v-model="form.anchor_date"></label><label>Recurrence<select v-model="form.recurrence_unit"><option v-for="s in ['once','day','week','month','year']">{{s}}</option></select></label></div>
<label v-if="form.recurrence_unit!=='once'">Interval<input type="number" min="1" max="365" required v-model.number="form.recurrence_interval"></label>
<h3>Inspection checklist</h3><div v-for="(item,i) in form.checklist"><label>Task {{i+1}}<input required maxlength="500" v-model="item.text"></label>
<label><input type="checkbox" v-model="item.required"> Required</label><button type="button" v-if="form.checklist.length>1" @click="form.checklist.splice(i,1)">Remove task {{i+1}}</button></div>
<div class="actions"><button type="button" @click="form.checklist.push({text:'',required:true})" :disabled="form.checklist.length>=50">Add task</button><button class="primary" :disabled="busy">Save plan</button><button type="button" @click="form=null">Cancel</button></div></template></LoadState></form>
<section class="panel"><div class="toolbar"><label v-if="tab==='plans'">Search plans<input type="search" v-model="search"></label><label>Show<select v-model="scope"><option value="">All</option><option v-for="s in tab==='plans'?['active','paused','archived','finished']:['overdue','completed']">{{s}}</option></select></label></div>
<LoadState :loading :error @retry="refresh"><template v-if="data"><p v-if="!data.rows.length">No matching {{tab==='plans'?'plans':'inspections'}}.</p>
<article v-for="p in data.rows" :key="p.id" class="listrow"><div><strong>{{p.title}}</strong><p>{{p.asset_code || p.scheduled_date}} · {{p.status || p.disposition}}<template v-if="p.next_date"> · Next {{p.next_date}}</template></p>
<RouterLink v-if="p.request_id && w.has('coordinator')" :to="w.path('/requests/'+p.request_id)">Request #{{p.request_id}}</RouterLink></div>
<div v-if="w.has('coordinator')" class="actions"><template v-if="tab==='plans' && p.status!=='archived'"><button @click="edit(p)">Edit</button><button v-if="['active','paused'].includes(p.status)" @click="status(p,p.status==='active'?'paused':'active')">{{p.status==='active'?'Pause':'Resume'}}</button><button @click="status(p,'archived')">Archive</button></template>
<button v-if="tab==='agenda' && ['completed','closed'].includes(p.status) && !p.corrective_request_id" @click="corrective(p)">Create corrective follow-up</button><RouterLink v-if="p.corrective_request_id" :to="w.path('/requests/'+p.corrective_request_id)">Follow-up #{{p.corrective_request_id}}</RouterLink></div></article>
<ReportPager :page :total="data.total" @go="page=$event"/></template></LoadState></section><p role="alert" class="error" v-if="failure">{{failure}}</p></div></template>
