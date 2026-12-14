import { useCallback, useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import Pager from '../../components/Pager.jsx';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import { dateTime } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';

const TABS = [
  { id: 'new', label: 'New' },
  { id: 'read', label: 'Read' },
  { id: 'resolved', label: 'Resolved' },
  { id: '', label: 'All' },
];

const CHIP = {
  new: 'bg-rose-500/20 text-rose-300',
  read: 'bg-sky-500/15 text-sky-300',
  resolved: 'bg-emerald-500/15 text-emerald-300',
};

function MessageCard({ m, onChanged, setError }) {
  const [note, setNote] = useState(m.adminNote || '');
  const [open, setOpen] = useState(m.status === 'new');
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');

  async function sendReply() {
    if (reply.trim().length < 2) return;
    setSending(true);
    setSent('');
    try {
      await api.post(`/admin/messages/${m.id}/reply`, { body: reply });
      setSent(`Reply sent to ${m.email}`);
      setReply('');
      setReplying(false);
      onChanged();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSending(false);
    }
  }

  async function update(body) {
    try {
      await api.patch(`/admin/messages/${m.id}`, body);
      onChanged();
    } catch (err) {
      setError(getError(err));
    }
  }

  async function remove() {
    if (!window.confirm('Delete this message permanently?')) return;
    try {
      await api.delete(`/admin/messages/${m.id}`);
      onChanged();
    } catch (err) {
      setError(getError(err));
    }
  }

  const toggle = () => {
    setOpen((v) => !v);
    if (m.status === 'new' && !open) update({ status: 'read' });
  };

  return (
    <div className={`card p-5 ${m.status === 'new' ? 'border-rose-500/30' : ''}`}>
      <button type="button" onClick={toggle} className="flex w-full flex-wrap items-start justify-between gap-3 text-left">
        <div className="min-w-0">
          <div className="truncate font-bold text-white">{m.subject}</div>
          <div className="text-xs text-slate-400">
            {m.name} · {m.email} · {dateTime(m.createdAt)}
          </div>
        </div>
        <span className={`chip ${CHIP[m.status]}`}>{m.status}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="whitespace-pre-line rounded-xl bg-slate-950/60 p-4 text-sm text-slate-200">{m.message}</p>

          <div>
            <label className="label" htmlFor={`note-${m.id}`}>Internal note (only admins see this)</label>
            <textarea id={`note-${m.id}`} className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            {note !== (m.adminNote || '') && (
              <button className="btn-ghost mt-2 px-3 py-1.5" onClick={() => update({ adminNote: note })}>
                Save note
              </button>
            )}
          </div>

          {Array.isArray(m.replies) && m.replies.length > 0 && (
            <div className="space-y-2">
              <div className="label">Replies sent</div>
              {m.replies.map((r, i) => (
                <div key={i} className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-slate-200">
                  <div className="mb-1 text-xs text-slate-400">{dateTime(r.sentAt)}</div>
                  <p className="whitespace-pre-line">{r.body}</p>
                </div>
              ))}
            </div>
          )}

          {sent && <p className="text-sm font-semibold text-emerald-300">{sent}</p>}

          {replying && (
            <div>
              <label className="label" htmlFor={`reply-${m.id}`}>Your reply to {m.email}</label>
              <textarea
                id={`reply-${m.id}`}
                className="input"
                rows={5}
                maxLength={5000}
                autoFocus
                placeholder="Write your reply here..."
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <div className="mt-2 flex gap-2">
                <button className="btn-gold" disabled={sending || reply.trim().length < 2} onClick={sendReply}>
                  <Icon name="mail" size={16} />
                  {sending ? 'Sending...' : 'Send email'}
                </button>
                <button className="btn-ghost" disabled={sending} onClick={() => setReplying(false)}>Cancel</button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!replying && (
              <button className="btn-gold" onClick={() => { setSent(''); setReplying(true); }}>
                <Icon name="mail" size={16} />
                Reply by email
              </button>
            )}
            {m.status !== 'resolved' ? (
              <button className="btn-primary" onClick={() => update({ status: 'resolved' })}>Mark resolved</button>
            ) : (
              <button className="btn-ghost" onClick={() => update({ status: 'new' })}>Reopen</button>
            )}
            {m.status === 'read' && (
              <button className="btn-ghost" onClick={() => update({ status: 'new' })}>Mark unread</button>
            )}
            <button className="btn-danger ml-auto" onClick={remove}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminMessages() {
  const [status, setStatus] = useState('new');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/messages', { params: { status: status || undefined, q: q || undefined, page } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [status, q, page]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  // New messages appear by themselves: the layout announces new data, and we also refresh every 8 seconds.
  useEffect(() => {
    const refresh = () => !document.hidden && load();
    const timer = setInterval(refresh, 8000);
    window.addEventListener('admin-new-data', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('admin-new-data', refresh);
    };
  }, [load]);

  const changed = () => {
    load();
    window.dispatchEvent(new Event('admin-counts-changed'));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Messages</h1>
        <p className="text-sm text-slate-400">Messages sent through the Contact page.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
          {TABS.map((t) => (
            <button
              key={t.id || 'all'}
              onClick={() => {
                setStatus(t.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                status === t.id ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
              {data && <span className="ml-1.5 text-xs opacity-70">{t.id ? data.counts[t.id] : data.counts.all}</span>}
            </button>
          ))}
        </div>
        <input
          className="input w-full sm:w-64"
          placeholder="Search messages..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <ErrorBox message={error} />
      {!data && !error && <Spinner label="Loading messages..." />}
      {data && data.messages.length === 0 && (
        <div className="card p-10 text-center text-slate-400">No messages here.</div>
      )}

      <div className="space-y-3">
        {data?.messages.map((m) => (
          <MessageCard key={m.id} m={m} onChanged={changed} setError={setError} />
        ))}
      </div>

      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
