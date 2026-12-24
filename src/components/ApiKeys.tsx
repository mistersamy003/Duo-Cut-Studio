import React, { useEffect, useState } from "react";

const FIELDS = [
  ["GEMINI_API_KEY", "Gemini"],
  ["ELEVENLABS_API_KEY", "ElevenLabs"],
  ["MINIMAX_API_KEY", "MiniMax (clé)"],
  ["MINIMAX_GROUP_ID", "MiniMax (Group ID)"],
];

export const ApiKeys: React.FC = () => {
  const vault = (window as any).duocut;
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    vault?.keyStatus().then(setSaved);
  }, []);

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
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {FIELDS.map(([name, label]) => (
            <div key={name}>
              <div className="text-xs text-[#A1A1AA] mb-1">{label} {saved[name] || "(aucune)"}</div>
              <div className="flex flex-wrap gap-2">
                <input type="password" value={draft[name] || ""} placeholder="Coller la clé"
                  onChange={(e) => setDraft({ ...draft, [name]: e.target.value })}
                  className="w-full rounded bg-[#0F0F12] border border-[#27272A] px-2 py-1 text-xs text-white" />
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
  );
};
