import React, { useEffect, useRef, useState } from "react";

type Message = { role: "user" | "assistant"; text: string };
const HELLO: Message = { role: "assistant", text: "Bonjour ! Voulez-vous préparer une seule vidéo ou une série ?" };

export const AssistantChat: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([HELLO]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pos, setPos] = useState({ x: Math.max(8, window.innerWidth - 400), y: 70 });
  const grab = useRef<{ x: number; y: number } | null>(null);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => end.current?.scrollIntoView(), [messages, busy, open]);

  if (!(window as any).duocut) return null; // application Windows uniquement

  const ask = async (history: Message[]) => {
    setBusy(true);
    setError("");
    request.current = new AbortController();
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: request.current.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setMessages([...history, { role: "assistant", text: data.text }]);
    } catch (err) {
      const e = err as Error;
      setError(e.name === "AbortError" ? "Réponse arrêtée." : e.message);
    }
    setBusy(false);
  };

  const send = () => {
    if (!draft.trim() || busy) return;
    const history: Message[] = [...messages, { role: "user", text: draft.trim() }];
    setMessages(history);
    setDraft("");
    ask(history);
  };

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="fixed bottom-4 left-28 z-50 px-3 py-1 rounded text-xs text-white bg-[#3B82F6] shadow-xl">
        Assistant IA
      </button>
    );

  return (
    <div style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 w-96 max-w-[95vw] h-[28rem] max-h-[80vh] flex flex-col rounded-xl bg-[#1A1A22] border border-[#7C5CFF]/60 shadow-2xl text-xs text-white">
      <div className="flex justify-between items-center px-3 py-2 cursor-move border-b border-[#27272A] touch-none select-none"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          grab.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (grab.current)
            setPos({
              x: Math.min(window.innerWidth - 80, Math.max(0, e.clientX - grab.current.x)),
              y: Math.min(window.innerHeight - 40, Math.max(0, e.clientY - grab.current.y)),
            });
        }}
        onPointerUp={() => (grab.current = null)}>
        <b>Assistant montage</b>
        <span className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => { setMessages([HELLO]); setError(""); }}>Nouveau</button>
          <button type="button" aria-label="Réduire" onClick={() => setOpen(false)}>—</button>
        </span>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {messages.map((m, i) => (
          <div key={i} className={`whitespace-pre-wrap rounded-lg px-3 py-2 ${m.role === "user" ? "bg-[#7C5CFF] ml-8" : "bg-[#27272F] mr-8"}`}>
            {m.text}
          </div>
        ))}
        {busy && <div className="text-[#A1A1AA]">Réflexion…</div>}
        {error && (
          <div role="alert" className="text-red-400">
            {error} <button type="button" className="underline" onClick={() => ask(messages)}>Réessayer</button>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="flex gap-2 p-2 border-t border-[#27272A]">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Votre message"
          className="flex-1 min-w-0 rounded bg-[#0F0F12] border border-[#27272A] px-2 py-1" />
        <button type="button" onClick={busy ? () => request.current?.abort() : send}
          className="px-3 rounded bg-[#7C5CFF]">
          {busy ? "Arrêter" : "Envoyer"}
        </button>
      </div>
    </div>
  );
};
