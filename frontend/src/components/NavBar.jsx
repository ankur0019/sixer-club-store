import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { API } from "../lib/api";
import { LogOut, LibraryBig, LayoutDashboard, Trophy, Shield, Store, User as UserIcon } from "lucide-react";

export default function NavBar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const dashPath = user ? (user.role === "admin" ? "/admin" : user.role === "seller" ? "/seller" : "/reseller") : "/login";
  const avatar = user?.avatar_path ? `${API}/files/avatar/${user.id}` : null;

  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#F9F8F6]/85 border-b border-[#1A1F16]/10">
      <div className="max-w-7xl mx-auto px-6 md:px-10 py-4 flex items-center justify-between">
        <Link to="/" data-testid="nav-logo" className="flex items-center gap-2 group">
          <LibraryBig strokeWidth={1.5} className="text-[#C05A46]" />
          <span className="font-serif text-2xl tracking-tight text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>
            Libro<span className="text-[#C05A46]">Earn</span>
          </span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm text-[#4A5546]">
          <Link to="/marketplace" data-testid="nav-marketplace" className="hover:text-[#C05A46] flex items-center gap-2 transition-colors"><Store size={16} strokeWidth={1.5} />Marketplace</Link>
          <Link to="/leaderboards" data-testid="nav-leaderboards" className="hover:text-[#C05A46] flex items-center gap-2 transition-colors"><Trophy size={16} strokeWidth={1.5} />Leaderboards</Link>
          {user && (
            <Link to="/profile" data-testid="nav-profile" className="hover:text-[#C05A46] text-sm transition-colors">Profile</Link>
          )}
          {user && (
            <Link to={dashPath} data-testid="nav-dashboard" className="hover:text-[#C05A46] flex items-center gap-2 transition-colors">
              {user.role === "admin" ? <Shield size={16} strokeWidth={1.5} /> : <LayoutDashboard size={16} strokeWidth={1.5} />} Dashboard
            </Link>
          )}
        </nav>
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link to="/profile" data-testid="nav-avatar" className="flex items-center gap-2 group">
                <div className="w-9 h-9 rounded-full overflow-hidden bg-[#F0EBE1] border border-[#1A1F16]/10 flex items-center justify-center text-sm text-[#C05A46] group-hover:border-[#C05A46] transition-colors" style={{ fontFamily: "Cormorant Garamond, serif" }}>
                  {avatar ? <img src={avatar} alt={user.name} className="w-full h-full object-cover" /> : (user.name?.[0] || <UserIcon size={16} strokeWidth={1.5} />)}
                </div>
                <div className="hidden sm:block text-right text-xs">
                  <div className="font-medium text-[#1A1F16] leading-tight">{user.name}</div>
                  <div className="uppercase tracking-widest text-[#C05A46]">{user.role}</div>
                </div>
              </Link>
              <button data-testid="nav-logout" onClick={() => { logout(); nav("/"); }}
                className="p-2 border border-[#1A1F16]/20 hover:border-[#C05A46] hover:text-[#C05A46] transition-colors">
                <LogOut size={16} strokeWidth={1.5} />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" data-testid="nav-login" className="text-sm text-[#1A1F16] hover:text-[#C05A46] transition-colors">Sign in</Link>
              <Link to="/signup" data-testid="nav-signup" className="bg-[#1A1F16] text-[#F9F8F6] px-4 py-2 text-sm hover:bg-[#C05A46] transition-colors">Get started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
