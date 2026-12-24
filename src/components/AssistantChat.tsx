import React, { useEffect, useRef, useState } from "react";
import { Mic, Send, Square, Wand2 } from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import { Control, Plan, runPlan, tasksFor } from "./agent";
import { useNarration } from "./useNarration";
import { reviewScenes } from "./review";
import { Check, Loader2 } from "lucide-react";

// Convertit l'enregistrement en WAV 16 kHz mono, en base64
async function toWav(blob: Blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  const pcm = (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
  ctx.close();
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + pcm.length * 2, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  const url = await new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.readAsDataURL(new Blob([view]));
  });
  return url.split(",")[1];
}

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

  const { setExportedVideoBlob, project, dispatch } = useEditor();
  const scenes = useRef(project.scenes);
  scenes.current = project.scenes;
  const narrate = useNarration();
  const [tasks, setTasks] = useState<string[]>([]);
  const [current, setCurrent] = useState(0);
  const [choices, setChoices] = useState<{ list: string[]; multi: boolean }>({ list: [], multi: false });
  const [picked, setPicked] = useState<string[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cursor, setCursor] = useState({ x: 200, y: 200 });
  const [step, setStep] = useState("");
  const control = useRef<Control>({ paused: false, stopped: false });
  const recorder = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [fab, setFab] = useState({ x: window.innerWidth - 80, y: window.innerHeight - 160 });
  const drag = useRef({ x: 0, y: 0, moved: false, down: false });

  const pause = (value: boolean) => { control.current.paused = value; setPaused(value); };
  const stop = () => { control.current.stopped = true; };

  const launch = async () => {
    if (!plan) return;
    control.current = { paused: false, stopped: false };
    setPaused(false);
    setRunning(true);
    setTasks(tasksFor(plan));
    setCurrent(0);
    const review = async () => {
      try {
        const list = scenes.current;
        const { seen, fixes } = await reviewScenes(list);
        for (const { n, note, ...patch } of fixes)
          if (list[n]) dispatch({ type: "UPDATE_SCENE", id: list[n].id, patch });
        const notes = fixes.filter((f) => f.note).map((f) => `Scène ${f.n + 1} : ${f.note}`);
        say([`${seen} image(s) regardée(s), ${fixes.length} scène(s) réglée(s). La voix off vient ensuite.`, ...notes].join("\n"));
      } catch (err) {
        say((err as Error).message);
      }
    };
    setPlan(null);
    const say = (text: string) => setMessages((m) => [...m, { role: "assistant", text }]);
    (window as any).duocut.keepAwake(true);
    (window as any).duocutBusy = true;
    try {
      await runPlan(plan, control.current, (x, y) => setCursor({ x, y }), (t) => { setStep(t); say(t); }, () => setExportedVideoBlob(null), () => setCurrent((c) => c + 1), review, (gate) => narrate(setStep, gate));
      say("Terminé.");
    } catch (err) {
      say((err as Error).message);
    }
    (window as any).duocut.keepAwake(false);
    (window as any).duocutBusy = false;
    setRunning(false);
  };

  // « pause », « reprends » et « stop » agissent tout de suite
  const command = (text: string) => {
    if (!runningRef.current || !text.trim()) return;
    if (/\b(stop|arrête|annule)/i.test(text)) stop();
    else if (/\b(reprends|continue)/i.test(text)) pause(false);
    else pause(true);
  };

  const record = async () => {
    if (recorder.current?.state === "recording") return recorder.current.stop();
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      // Détection de la parole et du silence
      const ctx = new AudioContext();
      const meter = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(meter);
      const wave = new Float32Array(meter.fftSize);
      let spoke = false;
      let quiet = 0;
      const timer = setInterval(() => {
        meter.getFloatTimeDomainData(wave);
        const loud = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) > 0.02;
        if (loud) spoke = true;
        quiet = loud ? 0 : quiet + 100;
        if (handsfree.current && spoke && quiet > 900 && rec.state === "recording") rec.stop();
      }, 100);
      const wasHandsfree = handsfree.current;
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timer);
        ctx.close();
        setRecording(false);
        if (wasHandsfree && !handsfree.current) return; // conversation coupée
        if (wasHandsfree && !spoke) return listen.current(); // silence : rien à envoyer
        ask(history.current, await toWav(new Blob(chunks)));
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
      setTimeout(() => rec.state === "recording" && rec.stop(), 20000);
    } catch {
      handsfree.current = false;
      setTalking(false);
      setError("Micro indisponible. Vérifiez l'autorisation dans Windows.");
    }
  };

  useEffect(() => {
    end.current?.scrollIntoView();
  }, [messages, busy, open]);

  const [talking, setTalking] = useState(false);
  const handsfree = useRef(false);
  const history = useRef(messages);
  history.current = messages;
  const runningRef = useRef(false);
  runningRef.current = running;
  const listen = useRef(() => {});

  // Lit la réponse à voix haute, puis réécoute
  const speak = (text: string) => {
    if (!handsfree.current) return;
    speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = "fr-FR";
    voice.onend = () => handsfree.current && listen.current();
    speechSynthesis.speak(voice);
  };

  const toggleTalk = () => {
    handsfree.current = !handsfree.current;
    setTalking(handsfree.current);
    if (handsfree.current) return listen.current();
    speechSynthesis.cancel();
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  if (!(window as any).duocut) return null; // application Windows uniquement

  const ask = async (history: Message[], audio?: string) => {
    setBusy(true);
    setError("");
    request.current = new AbortController();
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, audio }),
        signal: request.current.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      if (audio) command(data.heard);
      const said: Message[] = audio ? [{ role: "user", text: data.heard }] : [];
      setMessages((m) => [...m, ...said, { role: "assistant", text: data.reply }]);
      setPlan(data.ready ? data : null);
      setChoices({ list: data.options || [], multi: data.multi });
      setPicked([]);
      speak(data.reply);
    } catch (err) {
      const e = err as Error;
      handsfree.current = false;
      setTalking(false);
      setError(e.name === "AbortError" ? "Réponse arrêtée." : e.message);
    }
    setBusy(false);
  };

  listen.current = record;

  const send = (value = draft) => {
    if (!value.trim() || busy) return;
    setChoices({ list: [], multi: false });
    const history: Message[] = [...messages, { role: "user", text: value.trim() }];
    setMessages(history);
    setDraft("");
    command(value);
    ask(history);
  };

  return (
    <>
      {running && (
        <>
          <div className="fixed z-[100] pointer-events-none transition-all duration-700" style={{ left: cursor.x, top: cursor.y }}>
            <svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l17 10-8 2-4 8z" fill="#7C5CFF" stroke="#fff" /></svg>
            <span className="rounded bg-[#7C5CFF] px-2 py-0.5 text-[11px] text-white">Assistant</span>
          </div>
          <div className="fixed z-[95] top-2 left-1/2 -translate-x-1/2 flex gap-3 items-center rounded-full bg-[#1A1A22] border border-[#7C5CFF] px-4 py-2 text-xs text-white">
            <span>{paused ? "En pause" : step}</span>
            <button type="button" onClick={() => pause(!paused)}>{paused ? "Reprendre" : "Pause"}</button>
            <button type="button" className="text-red-400" onClick={stop}>Arrêter</button>
          </div>
        </>
      )}
      <button type="button" aria-label="Assistant IA" style={{ left: fab.x, top: fab.y }}
        className="fixed z-[96] w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br from-[#7C5CFF] to-[#3B82F6] text-white shadow-2xl touch-none cursor-grab"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX - fab.x, y: e.clientY - fab.y, moved: false, down: true };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.down) return;
          const x = e.clientX - d.x, y = e.clientY - d.y;
          if (!d.moved && Math.hypot(x - fab.x, y - fab.y) < 8) return;
          d.moved = true;
          setFab({ x: Math.max(0, Math.min(window.innerWidth - 56, x)), y: Math.max(0, Math.min(window.innerHeight - 56, y)) });
        }}
        onPointerUp={() => { drag.current.down = false; if (!drag.current.moved) setOpen((o) => !o); }}
        onKeyDown={(e) => { if (e.key === "Enter") setOpen((o) => !o); }}>
        <Wand2 className="w-6 h-6" />
      </button>
      {open && (
    <div style={{ left: pos.x, top: pos.y }}
      className="fixed z-[90] w-96 max-w-[95vw] h-[28rem] max-h-[80vh] flex flex-col rounded-xl bg-[#1A1A22] border border-[#7C5CFF]/60 shadow-2xl text-xs text-white">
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
          <button type="button" onClick={toggleTalk} className={talking ? "text-green-400" : ""}>
            {talking ? "Couper la voix" : "Conversation"}
          </button>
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
        {!busy && choices.list.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {choices.list.map((o) => (
              <button key={o} type="button" aria-pressed={picked.includes(o)}
                onClick={() => choices.multi
                  ? setPicked((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o]))
                  : send(o)}
                className={`rounded-full border border-[#7C5CFF] px-3 py-1 ${picked.includes(o) ? "bg-[#7C5CFF]" : ""}`}>
                {o}
              </button>
            ))}
            {choices.multi && (
              <button type="button" disabled={!picked.length} onClick={() => send(picked.join(", "))}
                className="rounded-full bg-green-600 px-3 py-1 disabled:opacity-40">Valider</button>
            )}
          </div>
        )}
        {tasks.length > 0 && (
          <ul aria-label="Tâches" className="space-y-1 rounded-lg bg-[#0F0F12] p-2">
            {tasks.map((t, i) => (
              <li key={i} className={`flex items-center gap-2 ${i < current ? "line-through text-gray-500" : i === current && running ? "text-[#A78BFA] font-semibold" : "text-white"}`}>
                {i < current ? <Check className="w-3 h-3 shrink-0" />
                  : i === current && running ? <Loader2 className={`w-3 h-3 shrink-0 ${paused ? "" : "animate-spin"}`} />
                  : <span className="w-3 shrink-0">•</span>}
                {t}
              </li>
            ))}
          </ul>
        )}
        {busy && <div className="text-[#A1A1AA]">Réflexion…</div>}
        {error && (
          <div role="alert" className="text-red-400">
            {error} <button type="button" className="underline" onClick={() => ask(messages)}>Réessayer</button>
          </div>
        )}
        {plan && !running && (
          <button type="button" onClick={launch} className="w-full rounded-lg bg-green-600 py-2 font-semibold">
            Lancer {plan.topics.length} vidéo(s) ({plan.format})
            {plan.publish === "schedule" && ` , programmées dès le ${plan.date} à ${plan.time}, tous les ${plan.everyDays} j`}
            {plan.publish === "private" && ", envoi en privé"}
            {plan.publish === "public" && ", publication publique à confirmer"}
            <span className="block font-normal">{plan.topics.join(" • ")}</span>
          </button>
        )}
        <div ref={end} />
      </div>
      <div className="flex gap-2 p-2 border-t border-[#27272A]">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Votre message"
          className="flex-1 min-w-0 rounded bg-[#0F0F12] border border-[#27272A] px-2 py-1" />
        <button type="button" onClick={record} disabled={busy} aria-label={recording ? "Envoyer l'audio" : "Parler"}
          className={`px-2 rounded ${recording ? "bg-red-600 animate-pulse" : "bg-[#27272F]"}`}>
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <button type="button" onClick={busy ? () => request.current?.abort() : () => send()}
          className="px-3 rounded bg-[#7C5CFF]">
          {busy ? "Arrêter" : "Envoyer"}
        </button>
      </div>
    </div>
      )}
    </>
  );
};
