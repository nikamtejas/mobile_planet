import { Router } from 'express';
import { checkServiceability } from '../services/serviceability.service';

export const serviceabilityRouter = Router();

/** GET /api/serviceability/:pincode — stubbed courier check (public). */
serviceabilityRouter.get('/:pincode', (req, res) => {
  res.json({ data: checkServiceability(req.params.pincode) });
});
