import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import StatCard from "../components/StatCard";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { payForSubscription } from "../lib/razorpay";
import { toast } from "sonner";
import { Trophy, Copy, Megaphone } from "lucide-react";
import { Link } from "react-router-dom";

export default function ResellerDashboard() {
  const { user, refresh } = useAuth();
  const [stats, setStats] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [ads, setAds] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [resellerPlan, setResellerPlan] = useState(null);
  const [showAdModal, setShowAdModal] = useState(null); // ebook to promote
  const [tagline, setTagline] = useState("");

  const load = async () => {
    try { const { data } = await api.get("/dashboard/reseller"); setStats(data); } catch {}
    try { const { data } = await api.get("/my/purchases"); setPurchases(data); } catch {}
    try { const { data } = await api.get("/ads/mine"); setAds(data); } catch {}
    try { const { data } = await api.get("/leaderboard/resellers"); setLeaders(data); } catch {}
    try { const { data } = await api.get("/plans"); setResellerPlan(data.reseller_monthly); } catch {}
  };
  useEffect(() => { load(); }, []);

  const notSubscribed = stats && !stats.subscription_active;

  const createAd = async (e) => {
    e.preventDefault();
    try {
      await api.post("/ads", { ebook_id: showAdModal.ebook_id, tagline });
      toast.success("Ad live in marketplace");
      setShowAdModal(null); setTagline("");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  const copyLink = (ebookId) => {
    const link = `${window.location.origin}/book/${ebookId}?ref=${user.id}`;
    navigator.clipboard.writeText(link);
    toast.success("Referral link copied");
  };

  return (
    <div className="min-h-screen bg-[#F3E1DC]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-12">
        <div className="flex items-center gap-5 mb-10">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-[#F1D4CE] border border-[#8C5548]/20 flex items-center justify-center text-2xl text-[#8C5548]" style={{ fontFamily: "Cormorant Garamond, serif" }}>
            {user?.avatar_path ? <img src={`${process.env.REACT_APP_BACKEND_URL}/api/files/avatar/${user.id}`} alt={user.name} className="w-full h-full object-cover" /> : user?.name?.[0]}
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-[#8C5548] mb-2">Reseller Ledger</div>
            <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#8C5548]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Hello, {user?.name}</h1>
          </div>
        </div>

        {notSubscribed && (
          <div data-testid="reseller-sub-alert" className="mb-8 p-6 border border-[#C05A46]/40 bg-[#C05A46]/5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-[#8C5548] mb-1">Unlock reselling</div>
              <div data-testid="reseller-plan-price" className="text-lg text-[#8C5548]" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{resellerPlan?.amount ?? "—"}/month to promote e-books and earn commissions.</div>
            </div>
            <button data-testid="subscribe-reseller" onClick={() => payForSubscription("reseller_monthly", user, refresh)}
              className="bg-[#D4A396] text-white px-6 py-3 hover:bg-[#C08876]">Subscribe · ₹{resellerPlan?.amount ?? "—"}/mo</button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-14">
          <StatCard testid="stat-total-reselling" label="Total Reselling" value={stats?.total_reselling ?? "—"} />
          <StatCard testid="stat-earning-today" label="Earning Today" value={`₹${stats?.earning_today ?? 0}`} />
          <StatCard testid="stat-earning-7d" label="7-Day Earnings" value={`₹${stats?.earning_7d ?? 0}`} />
          <StatCard testid="stat-earning-lifetime" label="Lifetime" value={`₹${stats?.earning_lifetime ?? 0}`} />
        </div>

        {/* Library */}
        <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Your library</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-14">
          {purchases.map((p) => (
            <div key={p.id} className="border border-[#1A1F16]/10 bg-[#F0EBE1] p-5">
              <Link to={`/book/${p.ebook_id}`} className="text-xl font-medium text-[#1A1F16] hover:text-[#C05A46] transition-colors" style={{ fontFamily: "Cormorant Garamond, serif" }}>{p.ebook_title}</Link>
              <div className="text-xs text-[#4A5546] mt-1">Purchased · ₹{p.amount}</div>
              <div className="flex gap-2 mt-4">
                <Link to={`/reader/${p.ebook_id}`} data-testid={`read-${p.ebook_id}`} className="flex-1 text-center py-2 border border-[#1A1F16]/20 hover:border-[#1A1F16] text-xs uppercase tracking-[0.2em]">Read</Link>
                <button data-testid={`promote-${p.ebook_id}`} disabled={notSubscribed} onClick={() => setShowAdModal(p)}
                  className="flex-1 py-2 bg-[#C05A46] text-[#F9F8F6] text-xs uppercase tracking-[0.2em] hover:bg-[#A04A3A] disabled:opacity-40 flex items-center justify-center gap-1">
                  <Megaphone size={12} strokeWidth={1.5} /> Promote
                </button>
                <button onClick={() => copyLink(p.ebook_id)} className="p-2 border border-[#1A1F16]/20 hover:border-[#1A1F16]"><Copy size={14} strokeWidth={1.5} /></button>
              </div>
            </div>
          ))}
          {purchases.length === 0 && <div className="col-span-full text-center text-[#4A5546] py-10">Buy your first e-book to start reselling.</div>}
        </div>

        {/* Ads */}
        <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>My advertisements</h2>
        <div className="grid md:grid-cols-2 gap-4 mb-14">
          {ads.map((a) => (
            <div key={a.id} className="border border-[#1A1F16]/10 bg-[#F0EBE1] p-5">
              <div className="text-lg font-medium text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{a.ebook_title}</div>
              <div className="text-xs text-[#4A5546] italic mt-1">"{a.tagline}"</div>
              <div className="text-xs text-[#4A5546] mt-4">{a.clicks} clicks · {a.conversions} conversions</div>
            </div>
          ))}
          {ads.length === 0 && <div className="col-span-full text-center text-[#4A5546] py-10">No active ads. Promote a book from your library.</div>}
        </div>

        {/* Leaderboard */}
        <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16] flex items-center gap-3" style={{ fontFamily: "Cormorant Garamond, serif" }}>
          <Trophy strokeWidth={1.5} className="text-[#C05A46]" /> Reseller Leaderboard
        </h2>
        <div className="bg-[#F0EBE1] border border-[#1A1F16]/10">
          {leaders.map((l, i) => (
            <div key={l.user_id} data-testid={`leader-${i}`} className="flex items-center justify-between px-6 py-4 border-b border-[#1A1F16]/10 last:border-0">
              <div className="flex items-center gap-4">
                <div className="text-2xl w-8 text-[#C05A46]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{i + 1}</div>
                <div className="text-[#1A1F16]">{l.name}</div>
              </div>
              <div className="text-sm text-[#4A5546]">{l.total_reselling} referred · <span className="text-[#1A1F16] font-medium">₹{l.revenue}</span></div>
            </div>
          ))}
          {leaders.length === 0 && <div className="p-8 text-center text-[#4A5546]">Leaderboard is quiet — be the first to earn.</div>}
        </div>
      </div>

      {showAdModal && (
        <div className="fixed inset-0 bg-[#1A1F16]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowAdModal(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={createAd} className="bg-[#F9F8F6] border border-[#1A1F16]/10 p-8 max-w-md w-full">
            <h3 className="text-3xl font-medium mb-6" style={{ fontFamily: "Cormorant Garamond, serif" }}>Promote: {showAdModal.ebook_title}</h3>
            <div>
              <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Tagline (max 140 chars)</label>
              <textarea data-testid="ad-tagline" required maxLength={140} rows={3} value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="bg-transparent border border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 px-3 mt-2" />
            </div>
            <div className="flex gap-3 mt-8">
              <button type="button" onClick={() => setShowAdModal(null)} className="flex-1 py-3 border border-[#1A1F16]/20 hover:border-[#1A1F16]">Cancel</button>
              <button type="submit" data-testid="ad-submit" className="flex-1 bg-[#C05A46] text-[#F9F8F6] py-3 hover:bg-[#A04A3A]">Launch ad</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
