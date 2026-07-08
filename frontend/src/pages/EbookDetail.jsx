import React, { useEffect, useState } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import api, { API } from "../lib/api";
import NavBar from "../components/NavBar";
import { useAuth } from "../lib/auth";
import { payForEbook } from "../lib/razorpay";
import { BookOpen } from "lucide-react";

export default function EbookDetail() {
  const { id } = useParams();
  const [ebook, setEbook] = useState(null);
  const [purchased, setPurchased] = useState(false);
  const [params] = useSearchParams();
  const resellerId = params.get("ref");
  const { user } = useAuth();
  const nav = useNavigate();

  const load = async () => {
    const { data } = await api.get(`/ebooks/${id}`);
    setEbook(data);
    if (user) {
      try {
        const p = await api.get("/my/purchases");
        setPurchased(p.data.some((x) => x.ebook_id === id));
      } catch {}
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id, user]);

  if (!ebook) return <div className="min-h-screen bg-[#F9F8F6]"><NavBar /><div className="p-10 text-center text-[#4A5546]">Loading…</div></div>;

  const isOwner = user && ebook.seller_id === user.id;
  const canRead = user && (purchased || isOwner || user.role === "admin");
  const cover = ebook.cover_url ? `${API}/files/cover/${ebook.id}` : "https://images.unsplash.com/photo-1519764340700-3db40311f21e?w=600";

  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-12 md:py-16 grid md:grid-cols-12 gap-12">
        <div className="md:col-span-5">
          <img src={cover} alt={ebook.title} className="w-full aspect-[3/4] object-cover border border-[#1A1F16]/10" />
        </div>
        <div className="md:col-span-7">
          <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-4">{ebook.category}</div>
          <h1 className="text-4xl md:text-6xl font-medium tracking-tight text-[#1A1F16] mb-3" style={{ fontFamily: "Cormorant Garamond, serif" }}>{ebook.title}</h1>
          <div className="text-lg text-[#4A5546] mb-8">by <span className="text-[#1A1F16]">{ebook.author}</span> · listed by {ebook.seller_name}</div>
          <p className="text-[#4A5546] leading-relaxed mb-10 whitespace-pre-wrap">{ebook.description}</p>
          <div className="flex items-baseline gap-3 mb-10">
            <div className="text-5xl font-medium text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>₹{ebook.price}</div>
            <div className="text-xs text-[#4A5546]">one-time · lifetime access</div>
          </div>
          <div className="flex gap-3">
            {canRead ? (
              <Link data-testid="read-btn" to={`/reader/${ebook.id}`} className="bg-[#1A1F16] text-[#F9F8F6] px-8 py-4 hover:bg-[#C05A46] transition-colors flex items-center gap-2">
                <BookOpen size={18} strokeWidth={1.5} /> Read now
              </Link>
            ) : (
              <button data-testid="buy-detail-btn" onClick={() => user ? payForEbook(ebook, resellerId, user, () => setPurchased(true)) : nav("/login")}
                className="bg-[#C05A46] text-[#F9F8F6] px-8 py-4 hover:bg-[#A04A3A] transition-colors">
                Buy for ₹{ebook.price}
              </button>
            )}
          </div>
          <div className="text-xs text-[#4A5546] mt-10 pt-6 border-t border-[#1A1F16]/10">
            {ebook.total_sales} copies sold · You'll join {ebook.total_sales > 0 ? "readers already engaging" : "be one of the first readers"}
          </div>
        </div>
      </div>
    </div>
  );
}
