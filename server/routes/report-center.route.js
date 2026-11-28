import {Router} from 'express';
import auth from '../middleware/auth.middleware.js';
import allow from '../middleware/role.middleware.js';
import validate from '../middleware/validate.middleware.js';
import v from '../validation/report-center.validation.js';
import c from '../controller/report-center.controller.js';
const r=Router();
r.get('/reports/:kind/:format',auth,allow('admin','coordinator'),validate(v.report),c.render);
export default r;
