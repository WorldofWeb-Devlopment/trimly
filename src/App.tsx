import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CustomerBookingPage } from './pages/CustomerBookingPage';
import { OwnerLoginPage } from './pages/OwnerLoginPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CustomerBookingPage />} />
        <Route path="/book/:slug" element={<CustomerBookingPage />} />
        <Route path="/owner/login" element={<OwnerLoginPage />} />
        <Route path="/owner" element={<OwnerDashboardPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
