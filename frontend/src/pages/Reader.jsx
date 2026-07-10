import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { API, WS_URL } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Users, Send, X, MessageCircle, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

export default function Reader() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [ebook, setEbook] = useState(null);
  const [count, setCount] = useState(0);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [chatOpen, setChatOpen] = useState(true);
  const wsRef = useRef(null);
  const scrollRef = useRef(null);
  const [pdfBlob, setPdfBlob] = useState(null);
  const [typing, setTyping] = useState([]); // list of names typing
  const typingTimerRef = useRef(null);
  const reconnectRef = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/ebooks/${id}`);
        setEbook(data);
      } catch { toast.error("Ebook not found"); nav("/marketplace"); }
      try {
        const hist = await api.get(`/chat/${id}`);
        setMessages(hist.data);
      } catch {}
      // Load PDF as blob with auth
      try {
        const token = localStorage.getItem("le_token");
        const res = await fetch(`${API}/ebooks/${id}/read?auth=${token}`);
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        setPdfBlob(URL.createObjectURL(blob));
      } catch {
        toast.error("Could not load e-book file");
      }
    })();
    return () => { if (pdfBlob) URL.revokeObjectURL(pdfBlob); };
    // eslint-disable-next-line
  }, [id]);

  useEffect(() => {
    if (!user) return;
    let closed = false;
    const connect = () => {
      const token = localStorage.getItem("le_token");
      const ws = new WebSocket(`${WS_URL}/ws/read/${id}?token=${token}`);
      wsRef.current = ws;
      ws.onopen = () => { reconnectRef.current = 0; };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "count") setCount(msg.count);
        else if (msg.type === "chat") setMessages((m) => [...m, msg]);
        else if (msg.type === "typing" && msg.user_id !== user.id) {
          setTyping((t) => t.includes(msg.user_name) ? t : [...t, msg.user_name]);
          setTimeout(() => setTyping((t) => t.filter((n) => n !== msg.user_name)), 3000);
        }
      };
      ws.onclose = () => {
        if (!closed) {
          const delay = Math.min(1000 * 2 ** reconnectRef.current, 15000);
          reconnectRef.current += 1;
          setTimeout(connect, delay);
        }
      };
    };
    connect();
    return () => { closed = true; try { wsRef.current?.close(); } catch {} };
  }, [id, user]);

  const onType = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (typingTimerRef.current) return;
    try { ws.send(JSON.stringify({ type: "typing" })); } catch (e) { /* socket closed */ }
    typingTimerRef.current = setTimeout(() => { typingTimerRef.current = null; }, 1500);
  };

  useEffect(() => { scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight); }, [messages]);

  const send = (e) => {
    e.preventDefault();
    const t = text.trim();
    const ws = wsRef.current;
    if (!t) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      toast.error("Chat is reconnecting — please try again in a moment");
      return;
    }
    try {
      ws.send(JSON.stringify({ type: "chat", text: t }));
      setText("");
    } catch (err) {
      toast.error("Chat unavailable — reconnecting");
    }
  };

  if (!ebook) return <div className="min-h-screen bg-[#FFFCF9] flex items-center justify-center text-[#4A5546]">Loading…</div>;

  return (
    <div className="min-h-screen bg-[#FFFCF9] flex" style={{ fontFamily: "Lora, serif" }}>
      {/* Reader area */}
      <div className="flex-1 relative">
        <div className="fixed top-4 left-4 z-30 flex items-center gap-3">
          <button data-testid="reader-back" onClick={() => nav(-1)}
            className="p-2 bg-[#F9F8F6]/90 backdrop-blur border border-[#1A1F16]/10 hover:border-[#C05A46]">
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
          <div className="text-xs uppercase tracking-[0.2em] text-[#C05A46]">Reading</div>
          <div className="font-medium text-[#1A1F16]" style={{ fontFamily: "Cormorant Garamond, serif" }}>{ebook.title}</div>
        </div>

        <div data-testid="live-reader-count" className="fixed top-4 right-4 z-30 flex items-center gap-2 bg-[#2D6A4F]/10 text-[#2D6A4F] px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border border-[#2D6A4F]/20">
          <span className="inline-block w-2 h-2 rounded-full bg-[#2D6A4F] animate-pulse" /> {count} Reading
        </div>

        <div className="max-w-4xl mx-auto px-8 py-20">
          {pdfBlob ? (
            <iframe title="ebook" src={pdfBlob} className="w-full h-[85vh] border border-[#1A1F16]/10 bg-white" />
          ) : (
            <div className="prose max-w-none" style={{ fontFamily: "Lora, serif" }}>
              <h1 className="text-4xl font-medium mb-6" style={{ fontFamily: "Cormorant Garamond, serif" }}>{ebook.title}</h1>
              <p className="text-lg leading-[1.7] text-[#1A1F16] whitespace-pre-wrap">{ebook.description}</p>
              <p className="text-sm text-[#4A5546] mt-10 italic">No file uploaded — showing preview only.</p>
            </div>
          )}
        </div>
      </div>

      {/* Chat panel */}
      {chatOpen ? (
        <aside className="w-80 border-l border-[#1A1F16]/10 bg-[#F9F8F6]/95 backdrop-blur-md flex flex-col h-screen sticky top-0">
          <div className="p-4 border-b border-[#1A1F16]/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users size={16} strokeWidth={1.5} className="text-[#C05A46]" />
              <span className="text-xs uppercase tracking-[0.2em] text-[#1A1F16]">Live Chat · {count}</span>
            </div>
            <button data-testid="chat-close" onClick={() => setChatOpen(false)} className="hover:text-[#C05A46]"><X size={16} strokeWidth={1.5} /></button>
          </div>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3" style={{ fontFamily: "Work Sans, sans-serif" }}>
            {messages.length === 0 && <div className="text-xs text-[#4A5546] text-center py-8">Be the first to say hi.</div>}
            {messages.map((m) => (
              <div key={m.id} data-testid={`chat-msg-${m.id}`} className={`text-sm ${m.user_id === user?.id ? "text-right" : ""}`}>
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#C05A46]">{m.user_name}</div>
                <div className={`inline-block px-3 py-2 mt-1 ${m.user_id === user?.id ? "bg-[#1A1F16] text-[#F9F8F6]" : "bg-[#F0EBE1] text-[#1A1F16]"}`}>{m.text}</div>
              </div>
            ))}
          </div>
          <form onSubmit={send} className="p-3 border-t border-[#1A1F16]/10 flex gap-2">
            <input data-testid="chat-input" value={text} onChange={(e) => { setText(e.target.value); onType(); }} maxLength={500}
              placeholder="Text only — no photos/videos" className="flex-1 bg-transparent border-b border-[#1A1F16]/20 focus:border-[#C05A46] outline-none px-1 py-2 text-sm" />
            <button data-testid="chat-send" className="p-2 bg-[#C05A46] text-[#F9F8F6] hover:bg-[#A04A3A]"><Send size={16} strokeWidth={1.5} /></button>
          </form>
          {typing.length > 0 && (
            <div data-testid="typing-indicator" className="px-4 pb-2 text-[10px] uppercase tracking-widest text-[#C05A46] italic">
              {typing.slice(0, 2).join(", ")} typing…
            </div>
          )}
        </aside>
      ) : (
        <button data-testid="chat-open" onClick={() => setChatOpen(true)} className="fixed right-4 bottom-4 bg-[#1A1F16] text-[#F9F8F6] p-3 z-30 hover:bg-[#C05A46]">
          <MessageCircle size={18} strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}
