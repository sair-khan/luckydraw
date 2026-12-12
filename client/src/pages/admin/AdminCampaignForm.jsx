import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import { money, num } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';
import { pickImageAsDataUrl } from '../../lib/image.js';

// Quick choices for the prize type. "Other" lets the admin type any prize name.
const PRIZE_TYPES = ['Car', 'Smartphone', 'Smartwatch', 'Laptop', 'Motorcycle', 'Cash prize'];
const OTHER = 'Other';
const typeOf = (name) => (PRIZE_TYPES.includes(name) ? name : OTHER);

const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const emptyPrize = (tier) => ({ tier, name: '', quantity: 1, costPerUnit: 0, description: '', imageUrl: '' });

const defaultForm = () => ({
  title: '',
  description: '',
  bannerUrl: '',
  ticketPrice: 10,
  maxTickets: 500,
  maxTicketsPerUser: 50,
  endsAt: toLocalInput(Date.now() + 24 * 60 * 60 * 1000),
  prizes: [
    { tier: 1, name: 'Car', quantity: 1, costPerUnit: 8000, description: '', imageUrl: '' },
    { tier: 2, name: 'Smartphone', quantity: 10, costPerUnit: 300, description: '', imageUrl: '' },
    { tier: 3, name: 'Smartwatch', quantity: 20, costPerUnit: 100, description: '', imageUrl: '' },
  ],
});

