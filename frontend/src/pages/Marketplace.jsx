import React, { useEffect, useState } from "react";
import NavBar from "../components/NavBar";
import EbookCard from "../components/EbookCard";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { payForEbook } from "../lib/razorpay";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";

const CATS = ["All", "General", "Fiction", "Business", "Self-help", "Tech", "Poetry"];

export default function Marketplace() {
  const [ebooks, setEbooks] = useState([]);
  const [ads, setAds] = useState([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [params] = useSearchParams();
  const resellerId = params.get("ref");
  const { user } = useAuth();
  const nav = useNavigate();

  const load = async () => {
    const { data } = await api.get(`/ebooks?${q ? `q=${encodeURIComponent(q)}&` : ""}${cat !== "All" ? `category=${cat}` : ""}`);
    setEbooks(data);
    const a = await api.get("/ads");
    setAds(a.data);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [cat]);

  const buy = (e) => {
    if (!user) { nav("/login"); return; }
    payForEbook(e, resellerId, user, () => nav("/library"));
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-3">Marketplace</div>
            <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>Browse the shelves</h1>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex items-center border-b border-[#1A1F16]/20 focus-within:border-[#C05A46] w-80">
            <Search size={16} strokeWidth={1.5} className="text-[#4A5546]" />
            <input data-testid="marketplace-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, author, keyword"
              className="bg-transparent outline-none py-2 px-3 w-full text-sm" />
          </form>
        </div>

        <div className="flex flex-wrap gap-2 mb-8">
          {CATS.map((c) => (
            <button key={c} data-testid={`cat-${c}`} onClick={() => setCat(c)}
              className={`px-4 py-2 text-xs uppercase tracking-[0.2em] border ${cat === c ? "bg-[#1A1F16] text-[#F9F8F6] border-[#1A1F16]" : "border-[#1A1F16]/20 text-[#4A5546] hover:border-[#1A1F16]"}`}>
              {c}
            </button>
          ))}
        </div>

        {ads.length > 0 && (
          <div className="mb-12 bg-[#F0EBE1] border border-[#1A1F16]/10 p-6">
            <div className="text-xs uppercase tracking-[0.2em] text-[#C05A46] mb-4">Reseller Spotlights</div>
            <div className="grid md:grid-cols-3 gap-4">
              {ads.slice(0, 3).map((ad) => (
                <Link key={ad.id} to={`/book/${ad.ebook_id}?ref=${ad.reseller_id}`}
                  onClick={() => api.post(`/ads/${ad.id}/click`)}
                  data-testid={`ad-${ad.id}`}
                  className="p-4 border border-[#1A1F16]/10 hover:border-[#C05A46] transition-colors">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#C05A46]">Recommended by {ad.reseller_name}</div>
                  <div className="text-lg font-medium mt-1" style={{ fontFamily: "Cormorant Garamond, serif" }}>{ad.ebook_title}</div>
                  <div className="text-xs text-[#4A5546] mt-1 italic">"{ad.tagline}"</div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {ebooks.map((e) => (
            <EbookCard key={e.id} ebook={e}
              action={
                <button data-testid={`buy-${e.id}`} onClick={() => buy(e)}
                  className="bg-[#C05A46] text-[#F9F8F6] px-4 py-2 text-xs uppercase tracking-[0.2em] hover:bg-[#A04A3A] transition-colors">Buy</button>
              } />
          ))}
        </div>
        {ebooks.length === 0 && <div className="text-center text-[#4A5546] py-20">No e-books yet. Sellers, list yours!</div>}
      </div>
    </div>
  );
}
