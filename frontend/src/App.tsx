import { Routes, Route, Navigate } from 'react-router-dom';
import Layout, { DemoLayout } from './layout/Layout';
import Login from './pages/Login';
import CreatePlanning from './pages/CreatePlanning';
import CartonScanning from './pages/CartonScanning';
import CompleteReport from './pages/CompleteReport';
import PrintLabel from './pages/PrintLabel';
import Labels from './pages/Labels';
import Demo from './pages/Demo';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* Sample Demo: separate interactive pages for every screen */}
      <Route path="/demo/login" element={<Login demoMode />} />
      <Route element={<DemoLayout />}>
        <Route path="/demo" element={<Demo />} />
        <Route path="/demo/plan" element={<CreatePlanning basePath="/demo" />} />
        <Route path="/demo/scan" element={<CartonScanning basePath="/demo" />} />
        <Route path="/demo/labels" element={<Labels basePath="/demo" />} />
        <Route path="/demo/label" element={<PrintLabel demoDefaultCarton="CTN-10001" basePath="/demo" />} />
        <Route path="/demo/label/:cartonNo" element={<PrintLabel basePath="/demo" />} />
        <Route path="/demo/report" element={<CompleteReport basePath="/demo" />} />
      </Route>

      {/* Own tab, no header. Opened with window.open('/label/' + cartonNo, '_blank') */}
      <Route path="/label/:cartonNo" element={<PrintLabel />} />

      <Route element={<Layout />}>
        <Route path="/plan" element={<CreatePlanning />} />
        <Route path="/scan" element={<CartonScanning />} />
        <Route path="/labels" element={<Labels />} />
        <Route path="/report" element={<CompleteReport />} />
      </Route>
      <Route path="*" element={<Navigate to="/plan" replace />} />
    </Routes>
  );
}