export default function AdminCampaignForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(defaultForm);
  const [status, setStatus] = useState('draft');
  const [loading, setLoading] = useState(editing);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!editing) return;
    api
      .get(`/admin/campaigns/${id}`)
      .then((res) => {
        const c = res.data.campaign;
        setStatus(c.status);
        setForm({
          title: c.title,
          description: c.description || '',
          bannerUrl: c.bannerUrl || '',
          ticketPrice: c.ticketPrice,
          maxTickets: c.maxTickets,
          maxTicketsPerUser: c.maxTicketsPerUser,
          endsAt: toLocalInput(c.endsAt),
          prizes: c.prizes.map((p) => ({
            tier: p.tier,
            name: p.name,
            quantity: p.quantity,
            costPerUnit: p.costPerUnit,
            description: p.description || '',
            imageUrl: p.imageUrl || '',
          })),
        });
      })
      .catch((err) => setError(getError(err)))
      .finally(() => setLoading(false));
  }, [editing, id]);

  // After publishing, money-affecting fields are locked on the server too.
  const locked = editing && status !== 'draft';

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setPrize = (index, key) => (e) =>
    setForm((f) => ({
      ...f,
      prizes: f.prizes.map((p, i) => (i === index ? { ...p, [key]: e.target.value } : p)),
    }));
  const setPrizeFields = (index, fields) =>
    setForm((f) => ({ ...f, prizes: f.prizes.map((p, i) => (i === index ? { ...p, ...fields } : p)) }));

  // Choosing a prize type fills in its name. "Other" clears a preset name so the admin can type their own.
  const choosePrizeType = (index, type) =>
    setForm((f) => ({
      ...f,
      prizes: f.prizes.map((p, i) => {
        if (i !== index) return p;
        if (type !== OTHER) return { ...p, name: type };
        return { ...p, name: PRIZE_TYPES.includes(p.name) ? '' : p.name };
      }),
    }));

  async function choosePrizeImage(index, file) {
    if (!file) return;
    setError('');
    try {
      setPrizeFields(index, { imageUrl: await pickImageAsDataUrl(file) });
    } catch (err) {
      setError(err.message);
    }
  }

  const addPrize = () => setForm((f) => ({ ...f, prizes: [...f.prizes, emptyPrize(f.prizes.length + 1)] }));
  const removePrize = (index) =>
    setForm((f) => ({
      ...f,
      prizes: f.prizes.filter((_, i) => i !== index).map((p, i) => ({ ...p, tier: i + 1 })),
    }));

  const preview = useMemo(() => {
    const price = Number(form.ticketPrice) || 0;
    const max = Number(form.maxTickets) || 0;
    const investment = form.prizes.reduce((s, p) => s + (Number(p.quantity) || 0) * (Number(p.costPerUnit) || 0), 0);
    const winners = form.prizes.reduce((s, p) => s + (Number(p.quantity) || 0), 0);
    return {
      investment,
      winners,
      maxRevenue: price * max,
      maxProfit: price * max - investment,
      breakEven: price > 0 ? Math.ceil(investment / price) : null,
    };
  }, [form]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = {
        title: form.title,
        description: form.description,
        bannerUrl: form.bannerUrl,
        ticketPrice: Number(form.ticketPrice),
        maxTickets: Number(form.maxTickets),
        maxTicketsPerUser: Number(form.maxTicketsPerUser),
        endsAt: new Date(form.endsAt).toISOString(),
        prizes: form.prizes.map((p, i) => ({
          tier: i + 1,
          name: p.name,
          description: p.description,
          quantity: Number(p.quantity),
          costPerUnit: Number(p.costPerUnit),
          imageUrl: p.imageUrl || '',
        })),
      };
      const res = editing
        ? await api.put(`/admin/campaigns/${id}`, payload)
        : await api.post('/admin/campaigns', payload);
      navigate(`/admin/campaigns/${res.data.campaign.id}`);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Loading campaign..." />;

  return (
    <div className="max-w-4xl">
      <Link to={editing ? `/admin/campaigns/${id}` : '/admin'} className="mb-4 inline-block text-sm text-slate-400 hover:text-white">
        ← Back
      </Link>
      <h1 className="mb-6 text-3xl font-black">{editing ? 'Edit campaign' : 'New campaign'}</h1>

      {locked && (
        <div className="mb-6 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          This campaign is already published. Price, capacity and prizes are locked so players can trust the rules.
          You can still change the text, per-person limit and extend the end time.
        </div>
      )}

      <form onSubmit={submit} className="space-y-8">
        <ErrorBox message={error} />

        <section className="card space-y-5 p-6">
          <h2 className="text-lg font-bold">Campaign details</h2>
          <div>
            <label className="label" htmlFor="title">Title</label>
            <input id="title" className="input" required minLength={3} value={form.title} onChange={set('title')} />
          </div>
          <div>
            <label className="label" htmlFor="description">Description</label>
            <textarea id="description" rows={3} className="input" value={form.description} onChange={set('description')} />
          </div>
          <div>
            <label className="label" htmlFor="bannerUrl">Banner image URL (optional)</label>
            <input id="bannerUrl" type="url" className="input" value={form.bannerUrl} onChange={set('bannerUrl')} placeholder="https://..." />
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label" htmlFor="ticketPrice">Ticket price</label>
              <input id="ticketPrice" type="number" min="0" step="0.01" required disabled={locked} className="input" value={form.ticketPrice} onChange={set('ticketPrice')} />
            </div>
            <div>
              <label className="label" htmlFor="maxTickets">Max tickets</label>
              <input id="maxTickets" type="number" min="1" required disabled={locked} className="input" value={form.maxTickets} onChange={set('maxTickets')} />
            </div>
            <div>
              <label className="label" htmlFor="maxTicketsPerUser">Max per person</label>
              <input id="maxTicketsPerUser" type="number" min="1" required className="input" value={form.maxTicketsPerUser} onChange={set('maxTicketsPerUser')} />
            </div>
            <div>
              <label className="label" htmlFor="endsAt">Draw date &amp; time</label>
              <input id="endsAt" type="datetime-local" required className="input" value={form.endsAt} onChange={set('endsAt')} />
            </div>
          </div>
        </section>

        <section className="card space-y-5 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Prize tiers</h2>
              <p className="text-xs text-slate-500">Tier 1 is the grand prize. Cost is what each item costs you.</p>
            </div>
            {!locked && (
              <button type="button" className="btn-ghost" onClick={addPrize}>
                + Add tier
              </button>
            )}
          </div>

          <div className="space-y-3">
            {form.prizes.map((p, i) => (
              <div key={i} className="grid items-end gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4 sm:grid-cols-[70px_150px_1fr_100px_140px_auto]">
                <div>
                  <div className="label">Tier</div>
                  <div className="flex h-10 items-center justify-center rounded-xl bg-slate-800 font-bold">{i + 1}</div>
                </div>
                <div>
                  <label className="label" htmlFor={`ptype-${i}`}>Prize type</label>
                  <select id={`ptype-${i}`} className="input" disabled={locked} value={typeOf(p.name)} onChange={(e) => choosePrizeType(i, e.target.value)}>
                    {[...PRIZE_TYPES, OTHER].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Prize name</label>
                  <input className="input" required disabled={locked} value={p.name} onChange={setPrize(i, 'name')} placeholder="e.g. Honda Civic 2026" />
                </div>
                <div>
                  <label className="label">Quantity</label>
                  <input type="number" min="1" required disabled={locked} className="input" value={p.quantity} onChange={setPrize(i, 'quantity')} />
                </div>
                <div>
                  <label className="label">Cost per item</label>
                  <input type="number" min="0" step="0.01" required disabled={locked} className="input" value={p.costPerUnit} onChange={setPrize(i, 'costPerUnit')} />
                </div>
                {!locked && form.prizes.length > 1 && (
                  <button type="button" className="btn-ghost h-10 px-3 text-rose-300" onClick={() => removePrize(i)} aria-label="Remove tier" title="Remove tier">
                    <Icon name="x" size={16} />
                  </button>
                )}
                <div className="flex flex-wrap items-center gap-3 sm:col-span-full">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={`Tier ${i + 1} prize`} className="h-16 w-24 rounded-lg object-cover ring-1 ring-white/10" />
                  ) : (
                    <div className="flex h-16 w-24 items-center justify-center rounded-lg bg-slate-900 text-xs text-slate-500 ring-1 ring-white/10">No picture</div>
                  )}
                  {!locked && (
                    <>
                      <label className="btn-ghost cursor-pointer">
                        <Icon name="plus" size={16} />
                        {p.imageUrl ? 'Change picture' : 'Add picture from gallery'}
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            choosePrizeImage(i, e.target.files && e.target.files[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {p.imageUrl && (
                        <button type="button" className="btn-ghost text-rose-300" onClick={() => setPrizeFields(i, { imageUrl: '' })}>
                          Remove picture
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="label">Total winners</div>
            <div className="text-2xl font-black">{num(preview.winners)}</div>
          </div>
          <div>
            <div className="label">Total investment</div>
            <div className="text-2xl font-black">{money(preview.investment)}</div>
          </div>
          <div>
            <div className="label">Break-even tickets</div>
            <div className="text-2xl font-black">{preview.breakEven == null ? '-' : num(preview.breakEven)}</div>
            <div className="text-xs text-slate-500">of {num(form.maxTickets)} available</div>
          </div>
          <div>
            <div className="label">Profit if sold out</div>
            <div className={`text-2xl font-black ${preview.maxProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {money(preview.maxProfit)}
            </div>
          </div>
        </section>

        <div className="flex justify-end gap-3">
          <Link to={editing ? `/admin/campaigns/${id}` : '/admin'} className="btn-ghost">
            Cancel
          </Link>
          <button className="btn-gold px-8" disabled={busy}>
            {busy ? 'Saving...' : editing ? 'Save changes' : 'Create campaign (draft)'}
          </button>
        </div>
      </form>
    </div>
  );
}
