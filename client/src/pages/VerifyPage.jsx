import { Link, useParams } from 'react-router-dom';
import VerifyPanel from '../components/VerifyPanel.jsx';

/** Standalone, shareable verification page: /verify/:campaignId */
export default function VerifyPage() {
  const { campaignId } = useParams();
  return (
    <div className="container-page max-w-2xl py-10">
      <Link to={`/campaigns/${campaignId}`} className="mb-4 inline-block text-sm text-slate-400 hover:text-white">
        ← Back to the draw
      </Link>
      <div className="card space-y-5 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-extrabold">Verify a draw</h1>
          <p className="text-sm text-slate-400">
            Everything on this page is calculated in your browser using the public data of the draw.
          </p>
        </div>
        <VerifyPanel campaignId={campaignId} />
      </div>
    </div>
  );
}
