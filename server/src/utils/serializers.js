'use strict';

/**
 * Serializers decide exactly what leaves the server.
 * - Public output NEVER contains prize cost prices, investment, profit or the secret seed.
 * - Admin output adds the financial fields, but still never exposes the seed before the reveal.
 */

const publicPrize = (p) => ({
  id: String(p._id),
  tier: p.tier,
  name: p.name,
  description: p.description,
  quantity: p.quantity,
  imageUrl: p.imageUrl,
});

const adminPrize = (p) => ({
  ...publicPrize(p),
  costPerUnit: p.costPerUnit,
  totalCost: p.quantity * p.costPerUnit,
});

function baseCampaign(c) {
  const f = c.fairness || {};
  const revealed = Boolean(f.seedRevealed);
  const entropy = f.publicEntropy && f.publicEntropy.value ? f.publicEntropy : null;

  return {
    id: String(c._id),
    title: c.title,
    description: c.description,
    bannerUrl: c.bannerUrl,
    ticketPrice: c.ticketPrice,
    maxTickets: c.maxTickets,
    maxTicketsPerUser: c.maxTicketsPerUser,
    ticketsSold: c.ticketsSold,
    ticketsRemaining: Math.max(0, c.maxTickets - c.ticketsSold),
    endsAt: c.endsAt,
    status: c.status,
    totalWinners: c.prizes.reduce((sum, p) => sum + p.quantity, 0),
    prizes: c.prizes.map(publicPrize),
    createdAt: c.createdAt,
    fairness: {
      serverHash: f.serverHash,
      seedRevealed: revealed,
      revealedAt: f.revealedAt,
      serverSeed: revealed && f.serverSeed ? f.serverSeed : undefined,
      ticketsAtClose: f.ticketsAtClose,
      publicEntropy: entropy
        ? {
            source: entropy.source,
            reference: entropy.reference,
            value: entropy.value,
            fetchedAt: entropy.fetchedAt,
          }
        : null,
      algorithmVersion: f.algorithmVersion,
      reopenCount: f.reopenCount || 0,
    },
  };
}

const publicCampaign = (c, extra = {}) => ({ ...baseCampaign(c), ...extra });

function adminCampaign(c, extra = {}) {
  const base = baseCampaign(c);
  const totalInvestment = c.prizes.reduce((sum, p) => sum + p.quantity * p.costPerUnit, 0);
  const totalRevenue = c.ticketsSold * c.ticketPrice;
  return {
    ...base,
    prizes: c.prizes.map(adminPrize),
    totalInvestment,
    totalRevenue,
    netProfit: totalRevenue - totalInvestment,
    createdBy: String(c.createdBy),
    ...extra,
  };
}

/** Draw summary. Winners are only included once the draw is completed. */
function publicDraw(draw) {
  if (!draw) return null;
  const out = {
    id: String(draw._id),
    campaign: String(draw.campaign),
    status: draw.status,
    startedAt: draw.startedAt,
    completedAt: draw.completedAt,
    totalTickets: draw.totalTickets,
    algorithmVersion: draw.algorithmVersion,
  };
  if (draw.status === 'completed') {
    out.winners = draw.winners.map((w) => ({
      prizeTier: w.prizeTier,
      prizeName: w.prizeName,
      position: w.position,
      ticketNumber: w.ticketNumber,
      ticketCode: w.ticketCode,
      winnerName: w.winnerDisplayName,
    }));
  }
  return out;
}

const publicTicket = (t) => ({
  id: String(t._id),
  number: t.number,
  code: t.code,
  orderId: t.orderId,
  pricePaid: t.pricePaid,
  isWinner: t.isWinner,
  paymentStatus: t.paymentStatus,
  createdAt: t.createdAt,
});

module.exports = { publicPrize, publicCampaign, adminCampaign, publicDraw, publicTicket };
