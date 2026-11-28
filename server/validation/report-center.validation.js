import {J,id} from './common.js';
import {analyticsFilters} from './reporting.validation.js';
import {reportTitles} from '../../shared/report-center.js';
class ReportValidation {
  report={params:J.object({kind:J.string().valid(...Object.keys(reportTitles)).required(),format:J.string().valid('preview','pdf','csv').required()}),
    query:analyticsFilters.keys({asset_category_id:id,asset_id:id,technician_id:id,maintenance_type:J.string().valid('preventive','corrective'),reporting_source:J.string().valid('manual','qr','scheduled')})};
}
export default new ReportValidation();
