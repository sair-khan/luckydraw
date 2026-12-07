import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';

/**
 * The "Buy Ticket" button on the draw page. It always opens the dedicated Buy Ticket form
 * (/buy/:id) where the buyer enters their details and picks Bank / Easypaisa / JazzCash.
 * Logged-out visitors are sent to log in first and come straight back to that form.
 */
export default function TicketPurchase({ campaign, ownedCount }) {
  const { user } = useAuth();

  const buyPath = `/buy/${campaign.id}`;
  const allowance = Math.max(0, campaign.maxTicketsPerUser - ownedCount);
  const maxQty = Math.min(campaign.ticketsRemaining, allowance);

  if (campaign.ticketsRemaining <= 0) {
    return <p className="text-sm text-slate-300">All tickets are sold. Good luck to everyone!</p>;
  }
  if (user && maxQty <= 0) {
    return (
      <p className="text-sm text-slate-300">
        You have reached the limit of {campaign.maxTicketsPerUser} tickets per person.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <Link to={buyPath} className="btn-gold w-full py-4 text-lg">
        <Icon name="ticket" size={20} />
        Buy Ticket
      </Link>
      <p className="text-center text-xs text-slate-500">
        {user
          ? 'Pay by Bank, Easypaisa or JazzCash. Tickets are issued after we verify your payment.'
          : 'You will be asked to log in or create a free account first.'}
      </p>
    </div>
  );
}
