import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import NavBar from "../components/NavBar";
import { toast } from "sonner";

const TERMS_TEXT = `LibroEarn Terms of Service & Privacy Policy

1. By creating an account, you agree to use LibroEarn only for lawful purposes and to publish/resell only content you have rights to distribute.
2. LibroEarn charges a 15% platform commission on every paid transaction. Applicable subscription fees are non-refundable.
3. Sellers grant LibroEarn a limited license to host and distribute their uploaded e-books through the marketplace.
4. Resellers agree that promotional taglines must be truthful and non-misleading.
5. Bank details you provide are used solely for processing your withdrawal requests.
6. Live chat in the reader is text-only. Photos, videos, or file uploads inside chat are prohibited. Abusive behaviour will lead to account suspension.
7. We collect only the personal data required to operate the service (email, name, bank details, avatar, transactions). We never sell your data.
8. You can request account deletion at any time. Some transaction records will be retained for tax/legal compliance.
9. LibroEarn reserves the right to update these terms; continued use constitutes acceptance.
`;

import api from "../lib/api";

export default function Signup() {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "reseller" });
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const nav = useNavigate();
  const { signup } = useAuth();

  const requestOtp = async () => {
    if (!form.email) { toast.error("Enter email first"); return; }
    setOtpBusy(true);
    try {
      const fd = new FormData(); fd.append("email", form.email);
      await api.post("/auth/request-signup-otp", fd);
      setOtpSent(true);
      toast.success("Verification code sent to your email");
    } catch (e) { toast.error(e.response?.data?.detail || "Failed to send OTP"); }
    finally { setOtpBusy(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!accepted) { toast.error("Please accept the Terms & Privacy Policy"); return; }
    if (!otp || otp.length !== 6) { toast.error("Enter the 6-digit code sent to your email"); return; }
    setBusy(true);
    try {
      const u = await signup({ ...form, accepted_terms: true, otp_code: otp });
      toast.success(`Welcome, ${u.name}`);
      nav(u.role === "seller" ? "/seller" : "/reseller");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Signup failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-md mx-auto px-6 py-16 md:py-24">
        <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16] mb-4" style={{ fontFamily: "Cormorant Garamond, serif" }}>Create your account</h1>
        <p className="text-[#4A5546] mb-10">Pick a role — you can always change later.</p>

        <div className="grid grid-cols-2 gap-3 mb-8">
          {[
            { key: "reseller", title: "Reseller", desc: "Buy & resell books" },
            { key: "seller", title: "Author", desc: "Publish e-books" },
          ].map((r) => (
            <button key={r.key} type="button" data-testid={`role-${r.key}`}
              onClick={() => setForm({ ...form, role: r.key })}
              className={`text-left p-4 border transition-colors ${form.role === r.key ? "border-[#C05A46] bg-[#F0EBE1]" : "border-[#1A1F16]/20 hover:border-[#1A1F16]"}`}>
              <div className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">{r.title}</div>
              <div className="text-sm text-[#4A5546] mt-1">{r.desc}</div>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-8">
          <div>
            <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Name</label>
            <input data-testid="signup-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 text-[#1A1F16]" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Email</label>
            <input data-testid="signup-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 text-[#1A1F16]" />
          </div>
          <div>
            <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Password</label>
            <input data-testid="signup-password" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 text-[#1A1F16]" />
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Email Verification Code</label>
              <input data-testid="signup-otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit code" maxLength={6}
                className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2 tracking-widest" />
            </div>
            <button type="button" data-testid="send-otp" onClick={requestOtp} disabled={otpBusy || !form.email}
              className="border border-[#C05A46] text-[#C05A46] hover:bg-[#C05A46] hover:text-white px-4 py-2 text-xs uppercase tracking-widest disabled:opacity-40">
              {otpBusy ? "Sending…" : otpSent ? "Resend" : "Send OTP"}
            </button>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input data-testid="accept-terms" type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#C05A46]" />
            <span className="text-xs text-[#4A5546] leading-relaxed">
              I have read and{" "}
              <button type="button" onClick={() => setShowTerms(true)} className="text-[#C05A46] underline">Accept All</button>
              {" "}Terms & Conditions and the Privacy Policy.
            </span>
          </label>

          <button data-testid="signup-submit" disabled={busy || !accepted}
            className="w-full bg-[#1A1F16] text-[#F9F8F6] py-4 hover:bg-[#C05A46] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
            {busy ? "Creating…" : "Sign Up"}
          </button>
        </form>
        <div className="mt-6 text-sm text-[#4A5546]">
          Already have an account? <Link to="/login" className="text-[#C05A46] hover:underline">Sign in</Link>
        </div>
      </div>

      {showTerms && (
        <div className="fixed inset-0 bg-[#1A1F16]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowTerms(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-[#F9F8F6] border border-[#1A1F16]/10 p-8 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <h3 className="text-3xl font-medium mb-6" style={{ fontFamily: "Cormorant Garamond, serif" }}>Terms & Privacy Policy</h3>
            <pre data-testid="terms-content" className="whitespace-pre-wrap text-sm text-[#4A5546] font-sans leading-relaxed">{TERMS_TEXT}</pre>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowTerms(false)} className="flex-1 py-3 border border-[#1A1F16]/20 hover:border-[#1A1F16]">Close</button>
              <button data-testid="modal-accept-all" onClick={() => { setAccepted(true); setShowTerms(false); }}
                className="flex-1 bg-[#C05A46] text-[#F9F8F6] py-3 hover:bg-[#A04A3A]">Accept All</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
