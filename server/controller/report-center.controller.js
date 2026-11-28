import reports from '../module/report-center.module.js';
import {reportPdf,reportCsv} from '../module/report-export.js';
import {fail} from '../middleware/error.middleware.js';
let active=0;
class ReportCenterController {
  async render(req,res,next) {
    let slot=false;
    try{
      const {params,query}=req.input;
      if(params.format==='pdf'){if(active>=2)fail(429,'PDF export busy. Try again shortly.');active++;slot=true}
      const report=await reports.report(params.kind,query);
      if(params.format==='preview')return res.json({data:report});
      const pdf=params.format==='pdf',content=pdf?await reportPdf(report):reportCsv(report);
      res.attachment(params.kind+'-'+report.generated.slice(0,10)+'.'+params.format).type(pdf?'application/pdf':'text/csv; charset=utf-8').send(content);
    }catch(e){next(e)}finally{if(slot)active--}
  }
}
export default new ReportCenterController();
