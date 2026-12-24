import React, { useEffect, useState } from "react";

const FIELDS = [
  ["GEMINI_API_KEY", "Gemini"],
  ["ELEVENLABS_API_KEY", "ElevenLabs"],
  ["MINIMAX_API_KEY", "MiniMax (clé)"],
  ["MINIMAX_GROUP_ID", "MiniMax (Group ID)"],
];

export const ApiKeys: React.FC = () => {
  const vault = (window as any).duocut;
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (open) vault?.keyStatus().then(setSaved);
  }, [open]);

  if (!vault) return null; // version web ou tablette

  const run = async (action: Promise<Record<string, string>>, name: string, done: string) => {
    setMessage("Vérification…");
    try {
      setSaved(await action);
      setDraft((d) => ({ ...d, [name]: "" }));
      setMessage(done);
    } catch (err) {
      setMessage(String((err as Error).message).replace(/^.*Error: /, ""));
    }
  };

  const btn = "px-2 py-1 rounded text-xs text-white disabled:opacity-40";
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}
        className={`fixed bottom-4 left-4 z-50 bg-[#7C5CFF] shadow-xl ${btn}`}>
        Clés API
      </button>
      {open && (
        <div className="fixed bottom-14 left-4 z-50 w-96 p-4 rounded-xl bg-[#1A1A22] border border-[#7C5CFF]/60 shadow-2xl space-y-3">
          {FIELDS.map(([name, label]) => (
            <div key={name}>
              <div className="text-xs text-[#A1A1AA] mb-1">{label} {saved[name] || "(aucune)"}</div>
              <div className="flex gap-2">
                <input type="password" value={draft[name] || ""} placeholder="Coller la clé"
                  onChange={(e) => setDraft({ ...draft, [name]: e.target.value })}
                  className="flex-1 min-w-0 rounded bg-[#0F0F12] border border-[#27272A] px-2 py-1 text-xs text-white" />
                <button type="button" disabled={!draft[name]} className={`bg-[#7C5CFF] ${btn}`}
                  onClick={() => run(vault.saveKey(name, draft[name]), name, "Clé enregistrée.")}>
                  {saved[name] ? "Remplacer" : "Ajouter"}
                </button>
                <button type="button" disabled={!saved[name]} className={`bg-red-600 ${btn}`}
                  onClick={() => run(vault.removeKey(name), name, "Clé supprimée.")}>
                  Supprimer
                </button>
              </div>
            </div>
          ))}
          <div role="status" className="text-xs text-white">{message}</div>
        </div>
      )}
    </>
  );
};
