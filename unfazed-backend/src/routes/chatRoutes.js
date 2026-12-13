import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { requireFeature } from '../middleware/entitlementMiddleware.js';

import {
  createChatInvitation,
  listConversations,
  getPublicChatInvitation,
  exchangeChatInvitation,
  getConversationMessages,
  getPublicConversationMessages,
  revokeChatInvitation
} from '../controllers/chatController.js';

const r = Router();

// Therapist routes: Premium subscription required.
r.get(
  '/conversations',
  protect,
  requireFeature('chat'),
  listConversations
);

r.post(
  '/clients/:clientId/chat-invitation',
  protect,
  requireFeature('chat'),
  createChatInvitation
);

r.get(
  '/conversations/:id/messages',
  protect,
  requireFeature('chat'),
  getConversationMessages
);

r.delete(
  '/conversations/:id/invitation',
  protect,
  requireFeature('chat'),
  revokeChatInvitation
);

// Client routes: invitation token required.
r.post(
  '/public/chat/:token/exchange',
  exchangeChatInvitation
);


r.get(
  '/public/chat/:token',
  getPublicChatInvitation
);

r.get(
  '/public/conversations/:id/messages',
  getPublicConversationMessages
);

export default r;
