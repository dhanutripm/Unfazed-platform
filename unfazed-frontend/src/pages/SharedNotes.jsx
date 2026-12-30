import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';

import './SharedNotes.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
).replace(/\/$/, '');

const formatDate = value => {
  if (!value) return '';

  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const sectionsForFormat = {
  SOAP: [
    ['subjective', 'Subjective'],
    ['objective', 'Objective'],
    ['assessment', 'Assessment'],
    ['plan', 'Plan']
  ],
  DAP: [
    ['data', 'Data'],
    ['assessment', 'Assessment'],
    ['plan', 'Plan']
  ]
};

function NoteContent({ note }) {
  const sections = sectionsForFormat[note.format];

  if (sections && note.structured) {
    return (
      <div className="shared-note-sections">
        {sections.map(([key, label]) => (
          note.structured[key] ? (
            <section key={key}>
              <h3>{label}</h3>
              <p>{note.structured[key]}</p>
            </section>
          ) : null
        ))}
      </div>
    );
  }

  if (note.contentJson) {
    return (
      <div className="shared-note-rich-content">
        <RichTextNode node={note.contentJson} />
      </div>
    );
  }

  return (
    <p className="shared-note-text">
      {note.content || 'No content available.'}
    </p>
  );
}

function RichTextNode({ node }) {
  if (!node || typeof node !== 'object') return null;

  const children = Array.isArray(node.content)
    ? node.content.map((child, index) => (
        <RichTextNode key={index} node={child} />
      ))
    : null;

  if (node.type === 'text') {
    let content = node.text || '';

    if (Array.isArray(node.marks)) {
      node.marks.forEach(mark => {
        if (mark.type === 'bold') {
          content = <strong>{content}</strong>;
        } else if (mark.type === 'italic') {
          content = <em>{content}</em>;
        } else if (mark.type === 'strike') {
          content = <s>{content}</s>;
        } else if (mark.type === 'code') {
          content = <code>{content}</code>;
        }
      });
    }

    return content;
  }

  switch (node.type) {
    case 'doc':
    case 'blockquote':
      return <>{children}</>;

    case 'paragraph':
      return <p>{children}</p>;

    case 'heading': {
      const level = Math.min(
        6,
        Math.max(1, Number(node.attrs?.level) || 2)
      );
      const Tag = `h${level}`;
      return <Tag>{children}</Tag>;
    }

    case 'bulletList':
      return <ul>{children}</ul>;

    case 'orderedList':
      return <ol>{children}</ol>;

    case 'listItem':
      return <li>{children}</li>;

    case 'hardBreak':
      return <br />;

    case 'horizontalRule':
      return <hr />;

    case 'codeBlock':
      return <pre><code>{children}</code></pre>;

    default:
      return children;
  }
}

export default function SharedNotes() {
  const { token } = useParams();

  const [clientName, setClientName] = useState('');
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadNotes = async () => {
      try {
        setLoading(true);
        setError('');

        if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
          throw new Error('This shared-notes link is invalid or has expired.');
        }

        const response = await axios.get(
          `${API_BASE_URL}/public/shared-notes/${encodeURIComponent(token)}`,
          {
            headers: {
              'Cache-Control': 'no-store'
            }
          }
        );

        if (cancelled) return;

        setClientName(response.data?.clientName || 'Client');
        setNotes(
          Array.isArray(response.data?.notes)
            ? response.data.notes
            : []
        );

      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            err.message ||
            'Unable to load shared clinical notes.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadNotes();

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="shared-notes-page">
      <header className="shared-notes-header">
        <div className="shared-notes-brand">
          <span>✳</span>
          <strong>Unfazed</strong>
        </div>

        <span className="shared-notes-label">
          SHARED CLINICAL NOTES
        </span>
      </header>

      <section className="shared-notes-main">
        {loading ? (
          <div className="shared-notes-state">
            <div className="shared-notes-mark">✳</div>
            <h1>Loading your notes</h1>
            <p>Please wait while we retrieve your shared notes.</p>
          </div>
        ) : error ? (
          <div className="shared-notes-state">
            <div className="shared-notes-mark">!</div>
            <h1>Unable to open these notes</h1>
            <p>{error}</p>
            <small>
              The link may have been revoked. Please contact your
              therapist if you need access again.
            </small>
          </div>
        ) : (
          <>
            <div className="shared-notes-intro">
              <p className="shared-notes-eyebrow">
                YOUR DOCUMENTATION
              </p>

              <h1>Shared Notes</h1>

              <p>
                Clinical notes shared with {clientName}.
              </p>

              <span className="shared-notes-count">
                {notes.length} {notes.length === 1 ? 'note' : 'notes'}
              </span>
            </div>

            {notes.length === 0 ? (
              <div className="shared-notes-empty">
                <h2>No shared notes yet</h2>
                <p>
                  Your therapist has not shared any clinical notes
                  with you yet.
                </p>
              </div>
            ) : (
              <div className="shared-notes-list">
                {notes.map(note => (
                  <article
                    className="shared-note-card"
                    key={note.id}
                  >
                    <div className="shared-note-header">
                      <div>
                        <span className="shared-note-format">
                          {note.format || 'Freeform'}
                        </span>
                        <h2>Clinical Note</h2>
                      </div>

                      <time>{formatDate(note.createdAt)}</time>
                    </div>

                    <NoteContent note={note} />
                  </article>
                ))}
              </div>
            )}

            <p className="shared-notes-footer">
              These notes have been shared with you by your therapist.
              For questions about their contents, please contact them
              directly.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
