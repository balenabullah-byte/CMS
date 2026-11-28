import './environment.js';
import express from 'express';
import knex from './connection.js';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {access,mkdir,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {relative,isAbsolute,sep} from 'node:path';
import {publicOrigin} from './config/public-origin.js';
import errorHandler from './middleware/error.middleware.js';
import { limit } from './middleware/rate.middleware.js';
import buildingRoutes from './routes/building.route.js';
import roomRoutes from './routes/room.route.js';
import categoryRoutes from './routes/category.route.js';
import userRoutes from './routes/user.route.js';
import roleRoutes from './routes/role.route.js';
import authRoutes from './routes/auth.route.js';
import skillRoutes from './routes/skill.route.js';
import maintenanceRoutes from './routes/maintenance.route.js';
import assignmentRoutes from './routes/assignment.route.js';
import reportingRoutes from './routes/reporting.route.js';
import operations from './routes/operations.route.js';
import assetRoutes from './routes/asset.route.js';
import qrRoutes from './routes/qr.route.js';
import preventiveRoutes from './routes/preventive.route.js';
import reportCenterRoutes from './routes/report-center.route.js';
import {startPreventiveWorker} from './module/preventive-worker.js';

import deadlines from './module/deadline.module.js';
export const app = express();
app.disable('x-powered-by');
const production=process.env.NODE_ENV==='production';
if(process.env.TRUST_PROXY_CIDRS) app.set('trust proxy',process.env.TRUST_PROXY_CIDRS.split(',').map(value=>value.trim()));
app.use((req,res,next)=>{
  res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'});
  if(production)res.set({'Strict-Transport-Security':'max-age=31536000','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"});
  next();
});
app.use('/api', limit(1000, 'api'), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.headers['sec-fetch-site'] === 'cross-site' && !['GET','HEAD','OPTIONS'].includes(req.method)) return res.status(403).json({ error: 'Cross-site write denied' });
  next();
}, express.json({ limit: '64kb' }));
app.get('/api/health', (req, res) => res.json({ data: { status: 'ok' } }));
app.get('/api/ready',async(req,res)=>{
  try{await knex.raw('SELECT 1');res.json({data:{status:'ready'}})}
  catch{res.status(503).json({error:'Database unavailable'})}
});
app.use('/api', reportCenterRoutes, preventiveRoutes, qrRoutes, assetRoutes, operations, reportingRoutes, buildingRoutes, roomRoutes, categoryRoutes, userRoutes, roleRoutes, authRoutes, skillRoutes, maintenanceRoutes, assignmentRoutes);
app.use('/api',(req, res) => res.status(404).json({ error: 'Endpoint not found' }));
if(production){
  const dist=fileURLToPath(new URL('../dist/',import.meta.url));
  app.use(express.static(dist,{index:false}));
  app.get('/{*path}',(req,res,next)=>{
    if(!req.accepts('html') || /\.[^/]+$/.test(req.path))return next();
    res.set('Cache-Control','no-cache').sendFile('index.html',{root:dist});
  });
}
app.use((req,res)=>res.status(404).json({error:'Page unavailable'}));
app.use(errorHandler);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DB_USER || !process.env.SESSION_DIR) throw new Error('Configure DB_USER and SESSION_DIR in server/.env');
  if(production){
    publicOrigin();
    const dist=fileURLToPath(new URL('../dist/',import.meta.url));
    await access(new URL('../dist/index.html',import.meta.url));
    await mkdir(process.env.SESSION_DIR,{recursive:true,mode:0o700});
    const sessionPath=relative(await realpath(dist),await realpath(process.env.SESSION_DIR));
    if(sessionPath!=='..' && !sessionPath.startsWith('..'+sep) && !isAbsolute(sessionPath))throw Error('Use private storage outside the frontend directory for sessions');
    await access(process.env.SESSION_DIR,constants.W_OK);
    await knex('maintenance_requests as r').leftJoin('qr_codes as q','q.id','r.qr_code_id')
      .leftJoin('preventive_maintenance_occurrences as o','o.request_id','r.id')
      .leftJoin('preventive_maintenance_plans as p','p.id','o.plan_id').select('r.maintenance_type','p.next_date').limit(0);
  }
  const port = Number(process.env.PORT || 3000);
  await knex.raw('SELECT 1');
  let stopped=false, timer,deadlineRun;
  async function tick(){
    try { deadlineRun=deadlines.process(); await deadlineRun; } catch(error){console.error('Deadline worker:',error.code || error.name);}
    if(!stopped) timer=setTimeout(tick,Math.max(1000,Number(process.env.DEADLINE_INTERVAL_MS)||60000));
  }
  tick();
  const stopPreventive=startPreventiveWorker();
  const server=app.listen(port, process.env.API_BIND_HOST || (production?'0.0.0.0':'127.0.0.1'), () => console.log('Campus API listening on port', port));
  const shutdown=()=>{stopped=true;clearTimeout(timer);const worker=stopPreventive();server.close(async()=>{await Promise.allSettled([worker,deadlineRun]);await knex.destroy()});};
  process.once('SIGTERM',shutdown);
  process.once('SIGINT',shutdown);
}
