
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Client from '../models/Client.js';
import { notify } from '../services/notificationService.js';
import { assertFeature } from '../services/entitlementService.js';

const hashToken = token =>
  createHash('sha256').update(token).digest('hex');

// Create or renew a private client chat invitation.
export const createChatInvitation = async (req, res) => {
  try {
    const client = await Client.findOne({
      _id: req.params.clientId,
      therapist_id: req.therapist._id
    });

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    if (!client.email) {
      return res.status(400).json({
        message: 'Add an email address to this client before sending a chat invitation.'
      });
    }

    const token = randomBytes(32).toString('hex');

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    );

    let conversation = await Conversation.findOne({
      therapist_id: req.therapist._id,
      client_id: client._id
    });

    if (!conversation) {
      conversation = new Conversation({
        therapist_id: req.therapist._id,
        client_id: client._id
      });
    }

    conversation.invitationTokenHash = hashToken(token);
    conversation.invitationExpiresAt = expiresAt;
    conversation.invitationRevokedAt = null;
    conversation.isActive = true;

    await conversation.save();

    const frontendUrl = (
      process.env.CLIENT_URL || 'http://localhost:5173'
    ).replace(/\/$/, '');

    const invitationUrl =
      `${frontendUrl}/chat/invite/${token}`;

    const result = await notify('chat-invitation', {
      email: client.email,
      subject: 'Your private Unfazed chat invitation',
      message: [
        `Hello ${client.name},`,
        '',
        `${req.therapist.name} has invited you to a private conversation on Unfazed.`,
        '',
        `Open your private chat: ${invitationUrl}`,
        '',
        'This invitation expires in 7 days.',
        'If you were not expecting this invitation, you can ignore this email.'
      ].join('\n')
    });

    const isDevelopment = process.env.NODE_ENV !== 'production';

    // In production, revoke the invitation if email delivery fails.
    if (!result.queued && !isDevelopment) {
      conversation.invitationTokenHash = null;
      conversation.invitationExpiresAt = null;
      conversation.invitationRevokedAt = new Date();

      await conversation.save();

      return res.status(502).json({
        message: 'The invitation email could not be sent. Please check your email configuration and try again.'
      });
    }

    // In development, return the link so it can be tested manually.
    return res.status(201).json({
      message: result.queued
        ? 'Chat invitation sent successfully.'
        : 'Development invitation link generated. Email was not sent.',
      expiresAt,
      ...(isDevelopment ? { invitationUrl } : {})
    });
  } catch (error) {
    console.error('Create chat invitation error:', error);

    if (res.headersSent) {
      return;
    }

    return res.status(500).json({
      message: 'Could not create the chat invitation.'
    });
  }
};

// List conversations belonging to the authenticated therapist.
export const listConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      therapist_id: req.therapist._id,
      isActive: true
    })
      .populate('client_id', 'name email')
      .sort({ lastMessageAt: -1, updatedAt: -1 });

    return res.json(conversations);
  } catch (error) {
    console.error('List conversations error:', error);

    return res.status(500).json({
      message: 'Could not load conversations.'
    });
  }
};

// Exchange a private invitation for a short-lived client chat token.
export const exchangeChatInvitation = async (req, res) => {
  try {
    const invitationHash = hashToken(req.params.token);

    const conversation = await Conversation.findOne({
      invitationTokenHash: invitationHash,
      invitationExpiresAt: { $gt: new Date() },
      invitationRevokedAt: null,
      isActive: true
    })
      .populate('client_id', 'name')
      .populate('therapist_id', 'name');

    if (!conversation) {
      return res.status(404).json({
        message: 'This chat invitation is invalid, expired or revoked.'
      });
    }

    const chatToken = jwt.sign(
      {
        type: 'chat-client',
        role: 'client',
        conversationId: conversation._id.toString(),
        clientId: conversation.client_id._id.toString(),
        invitationHash
      },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.set('Cache-Control', 'no-store');

    return res.json({
      chatToken,
      conversationId: conversation._id,
      clientName: conversation.client_id.name,
      therapistName: conversation.therapist_id.name,
      expiresIn: 7200
    });
  } catch (error) {
    console.error('Exchange chat invitation error:', error);

    return res.status(500).json({
      message: 'Could not start the private chat session.'
    });
  }
};

// Verify a client's invitation link.
export const getPublicChatInvitation = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      invitationTokenHash: hashToken(req.params.token),
      invitationExpiresAt: { $gt: new Date() },
      invitationRevokedAt: null,
      isActive: true
    })
      .populate('client_id', 'name')
      .populate('therapist_id', 'name');

    if (!conversation) {
      return res.status(404).json({
        message: 'This chat invitation is invalid, expired or revoked.'
      });
    }

    return res.json({
      conversationId: conversation._id,
      clientName: conversation.client_id.name,
      therapistName: conversation.therapist_id.name,
      expiresAt: conversation.invitationExpiresAt
    });
  } catch (error) {
    console.error('Verify chat invitation error:', error);

    return res.status(500).json({
      message: 'Could not verify the chat invitation.'
    });
  }
};

// Load message history for the authenticated therapist.
export const getConversationMessages = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id,
      isActive: true
    });

    if (!conversation) {
      return res.status(404).json({
        message: 'Conversation not found.'
      });
    }

    const messages = await Message.find({
      conversation_id: conversation._id
    })
      .sort({ createdAt: 1 })
      .limit(200);

    return res.json(messages);
  } catch (error) {
    console.error('Get conversation messages error:', error);

    return res.status(500).json({
      message: 'Could not load messages.'
    });
  }
};

// Load message history using a valid client invitation.
export const getPublicConversationMessages = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        message: 'Chat session authentication required.'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (
      decoded.type !== 'chat-client' ||
      decoded.role !== 'client' ||
      decoded.conversationId !== req.params.id
    ) {
      return res.status(403).json({
        message: 'You are not authorized to access these messages.'
      });
    }

    const conversation = await Conversation.findOne({
      _id: decoded.conversationId,
      client_id: decoded.clientId,
      invitationTokenHash: decoded.invitationHash,
      invitationExpiresAt: { $gt: new Date() },
      invitationRevokedAt: null,
      isActive: true
    });

    if (!conversation) {
      return res.status(401).json({
        message: 'Your chat invitation has expired or been revoked.'
      });
    }

    try {
      await assertFeature(conversation.therapist_id, 'chat');
    } catch {
      return res.status(403).json({
        message: 'This therapist chat is currently unavailable.'
      });
    }

    const messages = await Message.find({
      conversation_id: conversation._id
    })
      .sort({ createdAt: 1 })
      .limit(200);

    res.set('Cache-Control', 'no-store');

    return res.json(messages);
  } catch (error) {
    console.error('Get public chat messages error:', error);

    return res.status(401).json({
      message: 'Invalid or expired chat session.'
    });
  }
};

// Revoke an invitation and deactivate the conversation.
export const revokeChatInvitation = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    });

    if (!conversation) {
      return res.status(404).json({
        message: 'Conversation not found.'
      });
    }

    conversation.invitationTokenHash = null;
    conversation.invitationExpiresAt = null;
    conversation.invitationRevokedAt = new Date();
    conversation.isActive = false;

    await conversation.save();

    return res.json({
      message: 'Chat invitation revoked successfully.'
    });
  } catch (error) {
    console.error('Revoke chat invitation error:', error);

    return res.status(500).json({
      message: 'Could not revoke the chat invitation.'
    });
  }
};
