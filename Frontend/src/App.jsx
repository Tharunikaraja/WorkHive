import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Auth from "./pages/auth";
import AdminDashboard from "./pages/admin_dashboard";
import MemberDashboard from "./pages/memberDashboard";
import "./styles/auth.css";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Auth />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/dashboard" element={<MemberDashboard />} />
        <Route path="/member" element={<MemberDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;