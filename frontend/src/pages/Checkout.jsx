import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../lib/api";
import NavBar from "../components/NavBar";
import { useAuth } from "../lib/auth";
import { loadRazorpayScript } from "../lib/razorpay";
import { toast } from "sonner";

export default function Checkout() {
  const { code } = useParams();
  const [info, setInfo] = useState(null);
  const { user } = useAuth();
  const nav = useNavigate();

  useEffect(() => { api.get(`/checkout/${code}`).then((r) => setInfo(r.data)).catch(() => toast.error("Invalid link")); }, [code]);

  const pay = async () => {
    if (!user) { nav("/login"); return; }
    const ok = await loadRazorpayScript();
    if (!ok) return;
    const fd = new FormData();
    fd.append("ebook_id", info.ebook_id);
    fd.append("link_code", code);
    const { data } = await api.post("/purchase/create-order", fd);
    const rz = new window.Razorpay({
      key: data.key_id, amount: data.amount, currency: data.currency, order_id: data.order_id,
      name: "LibroEarn", description: info.ebook_title,
      prefill: { name: user?.name, email: user?.email }, theme: { color: "#C05A46" },
      handler: async (r) => {
        const vf = new FormData();
        vf.append("order_id", r.razorpay_order_id); vf.append("payment_id", r.razorpay_payment_id); vf.append("signature", r.razorpay_signature);
        try { await api.post("/purchase/verify", vf); toast.success("Purchase complete"); nav(`/reader/${info.ebook_id}`); }
        catch (e) { toast.error("Verification failed"); }
      },
    });
    rz.open();
  };

  if (!info) return <div className="min-h-screen bg-[#F9F8F6]"><NavBar /><div className="p-10 text-center">Loading…</div></div>;
  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-xl mx-auto px-6 py-16">
        <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-3">Exclusive Reseller Link</div>
        <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16] mb-4" style={{ fontFamily: "Cormorant Garamond, serif" }}>{info.ebook_title}</h1>
        {info.author && <div className="text-sm text-[#4A5546] mb-6">by {info.author}</div>}
        <p className="text-[#4A5546] mb-10 whitespace-pre-wrap">{info.description}</p>
        <div className="border-t border-[#1A1F16]/10 pt-8 flex items-baseline justify-between mb-8">
          <div className="text-xs uppercase tracking-widest text-[#C05A46]">Total price</div>
          <div data-testid="checkout-total" className="text-5xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{info.total_price}</div>
        </div>
        <button data-testid="checkout-pay" onClick={pay} className="w-full bg-[#C05A46] text-white py-4 hover:bg-[#A04A3A] transition-colors">
          Pay & unlock reading
        </button>
        <div className="text-xs text-[#4A5546] mt-4 text-center">You can read only after successful payment.</div>
      </div>
    </div>
  );
}
