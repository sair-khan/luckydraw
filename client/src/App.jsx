import { Link, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import { ProtectedRoute } from './components/Guards.jsx';
import Home from './pages/Home.jsx';
import CampaignDetail from './pages/CampaignDetail.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import MyTickets from './pages/MyTickets.jsx';
import LiveDraw from './pages/LiveDraw.jsx';
import VerifyPage from './pages/VerifyPage.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminCampaignForm from './pages/admin/AdminCampaignForm.jsx';
import AdminCampaignManage from './pages/admin/AdminCampaignManage.jsx';

function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <div className="text-6xl">🎲</div>
      <h1 className="mt-4 text-3xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-slate-400">That page does not exist.</p>
      <Link to="/" className="btn-primary mt-6">
        Back to draws
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/campaigns/:id" element={<CampaignDetail />} />
          <Route path="/verify/:campaignId" element={<VerifyPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route
            path="/my-tickets"
            element={
              <ProtectedRoute>
                <MyTickets />
              </ProtectedRoute>
            }
          />

          {/* Live room: login required here, ticket ownership enforced by the API + socket gatekeeper */}
          <Route
            path="/draw/live/:drawId"
            element={
              <ProtectedRoute>
                <LiveDraw />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute admin>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/campaigns/new"
            element={
              <ProtectedRoute admin>
                <AdminCampaignForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/campaigns/:id/edit"
            element={
              <ProtectedRoute admin>
                <AdminCampaignForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/campaigns/:id"
            element={
              <ProtectedRoute admin>
                <AdminCampaignManage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        LuckDraw - a provably fair lucky draw platform. Demo checkout only: no real payments are processed.
      </footer>
    </div>
  );
}
