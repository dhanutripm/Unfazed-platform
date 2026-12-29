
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
r.post('/sessions', protect, c.bookSession);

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

// Mark a pending payment as paid
r.patch('/payments/:id/mark-paid', protect, c.markPaymentPaid);

r.get('/payments/:id/invoice', protect, c.invoice);

// ==========================================
// PACKAGES
// ==========================================

r.get('/packages', protect, c.listPackages);
r.post('/packages', protect, c.createPackage);

// ==========================================
// LEADS
// ==========================================

r.post('/leads/:therapistId', c.createLead);

// ==========================================
// SHARED NOTES
// ==========================================

r.get('/shared-notes/:therapistId/:clientId', c.sharedNotes);

export default r;
