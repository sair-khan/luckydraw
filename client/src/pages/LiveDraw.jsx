import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { getSocket } from '../api/socket.js';
import Spinner from '../components/Spinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Reel from '../components/Reel.jsx';
import VerifyModal from '../components/VerifyModal.jsx';
import { dateTime, num, ordinalPrize } from '../lib/format.js';
import Icon from '../components/Icon.jsx';
import Confetti from '../components/Confetti.jsx';

/**
 * Live draw room  (/draw/live/:drawId)
 * Access gatekeeper: the REST call and the socket join both require login AND a ticket for this
 * draw's campaign. Everyone else sees the "blocked" screen below.
 */
export default function LiveDraw() {
  const { drawId } = useParams();

  const [gate, setGate] = useState({ status: 'checking' }); // checking | allowed | denied | notfound | error
  const [info, setInfo] = useState(null);
  const [phase, setPhase] = useState('lobby'); // lobby | countdown | spinning | completed
  const [countdown, setCountdown] = useState(null);
  const [current, setCurrent] = useState(null);
  const [reel, setReel] = useState(0);
  const [reelLocked, setReelLocked] = useState(false);
  const [announced, setAnnounced] = useState([]);
  const [totalSlots, setTotalSlots] = useState(0);
  const [totalTickets, setTotalTickets] = useState(0);
  const [viewers, setViewers] = useState(1);
  const [showVerify, setShowVerify] = useState(false);

  const applySnapshot = useCallback((snap) => {
    if (!snap) return;
    setPhase(snap.phase === 'live' ? 'countdown' : snap.phase);
    setAnnounced(snap.announced || []);
    setCurrent(snap.current || null);
    setTotalSlots(snap.totalSlots || 0);
    if (snap.totalTickets) setTotalTickets(snap.totalTickets);
  }, []);

  // 1) Gatekeeper check over REST
  useEffect(() => {
    let cancelled = false;
    setGate({ status: 'checking' });
    api
      .get(`/draws/${drawId}/live`)
      .then((res) => {
        if (cancelled) return;
        setInfo(res.data);
        applySnapshot(res.data.snapshot);
        setGate({ status: 'allowed' });
      })
      .catch((err) => {
        if (cancelled) return;
        const code = err.response?.status;
        setGate({
          status: code === 403 ? 'denied' : code === 404 ? 'notfound' : 'error',
          message: getError(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [drawId, applySnapshot]);

  // 2) Join the realtime room (the server re-checks the ticket) and listen for the show
  useEffect(() => {
    if (gate.status !== 'allowed') return undefined;
    const socket = getSocket();

    const join = () =>
      socket.emit('join_draw', drawId, (res) => {
        if (!res || !res.ok) {
          setGate({
            status: res?.error === 'NO_TICKET' || res?.error === 'AUTH_REQUIRED' ? 'denied' : 'error',
            message: 'The live room refused your connection.',
          });
          return;
        }
        applySnapshot(res.snapshot);
        setViewers(res.viewers);
      });

    const mine = (fn) => (p) => {
      if (!p.drawId || p.drawId === drawId) fn(p);
    };

    const handlers = {
      draw_started: mine((p) => {
        setPhase('countdown');
        setTotalSlots(p.totalSlots);
        if (p.totalTickets) setTotalTickets(p.totalTickets);
      }),
      draw_countdown: mine((p) => {
        setPhase('countdown');
        setCountdown(p.seconds);
      }),
      draw_slot_start: mine((p) => {
        setPhase('spinning');
        setCurrent(p);
        setReelLocked(false);
      }),
      draw_tick: mine((p) => {
        setReel(p.number);
        if (p.final) setReelLocked(true);
      }),
      draw_winner: mine((p) => {
        setAnnounced((list) => (list.some((w) => w.slotIndex === p.slotIndex) ? list : [...list, p]));
      }),
      draw_complete: mine(() => {
        setPhase('completed');
        setCurrent(null);
      }),
      draw_viewers: mine((p) => setViewers(p.viewers)),
    };

    join();
    socket.on('connect', join);
    Object.entries(handlers).forEach(([event, fn]) => socket.on(event, fn));

    return () => {
      socket.emit('leave_draw', drawId);
      socket.off('connect', join);
      Object.entries(handlers).forEach(([event, fn]) => socket.off(event, fn));
    };
  }, [gate.status, drawId, applySnapshot]);

  const myNumbers = useMemo(() => new Set((info?.myTickets || []).map((t) => t.number)), [info]);
  const myWins = announced.filter((w) => myNumbers.has(w.ticketNumber));
  const digits = Math.max(3, String(totalTickets || info?.draw?.totalTickets || 100).length);

  // ----------------------------------------------------------------- blocked / loading states
  if (gate.status === 'checking') return <Spinner label="Checking your ticket..." />;

  if (gate.status !== 'allowed') {
    const denied = gate.status === 'denied';
    return (
      <div className="container-page flex justify-center py-20">
        <div className="card max-w-md space-y-4 p-8 text-center">
          <Icon name={denied ? 'lock' : 'alert'} size={48} className="mx-auto text-amber-300" />
          <h1 className="text-2xl font-extrabold">
            {denied ? 'Ticket holders only' : gate.status === 'notfound' ? 'Draw not found' : 'Could not open the room'}
          </h1>
          <p className="text-slate-400">
            {denied
              ? 'The live draw room is only open to players who bought at least one ticket for this draw.'
              : gate.message}
          </p>
          <Link to="/" className="btn-primary">
            Browse draws
          </Link>
        </div>
      </div>
    );
  }

  const campaign = info.campaign;
  const latestFirst = [...announced].sort((a, b) => b.slotIndex - a.slotIndex);
  // Winner of the draw slot that is on the reel right now (announced by the server once the reel locks).
  const justWon = current ? announced.find((w) => w.slotIndex === current.slotIndex) : null;
  const eligible = totalTickets || info?.draw?.totalTickets || 0;

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={`/campaigns/${campaign.id}`} className="text-sm text-slate-400 hover:text-white">
            ← {campaign.title}
          </Link>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">Live draw</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="chip gap-1.5 bg-slate-800 text-slate-300">
            <Icon name="users" size={14} />
            {viewers} watching
          </span>
          <StatusBadge status={phase === 'completed' ? 'completed' : phase === 'lobby' ? 'sales_closed' : 'live'} />
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-xs">
        {eligible > 0 && (
          <span className="chip gap-1.5 bg-white/[0.05] text-slate-300 ring-1 ring-inset ring-white/10">
            <Icon name="ticket" size={14} />
            Eligible tickets: {num(eligible)}
          </span>
        )}
        {campaign.endsAt && (
          <span className="chip gap-1.5 bg-white/[0.05] text-slate-300 ring-1 ring-inset ring-white/10">
            <Icon name="clock" size={14} />
            Sales closed {dateTime(campaign.endsAt)}
          </span>
        )}
        <Link
          to={`/verify/${campaign.id}`}
          className="chip gap-1.5 bg-brand-500/15 text-brand-200 ring-1 ring-inset ring-brand-400/30 hover:bg-brand-500/25"
        >
          <Icon name="shield" size={14} />
          Public result verification
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* ----------------------------- stage ----------------------------- */}
        <section className="card relative flex min-h-[26rem] flex-col items-center justify-center gap-6 overflow-hidden bg-[radial-gradient(60%_55%_at_50%_0%,rgba(139,92,246,0.28),transparent)] p-6 text-center sm:p-10">
          {phase === 'completed' && <Confetti />}
          {phase === 'lobby' && (
            <>
              <Icon name="clock" size={60} className="text-brand-200" />
              <h2 className="text-2xl font-extrabold">Waiting for the host to start the draw</h2>
              <p className="max-w-md text-slate-400">
                Stay on this page. When the draw starts you will watch every winning number appear live, together
                with all other ticket holders.
              </p>
            </>
          )}

          {phase === 'countdown' && (
            <>
              <p className="text-sm font-bold uppercase tracking-[0.25em] text-amber-300">The draw begins in</p>
              <div className="flex h-40 w-40 animate-pulseRing items-center justify-center rounded-full border-4 border-brand-400 bg-brand-500/10 font-display text-8xl font-black text-white shadow-glow">
                {countdown ?? '…'}
              </div>
            </>
          )}

          {phase === 'spinning' && current && (
            <>
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.25em] text-amber-300">
                  {ordinalPrize(current.prizeTier)} · draw {current.slotIndex + 1} of {totalSlots}
                </p>
                <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                  {current.prizeName}
                  {current.position > 1 || totalSlots > 1 ? (
                    <span className="text-slate-400"> #{current.position}</span>
                  ) : null}
                </h2>
              </div>
              <Reel value={reel} digits={digits} spinning={!reelLocked} locked={reelLocked} />
              {justWon ? (
                <div className="w-full max-w-sm animate-winnerGlow rounded-2xl border border-amber-300/50 bg-gradient-to-b from-amber-300/20 to-amber-300/5 p-5">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
                    <Icon name="trophy" size={16} />
                    We have a winner
                  </div>
                  <div className="mt-3 flex animate-pop items-center justify-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-aurora-gradient font-display text-xl font-black text-white">
                      {(justWon.winnerName || '?').trim().charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 text-left">
                      <div className="truncate text-lg font-bold text-white">{justWon.winnerName}</div>
                      <div className="text-xs text-slate-300">
                        Entry <span className="font-mono font-bold text-amber-300">{justWon.ticketCode}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-400">{reelLocked ? 'We have a winner!' : 'Spinning...'}</p>
              )}
            </>
          )}

          {phase === 'completed' && (
            <>
              <Icon name="trophy" size={60} className="text-amber-300" />
              <h2 className="text-3xl font-black">The draw is complete!</h2>
              {myWins.length > 0 ? (
                <div className="rounded-2xl border border-amber-300/50 bg-amber-300/10 px-6 py-4 text-amber-200">
                  <div className="text-2xl font-black">YOU WON!</div>
                  <ul className="mt-2 text-sm">
                    {myWins.map((w) => (
                      <li key={w.slotIndex}>
                        {w.prizeName} — ticket {w.ticketCode}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-slate-400">Better luck next time. You can verify the draw was fair below.</p>
              )}
              <button className="btn-gold" onClick={() => setShowVerify(true)}>
                <Icon name="shield" size={16} />
                Verify this draw
              </button>
              <p className="max-w-md text-xs text-slate-500">
                The secret server seed has now been revealed. Your browser will confirm that it matches the hash that
                was published before ticket sales opened.
              </p>
            </>
          )}

          {phase === 'spinning' && !current && <p className="text-slate-400">Next draw coming up...</p>}
        </section>

        {/* ----------------------------- sidebar ----------------------------- */}
        <aside className="space-y-4">
          <div className="card space-y-3 p-5">
            <h3 className="font-bold">Your tickets</h3>
            <div className="flex flex-wrap gap-1.5">
              {info.myTickets.map((t) => {
                const won = announced.some((w) => w.ticketNumber === t.number);
                return (
                  <span
                    key={t.number}
                    className={`chip font-mono ${won ? 'animate-pop bg-amber-400 text-slate-900' : 'bg-brand-500/20 text-brand-100'}`}
                  >
                    {t.code}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card space-y-3 p-5">
            <h3 className="font-bold">
              Winners so far <span className="text-slate-500">({announced.length}/{totalSlots || '?'})</span>
            </h3>
            {latestFirst.length === 0 && <p className="text-sm text-slate-500">Nobody yet - the show has not started.</p>}
            <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {latestFirst.map((w) => {
                const mineWin = myNumbers.has(w.ticketNumber);
                return (
                  <li
                    key={w.slotIndex}
                    className={`animate-slideUp rounded-xl border p-3 text-sm ${
                      mineWin ? 'border-amber-300/60 bg-amber-300/10' : 'border-slate-800 bg-slate-950/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-white">{w.prizeName}</span>
                      <span className="font-mono font-bold text-amber-300">{w.ticketCode}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {w.winnerName}
                      {mineWin && <span className="ml-1 font-bold text-amber-300">(you!)</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="card space-y-2 p-5 text-xs text-slate-400">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Icon name="lock" size={16} />
              Locked before the draw
            </h3>
            <p>Server hash published before ticket sales:</p>
            <code className="h-mono block rounded-lg bg-slate-950/70 p-2">{campaign.fairness.serverHash}</code>
          </div>
        </aside>
      </div>

      {showVerify && <VerifyModal campaignId={campaign.id} onClose={() => setShowVerify(false)} />}
    </div>
  );
}
