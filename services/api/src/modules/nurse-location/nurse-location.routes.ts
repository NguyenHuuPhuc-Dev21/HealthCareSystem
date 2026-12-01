/** Routes for nurse-location (mounted at /api/v1). Contract: docs/api/nurse-location.api.md */
import { Router } from 'express';
import { asyncHandler, authGuard } from '../../core/middleware';
import type { NurseLocationService } from './nurse-location.service';

export function createNurseLocationRouter(service: NurseLocationService): Router {
  const router = Router();

  // Customer of the booking, its nurse or an Admin — checked in the service (others get 404).
  router.get(
    '/bookings/:id/nurse-location',
    authGuard,
    asyncHandler(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await service.forBooking(req.user!, String(req.params.id)) });
    }),
  );

  return router;
}
