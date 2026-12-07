import { useCallback, useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Pager from '../../components/Pager.jsx';
import Spinner, { ErrorBox, SuccessBox } from '../../components/Spinner.jsx';
import { dateTime, money, num } from '../../lib/format.js';

function ResetPasswordModal({ user, onClose, onDone }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/admin/users/${user.id}/reset-password`, { password });
      onDone(data.message);
    } catch (err) {
      setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 p-6">
        <h2 className="text-lg font-bold">Reset password</h2>
        <p className="text-sm text-slate-400">
          Set a new password for <b className="text-slate-200">{user.email}</b>. Share it with them securely and ask them
          to change it.
        </p>
        <div>
          <label className="label" htmlFor="newpw">New password (min 8 characters)</label>
          <input id="newpw" className="input" type="text" minLength={8} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </div>
        <ErrorBox message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-gold" disabled={busy || password.length < 8}>{busy ? 'Saving...' : 'Set password'}</button>
        </div>
      </form>
    </div>
  );
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [filters, setFilters] = useState({ q: '', role: '', status: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [resetFor, setResetFor] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/users', {
        params: { q: filters.q || undefined, role: filters.role || undefined, status: filters.status || undefined, page },
      });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [filters, page]);

  useEffect(() => {
    const t = setTimeout(load, filters.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filters.q]);

  async function patch(u, body, okMessage) {
    setFlash('');
    setError('');
    try {
      await api.patch(`/admin/users/${u.id}`, body);
      setFlash(okMessage);
      load();
      window.dispatchEvent(new Event('admin-counts-changed'));
    } catch (err) {
      setError(getError(err));
    }
  }

  const setF = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Users</h1>
        <p className="text-sm text-slate-400">Manage accounts, roles and access.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input className="input w-full sm:w-64" placeholder="Search name or email..." value={filters.q} onChange={setF('q')} />
        <select className="input w-[calc(50%-0.375rem)] sm:w-40" value={filters.role} onChange={setF('role')} aria-label="Filter by role">
          <option value="">All roles</option>
          <option value="user">Users</option>
          <option value="admin">Admins</option>
        </select>
        <select className="input w-[calc(50%-0.375rem)] sm:w-44" value={filters.status} onChange={setF('status')} aria-label="Filter by status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={flash} />
      {!data && !error && <Spinner label="Loading users..." />}

      {data && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Tickets</th>
                  <th className="px-3 py-3 text-right">Spent</th>
                  <th className="px-3 py-3">Last login</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.users.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No users match.</td></tr>
                )}
                {data.users.map((u) => {
                  const isSelf = u.id === me?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-white">{u.name} {isSelf && <span className="text-xs text-amber-300">(you)</span>}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`chip ${u.role === 'admin' ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-700/60 text-slate-300'}`}>{u.role}</span>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`chip ${u.isActive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{num(u.tickets)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{money(u.spent)}</td>
                      <td className="px-3 py-3 text-xs text-slate-400">{u.lastLoginAt ? dateTime(u.lastLoginAt) : 'never'}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {!isSelf && (
                            <>
                              <button
                                className="btn-ghost px-2.5 py-1 text-xs"
                                onClick={() =>
                                  window.confirm(`${u.role === 'admin' ? 'Remove admin rights from' : 'Make admin:'} ${u.email}?`) &&
                                  patch(u, { role: u.role === 'admin' ? 'user' : 'admin' }, `${u.email} is now ${u.role === 'admin' ? 'a regular user' : 'an admin'}.`)
                                }
                              >
                                {u.role === 'admin' ? 'Make user' : 'Make admin'}
                              </button>
                              <button
                                className={`${u.isActive ? 'btn-danger' : 'btn-primary'} px-2.5 py-1 text-xs`}
                                onClick={() =>
                                  window.confirm(`${u.isActive ? 'Suspend' : 'Reactivate'} ${u.email}?`) &&
                                  patch(u, { isActive: !u.isActive }, `${u.email} was ${u.isActive ? 'suspended' : 'reactivated'}.`)
                                }
                              >
                                {u.isActive ? 'Suspend' : 'Reactivate'}
                              </button>
                            </>
                          )}
                          <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setResetFor(u)}>
                            Reset password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-800 px-4 pb-3">
            <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        </div>
      )}

      {resetFor && (
        <ResetPasswordModal
          user={resetFor}
          onClose={() => setResetFor(null)}
          onDone={(msg) => {
            setResetFor(null);
            setFlash(msg);
          }}
        />
      )}
    </div>
  );
}
