import http from 'k6/http';
import {check,sleep,fail} from 'k6';

const base=(__ENV.BENCH_ORIGIN||'http://127.0.0.1:3000').replace(/\/$/,'');
const local=/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base);
if(!local && (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(base)||__ENV.CONFIRM_REMOTE_ORIGIN!==base))
  throw Error('Remote runs require explicit confirmation of the exact HTTPS staging origin.');
const scenario=__ENV.BENCH_WORKLOAD||'smoke';
const profiles=['smoke','authentication','reporting','retrieval','coordinator','technician','notifications','analytics','mixed'];
if(!profiles.includes(scenario))throw Error('Choose a documented workload.');
const vus=Number(__ENV.BENCH_VUS||1);
if(![1,5,10,25,50].includes(vus))throw Error('Unsupported load stage.');
if(vus>1 && __ENV.CONFIRM_VUS!==String(vus))throw Error('Confirm this load stage explicitly.');
const thresholds={checks:['rate==1'],http_req_failed:['rate<0.01']};
if(scenario!=='analytics')thresholds['http_req_duration{class:standard}']=['p(95)<500'];
if(['analytics','mixed'].includes(scenario))thresholds['http_req_duration{class:analytics}']=['p(95)<1000'];
export const options={vus,iterations:vus*2,noCookiesReset:true,maxRedirects:0,thresholds};
const endpoints={retrieval:['campus_member','/maintenance-requests?limit=10'],coordinator:['coordinator','/maintenance-requests?status=submitted&limit=10'],
  technician:['technician','/work-records?scope=active&limit=10'],notifications:['campus_member','/notifications?limit=10'],
  analytics:['coordinator','/reports/maintenance/preview'],reporting:['campus_member','/maintenance-requests']};
let signedRole;
function login(role){
  const prefix='BENCH_'+role.toUpperCase()+'_';
  const email=__ENV[prefix+'EMAIL'],password=__ENV[prefix+'PASSWORD'];
  if(!email || !password || __ENV.CONFIRM_SYNTHETIC!=='yes')throw Error('Provide dedicated synthetic benchmark credentials and confirm the fixture dataset.');
  const response=http.post(base+'/api/auth/login',JSON.stringify({email,password}),{headers:{'Content-Type':'application/json'},tags:{class:'standard'}});
  if(!check(response,{'synthetic login accepted':r=>r.status===200}))fail('Login failed');
  signedRole=role;
}
export default function(){
  let mode=scenario;
  if(mode==='mixed'){const mix=['retrieval','technician','notifications','analytics','coordinator'];mode=mix[(__VU+__ITER)%mix.length]}
  if(mode==='smoke'){check(http.get(base+'/api/health',{tags:{class:'standard'}}),{'healthy':r=>r.status===200 && r.json('data.status')==='ok'});}
  else if(mode==='authentication'){login('campus_member');check(http.post(base+'/api/auth/logout',null,{tags:{class:'standard'}}),{'logout accepted':r=>r.status===200});signedRole=null;}
  else{
    const [role,path]=endpoints[mode];if(signedRole!==role)login(role);
    const params={headers:{'X-Campus-Role':role,'Content-Type':'application/json'},tags:{class:mode==='analytics'?'analytics':'standard'}};
    if(mode==='reporting'){
      if(__ENV.CONFIRM_WRITES!=='yes' || !Number(__ENV.BENCH_BUILDING_ID) || !Number(__ENV.BENCH_CATEGORY_ID))throw Error('Confirm writes and supply active fixture IDs.');
      const body={building_id:Number(__ENV.BENCH_BUILDING_ID),category_id:Number(__ENV.BENCH_CATEGORY_ID),title:'BENCH synthetic maintenance request',description:'Dedicated benchmark dataset.'};
      check(http.post(base+'/api'+path,JSON.stringify(body),params),{'fixture submitted':r=>r.status===201 && r.json('data.status')==='submitted'});
    }else check(http.get(base+'/api'+path,params),{'authorized result':r=>r.status===200 && r.json('data')!=null});
  }
  sleep(2+Math.random()*2);
}
