
import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { requireFeature } from '../middleware/entitlementMiddleware.js';
import * as c from '../controllers/coreController.js';

const r = Router();

// ==========================================
// DASHBOARD AND ANALYTICS
// ==========================================

r.get('/dashboard', protect, c.dashboard);
r.get('/analytics', protect, requireFeature('analytics'), c.analytics);

// ==========================================
// SUBSCRIPTION
// ==========================================

r.get('/subscription/plans', protect, c.getSubscriptionPlans);
r.get('/subscription/current', protect, c.getCurrentSubscription);

// ==========================================
// CLIENT MANAGEMENT
// ==========================================

r.get('/clients', protect, c.listClients);
r.get('/clients/:id/profile', protect, c.getClientProfile);
r.post('/clients', protect, c.createClient);
r.patch('/clients/:id', protect, c.updateClient);
r.post('/clients/:id/shared-notes-link', protect, c.createSharedNotesLink);

// ==========================================
// CLIENT INTAKE LINKS
// ==========================================

r.post('/clients/:id/intake-link', protect, c.createIntakeLink);

// ==========================================
// PUBLIC INTAKE FORM
// ==========================================

r.get('/public/intake/:token', c.getPublicIntake);
r.post('/public/intake/:token', c.submitPublicIntake);

// ==========================================
// SESSIONS
// ==========================================

r.get('/sessions', protect, c.getSessions);
r.get('/client-packages', protect, c.listClientPackages);
r.post('/sessions', protect, c.bookSession);
r.patch('/sessions/:id/cancel', protect, c.cancelSession);
r.patch('/sessions/:id/complete', protect, c.completeSession);
r.patch('/sessions/:id/retry-follow-up', protect, c.retrySessionFollowUp);

// ==========================================
// AVAILABILITY
// ==========================================

r.get('/availability', protect, c.getAvailability);
r.put('/availability', protect, c.saveAvailability);

// ==========================================
// CLINICAL NOTES
// ==========================================

r.get('/notes', protect, c.listNotes);
r.post('/notes', protect, c.createNote);

// ==========================================
// PAYMENTS
// ==========================================

r.get('/payments', protect, c.listPayments);
r.post('/payments', protect, c.createPayment);
r.post('/payments/demo', protect, c.createDemoPayment);
r.post('/payments/demo/:id/retry-fulfilment', protect, c.retryDemoPaymentFulfilment);

r.post('/payments/razorpay/order', protect, c.createRazorpayPaymentOrder);
r.post('/payments/razorpay/verify', protect, c.verifyRazorpayPayment);

// Mark a pending payment as paid
r.patch('/payments/:id/mark-paid', protect, c.markPaymentPaid);
r.patch('/payments/:id/retry-confirmation', protect, c.retryPaymentConfirmation);

r.get('/payments/:id/invoice', protect, c.invoice);

// ==========================================
// PACKAGES
// ==========================================

r.get('/packages', protect, c.listPackages);
r.post('/packages', protect, c.createPackage);
r.patch('/packages/:id', protect, c.updatePackage);
r.patch('/packages/:id/deactivate', protect, c.deactivatePackage);

// ==========================================
// LEADS
// ==========================================

r.post('/leads/:therapistId', c.createLead);

// ==========================================
// SHARED NOTES
// ==========================================

r.get('/public/shared-notes/:token', c.getPublicSharedNotes);

export default r;
