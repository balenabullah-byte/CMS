import {withTestApi} from './test-api.mjs';
import assert from 'node:assert/strict';

const live=process.env.DB_NAME||'cms_maintenance';
await withTestApi(async()=>{
  const {default:db}=await import('../connection.js');
  const sandbox=process.env.DB_NAME;
  assert.notEqual(live,sandbox);
  const sections=[
    ['TABLES','TABLE_SCHEMA',['TABLE_NAME','TABLE_TYPE','ENGINE']],
    ['COLUMNS','TABLE_SCHEMA',['TABLE_NAME','COLUMN_NAME','COLUMN_TYPE','IS_NULLABLE','COLUMN_DEFAULT','EXTRA','GENERATION_EXPRESSION']],
    ['STATISTICS','TABLE_SCHEMA',['TABLE_NAME','INDEX_NAME','NON_UNIQUE','SEQ_IN_INDEX','COLUMN_NAME']],
    ['KEY_COLUMN_USAGE','TABLE_SCHEMA',['TABLE_NAME','COLUMN_NAME','REFERENCED_TABLE_NAME','REFERENCED_COLUMN_NAME','ORDINAL_POSITION']],
    ['CHECK_CONSTRAINTS','CONSTRAINT_SCHEMA',['TABLE_NAME','CHECK_CLAUSE']],
    ['REFERENTIAL_CONSTRAINTS','CONSTRAINT_SCHEMA',['TABLE_NAME','REFERENCED_TABLE_NAME','UPDATE_RULE','DELETE_RULE']],
    ['TRIGGERS','TRIGGER_SCHEMA',['TRIGGER_NAME','EVENT_MANIPULATION','ACTION_TIMING','ACTION_STATEMENT']],
    ['VIEWS','TABLE_SCHEMA',['TABLE_NAME','VIEW_DEFINITION']]
  ];
  const mismatches=[];
  for(const [table,key,columns] of sections){
    async function read(schema){
      const rows=await db('information_schema.'+table).where(key,schema).select(columns);
      return rows.map(r=>JSON.stringify(Object.values(r).map(v=>typeof v==='string'?v.replaceAll(schema,'SCHEMA').replace(/\s+/g,' ').trim():v))).sort();
    }
    const [actual,expected]=await Promise.all([read(live),read(sandbox)]);
    const difference=actual.filter(x=>!expected.includes(x)).concat(expected.filter(x=>!actual.includes(x)));
    if(difference.length || actual.length!==expected.length){
      mismatches.push(table);
      console.log(table,'live',actual.length,'canonical',expected.length,'differences',difference.slice(0,10));
    }else console.log(table,actual.length,'match');
  }
  assert.deepEqual(mismatches,[]);
});
