import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import api from "../lib/api";
import { Trophy } from "lucide-react";

export default function Leaderboards() {
  const [sellers, setSellers] = useState([]);
  const [resellers, setResellers] = useState([]);

  useEffect(() => {
    api.get("/leaderboard/sellers").then((r) => setSellers(r.data)).catch(() => {});
    api.get("/leaderboard/resellers").then((r) => setResellers(r.data)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-12">
        <div className="mb-10">
          <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-2">Hall of ledgers</div>
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Leaderboards</h1>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
          <Board title="Top Sellers" icon={<Trophy strokeWidth={1.5} className="text-[#C05A46]" />} rows={sellers} numKey="total_sales" labelKey="sales" />
          <Board title="Top Resellers" icon={<Trophy strokeWidth={1.5} className="text-[#C05A46]" />} rows={resellers} numKey="total_reselling" labelKey="referrals" />
        </div>
      </div>
    </div>
  );
}

function Board({ title, icon, rows, numKey, labelKey }) {
  return (
    <div className="bg-[#F0EBE1] border border-[#1A1F16]/10">
      <div className="p-6 border-b border-[#1A1F16]/10 flex items-center gap-3">
        {icon}
        <h2 className="text-2xl font-medium text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{title}</h2>
      </div>
      {rows.map((l, i) => (
        <div key={l.user_id} className="flex items-center justify-between px-6 py-4 border-b border-[#1A1F16]/10 last:border-0">
          <div className="flex items-center gap-4">
            <div className="text-2xl w-8 text-[#C05A46]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{i + 1}</div>
            <div className="text-[#1A1F16]">{l.name}</div>
          </div>
          <div className="text-xs text-[#4A5546]">{l[numKey]} {labelKey} · <span className="text-[#1A1F16] font-medium">₹{l.revenue}</span></div>
        </div>
      ))}
      {rows.length === 0 && <div className="p-10 text-center text-[#4A5546]">The board opens as activity rolls in.</div>}
    </div>
  );
}
