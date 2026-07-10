import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import api, { API } from "../lib/api";
import { useAuth } from "../lib/auth";
import { toast } from "sonner";
import { Camera, Landmark, Wallet } from "lucide-react";

export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({ name: "", bio: "", account_holder: "", account_number: "", bank_name: "", ifsc: "", upi_id: "" });
  const [avatarBust, setAvatarBust] = useState(Date.now());
  const [amount, setAmount] = useState(100);
  const [withdrawals, setWithdrawals] = useState([]);
  const [bankOtp, setBankOtp] = useState("");
  const [bankOtpSent, setBankOtpSent] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        bio: user.bio || "",
        account_holder: user.bank?.account_holder || "",
        account_number: user.bank?.account_number || "",
        bank_name: user.bank?.bank_name || "",
        ifsc: user.bank?.ifsc || "",
        upi_id: user.bank?.upi_id || "",
      });
    }
    if (user && user.role !== "admin") {
      api.get("/withdraw/mine").then((r) => setWithdrawals(r.data)).catch(() => {});
    }
  }, [user]);

  // Theme by role
  const theme = user?.role === "seller"
    ? { bg: "bg-[#F4EBE1]", card: "bg-[#E7DCC4]", primary: "bg-[#0E2F2F] hover:bg-[#003333]", accent: "text-[#0E2F2F]", label: "text-[#0E2F2F]" }
    : user?.role === "reseller"
    ? { bg: "bg-[#F3E1DC]", card: "bg-[#F1D4CE]", primary: "bg-[#D4A396] hover:bg-[#C08876]", accent: "text-[#8C5548]", label: "text-[#8C5548]" }
    : { bg: "bg-[#22252A]", card: "bg-[#2E323A]", primary: "bg-[#0ABAB5] hover:bg-[#0AA09B]", accent: "text-[#0ABAB5]", label: "text-[#0ABAB5]" };

  const textCol = user?.role === "admin" ? "text-[#F9F8F6]" : "text-[#1A1F16]";

  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { name: form.name, bio: form.bio };
      const bankTouched = ["account_holder","account_number","bank_name","ifsc","upi_id"].some(k => form[k]);
      if (bankTouched && user?.role !== "admin") {
        if (!bankOtp || bankOtp.length !== 6) { toast.error("Enter the 6-digit OTP sent to your email to save bank details"); return; }
        Object.assign(body, {
          account_holder: form.account_holder, account_number: form.account_number,
          bank_name: form.bank_name, ifsc: form.ifsc, upi_id: form.upi_id, otp_code: bankOtp,
        });
      }
      await api.put("/profile", body);
      toast.success("Profile saved");
      setBankOtp(""); setBankOtpSent(false);
      await refresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Save failed");
    }
  };

  const requestBankOtp = async () => {
    try {
      await api.post("/profile/bank/request-otp");
      setBankOtpSent(true);
      toast.success("OTP sent to your email");
    } catch (err) { toast.error("Failed to send OTP"); }
  };

  const onAvatar = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.append("file", f);
    try {
      await api.post("/profile/avatar", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Avatar updated");
      setAvatarBust(Date.now());
      await refresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Upload failed");
    }
  };

  const withdraw = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("amount", amount);
    try {
      await api.post("/withdraw", fd);
      toast.success("Withdrawal requested");
      const r = await api.get("/withdraw/mine");
      setWithdrawals(r.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Request failed");
    }
  };

  const avatarUrl = user?.avatar_path ? `${API}/files/avatar/${user.id}?t=${avatarBust}` : null;

  return (
    <div className={`min-h-screen ${theme.bg}`} style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className={`max-w-4xl mx-auto px-6 md:px-10 py-12 ${textCol}`}>
        <div className="mb-10">
          <div className={`text-xs uppercase tracking-[0.3em] ${theme.accent} mb-2`}>Profile Settings</div>
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight" style={{ fontFamily: "Cormorant Garamond, serif" }}>Your account</h1>
        </div>

        {/* Avatar */}
        <div className={`${theme.card} border border-black/10 p-6 mb-6 flex items-center gap-6`}>
          <div className="relative w-24 h-24 bg-black/10 rounded-full overflow-hidden flex items-center justify-center">
            {avatarUrl ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" /> : <span className="text-2xl">{user?.name?.[0]}</span>}
          </div>
          <label className={`${theme.primary} text-white px-4 py-2 cursor-pointer text-xs uppercase tracking-[0.2em] flex items-center gap-2`}>
            <Camera size={14} strokeWidth={1.5} /> Upload photo
            <input data-testid="profile-avatar-input" type="file" accept="image/*" className="hidden" onChange={onAvatar} />
          </label>
        </div>

        {/* Profile & Bank */}
        <form onSubmit={save} className={`${theme.card} border border-black/10 p-6 mb-6 space-y-4`}>
          <div>
            <label className={`text-xs uppercase tracking-[0.2em] ${theme.label}`}>Name</label>
            <input data-testid="profile-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="bg-transparent border-b border-black/20 focus:border-current outline-none w-full py-2 mt-1" />
          </div>
          <div>
            <label className={`text-xs uppercase tracking-[0.2em] ${theme.label}`}>Bio</label>
            <textarea data-testid="profile-bio" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="bg-transparent border border-black/20 focus:border-current outline-none w-full p-2 mt-1" />
          </div>

          {user?.role !== "admin" && (
            <>
              <h3 className={`flex items-center gap-2 pt-6 border-t border-black/10 mt-4 font-medium ${theme.accent}`}><Landmark size={16} strokeWidth={1.5} /> Bank Details</h3>
              {[
                { k: "account_holder", label: "Account Holder Name" },
                { k: "account_number", label: "Account Number" },
                { k: "bank_name", label: "Bank Name" },
                { k: "ifsc", label: "IFSC Code" },
                { k: "upi_id", label: "UPI ID" },
              ].map((f) => (
                <div key={f.k}>
                  <label className={`text-xs uppercase tracking-[0.2em] ${theme.label}`}>{f.label}</label>
                  <input data-testid={`bank-${f.k}`} value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })}
                    className="bg-transparent border-b border-black/20 focus:border-current outline-none w-full py-2 mt-1" />
                </div>
              ))}
              <div className="flex items-end gap-3 pt-2 border-t border-black/10">
                <div className="flex-1">
                  <label className={`text-xs uppercase tracking-[0.2em] ${theme.label}`}>Bank OTP (from email)</label>
                  <input data-testid="bank-otp" value={bankOtp} onChange={(e) => setBankOtp(e.target.value.replace(/\D/g,"").slice(0,6))}
                    placeholder="6-digit code" className="bg-transparent border-b border-black/20 focus:border-current outline-none w-full py-2 mt-1 tracking-widest" />
                </div>
                <button type="button" data-testid="send-bank-otp" onClick={requestBankOtp}
                  className={`${theme.primary} text-white px-4 py-2 text-xs uppercase tracking-widest`}>
                  {bankOtpSent ? "Resend" : "Send OTP"}
                </button>
              </div>
            </>
          )}

          <button data-testid="profile-save" className={`${theme.primary} text-white px-6 py-3 mt-4`}>Save Profile</button>
        </form>

        {/* Withdraw */}
        {user?.role !== "admin" && (
          <div className={`${theme.card} border border-black/10 p-6`}>
            <h3 className={`flex items-center gap-2 font-medium ${theme.accent} mb-4`}><Wallet size={16} strokeWidth={1.5} /> Withdraw Funds</h3>
            <form onSubmit={withdraw} className="flex gap-3 mb-6">
              <input data-testid="withdraw-amount" type="number" min="1" value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                className="bg-transparent border-b border-black/20 focus:border-current outline-none py-2 flex-1" placeholder="Amount (₹)" />
              <button data-testid="withdraw-submit" className={`${theme.primary} text-white px-6 py-2 text-xs uppercase tracking-[0.2em]`}>Request</button>
            </form>
            <div className="space-y-2">
              {withdrawals.map((w) => (
                <div key={w.id} className="flex justify-between items-center py-2 border-b border-black/10 text-sm">
                  <span>₹{w.amount}</span>
                  <span className={`text-xs uppercase tracking-widest ${w.status === "paid" ? "text-green-700" : w.status === "rejected" ? "text-red-600" : theme.accent}`}>{w.status}</span>
                  <span className="text-xs opacity-70">{new Date(w.created_at).toLocaleDateString()}</span>
                </div>
              ))}
              {withdrawals.length === 0 && <div className="text-xs opacity-70">No withdrawal requests yet.</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
