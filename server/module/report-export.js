import PDFDocument from 'pdfkit';
import {csv} from '../controller/reporting.controller.js';
import {fail} from '../middleware/error.middleware.js';
const label=s=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
function display(value,zone) {
  if(value==null)return '—';
  if(value instanceof Date)return new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(value);
  return String(value);
}
export function reportCsv(report){
  // One consistent rectangular schema accommodates summaries, distributions and detail.
  const values=[];
  const add=(section,metric,value,data={})=>values.push({section,metric,value,...Object.fromEntries(report.columns.map(k=>[k,data[k] instanceof Date?data[k].toISOString():data[k]??'']))});
  for(const [k,v] of Object.entries(report.metrics))add('Summary',k,v);
  for(const [k,rows] of Object.entries(report.series))for(const row of rows)add(k,row.label,row.value);
  for(const row of report.rows)add('Detail','','',row);
  return '\uFEFF'+csv(values);
}
export async function reportPdf(report) {
  const pdf=new PDFDocument({size:'A4',layout:'landscape',margin:32,autoFirstPage:false,info:{Title:report.title,Author:'Campus Resource Hub'}});
  const chunks=[];let bytes=0,pages=0,y=0,heading='';
  const started=Date.now();
  const done=new Promise((resolve,reject)=>{pdf.on('data',buf=>{bytes+=buf.length;if(bytes<=8e6)chunks.push(buf);else pdf.destroy(new Error('Export size limit exceeded'))});
    pdf.once('end',()=>resolve(Buffer.concat(chunks)));pdf.once('error',reject)});
  done.catch(()=>{});
  const width=774,left=34,bottom=546;
  function page(){
    if(++pages>150 || Date.now()-started>12000)fail(422,'Narrow the report for PDF export.');
    pdf.addPage();pdf.fillColor('#173459').font('Helvetica-Bold').fontSize(11).text(process.env.CAMPUS_BRAND_NAME||'Campus Resource Hub',left,22);
    pdf.fontSize(18).text(report.title,left,41);
    pdf.font('Helvetica').fontSize(9).fillColor('#435263').text('Campus Resource Hub  |  '+new Date(report.generated).toLocaleString('en-GB',{timeZone:report.timezone})+'  '+report.timezone,left,66);
    pdf.fontSize(8).text('Confidential · Internal campus operations',left,564,{lineBreak:false});pdf.text('Page '+pages,744,564,{lineBreak:false});y=88;
    if(heading){pdf.font('Helvetica-Bold').fontSize(11).text(heading,left,y);y+=22}
  }
  function table(section,headers,rows){
    heading=section;
    if(y>bottom-65)page();else{pdf.font('Helvetica-Bold').fontSize(11).fillColor('#173459').text(section,left,y);y+=21}
    const cell=width/headers.length;
    function header(){
      pdf.rect(left,y,width,22).fill('#e3ebf3');pdf.fillColor('#18314d').font('Helvetica-Bold').fontSize(8);
      headers.forEach((s,i)=>pdf.text(label(s),left+i*cell+4,y+5,{width:cell-8,height:18}));y+=22;
    }
    header();pdf.font('Helvetica').fontSize(8);
    for(const row of rows){
      // Split long cells across pages without dropping any text.
      const columns=row.map(value=>{
        const lines=[];let line='';
        for(const char of display(value,report.timezone)){
          if(char==='\n' || pdf.widthOfString(line+char)>cell-10){lines.push(line);line=''}
          if(char!=='\n' && char!=='\r')line+=char;
        }lines.push(line);return lines;
      });
      const lines=Math.max(...columns.map(c=>c.length));
      for(let offset=0;offset<lines;){
        if(y+15>bottom){page();header();pdf.font('Helvetica').fontSize(8)}
        const n=Math.min(lines-offset,Math.floor((bottom-y-4)/10)||1);
        columns.forEach((col,i)=>col.slice(offset,offset+n).forEach((s,j)=>pdf.fillColor('#1f2933').text(s,left+i*cell+4,y+2+j*10,{lineBreak:false})));
        y+=n*10+4;offset+=n;
      }
      pdf.moveTo(left,y).lineTo(left+width,y).strokeColor('#d6dfe7').stroke();
    }
    y+=12;
  }
  try{
    page();
    const filters=Object.entries(report.filters).map(([k,v])=>label(k)+' '+v).join('   ·   ')||'All dates and resources';
    pdf.fontSize(9).text(filters,left,y,{width});y=pdf.y+14;
    table('Summary',['measure','value'],Object.entries(report.metrics));
    for(const [k,rows] of Object.entries(report.series))if(rows.length)table(label(k),['group','count'],rows.map(r=>[r.label,r.value]));
    if(!report.rows.length)table('Detail',['result'],[['No matching records']]);
    else {
      const identifiers=['request_id','assignment_id'].filter(k=>report.columns.includes(k));
      const rest=report.columns.filter(k=>!identifiers.includes(k));
      for(let i=0;i<rest.length;i+=5){const keys=[...identifiers,...rest.slice(i,i+5)];table('Detailed records · '+(1+i/5),keys,report.rows.map(r=>keys.map(k=>r[k])))}
    }
    pdf.end();return await done;
  }catch(e){pdf.destroy();throw e}
}
