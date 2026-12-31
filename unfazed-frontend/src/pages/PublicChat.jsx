import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';

import './PublicChat.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
).replace(/\/$/, '');

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, '');

const formatTime = value => {
  if (!value) return '';

  return new Date(value).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function PublicChat() {
  const { token } = useParams();

  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [error, setError] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);

  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let socket;

    const startChat = async () => {
      try {
        setLoading(true);
        setError('');

        if (!token) {
          throw new Error('Chat invitation link is missing.');
        }

        const response = await axios.post(
          `${API_BASE_URL}/chat/public/chat/${encodeURIComponent(token)}/exchange`,
          {},
          {
            headers: {
              'Cache-Control': 'no-store'
            }
          }
        );

        const chatSession = response.data;

        if (
          !chatSession.chatToken ||
          !chatSession.conversationId
        ) {
          throw new Error('Could not start your chat session.');
        }

        if (cancelled) return;

        setSession(chatSession);

        // Remove the original invitation token from the address bar.
        window.history.replaceState(
          null,
          '',
          '/chat'
        );

        // Connect using the temporary two-hour chat token.
        socket = io(SOCKET_URL, {
          auth: {
            role: 'client',
            chatToken: chatSession.chatToken
          },
          transports: ['websocket', 'polling']
        });

        socketRef.current = socket;

        socket.on('connect', () => {
          if (!cancelled) {
            setSocketStatus('connected');
            setError('');
            socket.emit('mark-read', {
              conversationId: chatSession.conversationId
            });
          }
        });

        socket.on('disconnect', () => {
          if (!cancelled) {
            setSocketStatus('disconnected');
          }
        });

        socket.on('connect_error', err => {
          if (!cancelled) {
            setSocketStatus('disconnected');
            setError(
              err.message || 'Unable to connect to the chat.'
            );
          }
        });

        socket.on('new-message', message => {
          if (
            String(message.conversation_id) !==
            String(chatSession.conversationId)
          ) {
            return;
          }

          if (cancelled) return;

          setMessages(current => {
            if (current.some(item => item._id === message._id)) {
              return current;
            }

            return [...current, message];
          });

          if (message.senderRole === 'therapist') {
            socket.emit('mark-read', {
              conversationId: message.conversation_id
            });
          }
        });

        socket.on('messages-read', event => {
          if (
            String(event.conversationId) !==
            String(chatSession.conversationId) ||
            event.readerRole !== 'therapist'
          ) {
            return;
          }

          const readIds = new Set(
            (event.messageIds || []).map(String)
          );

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
            String(chatSession.conversationId)
          ) {
            return;
          }

          setOtherTyping(
            event.role === 'therapist' && Boolean(event.isTyping)
          );
        });

        // Load the existing conversation history.
        const historyResponse = await axios.get(
          `${API_BASE_URL}/chat/public/conversations/${chatSession.conversationId}/messages`,
          {
            headers: {
              Authorization: `Bearer ${chatSession.chatToken}`,
              'Cache-Control': 'no-store'
            }
          }
        );

        if (!cancelled) {
          setMessages(
            Array.isArray(historyResponse.data)
              ? historyResponse.data
              : []
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            err.message ||
            'Unable to open this chat invitation.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    startChat();

    return () => {
      cancelled = true;

      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }

      if (socket) {
        socket.disconnect();
      }

      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  const handleDraftChange = event => {
    const value = event.target.value;
    setDraft(value);

    const socket = socketRef.current;
    if (!session?.conversationId || !socket?.connected) return;

    socket.emit('typing', {
      conversationId: session.conversationId,
      isTyping: Boolean(value.trim())
    });

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    if (value.trim()) {
      typingTimerRef.current = setTimeout(() => {
        socket.emit('typing', {
          conversationId: session.conversationId,
          isTyping: false
        });
      }, 1200);
    }
  };

  const sendMessage = event => {
    event.preventDefault();

    const text = draft.trim();

    if (!text || !session || sending) return;

    const socket = socketRef.current;

    if (!socket?.connected) {
      setError('Chat connection is unavailable. Please try again.');
      return;
    }

    setSending(true);
    setError('');

    socket.emit(
      'send-message',
      {
        conversationId: session.conversationId,
        text
      },
      result => {
        setSending(false);

        if (!result?.success) {
          setError(
            result?.message || 'Could not send your message.'
          );
          return;
        }

        setDraft('');
        setOtherTyping(false);

        if (typingTimerRef.current) {
          clearTimeout(typingTimerRef.current);
        }

        socket.emit('typing', {
          conversationId: session.conversationId,
          isTyping: false
        });

        if (result.message) {
          setMessages(current => {
            if (
              current.some(
                item => item._id === result.message._id
              )
            ) {
              return current;
            }

            return [...current, result.message];
          });
        }
      }
    );
  };

  if (loading) {
    return (
      <main className="public-chat-page">
        <div className="public-chat-card public-chat-loading">
          <div className="public-chat-mark">✳</div>
          <h2>Opening your private conversation</h2>
          <p>Please wait while we securely verify your invitation.</p>
        </div>
      </main>
    );
  }

  if (error && !session) {
    return (
      <main className="public-chat-page">
        <div className="public-chat-card public-chat-error">
          <div className="public-chat-mark">✳</div>
          <h2>Unable to open chat</h2>
          <p>{error}</p>
          <small>
            Your invitation may have expired, been revoked, or become
            unavailable. Please contact your therapist for a new link.
          </small>
        </div>
      </main>
    );
  }

  return (
    <main className="public-chat-page">
      <section className="public-chat-card">
        <header className="public-chat-header">
          <div className="public-chat-brand">
            <span className="public-chat-mark">✳</span>
            <div>
              <h1>Unfazed</h1>
              <p>A private space to connect</p>
            </div>
          </div>

          <span className={`public-chat-status ${socketStatus}`}>
            <i />
            {socketStatus === 'connected'
              ? 'Connected'
              : socketStatus === 'connecting'
                ? 'Connecting'
                : 'Offline'}
          </span>
        </header>

        <div className="public-chat-welcome">
          <span>YOUR PRIVATE CONVERSATION</span>
          <h2>Hello, {session?.clientName || 'there'}.</h2>
          <p>
            You are chatting with{' '}
            <strong>{session?.therapistName || 'your therapist'}</strong>.
            This is a private conversation through Unfazed.
          </p>
        </div>

        {error && (
          <div className="public-chat-alert">
            {error}
          </div>
        )}

        <div className="public-chat-messages">
          {messages.length === 0 ? (
            <div className="public-chat-empty">
              <span>✳</span>
              <h3>Your conversation starts here.</h3>
              <p>Send a message whenever you feel ready.</p>
            </div>
          ) : (
            messages.map(message => {
              const own = message.senderRole === 'client';

              return (
                <div
                  key={message._id}
                  className={`public-chat-message ${own ? 'own' : 'theirs'}`}
                >
                  <div className="public-chat-bubble">
                    <p>{message.text}</p>
                    <time>{formatTime(message.createdAt)}</time>
                    {own && message.readAt && (
                      <small className="public-chat-read-receipt">Seen</small>
                    )}
                  </div>
                </div>
              );
            })
          )}

          <div ref={bottomRef} />
        </div>

        {otherTyping && (
          <p className="public-chat-typing-indicator">
            Therapist is typing...
          </p>
        )}

        <form
          className="public-chat-compose"
          onSubmit={sendMessage}
        >
          <textarea
            value={draft}
            onChange={handleDraftChange}
            placeholder="Write your message..."
            rows={2}
            maxLength={5000}
            disabled={socketStatus !== 'connected'}
          />

          <button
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

        <footer className="public-chat-footer">
          Your chat session is temporary and expires after two hours.
          Request a fresh invitation if you need to reconnect later.
        </footer>
      </section>
    </main>
  );
}
