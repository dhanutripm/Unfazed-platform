import { useEffect, useMemo, useState } from 'react';
import { useEditor, useEditorState, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

import api from '../api/axiosInstance';
import useEntitlement from '../hooks/useEntitlement';
import { Shell } from './Dashboard';
import './Notes.css';

const emptyStructured = {
  subjective: '',
  objective: '',
  assessment: '',
  plan: '',
  data: ''
};

const emptyForm = {
  client_id: '',
  session_id: '',
  type: 'private',
  format: 'freeform',
  content: '',
  contentJson: null,
  structured: { ...emptyStructured }
};

const getId = value =>
  typeof value === 'object' && value !== null ? value._id : value;

const formatDate = value => {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const soapFields = [
  ['subjective', 'Subjective'],
  ['objective', 'Objective'],
  ['assessment', 'Assessment'],
  ['plan', 'Plan']
];

const dapFields = [
  ['data', 'Data'],
  ['assessment', 'Assessment'],
  ['plan', 'Plan']
];

function RichTextEditor({ onChange }) {
  const editor = useEditor({
    extensions: [StarterKit],
    content: '<p></p>',
    onUpdate: ({ editor }) => {
      onChange({
        content: editor.getText({ blockSeparator: '\n\n' }),
        contentJson: editor.getJSON()
      });
    }
  });

  const formatting = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold') ?? false,
      italic: editor?.isActive('italic') ?? false,
      strike: editor?.isActive('strike') ?? false,
      bulletList: editor?.isActive('bulletList') ?? false,
      orderedList: editor?.isActive('orderedList') ?? false,
      heading: editor?.isActive('heading', { level: 2 }) ?? false
    })
  });

  if (!editor) return <div className="notes-editor-loading">Loading editor...</div>;

  return (
    <div className="notes-editor">
      <div className="notes-editor-toolbar">
        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().toggleBold().run()} className={formatting?.bold ? 'active' : ''}>B</button>
        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().toggleItalic().run()} className={formatting?.italic ? 'active' : ''}><em>I</em></button>
        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().toggleStrike().run()} className={formatting?.strike ? 'active' : ''}><s>S</s></button>
        <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} className={formatting?.bulletList ? 'active' : ''}>• List</button>
        <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={formatting?.orderedList ? 'active' : ''}>1. List</button>
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={formatting?.heading ? 'active' : ''}>Heading</button>
        <button type="button" onClick={() => editor.chain().focus().setParagraph().run()}>Paragraph</button>
      </div>

      <EditorContent
        editor={editor}
        className="notes-editor-content"
      />
    </div>
  );
}
function RichTextNode({ node }) {
  if (!node || typeof node !== 'object') return null;

  if (node.type === 'text') {
    let result = node.text || '';

    if (Array.isArray(node.marks)) {
      node.marks.forEach(mark => {
        switch (mark.type) {
          case 'bold':
            result = <strong>{result}</strong>;
            break;
          case 'italic':
            result = <em>{result}</em>;
            break;
          case 'strike':
            result = <s>{result}</s>;
            break;
          case 'code':
            result = <code>{result}</code>;
            break;
          default:
            break;
        }
      });
    }

    return result;
  }

  const children = Array.isArray(node.content)
    ? node.content.map((child, index) => (
        <RichTextNode key={index} node={child} />
      ))
    : null;

  switch (node.type) {
    case 'doc':
      return <>{children}</>;
    case 'paragraph':
      return <p>{children}</p>;
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      const Tag = `h${level}`;
      return <Tag>{children}</Tag>;
    }
    case 'bulletList':
      return <ul>{children}</ul>;
    case 'orderedList':
      return <ol>{children}</ol>;
    case 'listItem':
      return <li>{children}</li>;
    case 'blockquote':
      return <blockquote>{children}</blockquote>;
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

function NotePreview({ note }) {
  if (note.structured && ['SOAP', 'DAP'].includes(note.format)) {
    const fields = note.format === 'SOAP' ? soapFields : dapFields;

    return (
      <div className="notes-structured-preview">
        {fields.map(([key, label]) => note.structured[key] ? (
          <div key={key}>
            <strong>{label}</strong>
            <p>{note.structured[key]}</p>
          </div>
        ) : null)}
      </div>
    );
  }

  if (note.contentJson && typeof note.contentJson === 'object') {
    return (
      <div className="notes-item-content notes-rich-content">
        <RichTextNode node={note.contentJson} />
      </div>
    );
  }

  return (
    <p className="notes-item-content">
      {note.content || 'No text content available.'}
    </p>
  );
}

export default function Notes() {
  const { canAccess, loading: entitlementLoading } = useEntitlement();
  const [clients, setClients] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [notes, setNotes] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editorVersion, setEditorVersion] = useState(0);
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);

  const [sharingClientId, setSharingClientId] = useState('');
  const [sharedNotesLink, setSharedNotesLink] = useState('');

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const [clientResponse, sessionResponse, noteResponse] =
        await Promise.all([
          api.get('/clients'),
          api.get('/sessions'),
          api.get('/notes')
        ]);

      setClients(
        Array.isArray(clientResponse.data)
          ? clientResponse.data
          : clientResponse.data.clients || []
      );

      setSessions(
        Array.isArray(sessionResponse.data)
          ? sessionResponse.data
          : sessionResponse.data.sessions || []
      );

      setNotes(
        Array.isArray(noteResponse.data)
          ? noteResponse.data
          : noteResponse.data.notes || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load clinical documentation.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getClientName = note => {
    const clientId = getId(note.client_id);
    const client = clients.find(item => item._id === clientId);

    return note.client_id?.name || client?.name || 'Unknown client';
  };

  const clientSessions = useMemo(() => {
    if (!form.client_id) return [];

    return sessions.filter(
      session => getId(session.client_id) === form.client_id
    );
  }, [sessions, form.client_id]);

  const filteredNotes = useMemo(() => {
    return notes.filter(note => {
      const matchesSearch = getClientName(note)
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesType =
        typeFilter === 'all' ||
        (note.type || 'private') === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [notes, clients, search, typeFilter]);

  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
      ...(name === 'client_id' ? { session_id: '' } : {})
    }));

    if (name === 'format') {
      setEditorVersion(previous => previous + 1);
    }
  };

  const handleStructuredChange = (field, value) => {
    setForm(previous => ({
      ...previous,
      structured: {
        ...previous.structured,
        [field]: value
      }
    }));
  };

  const resetForm = () => {
    setForm({ ...emptyForm, structured: { ...emptyStructured } });
    setEditorVersion(previous => previous + 1);
  };

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!form.client_id) {
      setError('Please select a client.');
      return;
    }

    if (form.format !== 'freeform' && !canAccess('templates')) {
      setError('SOAP and DAP templates are available on Basic and Premium plans. Freeform notes remain available on every plan.');
      return;
    }

    let content = form.content.trim();
    let contentJson = form.contentJson;
    let structured = null;

    if (form.format === 'freeform') {
      if (!content) {
        setError('Please enter the clinical note content.');
        return;
      }
    } else {
      const fields = form.format === 'SOAP' ? soapFields : dapFields;

      structured = Object.fromEntries(
        fields.map(([key]) => [key, form.structured[key].trim()])
      );

      if (!Object.values(structured).some(Boolean)) {
        setError('Please complete at least one structured note field.');
        return;
      }

      content = fields
        .filter(([key]) => structured[key])
        .map(([key, label]) => `${label}:\n${structured[key]}`)
        .join('\n\n');

      contentJson = null;
    }

    try {
      setSaving(true);

      const payload = {
        client_id: form.client_id,
        type: form.type,
        format: form.format,
        content,
        contentJson,
        structured
      };

      if (form.session_id) {
        payload.session_id = form.session_id;
      }

      await api.post('/notes', payload);

      resetForm();
      setShowForm(false);
      setMessage('Clinical note saved successfully.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save the clinical note.'
      );
    } finally {
      setSaving(false);
    }
  };

  const generateSharedLink = async () => {
    if (!sharingClientId) {
      setError('Please select a client before generating a link.');
      return;
    }

    try {
      setGeneratingLink(true);
      setError('');
      setMessage('');
      setSharedNotesLink('');

      const response = await api.post(
        `/clients/${sharingClientId}/shared-notes-link`
      );

      const token = response.data?.token;

      if (!token) {
        throw new Error('The server did not return a sharing token.');
      }

      const link = `${window.location.origin}/shared-notes/${token}`;
      setSharedNotesLink(link);

      try {
        await navigator.clipboard.writeText(link);
        setMessage('New shared-notes link generated and copied. Previous link revoked.');
      } catch {
        setMessage('New shared-notes link generated. Copy it below. Previous link revoked.');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Could not generate the shared-notes link.'
      );
    } finally {
      setGeneratingLink(false);
    }
  };

  const copySharedLink = async () => {
    try {
      await navigator.clipboard.writeText(sharedNotesLink);
      setMessage('Shared-notes link copied.');
    } catch {
      setError('Clipboard access was unavailable. Select and copy the link manually.');
    }
  };

  return (
    <Shell>
      <div className="notes-page">
        <div className="notes-header">
          <div>
            <p className="notes-eyebrow">CLINICAL DOCUMENTATION</p>
            <h1>Clinical Notes</h1>
            <p>Create, organise and manage your client session notes.</p>
          </div>

          <button
            className="notes-primary-btn"
            onClick={() => {
              setError('');
              setMessage('');
              setShowForm(previous => !previous);
            }}
          >
            {showForm ? 'Cancel' : '+ New Note'}
          </button>
        </div>

        {error && <div className="notes-alert error">{error}</div>}
        {message && <div className="notes-alert success">{message}</div>}

        <div className="notes-stats">
          <div className="notes-stat-card">
            <span>Total Notes</span>
            <strong>{notes.length}</strong>
            <small>All saved clinical notes</small>
          </div>

          <div className="notes-stat-card">
            <span>Private Notes</span>
            <strong>{notes.filter(note => note.type === 'private').length}</strong>
            <small>Visible only to the therapist</small>
          </div>

          <div className="notes-stat-card">
            <span>Shared Notes</span>
            <strong>{notes.filter(note => note.type === 'shared').length}</strong>
            <small>Shared with clients</small>
          </div>
        </div>

        <section className="notes-sharing-card">
          <div className="notes-section-heading">
            <h2>Client Shared-Notes Access</h2>
            <p>
              Generate a private access link for a client to view only
              the notes you mark as shared.
            </p>
          </div>

          <div className="notes-sharing-controls">
            <select
              value={sharingClientId}
              onChange={event => {
                setSharingClientId(event.target.value);
                setSharedNotesLink('');
              }}
            >
              <option value="">Choose a client</option>
              {clients.map(client => (
                <option key={client._id} value={client._id}>
                  {client.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="notes-primary-btn"
              onClick={generateSharedLink}
              disabled={generatingLink || !sharingClientId}
            >
              {generatingLink ? 'Generating...' : 'Generate / Regenerate Link'}
            </button>
          </div>

          {sharedNotesLink && (
            <div className="notes-generated-link">
              <label htmlFor="shared-notes-link">Client access link</label>
              <div>
                <input
                  id="shared-notes-link"
                  value={sharedNotesLink}
                  readOnly
                  onFocus={event => event.target.select()}
                />
                <button
                  type="button"
                  className="notes-secondary-btn"
                  onClick={copySharedLink}
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          <p className="notes-sharing-warning">
            Treat this link as confidential. Anyone who has it can view
            the client's shared notes. Generating a new link revokes
            the previous one.
          </p>
        </section>

        {showForm && (
          <section className="notes-form-card">
            <div className="notes-section-heading">
              <h2>Create Clinical Note</h2>
              <p>Add documentation for an individual client.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="notes-form-grid">
                <label>
                  Select Client
                  <select
                    name="client_id"
                    value={form.client_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Choose a client</option>
                    {clients.map(client => (
                      <option key={client._id} value={client._id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Link to Session (Optional)
                  <select
                    name="session_id"
                    value={form.session_id}
                    onChange={handleChange}
                    disabled={!form.client_id}
                  >
                    <option value="">No session selected</option>
                    {clientSessions.map(session => (
                      <option key={session._id} value={session._id}>
                        {formatDate(session.startsAt)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Note Visibility
                  <select name="type" value={form.type} onChange={handleChange}>
                    <option value="private">Private — Therapist only</option>
                    <option value="shared">Shared — Client can view</option>
                  </select>
                </label>

                <label>
                  Note Format
                  <select
                    name="format"
                    value={form.format}
                    onChange={handleChange}
                    disabled={entitlementLoading}
                  >
                    <option value="freeform">Freeform — Rich text</option>
                    <option value="SOAP" disabled={!canAccess('templates')}>
                      SOAP{!canAccess('templates') ? ' — Basic/Premium' : ''}
                    </option>
                    <option value="DAP" disabled={!canAccess('templates')}>
                      DAP{!canAccess('templates') ? ' — Basic/Premium' : ''}
                    </option>
                  </select>
                </label>
              </div>

              {!entitlementLoading && !canAccess('templates') && (
                <p className="notes-sharing-info">
                  SOAP and DAP templates are available on Basic and Premium plans.
                  You can continue creating freeform rich-text notes on your current plan.
                </p>
              )}

              {form.format === 'freeform' ? (
                <div className="notes-content-label">
                  <span>Clinical Note Content</span>
                  <RichTextEditor
                    key={editorVersion}
                    onChange={({ content, contentJson }) => {
                      setForm(previous => ({
                        ...previous,
                        content,
                        contentJson
                      }));
                    }}
                  />
                </div>
              ) : (
                <div className="notes-structured-fields">
                  <h3>{form.format} Note Fields</h3>
                  {(form.format === 'SOAP' ? soapFields : dapFields).map(
                    ([key, label]) => (
                      <label key={key}>
                        {label}
                        <textarea
                          rows="4"
                          value={form.structured[key]}
                          onChange={event =>
                            handleStructuredChange(key, event.target.value)
                          }
                          placeholder={`Enter ${label.toLowerCase()} details...`}
                        />
                      </label>
                    )
                  )}
                </div>
              )}

              {form.type === 'shared' && (
                <p className="notes-sharing-info">
                  This note will be available to the client through their
                  shared-notes link. Private notes remain therapist-only.
                </p>
              )}

              <div className="notes-form-actions">
                <button
                  type="button"
                  className="notes-secondary-btn"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="notes-primary-btn"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Note'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="notes-history-card">
          <div className="notes-section-heading">
            <h2>Notes History</h2>
            <p>Review your previously saved clinical documentation.</p>
          </div>

          <div className="notes-filters">
            <input
              type="search"
              placeholder="Search by client name..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <select
              value={typeFilter}
              onChange={event => setTypeFilter(event.target.value)}
            >
              <option value="all">All notes</option>
              <option value="private">Private notes</option>
              <option value="shared">Shared notes</option>
            </select>
          </div>

          {loading ? (
            <div className="notes-empty-state">Loading clinical notes...</div>
          ) : filteredNotes.length === 0 ? (
            <div className="notes-empty-state">
              <h3>No clinical notes found</h3>
              <p>Your saved client notes will appear here.</p>
            </div>
          ) : (
            <div className="notes-list">
              {filteredNotes.map(note => (
                <article className="notes-item" key={note._id}>
                  <div className="notes-item-header">
                    <div>
                      <h3>{getClientName(note)}</h3>
                      <p>{formatDate(note.createdAt)}</p>
                    </div>

                    <span className={`notes-visibility ${note.type}`}>
                      {note.type === 'shared' ? 'Shared' : 'Private'}
                    </span>
                  </div>

                  <div className="notes-item-meta">
                    <span>Format: {note.format || 'Freeform'}</span>
                    {note.session_id && <span>Session linked</span>}
                  </div>

                  <NotePreview note={note} />
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
