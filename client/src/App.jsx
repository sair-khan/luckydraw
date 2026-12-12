import { Suspense, lazy } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Spinner from './components/Spinner.jsx';
import Navbar from './components/Navbar.jsx';
import Icon from './components/Icon.jsx';
import Footer from './components/Footer.jsx';
import { ProtectedRoute } from './components/Guards.jsx';
import Home from './pages/Home.jsx';

// Every other page is downloaded only when someone first opens it.
const Draws = lazy(() => import('./pages/Draws.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const Contact = lazy(() => import('./pages/Contact.jsx'));
const CampaignDetail = lazy(() => import('./pages/CampaignDetail.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const MyTickets = lazy(() => import('./pages/MyTickets.jsx'));
const BuyTicket = lazy(() => import('./pages/BuyTicket.jsx'));
const OrderPage = lazy(() => import('./pages/OrderPage.jsx'));
const Receipt = lazy(() => import('./pages/Receipt.jsx'));
const LiveDraw = lazy(() => import('./pages/LiveDraw.jsx'));
const VerifyIndex = lazy(() => import('./pages/VerifyIndex.jsx'));
const VerifyPage = lazy(() => import('./pages/VerifyPage.jsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminCampaignForm = lazy(() => import('./pages/admin/AdminCampaignForm.jsx'));
const AdminCampaignManage = lazy(() => import('./pages/admin/AdminCampaignManage.jsx'));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminTickets = lazy(() => import('./pages/admin/AdminTickets.jsx'));
const AdminDraws = lazy(() => import('./pages/admin/AdminDraws.jsx'));
const AdminMessages = lazy(() => import('./pages/admin/AdminMessages.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings.jsx'));
const AdminPaymentMethods = lazy(() => import('./pages/admin/AdminPaymentMethods.jsx'));
const AdminPaymentRecords = lazy(() => import('./pages/admin/AdminPaymentRecords.jsx'));

function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <Icon name="help" size={60} className="mx-auto text-brand-200" />
      <h1 className="mt-4 text-3xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-slate-400">That page does not exist.</p>
      <Link to="/" className="btn-primary mt-6">
        Back to draws
      </Link>
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  // Fade/lift the page in on every navigation. The whole admin area shares one key so its side menu does not re-animate.
  const pageKey = pathname.startsWith('/admin') ? 'admin' : pathname;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="no-print sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      {/* Sticky lives on this wrapper: a sticky header cannot move outside its parent box. */}
      <div className="no-print sticky top-0 z-40">
        <Navbar />
      </div>
      <main id="main" className="flex-1">
        <div key={pageKey} className="animate-pageIn">
        <Suspense fallback={<Spinner label="Loading..." />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/draws" element={<Draws />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/campaigns/:id" element={<CampaignDetail />} />
          <Route path="/verify" element={<VerifyIndex />} />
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

          {/* Manual payment flow: Buy Ticket form -> pay the admin's account -> send proof -> print the slip */}
          <Route
            path="/buy/:campaignId"
            element={
              <ProtectedRoute>
                <BuyTicket />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:orderId"
            element={
              <ProtectedRoute>
                <OrderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/receipt/:orderId"
            element={
              <ProtectedRoute>
                <Receipt />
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

          {/* Admin panel: one shared layout with the side menu */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute admin>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="payment-methods" element={<AdminPaymentMethods />} />
            <Route path="payment-records" element={<AdminPaymentRecords />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="tickets" element={<AdminTickets />} />
            <Route path="draws" element={<AdminDraws />} />
            <Route path="messages" element={<AdminMessages />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="campaigns/new" element={<AdminCampaignForm />} />
            <Route path="campaigns/:id/edit" element={<AdminCampaignForm />} />
            <Route path="campaigns/:id" element={<AdminCampaignManage />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </div>
      </main>
      <div className="no-print">
        <Footer />
      </div>
    </div>
  );
}
