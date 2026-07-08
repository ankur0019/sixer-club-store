import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import StatCard from "../components/StatCard";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { payForSubscription } from "../lib/razorpay";
import { toast } from "sonner";
import { AlertTriangle, Plus, Trophy, Edit3, Trash2, Link2 } from "lucide-react";
import { Link } from "react-router-dom";

const _STATIC_FALLBACK = [
  { key: "growth", label: "Growth", price: 199, limit: 10 },
  { key: "premium", label: "Premium", price: 349, limit: 50 },
  { key: "premium_pro", label: "Premium Pro", price: 1499, limit: "Unlimited" },
];

export default function SellerDashboard() {
  const { user, refresh } = useAuth();
  const [stats, setStats] = useState(null);
  const [ebooks, setEbooks] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [plansMap, setPlansMap] = useState({});
  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ title: "", author: "", description: "", price: 99, category: "General" });
  const [cover, setCover] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try { const { data } = await api.get("/dashboard/seller"); setStats(data); } catch {}
    try { const { data } = await api.get("/my/ebooks"); setEbooks(data); } catch {}
    try { const { data } = await api.get("/leaderboard/sellers"); setLeaders(data); } catch {}
    try { const { data } = await api.get("/plans"); setPlansMap(data); } catch {}
  };
  useEffect(() => { load(); }, []);

  const PLANS = ["growth", "premium", "premium_pro"].filter((k) => plansMap[k]).map((k) => ({
    key: k,
    label: plansMap[k].label,
    price: plansMap[k].amount,
    limit: plansMap[k].limit >= 9999 ? "Unlimited" : plansMap[k].limit,
  }));

  const atLimit = stats && stats.active_ebooks >= stats.upload_limit;
  const notSubscribed = stats && !stats.subscription_active;

  const submit = async (e) => {
    e.preventDefault();
    if (notSubscribed) { toast.error("Subscribe to a Seller plan first"); return; }
    if (atLimit) { toast.error("Please upgrade your next plan to upload more e-books"); return; }
    setBusy(true);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (cover) fd.append("cover", cover);
    if (file) fd.append("file", file);
    try {
      await api.post("/ebooks", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("E-book published");
      setShowUpload(false);
      setForm({ title: "", author: "", description: "", price: 99, category: "General" });
      setCover(null); setFile(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Upload failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-[#F4EBE1]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-12">
        <div className="flex flex-wrap justify-between items-end mb-10 gap-4">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-[#E7DCC4] border border-[#0E2F2F]/20 flex items-center justify-center text-2xl text-[#0E2F2F]" style={{ fontFamily: "Cormorant Garamond, serif" }}>
              {user?.avatar_path ? <img src={`${process.env.REACT_APP_BACKEND_URL}/api/files/avatar/${user.id}`} alt={user.name} className="w-full h-full object-cover" /> : user?.name?.[0]}
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-[#0E2F2F] mb-2">Seller Studio</div>
              <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#0E2F2F]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Hello, {user?.name}</h1>
            </div>
          </div>
          <button data-testid="upload-ebook-btn" onClick={() => setShowUpload(!showUpload)}
            disabled={notSubscribed || atLimit}
            className="bg-[#0E2F2F] text-white px-6 py-3 hover:bg-[#003333] transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
            <Plus size={16} strokeWidth={1.5} /> Upload E-book
          </button>
        </div>

        {notSubscribed && (
          <div data-testid="subscribe-alert" className="mb-8 p-6 border border-[#C05A46]/40 bg-[#C05A46]/5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-[#C05A46] mb-1">Subscription required</div>
              <div className="text-lg text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Pick a Seller plan to start listing e-books.</div>
            </div>
          </div>
        )}

        {atLimit && (
          <div data-testid="upgrade-alert" className="mb-8 p-6 border-l-4 border-[#B08900] bg-[#B08900]/10 flex items-center gap-4">
            <AlertTriangle strokeWidth={1.5} className="text-[#B08900]" />
            <div>
              <div className="font-medium text-[#1A1F16]">Please upgrade your next plan to upload more e-books.</div>
              <div className="text-xs text-[#4A5546] mt-1">You've reached {stats.upload_limit} of {stats.upload_limit} for the {stats.subscription_plan} plan.</div>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-14">
          <StatCard testid="stat-total-sales" label="Total Sales" value={stats?.total_sales ?? "—"} />
          <StatCard testid="stat-earning-today" label="Earning Today" value={`₹${stats?.earning_today ?? 0}`} />
          <StatCard testid="stat-earning-7d" label="7-Day Earnings" value={`₹${stats?.earning_7d ?? 0}`} />
          <StatCard testid="stat-earning-lifetime" label="Lifetime" value={`₹${stats?.earning_lifetime ?? 0}`} />
        </div>

        {/* Plans */}
        <div className="mb-14">
          <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Subscription plans</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {PLANS.map((p) => {
              const active = stats?.subscription_plan === p.key && stats?.subscription_active;
              return (
                <div key={p.key} data-testid={`plan-${p.key}`}
                  className={`p-6 border ${active ? "border-[#2D6A4F] bg-[#2D6A4F]/5" : "border-[#0E2F2F]/20 bg-[#E7DCC4]"}`}>
                  <div className="text-xs uppercase tracking-[0.2em] text-[#0E2F2F]">{p.label}</div>
                  <div data-testid={`plan-price-${p.key}`} className="text-3xl font-medium my-3 text-[#0E2F2F]" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{p.price}<span className="text-sm text-[#0E2F2F]/70">/yr</span></div>
                  <div data-testid={`plan-limit-${p.key}`} className="text-sm text-[#0E2F2F]/70 mb-6">Up to {p.limit} e-books</div>
                  <button data-testid={`subscribe-${p.key}`} onClick={() => payForSubscription(p.key, user, refresh)}
                    className="w-full bg-[#0E2F2F] text-white py-3 hover:bg-[#003333] transition-colors">
                    {active ? "Renew" : "Subscribe"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* My ebooks */}
        <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>My E-books ({ebooks.length}/{stats?.upload_limit || 0})</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-14">
          {ebooks.map((e) => (
            <div key={e.id} className="border border-[#0E2F2F]/20 p-4 bg-[#E7DCC4]">
              <Link to={`/book/${e.id}`} className="text-lg font-medium text-[#0E2F2F] leading-tight mb-2 block hover:text-[#003333]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{e.title}</Link>
              <div className="text-xs text-[#0E2F2F]/70">₹{e.price} · {e.total_sales} sold</div>
              <div className="flex gap-1 mt-3">
                <button data-testid={`edit-${e.id}`} onClick={async () => {
                  const price = parseFloat(prompt("New price (₹)", e.price)); if (isNaN(price)) return;
                  const title = prompt("New title", e.title); const description = prompt("New description", e.description);
                  try { await api.put(`/ebooks/${e.id}`, { price, title, description }); toast.success("Updated"); load(); }
                  catch (er) { toast.error(er.response?.data?.detail || "Failed"); }
                }} className="p-2 bg-[#0E2F2F] text-white hover:bg-[#003333]"><Edit3 size={12} strokeWidth={1.5} /></button>
                <button data-testid={`delete-${e.id}`} onClick={async () => {
                  if (!window.confirm("Delete?")) return;
                  try { await api.delete(`/ebooks/${e.id}`); toast.success("Deleted"); load(); }
                  catch (er) { toast.error("Failed"); }
                }} className="p-2 border border-[#0E2F2F]/40 text-[#0E2F2F] hover:bg-[#0E2F2F] hover:text-white"><Trash2 size={12} strokeWidth={1.5} /></button>
                <button data-testid={`share-${e.id}`} onClick={() => {
                  const link = `${window.location.origin}/book/${e.id}`;
                  navigator.clipboard.writeText(link); toast.success("Link copied to clipboard");
                }} className="p-2 border border-[#0E2F2F]/40 text-[#0E2F2F] hover:bg-[#0E2F2F] hover:text-white flex-1 text-[10px] uppercase tracking-widest flex items-center justify-center gap-1"><Link2 size={12} strokeWidth={1.5} /> Share</button>
              </div>
            </div>
          ))}
          {ebooks.length === 0 && <div className="col-span-full text-center text-[#0E2F2F]/70 py-10">No e-books yet.</div>}
        </div>

        {/* Leaderboard */}
        <h2 className="text-2xl md:text-3xl font-medium mb-6 text-[#1A1F16] flex items-center gap-3" style={{ fontFamily: "Cormorant Garamond, serif" }}>
          <Trophy strokeWidth={1.5} className="text-[#C05A46]" /> Seller Leaderboard
        </h2>
        <div className="bg-[#F0EBE1] border border-[#1A1F16]/10">
          {leaders.map((l, i) => (
            <div key={l.user_id} data-testid={`leader-${i}`}
              className="flex items-center justify-between px-6 py-4 border-b border-[#1A1F16]/10 last:border-0">
              <div className="flex items-center gap-4">
                <div className="text-2xl w-8 text-[#C05A46]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{i + 1}</div>
                <div className="text-[#1A1F16]">{l.name}</div>
              </div>
              <div className="text-sm text-[#4A5546]">{l.total_sales} sales · <span className="text-[#1A1F16] font-medium">₹{l.revenue}</span></div>
            </div>
          ))}
          {leaders.length === 0 && <div className="p-8 text-center text-[#4A5546]">Leaderboard opens as sales roll in.</div>}
        </div>
      </div>

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 bg-[#1A1F16]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowUpload(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={submit}
            className="bg-[#F9F8F6] border border-[#1A1F16]/10 p-8 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-3xl font-medium mb-6" style={{ fontFamily: "Cormorant Garamond, serif" }}>Publish new e-book</h3>
            <div className="space-y-5">
              {[
                { k: "title", label: "Title" }, { k: "author", label: "Author" },
                { k: "category", label: "Category" }, { k: "price", label: "Price (₹)", type: "number" },
              ].map((f) => (
                <div key={f.k}>
                  <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">{f.label}</label>
                  <input data-testid={`upload-${f.k}`} type={f.type || "text"} required value={form[f.k]}
                    onChange={(e) => setForm({ ...form, [f.k]: f.type === "number" ? parseFloat(e.target.value) : e.target.value })}
                    className="bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 mt-2" />
                </div>
              ))}
              <div>
                <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Description</label>
                <textarea data-testid="upload-description" required rows={4} value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="bg-transparent border border-[#1A1F16]/20 focus:border-[#C05A46] outline-none w-full py-2 px-3 mt-2" />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Cover image</label>
                <input data-testid="upload-cover" type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0])} className="mt-2 block text-xs" />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">E-book file (PDF)</label>
                <input data-testid="upload-file" type="file" accept="application/pdf,.epub" onChange={(e) => setFile(e.target.files?.[0])} className="mt-2 block text-xs" />
              </div>
            </div>
            <div className="flex gap-3 mt-8">
              <button type="button" onClick={() => setShowUpload(false)} className="flex-1 py-3 border border-[#1A1F16]/20 hover:border-[#1A1F16]">Cancel</button>
              <button type="submit" data-testid="upload-submit" disabled={busy}
                className="flex-1 bg-[#1A1F16] text-[#F9F8F6] py-3 hover:bg-[#C05A46] disabled:opacity-50">
                {busy ? "Publishing…" : "Publish"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
