import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api, { API } from "../lib/api";
import NavBar from "../components/NavBar";
import EbookCard from "../components/EbookCard";

export default function AuthorPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  useEffect(() => { api.get(`/authors/${id}`).then((r) => setData(r.data)).catch(() => {}); }, [id]);
  if (!data) return <div className="min-h-screen bg-[#F9F8F6]"><NavBar /><div className="p-10 text-center text-[#4A5546]">Loading…</div></div>;
  const avatar = data.author.avatar_path ? `${API}/files/avatar/${data.author.id}` : null;
  return (
    <div className="min-h-screen bg-[#F9F8F6]" style={{ fontFamily: "Work Sans, sans-serif" }}>
      <NavBar />
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-12">
        <div className="flex items-center gap-6 mb-10">
          <div className="w-24 h-24 rounded-full overflow-hidden bg-[#F0EBE1] flex items-center justify-center text-3xl text-[#C05A46]" style={{ fontFamily: "Cormorant Garamond, serif" }}>
            {avatar ? <img src={avatar} alt={data.author.name} className="w-full h-full object-cover" /> : data.author.name[0]}
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-[#C05A46] mb-2">Author</div>
            <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{data.author.name}</h1>
            <div className="text-sm text-[#4A5546] mt-2 max-w-lg">{data.author.bio || "This author hasn't added a bio yet."}</div>
            <div className="text-xs text-[#C05A46] mt-2 uppercase tracking-widest">{data.total_books} books · {data.total_sales} sales</div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {data.ebooks.map((e) => (
            <EbookCard key={e.id} ebook={e}
              action={<Link to={`/book/${e.id}`} className="bg-[#C05A46] text-[#F9F8F6] px-4 py-2 text-xs uppercase tracking-[0.2em] hover:bg-[#A04A3A]">View</Link>} />
          ))}
        </div>
      </div>
    </div>
  );
}
