import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "./lib/auth";
import ProtectedRoute from "./components/ProtectedRoute";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Marketplace from "./pages/Marketplace";
import EbookDetail from "./pages/EbookDetail";
import Reader from "./pages/Reader";
import SellerDashboard from "./pages/SellerDashboard";
import ResellerDashboard from "./pages/ResellerDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Leaderboards from "./pages/Leaderboards";
import Profile from "./pages/Profile";
import AuthorPage from "./pages/AuthorPage";
import Checkout from "./pages/Checkout";

import "./App.css";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/book/:id" element={<EbookDetail />} />
          <Route path="/leaderboards" element={<Leaderboards />} />
          <Route path="/author/:id" element={<AuthorPage />} />
          <Route path="/checkout/:code" element={<Checkout />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/reader/:id" element={<ProtectedRoute><Reader /></ProtectedRoute>} />
          <Route path="/seller" element={<ProtectedRoute roles={["seller"]}><SellerDashboard /></ProtectedRoute>} />
          <Route path="/reseller" element={<ProtectedRoute roles={["reseller"]}><ResellerDashboard /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
