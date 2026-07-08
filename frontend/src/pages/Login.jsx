import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import NavBar from "../components/NavBar";
import { toast } from "sonner";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const { login } = useAuth();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(email, password);
      toast.success(`Welcome, ${u.name}`);
      nav(u.role === "admin" ? "/admin" : u.role === "seller" ? "/seller" : "/reseller");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-md mx-auto px-6 py-16 md:py-24">
        <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16] mb-4" style={{ fontFamily: "Cormorant Garamond, serif" }}>Welcome back</h1>
        <p className="text-[#4A5546] mb-10">Sign in to continue your reading and reselling journey.</p>
        <form onSubmit={submit} className="space-y-8">
          <div>
            <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Email</label>
            <input data-testid="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 text-[#1A1F16]" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Password</label>
            <input data-testid="login-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 text-[#1A1F16]" />
          </div>
          <button data-testid="login-submit" disabled={busy}
            className="w-full bg-[#1A1F16] text-[#F9F8F6] py-4 hover:bg-[#C05A46] transition-colors disabled:opacity-50">
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <div className="mt-6 text-sm text-[#4A5546]">
          No account? <Link to="/signup" className="text-[#C05A46] hover:underline">Create one</Link>
        </div>
      </div>
    </div>
  );
}
