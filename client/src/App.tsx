import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './state';
import { Toasts } from './components/Toasts';
import Landing from './pages/Landing';
import AppLayout from './pages/AppLayout';
import Overview from './pages/Overview';
import DataSources from './pages/DataSources';
import Analyst from './pages/Analyst';
import History from './pages/History';
import Settings from './pages/Settings';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Overview />} />
            <Route path="data" element={<DataSources />} />
            <Route path="analyst" element={<Analyst />} />
            <Route path="history" element={<History />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toasts />
    </AppProvider>
  );
}
