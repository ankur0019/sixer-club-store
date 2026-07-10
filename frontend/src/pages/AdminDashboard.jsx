import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import StatCard from "../components/StatCard";
import api from "../lib/api";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

const TABS = ["Overview", "Users", "E-books", "Purchases", "Subscriptions", "Ads", "Withdrawals", "Plans", "Account", "Logs"];

export default function AdminDashboard() {
  const [tab, setTab] = useState("Overview");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [ebooks, setEbooks] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [subs, setSubs] = useState([]);
  const [ads, setAds] = useState([]);
  const [logs, setLogs] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [plans, setPlans] = useState({});

  const load = async () => {
    try { const { data } = await api.get("/dashboard/admin"); setStats(data); } catch {}
    try { setUsers((await api.get("/admin/users")).data); } catch {}
    try { setEbooks((await api.get("/admin/ebooks")).data); } catch {}
    try { setPurchases((await api.get("/admin/purchases")).data); } catch {}
    try { setSubs((await api.get("/admin/subscriptions")).data); } catch {}
    try { setAds((await api.get("/admin/ads")).data); } catch {}
    try { setLogs((await api.get("/admin/logs")).data); } catch {}
    try { setWithdrawals((await api.get("/admin/withdrawals")).data); } catch {}
    try { setPlans((await api.get("/plans")).data); } catch {}
  };
  useEffect(() => { load(); }, []);

  const removeUser = async (id) => {
    if (!window.confirm("Remove this user?")) return;
    try { await api.delete(`/admin/users/${id}`); toast.success("Removed"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const removeEbook = async (id) => {
    if (!window.confirm("Deactivate this e-book?")) return;
    try { await api.delete(`/admin/ebooks/${id}`); toast.success("Removed"); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="min-h-screen bg-[#22252A] text-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-12">
        <div className="mb-10">
          <div className="text-xs uppercase tracking-[0.3em] text-[#0ABAB5] mb-2">Admin Control Room</div>
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-white" style={{ fontFamily: "Cormorant Garamond, serif" }}>Platform Overview</h1>
        </div>

        <div className="flex flex-wrap gap-2 mb-10 border-b border-white/10">
          {TABS.map((t) => (
            <button key={t} data-testid={`admin-tab-${t}`} onClick={() => setTab(t)}
              className={`px-4 py-3 text-xs uppercase tracking-[0.2em] border-b-2 ${tab === t ? "border-[#0ABAB5] text-white" : "border-transparent text-white/60 hover:text-white"}`}>{t}</button>
          ))}
        </div>

        {tab === "Overview" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6 mb-10">
              <StatCard testid="commission-today" label="Commission Today" value={`₹${stats?.commission_today ?? 0}`} />
              <StatCard testid="commission-7d" label="7-Day Commission" value={`₹${stats?.commission_7d ?? 0}`} />
              <StatCard testid="commission-lifetime" label="Lifetime Commission" value={`₹${stats?.commission_lifetime ?? 0}`} hint="15% platform fee" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
              <StatCard testid="stat-users" label="Resellers" value={stats?.total_users ?? 0} />
              <StatCard testid="stat-sellers" label="Sellers" value={stats?.total_sellers ?? 0} />
              <StatCard testid="stat-ebooks" label="Total E-books" value={stats?.total_ebooks ?? 0} />
              <StatCard testid="stat-purchases" label="Purchases" value={stats?.total_purchases ?? 0} />
              <StatCard testid="stat-ads" label="Active Ads" value={stats?.active_ads ?? 0} />
              <StatCard testid="stat-subs" label="Active Subs" value={stats?.active_subscriptions ?? 0} />
            </div>
          </>
        )}

        {tab === "Users" && (
          <Table cols={["Name", "Email", "Role", "Plan", "Joined", ""]}>
            {users.map((u) => (
              <tr key={u.id} data-testid={`user-row-${u.id}`} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4">{u.name}</td>
                <td className="py-3 px-4">{u.email}</td>
                <td className="py-3 px-4 uppercase text-xs tracking-widest text-[#C05A46]">{u.role}</td>
                <td className="py-3 px-4">{u.subscription_plan || "—"}</td>
                <td className="py-3 px-4 text-xs text-[#4A5546]">{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="py-3 px-4">
                  {u.role !== "admin" && (
                    <button data-testid={`del-user-${u.id}`} onClick={() => removeUser(u.id)} className="text-[#C05A46] hover:text-[#A04A3A]"><Trash2 size={14} strokeWidth={1.5} /></button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "E-books" && (
          <Table cols={["Title", "Seller", "Price", "Sales", "Revenue", ""]}>
            {ebooks.map((e) => (
              <tr key={e.id} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4">{e.title}</td>
                <td className="py-3 px-4">{e.seller_name}</td>
                <td className="py-3 px-4">₹{e.price}</td>
                <td className="py-3 px-4">{e.total_sales}</td>
                <td className="py-3 px-4">₹{e.total_revenue}</td>
                <td className="py-3 px-4">
                  <button data-testid={`del-ebook-${e.id}`} onClick={() => removeEbook(e.id)} className="text-[#C05A46]"><Trash2 size={14} strokeWidth={1.5} /></button>
                </td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "Purchases" && (
          <Table cols={["E-book", "Amount", "Seller ₹", "Reseller ₹", "Commission", "Status", "Date"]}>
            {purchases.map((p) => (
              <tr key={p.id} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4">{p.ebook_title}</td>
                <td className="py-3 px-4">₹{p.amount}</td>
                <td className="py-3 px-4">₹{p.seller_earning}</td>
                <td className="py-3 px-4">₹{p.reseller_earning}</td>
                <td className="py-3 px-4 text-[#C05A46]">₹{p.platform_commission}</td>
                <td className="py-3 px-4 uppercase text-xs">{p.status}</td>
                <td className="py-3 px-4 text-xs text-[#4A5546]">{new Date(p.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "Subscriptions" && (
          <Table cols={["User", "Plan", "Amount", "Status", "Date"]}>
            {subs.map((s) => (
              <tr key={s.id} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4 text-xs">{s.user_id.slice(0, 8)}</td>
                <td className="py-3 px-4">{s.plan}</td>
                <td className="py-3 px-4">₹{s.amount}</td>
                <td className="py-3 px-4 uppercase text-xs">{s.status}</td>
                <td className="py-3 px-4 text-xs text-[#4A5546]">{new Date(s.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "Ads" && (
          <Table cols={["Reseller", "E-book", "Tagline", "Clicks", "Conversions"]}>
            {ads.map((a) => (
              <tr key={a.id} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4">{a.reseller_name}</td>
                <td className="py-3 px-4">{a.ebook_title}</td>
                <td className="py-3 px-4 italic text-[#4A5546]">"{a.tagline}"</td>
                <td className="py-3 px-4">{a.clicks}</td>
                <td className="py-3 px-4">{a.conversions}</td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "Withdrawals" && (
          <Table cols={["User", "Amount", "Bank", "Status", "Action"]}>
            {withdrawals.map((w) => (
              <tr key={w.id} className="border-b border-white/10">
                <td className="py-3 px-4 text-xs">{w.user_email} <span className="opacity-60">({w.user_role})</span></td>
                <td className="py-3 px-4">₹{w.amount}</td>
                <td className="py-3 px-4 text-xs opacity-70">{w.bank_snapshot?.account_number || "—"} · {w.bank_snapshot?.ifsc || ""}</td>
                <td className="py-3 px-4 uppercase text-xs">{w.status}</td>
                <td className="py-3 px-4">
                  <select data-testid={`wd-status-${w.id}`} defaultValue={w.status} onChange={async (e) => {
                    const fd = new FormData(); fd.append("status", e.target.value);
                    try { await api.post(`/admin/withdrawals/${w.id}`, fd); toast.success("Updated"); load(); }
                    catch { toast.error("Failed"); }
                  }} className="bg-[#2E323A] border border-white/20 px-2 py-1 text-xs">
                    <option value="pending">pending</option><option value="approved">approved</option><option value="paid">paid</option><option value="rejected">rejected</option>
                  </select>
                </td>
              </tr>
            ))}
          </Table>
        )}

        {tab === "Plans" && (
          <div className="grid md:grid-cols-2 gap-4">
            {Object.entries(plans).map(([k, p]) => (
              <div key={k} className="bg-[#2E323A] border border-white/10 p-6">
                <div className="text-xs uppercase tracking-[0.2em] text-[#0ABAB5] mb-3">{p.label}</div>
                <div className="grid grid-cols-2 gap-3">
                  {["amount", "limit", "duration_days"].map((f) => (
                    <div key={f}>
                      <label className="text-[10px] uppercase tracking-widest opacity-70">{f}</label>
                      <input data-testid={`plan-${k}-${f}`} defaultValue={p[f]} id={`plan-${k}-${f}`}
                        className="bg-transparent border-b border-white/20 focus:border-[#0ABAB5] outline-none w-full py-1 text-white" />
                    </div>
                  ))}
                </div>
                <button data-testid={`save-plan-${k}`} onClick={async () => {
                  const body = {};
                  ["amount", "limit", "duration_days"].forEach((f) => {
                    const el = document.getElementById(`plan-${k}-${f}`);
                    body[f] = f === "amount" ? parseFloat(el.value) : parseInt(el.value);
                  });
                  try { await api.put(`/admin/plans/${k}`, body); toast.success("Plan updated"); load(); }
                  catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
                }} className="mt-4 bg-[#0ABAB5] text-[#22252A] px-4 py-2 text-xs uppercase tracking-widest">Save</button>
              </div>
            ))}
          </div>
        )}

        {tab === "Account" && (
          <div className="bg-[#2E323A] border border-white/10 p-6 max-w-lg">
            <div className="text-xs uppercase tracking-[0.2em] text-[#0ABAB5] mb-4">Admin Login Credentials</div>
            {["email","current","newpw"].map(() => null)}
            <div className="space-y-4">
              <div>
                <label className="text-[10px] uppercase tracking-widest opacity-70">New Email (optional)</label>
                <input data-testid="admin-email-input" id="ad-email" defaultValue={""} placeholder="leave blank to keep current"
                  className="bg-transparent border-b border-white/20 focus:border-[#0ABAB5] outline-none w-full py-2 text-white" />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-widest opacity-70">Current Password *</label>
                <input data-testid="admin-current-pw" id="ad-curpw" type="password"
                  className="bg-transparent border-b border-white/20 focus:border-[#0ABAB5] outline-none w-full py-2 text-white" />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-widest opacity-70">New Password (optional)</label>
                <input data-testid="admin-new-pw" id="ad-newpw" type="password"
                  className="bg-transparent border-b border-white/20 focus:border-[#0ABAB5] outline-none w-full py-2 text-white" />
              </div>
              <button data-testid="admin-save-account" onClick={async () => {
                const body = {
                  current_password: document.getElementById("ad-curpw").value,
                  email: document.getElementById("ad-email").value || undefined,
                  new_password: document.getElementById("ad-newpw").value || undefined,
                };
                try {
                  const r = await api.put("/admin/account", body);
                  localStorage.setItem("le_token", r.data.token);
                  toast.success("Admin account updated"); load();
                } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
              }} className="bg-[#0ABAB5] text-[#22252A] px-6 py-2 text-xs uppercase tracking-widest">Save</button>
            </div>
          </div>
        )}

        {tab === "Logs" && (
          <Table cols={["Action", "Actor", "Detail", "Time"]}>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-[#1A1F16]/10">
                <td className="py-3 px-4 uppercase text-xs tracking-widest text-[#C05A46]">{l.action}</td>
                <td className="py-3 px-4 text-xs">{l.actor_email || "system"}</td>
                <td className="py-3 px-4 text-xs text-[#4A5546]">{l.detail}</td>
                <td className="py-3 px-4 text-xs text-[#4A5546]">{new Date(l.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </div>
  );
}

function Table({ cols, children }) {
  return (
    <div className="bg-[#2E323A] border border-white/10 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-[0.2em] text-[#0ABAB5] border-b border-white/10">
            {cols.map((c, i) => <th key={i} className="py-3 px-4 font-medium">{c}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
