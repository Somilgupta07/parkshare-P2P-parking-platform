import { Router } from 'express';
import adminRoutes from './modules/admin/admin.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import bookingRoutes from './modules/bookings/bookings.routes.js';
import hostRoutes from './modules/host/host.routes.js';
import kycRoutes from './modules/kyc/kyc.routes.js';
import listingsRoutes from './modules/listings/listings.routes.js';
import paymentRoutes from './modules/payments/payments.routes.js';
import searchRoutes from './modules/search/search.routes.js';
import uploadRoutes from './modules/uploads/uploads.routes.js';
import usersRoutes from './modules/users/users.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/admin', adminRoutes);
router.use('/listings', listingsRoutes);
router.use('/search', searchRoutes);
router.use('/bookings', bookingRoutes);
router.use('/payments', paymentRoutes);
router.use('/host', hostRoutes);
router.use('/kyc', kycRoutes);
router.use('/uploads', uploadRoutes);

export default router;
