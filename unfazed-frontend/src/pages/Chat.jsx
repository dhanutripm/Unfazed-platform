
import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Chat.css';

const SOCKET_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
).replace(/\/api\/?$/, '');

const getId = value =>
  typeof value === 'object' ? value?._id : value;

const formatTime = value => {
  if (!value) return '';
  return new Date(value).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function Chat() {
  const [clients, setClients] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [clientId, setClientId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [otherTyping, setOtherTyping] = useState(false);

  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);
  const selectedIdRef = useRef(null);
  selectedIdRef.current = selected?._id || null;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const [clientResponse, conversationResponse] = await Promise.all([
        api.get('/clients'),
        api.get('/chat/conversations')
      ]);

      const clientList = Array.isArray(clientResponse.data)
        ? clientResponse.data
        : clientResponse.data?.clients || [];

      const conversationList = Array.isArray(conversationResponse.data)
        ? conversationResponse.data
        : [];

      setClients(clientList);
      setConversations(conversationList);

      setSelected(current => {
        if (
          current &&
          conversationList.some(item => getId(item) === getId(current))
        ) {
          return conversationList.find(
            item => getId(item) === getId(current)
          );
        }

        return conversationList[0] || null;
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load chat. Please check your subscription and try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const token = localStorage.getItem('unfazed_token');

    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: {
        role: 'therapist',
        token
      },
      transports: ['websocket', 'polling']
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');

      if (selectedIdRef.current) {
        socket.emit('join-conversation', selectedIdRef.current);
      }
    });

    socket.on('disconnect', () => {
      setSocketStatus('disconnected');
    });

    socket.on('connect_error', err => {
      setSocketStatus('disconnected');
      setError(err.message || 'Chat connection failed.');
    });

    socket.on('new-message', message => {
      if (
        String(getId(message.conversation_id)) !==
        String(selectedIdRef.current)
      ) {
        return;
      }

      setMessages(current => {
        if (current.some(item => item._id === message._id)) {
          return current;
        }

        return [...current, message];
      });

      if (message.senderRole === 'client') {
        socket.emit('mark-read', {
          conversationId: message.conversation_id
        });
      }
    });

    socket.on('messages-read', event => {
      if (
        String(event.conversationId) !==
        String(selectedIdRef.current) ||
        event.readerRole !== 'client'
      ) {
        return;
      }

      const readIds = new Set(event.messageIds || []);

      setMessages(current =>
        current.map(message =>
          readIds.has(String(message._id))
            ? { ...message, readAt: event.readAt }
            : message
        )
      );
    });

    socket.on('typing', event => {
      if (
        String(event.conversationId) !==
        String(selectedIdRef.current)
      ) {
        return;
      }

      setOtherTyping(
        event.role === 'client' && Boolean(event.isTyping)
      );
    });

    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }

      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selected?._id) {
      setMessages([]);
      return;
    }

    let cancelled = false;

    const loadMessages = async () => {
      try {
        setMessagesLoading(true);
        setError('');

        const response = await api.get(
          `/chat/conversations/${selected._id}/messages`
        );

        if (!cancelled) {
          setMessages(Array.isArray(response.data) ? response.data : []);
        }

        socketRef.current?.emit(
          'join-conversation',
          selected._id,
          result => {
            if (result && !result.success) {
              setError(result.message || 'Could not join this conversation.');
              return;
            }

            socketRef.current?.emit('mark-read', {
              conversationId: selected._id
            });
          }
        );

        setOtherTyping(false);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            'Unable to load conversation messages.'
          );
        }
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    };

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [selected?._id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleDraftChange = event => {
    const value = event.target.value;
    setDraft(value);

    const socket = socketRef.current;
    if (!selected?._id || !socket?.connected) return;

    socket.emit('typing', {
      conversationId: selected._id,
      isTyping: Boolean(value.trim())
    });

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    if (value.trim()) {
      typingTimerRef.current = setTimeout(() => {
        socket.emit('typing', {
          conversationId: selected._id,
          isTyping: false
        });
      }, 1200);
    }
  };

  const sendInvitation = async event => {
    event.preventDefault();

    if (!clientId) {
      setError('Please select a client first.');
      return;
    }

    try {
      setInviting(true);
      setError('');
      setNotice('');

      const response = await api.post(
        `/chat/clients/${clientId}/chat-invitation`
      );

      setNotice(
        response.data?.message ||
        'Chat invitation sent successfully.'
      );

      setClientId('');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not send the chat invitation.'
      );
    } finally {
      setInviting(false);
    }
  };

  const sendMessage = event => {
    event.preventDefault();

    const text = draft.trim();
    const socket = socketRef.current;

    if (!text || !selected?._id || !socket?.connected || sending) return;

    setSending(true);
    setError('');

    socket.emit(
      'send-message',
      {
        conversationId: selected._id,
        text
      },
      result => {
        setSending(false);

        if (!result?.success) {
          setError(result?.message || 'Message could not be sent.');
          return;
        }

        setDraft('');
        setOtherTyping(false);

        socket.emit('typing', {
          conversationId: selected._id,
          isTyping: false
        });
      }
    );
  };

  const revokeInvitation = async () => {
    if (!selected?._id) return;

    const confirmed = window.confirm(
      'Revoke this chat invitation? The client will no longer be able to access this conversation.'
    );

    if (!confirmed) return;

    try {
      setRevoking(true);
      setError('');
      setNotice('');

      const response = await api.delete(
        `/chat/conversations/${selected._id}/invitation`
      );

      setNotice(response.data?.message || 'Chat invitation revoked.');
      setMessages([]);
      setSelected(null);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not revoke this invitation.'
      );
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Shell title="Chat">
      <div className="chat-page">
        <div className="chat-intro">
          <div>
            <span className="eyebrow">PRIVATE COMMUNICATION</span>
            <h2>A space to stay connected.</h2>
            <p>
              Communicate privately with clients who have accepted
              your invitation.
            </p>
          </div>

          <span className={`chat-connection ${socketStatus}`}>
            <i />
            {socketStatus === 'connected'
              ? 'Connected'
              : socketStatus === 'connecting'
                ? 'Connecting'
                : 'Offline'}
          </span>
        </div>

        {error && <div className="chat-alert error">{error}</div>}
        {notice && <div className="chat-alert success">{notice}</div>}

        <section className="chat-invite-panel">
          <div>
            <span className="eyebrow">START A CONVERSATION</span>
            <h3>Invite a client</h3>
            <p>
              An invitation link will be sent to the client's email.
              It remains valid for seven days.
            </p>
          </div>

          <form onSubmit={sendInvitation}>
            <select
              value={clientId}
              onChange={event => setClientId(event.target.value)}
              required
            >
              <option value="">Choose a client</option>
              {clients
                .filter(client => client.email)
                .map(client => (
                  <option key={client._id} value={client._id}>
                    {client.name} — {client.email}
                  </option>
                ))}
            </select>

            <button
              className="btn dark"
              type="submit"
              disabled={inviting || !clientId}
            >
              {inviting ? 'Sending...' : 'Send invitation'}
            </button>
          </form>

          {!clients.some(client => client.email) && (
            <small>
              Add a client with an email address in the Clients section
              before sending an invitation.
            </small>
          )}
        </section>

        <section className="chat-workspace">
          <aside className="chat-list-panel">
            <div className="chat-list-heading">
              <div>
                <span className="eyebrow">YOUR MESSAGES</span>
                <h3>Conversations</h3>
              </div>
              <span>{conversations.length}</span>
            </div>

            {loading ? (
              <p className="chat-muted">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <div className="chat-empty-list">
                <span>✳</span>
                <b>No conversations yet</b>
                <p>Send an invitation to get started.</p>
              </div>
            ) : (
              conversations.map(conversation => {
                const client = conversation.client_id;
                const active = selected?._id === conversation._id;

                return (
                  <button
                    type="button"
                    key={conversation._id}
                    className={`chat-conversation ${active ? 'selected' : ''}`}
                    onClick={() => {
                      setSelected(conversation);
                      setError('');
                    }}
                  >
                    <span className="chat-avatar">
                      {(client?.name || 'C').charAt(0).toUpperCase()}
                    </span>

                    <span className="chat-conversation-info">
                      <b>{client?.name || 'Client'}</b>
                      <small>
                        {client?.email || 'Private conversation'}
                      </small>
                      <small>
                        {conversation.lastMessageAt
                          ? formatTime(conversation.lastMessageAt)
                          : 'No messages yet'}
                      </small>
                    </span>
                  </button>
                );
              })
            )}
          </aside>

          <div className="chat-message-panel">
            {selected ? (
              <>
                <header className="chat-message-header">
                  <div>
                    <h3>{selected.client_id?.name || 'Client'}</h3>
                    <span>
                      {selected.client_id?.email || 'Private conversation'}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="chat-revoke-button"
                    onClick={revokeInvitation}
                    disabled={revoking}
                  >
                    {revoking ? 'Revoking...' : 'Revoke access'}
                  </button>
                </header>

                <div className="chat-messages">
                  {messagesLoading ? (
                    <p className="chat-muted">Loading messages...</p>
                  ) : messages.length === 0 ? (
                    <div className="chat-empty-messages">
                      <span>✳</span>
                      <h3>A private conversation begins here.</h3>
                      <p>Send a message to start the conversation.</p>
                    </div>
                  ) : (
                    messages.map(message => {
                      const own = message.senderRole === 'therapist';

                      return (
                        <div
                          key={message._id}
                          className={`chat-message-row ${own ? 'own' : 'theirs'}`}
                        >
                          <div className="chat-bubble">
                            <p>{message.text}</p>
                            <time>{formatTime(message.createdAt)}</time>
                            {own && message.readAt && (
                              <small className="chat-read-receipt">Seen</small>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  <div ref={bottomRef} />
                </div>

                {otherTyping && (
                  <p className="chat-typing-indicator">Client is typing...</p>
                )}

                <form className="chat-compose" onSubmit={sendMessage}>
                  <textarea
                    value={draft}
                    onChange={handleDraftChange}
                    placeholder="Write a thoughtful message..."
                    maxLength={5000}
                    rows={2}
                    disabled={socketStatus !== 'connected'}
                  />

                  <button
                    className="btn dark"
                    type="submit"
                    disabled={
                      sending ||
                      !draft.trim() ||
                      socketStatus !== 'connected'
                    }
                  >
                    {sending ? 'Sending...' : 'Send'}
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-no-selection">
                <span>✳</span>
                <h3>Your conversations, in one place.</h3>
                <p>
                  Select a conversation on the left or invite a client
                  to begin.
                </p>
              </div>
            )}
          </div>
        </section>

        <p className="chat-privacy-note">
          Private communication is available to Premium therapists.
          Chat access is controlled by your subscription and invitation status.
        </p>
      </div>
    </Shell>
  );
}
