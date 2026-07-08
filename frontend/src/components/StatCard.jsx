import React from "react";

export default function StatCard({ label, value, hint, testid }) {
  return (
    <div data-testid={testid} className="bg-[#F0EBE1] border border-[#1A1F16]/10 p-6 md:p-8">
      <div className="text-[10px] uppercase tracking-[0.2em] text-[#C05A46] mb-3">{label}</div>
      <div className="text-3xl md:text-4xl font-medium text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{value}</div>
      {hint && <div className="text-xs text-[#4A5546] mt-3">{hint}</div>}
    </div>
  );
}
