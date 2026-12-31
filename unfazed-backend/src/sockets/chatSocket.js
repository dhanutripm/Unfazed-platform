import jwt from 'jsonwebtoken';

import Therapist from '../models/Therapist.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';

import { assertFeature } from '../services/entitlementService.js';

async function authenticateSocket(socket, next) {
  try {
    const { role, token, chatToken } = socket.handshake.auth || {};

    if (role === 'therapist') {
      if (!token) {
        return next(new Error('Authentication required.'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const therapist = await Therapist.findById(decoded.id)
        .select('-password_hash');

      if (!therapist) {
        return next(new Error('Therapist account not found.'));
      }

      await assertFeature(therapist._id, 'chat');

      socket.data.auth = {
        role: 'therapist',
        therapistId: therapist._id.toString()
      };

      return next();
    }

    if (role === 'client') {
      if (!chatToken) {
        return next(new Error('Chat session authentication required.'));
      }

      const decoded = jwt.verify(chatToken, process.env.JWT_SECRET);

      if (
        decoded.type !== 'chat-client' ||
        decoded.role !== 'client' ||
        !decoded.conversationId ||
        !decoded.clientId ||
        !decoded.invitationHash
      ) {
        return next(new Error('Invalid chat session.'));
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
        return next(new Error('This chat invitation is invalid or expired.'));
      }

      socket.data.auth = {
        role: 'client',
        conversationId: conversation._id.toString(),
        invitationHash: decoded.invitationHash,
        expiresAt: decoded.exp * 1000
      };

      return next();
    }

    return next(new Error('Invalid chat connection role.'));
  } catch (error) {
    console.error('Chat socket authentication failed:', error.message);
    return next(new Error('Chat authentication failed.'));
  }
}

async function getAuthorizedConversation(socket, conversationId) {
  const auth = socket.data.auth;

  if (!auth || !conversationId) return null;

  if (auth.role === 'client' &&
      (!auth.expiresAt || auth.expiresAt <= Date.now())) {
    return null;
  }

  const conversation = await Conversation.findOne({
    _id: conversationId,
    isActive: true
  });

  if (!conversation) return null;

  if (auth.role === 'therapist') {
    if (conversation.therapist_id.toString() !== auth.therapistId) {
      return null;
    }

    try {
      await assertFeature(auth.therapistId, 'chat');
    } catch {
      return null;
    }

    return conversation;
  }

  if (auth.role === 'client') {
    if (conversation._id.toString() !== auth.conversationId) {
      return null;
    }

    const invitationStillValid = await Conversation.exists({
      _id: conversation._id,
      client_id: conversation.client_id,
      invitationTokenHash: auth.invitationHash,
      invitationExpiresAt: { $gt: new Date() },
      invitationRevokedAt: null,
      isActive: true
    });

    if (!invitationStillValid) return null;

    try {
      await assertFeature(conversation.therapist_id, 'chat');
    } catch {
      return null;
    }

    return conversation;
  }

  return null;
}

export function registerChatSocket(io) {
  io.use(authenticateSocket);

  io.on('connection', socket => {
    const auth = socket.data.auth;

    if (auth.role === 'client') {
      socket.join(`conversation:${auth.conversationId}`);

      const expiryTimer = setTimeout(() => {
        socket.emit('chat-session-expired', {
          message: 'Your two-hour chat session has expired. Please reopen your invitation link.'
        });

        socket.disconnect(true);
      }, Math.max(0, auth.expiresAt - Date.now()));

      socket.on('disconnect', () => {
        clearTimeout(expiryTimer);
      });
    }

    socket.on('join-conversation', async (conversationId, acknowledge) => {
      try {
        const conversation = await getAuthorizedConversation(
          socket,
          conversationId
        );

        if (!conversation) {
          return acknowledge?.({
            success: false,
            message: 'You are not authorized to access this conversation.'
          });
        }

        socket.join(`conversation:${conversation._id}`);

        acknowledge?.({ success: true });
      } catch (error) {
        console.error('Join conversation error:', error);

        acknowledge?.({
          success: false,
          message: 'Could not join the conversation.'
        });
      }
    });

    socket.on('send-message', async (payload, acknowledge) => {
      try {
        const conversationId = payload?.conversationId;

        const text = typeof payload?.text === 'string'
          ? payload.text.trim()
          : '';

        if (!conversationId || !text || text.length > 5000) {
          return acknowledge?.({
            success: false,
            message: 'Enter a valid message (maximum 5000 characters).'
          });
        }

        if (!socket.rooms.has(`conversation:${conversationId}`)) {
          return acknowledge?.({
            success: false,
            message: 'Join the conversation before sending a message.'
          });
        }

        const conversation = await getAuthorizedConversation(
          socket,
          conversationId
        );

        if (!conversation) {
          return acknowledge?.({
            success: false,
            message: 'You are not authorized to send messages here.'
          });
        }

        const senderRole = auth.role;

        const senderId = senderRole === 'therapist'
          ? conversation.therapist_id
          : conversation.client_id;

        const message = await Message.create({
          conversation_id: conversation._id,
          senderRole,
          sender_id: senderId,
          text
        });

        conversation.lastMessageAt = message.createdAt;
        await conversation.save();

        const messageData = {
          _id: message._id,
          conversation_id: message.conversation_id,
          senderRole: message.senderRole,
          sender_id: message.sender_id,
          text: message.text,
          readAt: message.readAt,
          createdAt: message.createdAt
        };

        io.to(`conversation:${conversation._id}`).emit(
          'new-message',
          messageData
        );

        acknowledge?.({
          success: true,
          message: messageData
        });
      } catch (error) {
        console.error('Send chat message error:', error);

        acknowledge?.({
          success: false,
          message: 'Could not send your message.'
        });
      }
    });

    socket.on('mark-read', async (data, acknowledge) => {
      try {
        const conversationId = data?.conversationId;

        if (!conversationId) {
          return acknowledge?.({
            success: false,
            message: 'Conversation ID is required.'
          });
        }

        const room = `conversation:${conversationId}`;

        if (!socket.rooms.has(room)) {
          return acknowledge?.({
            success: false,
            message: 'Join the conversation before marking messages as read.'
          });
        }

        const conversation = await getAuthorizedConversation(
          socket,
          conversationId
        );

        if (!conversation) {
          return acknowledge?.({
            success: false,
            message: 'You are not authorized to access this conversation.'
          });
        }

        const unreadMessages = await Message.find({
          conversation_id: conversation._id,
          senderRole: { $ne: auth.role },
          readAt: null
        }).select('_id');

        if (unreadMessages.length === 0) {
          return acknowledge?.({
            success: true,
            messageIds: []
          });
        }

        const readAt = new Date();
        const ids = unreadMessages.map(message => message._id);

        await Message.updateMany(
          {
            _id: { $in: ids },
            conversation_id: conversation._id,
            senderRole: { $ne: auth.role },
            readAt: null
          },
          { $set: { readAt } }
        );

        const messageIds = ids.map(id => id.toString());

        io.to(room).emit('messages-read', {
          conversationId: conversation._id.toString(),
          messageIds,
          readAt,
          readerRole: auth.role
        });

        acknowledge?.({ success: true, messageIds });
      } catch (error) {
        console.error('Mark chat messages as read error:', error);

        acknowledge?.({
          success: false,
          message: 'Could not update message read receipts.'
        });
      }
    });

    socket.on('typing', async data => {
      try {
        const conversationId = data?.conversationId;

        if (!conversationId) return;

        if (!socket.rooms.has(`conversation:${conversationId}`)) return;

        const conversation = await getAuthorizedConversation(
          socket,
          conversationId
        );

        if (!conversation) return;

        socket.to(`conversation:${conversation._id}`).emit('typing', {
          conversationId: conversation._id.toString(),
          role: auth.role,
          isTyping: Boolean(data?.isTyping)
        });
      } catch (error) {
        console.error('Chat typing event error:', error);
      }
    });
  });
}
