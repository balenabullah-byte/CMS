<script setup>
import {computed,reactive,ref,watch} from 'vue'
import {api} from '../lib/api'
import {useWorkspace,usePage,useAction} from '../lib/workspace'
import {assetOptions} from '../lib/assets'
import {reportTitles} from '../../shared/report-center'
import {requestStates} from '../../shared/maintenance'
import LoadState from '../components/LoadState.vue'
import ReportPager from '../components/ReportPager.vue'
const w=useWorkspace(),kind=ref('maintenance'),page=ref(1),form=reactive({}),applied=ref('')
const catalogs=usePage(async signal=>({...await w.catalog(),assets:await assetOptions('/assets',{},signal),
  assetCategories:await assetOptions('/asset-categories',{},signal)}))
const path=computed(()=>'/reports/'+kind.value+'/')
const {data,error,loading,refresh}=usePage(signal=>api(path.value+'preview?'+applied.value,{signal}),()=>[kind.value,applied.value])
watch([kind,applied],()=>{page.value=1})
const {run,busy,error:failure}=useAction()
function apply(){applied.value=new URLSearchParams(Object.entries(form).filter(([,v])=>v)).toString()}
function download(format){run(async()=>{
  const blob=await api(path.value+format+'?'+applied.value,{download:true}),url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url;a.download=kind.value+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
})}
const title=k=>k.replaceAll('_',' ')
</script>
<template><div class="stack"><form class="panel" @submit.prevent="apply"><label>Report<select aria-label="Report" v-model="kind"><option v-for="(name,key) in reportTitles" :value="key">{{name}}</option></select></label>
<div class="toolbar"><label>From<input type="date" v-model="form.from" :max="form.to"/></label><label>To<input type="date" v-model="form.to" :min="form.from"/></label></div>
<details><summary>Report filters</summary><div class="toolbar"><label>Building<select v-model="form.building_id" @change="form.room_id=''"><option value="">All buildings</option><option v-for="b in catalogs.data.value?.buildings" :value="b.id">{{b.name}}</option></select></label>
<label>Room<select v-model="form.room_id"><option value="">All rooms</option><option v-for="r in catalogs.data.value?.rooms.filter(r=>!form.building_id || r.building_id===form.building_id)" :value="r.id">{{r.room_code}}</option></select></label>
<label>Asset<select v-model="form.asset_id"><option value="">All equipment</option><option v-for="a in catalogs.data.value?.assets" :value="a.id">{{a.asset_code}} · {{a.name}}</option></select></label>
<label>Asset category<select v-model="form.asset_category_id"><option value="">All</option><option v-for="c in catalogs.data.value?.assetCategories" :value="c.id">{{c.name}}</option></select></label>
<label>Maintenance category<select v-model="form.category_id"><option value="">All</option><option v-for="c in catalogs.data.value?.categories" :value="c.id">{{c.name}}</option></select></label>
<label v-for="(values,key) in {priority:['low','normal','high'],status:requestStates,maintenance_type:['corrective','preventive'],reporting_source:['manual','qr','scheduled']}">{{title(key)}}<select v-model="form[key]"><option value="">All</option><option v-for="v in values">{{v}}</option></select></label>
<label>Technician account ID<input type="number" min="1" v-model="form.technician_id"></label></div></details>
<button class="primary">Apply filters</button></form>
<LoadState :loading :error @retry="refresh"><template v-if="data"><section class="panel"><div class="split"><h2>{{data.title}}</h2><div class="actions"><button class="secondary" :disabled="busy" @click="download('pdf')">Download PDF</button><button class="secondary" :disabled="busy" @click="download('csv')">Download CSV</button></div></div>
<p v-if="failure" class="error" role="alert">{{failure}}</p><dl class="facts"><template v-for="(value,k) in data.metrics"><dt>{{k}}</dt><dd>{{value??'Unknown'}}</dd></template></dl></section>
<section v-if="Object.keys(data.series).length" class="panel"><h2>Distributions</h2><details v-for="(rows,k) in data.series"><summary>{{title(k)}}</summary><div v-for="r in rows" class="listrow"><span>{{r.label}}</span><b>{{r.value}}</b></div></details></section>
<section class="panel"><h2>Detailed records</h2><p v-if="!data.rows.length">No records match these filters.</p><template v-else><div style="overflow:auto;max-width:100%" tabindex="0" aria-label="Report details"><table><thead><tr><th v-for="c in data.columns">{{title(c)}}</th></tr></thead><tbody><tr v-for="r in data.rows.slice((page-1)*20,page*20)"><td v-for="c in data.columns">{{r[c]??'—'}}</td></tr></tbody></table></div><ReportPager :total="data.rows.length" :page @go="page=$event"/></template></section></template></LoadState></div></template>
