import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import POS from './pages/POS';
import Sales from './pages/Sales';
import InvoicePage from './pages/InvoicePage';
import Inventory from './pages/Inventory';
import Customers from './pages/Customers';
import CustomerDetail from './pages/CustomerDetail';
import Reports from './pages/Reports';
import SettingsPage from './pages/Settings';
import Offers from './pages/Offers';
import OfferDetail from './pages/OfferDetail';
import Signup from './pages/Signup';
import Subscription from './pages/Subscription';
import Platform from './pages/Platform';

// Pages a shop can open without an active plan.
const OPEN_WITHOUT_PLAN = ['/subscription'];

function Protected({ children, owner }) {
  const { user, booting, isOwner, subscribed } = useAuth();
  const location = useLocation();
  if (booting) return <Loading label="Starting up…" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  // The platform owner has no shop: only the owner panel.
  if (isOwner !== Boolean(owner)) return <Navigate to={isOwner ? '/platform' : '/'} replace />;
  if (!owner && !subscribed && !OPEN_WITHOUT_PLAN.includes(location.pathname)) return <Navigate to="/subscription" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route
        path="/platform"
        element={
          <Protected owner>
            <Platform />
          </Protected>
        }
      />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="pos" element={<POS />} />
        <Route path="products" element={<Products />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="sales" element={<Sales />} />
        <Route path="sales/:id" element={<InvoicePage />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:id" element={<CustomerDetail />} />
        <Route path="reports" element={<Reports />} />
        <Route path="offers" element={<Offers />} />
        <Route path="offers/:id" element={<OfferDetail />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="subscription" element={<Subscription />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
