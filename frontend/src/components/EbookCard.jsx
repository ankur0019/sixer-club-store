import React from "react";
import { API } from "../lib/api";
import { Link } from "react-router-dom";

export default function EbookCard({ ebook, action, testid }) {
  const cover = ebook.cover_url ? `${API}/files/cover/${ebook.id}` : "https://images.unsplash.com/photo-1519764340700-3db40311f21e?w=600";
  return (
    <div data-testid={testid || `ebook-card-${ebook.id}`} className="bg-[#F0EBE1] border border-[#1A1F16]/10 p-4 flex flex-col group hover:border-[#C05A46] transition-colors duration-300">
      <Link to={`/book/${ebook.id}`} className="block overflow-hidden mb-4 aspect-[3/4] bg-[#F9F8F6]">
        <img src={cover} alt={ebook.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
      </Link>
      <div className="flex-1">
        <div className="text-[10px] uppercase tracking-[0.2em] text-[#C05A46] mb-1">{ebook.category}</div>
        <h3 className="text-xl font-medium text-[#1A1F16] leading-tight mb-1" style={{ fontFamily: "Cormorant Garamond, serif" }}>{ebook.title}</h3>
        <div className="text-xs text-[#4A5546] mb-3">by {ebook.author}</div>
        <div className="flex items-center justify-between mt-auto pt-3 border-t border-[#1A1F16]/10">
          <div className="text-lg font-medium text-[#1A1F16]">₹{ebook.price}</div>
          {action}
        </div>
      </div>
    </div>
  );
}
