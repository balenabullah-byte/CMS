import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
import {withTestApi} from './test-api.mjs';

await withTestApi(async(_,password)=>{
  const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'production',PORT:String(port),
    COOKIE_SECURE:'false',API_BIND_HOST:'127.0.0.1',CMS_PUBLIC_BASE_URL:'https://campus.example.test'},stdio:['ignore','pipe','pipe']});
  const exit=once(child,'exit');let stderr='';
  child.stderr.on('data',b=>{stderr+=b});
  try{
    const base='http://127.0.0.1:'+port;
    let ready=false;
    for(let i=0;i<100;i++){if(child.exitCode!=null)break;try{if((await fetch(base+'/api/health')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
    assert.ok(ready,'Production entry point did not become healthy. '+stderr.replaceAll(password,'[redacted]').slice(0,1400));
    assert.equal((await fetch(base+'/api/ready')).status,200);
    for(const path of ['/','/coordinator/reports','/assets/1','/scan/test']){
      const res=await fetch(base+path,{headers:{Accept:'text/html'}});assert.equal(res.status,200);
      assert.ok((await res.text()).includes('id="app"'));assert.ok(res.headers.has('Content-Security-Policy'));
    }
    assert.equal((await fetch(base+'/api/nonexistent')).status,404);
    const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'admin@example.test',password})});
    assert.equal(res.status,200);const cookie=res.headers.getSetCookie().at(-1);for(const flag of ['Secure','HttpOnly','SameSite=Strict'])assert.ok(cookie.includes(flag));
    assert.ok(!(await res.text()).includes('password_hash'));
    assert.equal(stderr,'');
    console.log('Production startup, health, Vue deep links, API 404, headers and secure session verified.');
  }finally{child.kill('SIGTERM');await exit;}
});
