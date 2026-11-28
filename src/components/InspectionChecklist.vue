<script setup>
import {reactive,watch} from 'vue'
import {api} from '../lib/api'
import {usePage,useAction} from '../lib/workspace'
import LoadState from './LoadState.vue'
const props=defineProps({assignmentId:[String,Number],editable:Boolean})
const path='/assignments/'+props.assignmentId+'/inspection',draft=reactive({})
const {data,error,loading,refresh}=usePage(signal=>api(path,{signal}))
watch(data,v=>v?.tasks.forEach((item,i)=>{draft[i]={outcome:'not_inspected',observation:'',...v.results.find(r=>r.item_index===i)}}),{flush:'sync'})
const {run,busy,error:failure}=useAction()
function save(i){run(async()=>{
  const saved=await api(path,{method:'PUT',body:{item_index:i,outcome:draft[i].outcome,observation:draft[i].observation}})
  data.value.results=saved.results
})}
</script>
<template><section class="panel"><h2>Inspection checklist</h2><LoadState :loading :error @retry="refresh"><template v-if="data"><p>{{data.instructions}}</p>
<form v-for="(item,i) in data.tasks" @submit.prevent="save(i)"><h3>{{i+1}}. {{item.text}}</h3><small>{{item.required?'Required':'Optional'}}</small>
<label>Result<select :disabled="!editable" v-model="draft[i].outcome"><option v-for="v in ['passed','failed','not_applicable','not_inspected']" :value="v">{{v.replaceAll('_',' ')}}</option></select></label>
<label>Observations<textarea v-model="draft[i].observation" :disabled="!editable" :required="draft[i].outcome!=='passed'" maxlength="2000"/></label>
<button v-if="editable" :disabled="busy">Save result {{i+1}}</button></form></template></LoadState><p role="alert" v-if="failure">{{failure}}</p></section></template>
