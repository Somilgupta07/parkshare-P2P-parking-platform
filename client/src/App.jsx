import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import BookingDetail from './pages/BookingDetail.jsx';
import Home from './pages/Home.jsx';
import ListingDetail from './pages/ListingDetail.jsx';
import Login from './pages/Login.jsx';
import MyBookings from './pages/MyBookings.jsx';
import AdminBookings from './pages/admin/AdminBookings.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminKyc from './pages/admin/AdminKyc.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import AdminPayouts from './pages/admin/AdminPayouts.jsx';
import AdminListings from './pages/admin/AdminListings.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import HostDashboard from './pages/host/HostDashboard.jsx';
import HostListings from './pages/host/HostListings.jsx';
import ListingForm from './pages/host/ListingForm.jsx';
import Verify from './pages/host/Verify.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="listings/:id" element={<ListingDetail />} />

        <Route element={<ProtectedRoute />}>
          <Route path="bookings" element={<MyBookings />} />
          <Route path="bookings/:id" element={<BookingDetail />} />
        </Route>

        <Route element={<ProtectedRoute roles={['host']} />}>
          <Route path="host" element={<HostDashboard />} />
          <Route path="host/verify" element={<Verify />} />
          <Route path="host/listings" element={<HostListings />} />
          <Route path="host/listings/new" element={<ListingForm />} />
          <Route path="host/listings/:id" element={<ListingForm />} />
        </Route>

        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="listings" element={<AdminListings />} />
            <Route path="bookings" element={<AdminBookings />} />
            <Route path="kyc" element={<AdminKyc />} />
            <Route path="payouts" element={<AdminPayouts />} />
          </Route>
        </Route>

        <Route path="*" element={<p className="center muted">404 - Page not found</p>} />
      </Route>
    </Routes>
  );
}
