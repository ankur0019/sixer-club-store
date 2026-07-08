import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import NavBar from "../components/NavBar";
import api, { API } from "../lib/api";
import { BookOpen, Coins, Trophy, Users, ArrowRight, Check } from "lucide-react";

const _STATIC_PLANS = [
  { key: "growth", label: "Growth", price: 199, period: "/year", features: ["Up to 10 e-books", "Public marketplace listing", "Sales analytics"] },
  { key: "premium", label: "Premium", price: 349, period: "/year", features: ["Up to 50 e-books", "Priority marketplace slots", "Advertisement tools"], accent: true },
  { key: "premium_pro", label: "Premium Pro", price: 1499, period: "/year", features: ["Unlimited e-books", "Featured author badge", "Priority support"] },
];

export default function Landing() {
  const [featured, setFeatured] = useState([]);
  const [plans, setPlans] = useState({});
  useEffect(() => {
    api.get("/ebooks").then((r) => setFeatured(r.data.slice(0, 8))).catch(() => {});
    api.get("/plans").then((r) => setPlans(r.data)).catch(() => {});
  }, []);
  const PLAN_ORDER = ["growth", "premium", "premium_pro"];
  const featureMap = {
    growth: ["Public marketplace listing", "Sales analytics"],
    premium: ["Priority marketplace slots", "Advertisement tools"],
    premium_pro: ["Featured author badge", "Priority support"],
  };
  const PLANS = PLAN_ORDER.filter((k) => plans[k]).map((k) => ({
    key: k,
    label: plans[k].label,
    price: plans[k].amount,
    period: "/year",
    features: [
      plans[k].limit >= 9999 ? "Unlimited e-books" : `Up to ${plans[k].limit} e-books`,
      ...featureMap[k],
    ],
    accent: k === "premium",
  }));
  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#1A1F16]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />

      {/* HERO */}
      <section className="max-w-7xl mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-20">
        <div className="grid md:grid-cols-12 gap-10 md:gap-16 items-center">
          <div className="md:col-span-7">
            <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-6">A marketplace for authors & resellers</div>
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-medium tracking-tighter leading-[0.95] mb-8" style={{ fontFamily: "Cormorant Garamond, serif" }}>
              Publish, resell,<br />and read <em className="text-[#C05A46] not-italic">together</em>.
            </h1>
            <p className="text-lg text-[#4A5546] leading-relaxed max-w-xl mb-10">
              LibroEarn lets authors publish e-books and readers turn into resellers — with live communal reading and transparent payouts on every ₹.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link data-testid="hero-signup" to="/signup" className="bg-[#1A1F16] text-[#F9F8F6] px-8 py-4 hover:bg-[#C05A46] transition-colors flex items-center gap-2 group">
                Start earning <ArrowRight size={18} strokeWidth={1.5} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link data-testid="hero-browse" to="/marketplace" className="border border-[#1A1F16]/20 hover:border-[#1A1F16] px-8 py-4 transition-colors">
                Browse marketplace
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-6 mt-14 pt-10 border-t border-[#1A1F16]/10 max-w-lg">
              <div><div className="text-3xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>15%</div><div className="text-xs text-[#4A5546]">Platform fee only</div></div>
              <div><div data-testid="hero-reseller-price" className="text-3xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{plans.reseller_monthly?.amount ?? "—"}</div><div className="text-xs text-[#4A5546]">Reseller / month</div></div>
              <div><div className="text-3xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>Live</div><div className="text-xs text-[#4A5546]">Reader chat</div></div>
            </div>
          </div>
          <div className="md:col-span-5">
            <div className="relative">
              <img src="https://images.pexels.com/photos/11695742/pexels-photo-11695742.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"
                   alt="Bookshelf" className="w-full h-[560px] object-cover" />
              <div className="absolute -bottom-6 -left-6 bg-[#F0EBE1] border border-[#1A1F16]/10 p-6 max-w-[260px]">
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#C05A46] mb-2">Live Now</div>
                <div className="font-medium mb-1" style={{ fontFamily: "Cormorant Garamond, serif" }}>147 people reading The Silent Ledger</div>
                <div className="text-xs text-[#4A5546]">Join the discussion inside the reader.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="max-w-7xl mx-auto px-6 md:px-10 py-20 border-t border-[#1A1F16]/10">
        <div className="grid md:grid-cols-3 gap-10">
          {[
            { icon: BookOpen, title: "Publish once", desc: "Upload your e-book & set your price. We handle checkout, delivery, and analytics." },
            { icon: Coins, title: "Resell to earn", desc: "Purchase any e-book & promote it. Earn a 20% cut on every conversion driven." },
            { icon: Users, title: "Live communal reading", desc: "See fellow readers of the same book in real-time. Discuss ideas via text chat." },
          ].map((f, i) => (
            <div key={i} className="border-l-2 border-[#C05A46] pl-6">
              <f.icon strokeWidth={1.5} size={28} className="text-[#C05A46] mb-4" />
              <h3 className="text-2xl font-medium mb-3" style={{ fontFamily: "Cormorant Garamond, serif" }}>{f.title}</h3>
              <p className="text-[#4A5546] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* REVIEWS */}
      <section className="max-w-7xl mx-auto px-6 md:px-10 py-20 border-t border-[#1A1F16]/10">
        <div className="mb-14">
          <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-4">Voices from the shelf</div>
          <h2 className="text-4xl md:text-5xl font-medium tracking-tight max-w-2xl" style={{ fontFamily: "Cormorant Garamond, serif" }}>Loved by students, thinkers & readers worldwide.</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { name: "Ananya Sharma", role: "Delhi University student", country: "India", quote: "LibroEarn is where I actually finish books — the live reader count feels like a study group across the country. And selling my notes covered my semester fees.", avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&h=200&fit=crop" },
            { name: "Marcus Adebayo", role: "MBA candidate", country: "Nigeria", quote: "I resell business e-books to my cohort. The 20% cut on every referral is transparent and payouts hit my account within a week.", avatar: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=200&h=200&fit=crop" },
            { name: "Sofía Ramírez", role: "Literature undergrad", country: "Mexico", quote: "Reading a novel with 200 people at the same time and chatting about a plot twist? Nothing else lets me do that. Absolutely magical.", avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&h=200&fit=crop" },
            { name: "Rohan Patel", role: "IIT Kanpur, 3rd yr", country: "India", quote: "Published my Data-Structures notes on LibroEarn. Growth plan paid for itself in 3 weeks. The upload alert makes it obvious when to upgrade.", avatar: "https://images.unsplash.com/photo-1600486913747-55e5470d6f40?w=200&h=200&fit=crop" },
            { name: "Daniel Novak", role: "Journalist", country: "Czech Republic", quote: "Clean interface, no algorithmic noise. Just books, authors, and readers. Buying is a two-tap affair with Razorpay.", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop" },
            { name: "Aiko Tanaka", role: "Design student", country: "Japan", quote: "The reader typography is a love letter to books. I actually read longer here than on my Kindle.", avatar: "https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?w=200&h=200&fit=crop" },
          ].map((r, i) => (
            <div key={i} data-testid={`review-${i}`} className="border border-[#1A1F16]/10 bg-[#F0EBE1] p-6">
              <div className="flex items-center gap-3 mb-4">
                <img src={r.avatar} alt={r.name} className="w-11 h-11 rounded-full object-cover" />
                <div>
                  <div className="font-medium text-[#1A1F16]">{r.name}</div>
                  <div className="text-[10px] uppercase tracking-widest text-[#C05A46]">{r.role} · {r.country}</div>
                </div>
              </div>
              <p className="text-sm text-[#4A5546] leading-relaxed">&ldquo;{r.quote}&rdquo;</p>
            </div>
          ))}
        </div>
      </section>

      {/* PLANS */}
      <section id="plans" className="max-w-7xl mx-auto px-6 md:px-10 py-20 border-t border-[#1A1F16]/10">
        <div className="mb-14">
          <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-4">Author subscriptions</div>
          <h2 className="text-4xl md:text-5xl font-medium tracking-tight max-w-2xl" style={{ fontFamily: "Cormorant Garamond, serif" }}>Choose the shelf that fits your library.</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {PLANS.map((p) => (
            <div key={p.key} data-testid={`plan-card-${p.key}`}
                 className={`p-8 border ${p.accent ? "bg-[#1A1F16] text-[#F9F8F6] border-[#1A1F16]" : "bg-[#F0EBE1] border-[#1A1F16]/10"}`}>
              <div className={`text-xs uppercase tracking-[0.2em] mb-4 ${p.accent ? "text-[#C05A46]" : "text-[#C05A46]"}`}>{p.label}</div>
              <div className="flex items-baseline gap-1 mb-8">
                <span data-testid={`plan-price-${p.key}`} className="text-5xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{p.price}</span>
                <span className={`text-sm ${p.accent ? "text-[#F9F8F6]/70" : "text-[#4A5546]"}`}>{p.period}</span>
              </div>
              <ul className="space-y-3 mb-10">
                {p.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Check size={16} strokeWidth={1.5} className={p.accent ? "text-[#C05A46]" : "text-[#2D6A4F]"} />
                    <span className={p.accent ? "text-[#F9F8F6]/90" : "text-[#4A5546]"}>{f}</span>
                  </li>
                ))}
              </ul>
              <Link to="/signup" className={`block text-center py-3 transition-colors ${p.accent ? "bg-[#C05A46] text-[#F9F8F6] hover:bg-[#A04A3A]" : "bg-[#1A1F16] text-[#F9F8F6] hover:bg-[#C05A46]"}`}>
                Become a Seller
              </Link>
            </div>
          ))}
        </div>
        <div className="mt-8 p-6 bg-[#F0EBE1] border border-[#1A1F16]/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#C05A46] mb-1">Reseller Plan</div>
            <div data-testid="reseller-plan-price" className="text-2xl font-medium" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{plans.reseller_monthly?.amount ?? "—"}/month — unlock reselling</div>
          </div>
          <Link to="/signup" data-testid="reseller-plan-cta" className="bg-[#C05A46] text-[#F9F8F6] px-6 py-3 hover:bg-[#A04A3A] transition-colors">Join as Reseller</Link>
        </div>
      </section>

      <footer className="border-t border-[#1A1F16]/10 py-10 text-center text-xs text-[#4A5546]">
        © {new Date().getFullYear()} LibroEarn. Made for readers, authors & the in-betweens.
      </footer>
    </div>
  );
}
