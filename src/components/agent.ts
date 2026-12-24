// Le curseur de l'assistant : il clique sur les vrais boutons de l'outil
export type Plan = {
  topics: string[]; format: string; export: boolean;
  durationMinutes?: number;
  visualStyle?: string;
  tone?: string;
  publish: "none" | "private" | "schedule" | "public"; date: string; time: string; everyDays: number;
};
export type Control = { paused: boolean; stopped: boolean };
// Liste des tâches affichée dans le chat (même ordre que runPlan)
export const tasksFor = (plan: Plan) =>
  plan.topics.slice(0, 5).flatMap((topic, i) =>
    [`Script : ${topic}`, "Ajout des scènes", "Contrôle visuel et réglages", "Voix off, pauses et bruitages",
      ...(plan.export || plan.publish !== "none" ? ["Export"] : []),
      ...(plan.publish !== "none" ? ["Envoi sur YouTube"] : [])].map((t) => `${i + 1}. ${t}`));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runPlan(
  plan: Plan,
  control: Control,
  move: (x: number, y: number) => void,
  log: (text: string) => void,
  reset: () => void,
  next: () => void,
  review: () => Promise<void>,
  narrate: (gate: () => Promise<void>) => Promise<void>
) {
  const gate = async () => {
    while (control.paused && !control.stopped) await sleep(200);
    if (control.stopped) throw new Error("Travail arrêté.");
  };
  const find = async (selector: string, ms = 15000) => {
    for (let t = 0; t < ms; t += 300) {
      await gate();
      const el = document.querySelector<HTMLButtonElement>(selector);
      if (el && !el.disabled) return el;
      const error = document.querySelector('[data-agent="error"]');
      if (error) throw new Error(error.textContent || "La génération a échoué.");
      await sleep(300);
    }
    throw new Error("Élément introuvable : " + selector);
  };
  const point = async (selector: string, label: string, ms?: number) => {
    const el = await find(selector, ms);
    log(label);
    const box = el.getBoundingClientRect();
    move(box.x + box.width / 2, box.y + box.height / 2);
    await sleep(900);
    await gate();
    return el;
  };
  const click = async (tag: string, label: string, ms?: number) =>
    (await point(`[data-agent="${tag}"]`, label, ms)).click();

  const type = async (selector: string, value: string, label: string) => {
    const el = (await point(selector, label)) as unknown as HTMLInputElement;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  for (const [index, topic] of plan.topics.slice(0, 5).entries()) {
  log(`Vidéo ${index + 1}/${plan.topics.length} : ${topic}`);
  reset(); // ne jamais publier l'export de la vidéo précédente
  await click("open-auto", "J'ouvre la création automatique");
  await type("#ai-topic", topic, "J'écris le sujet");
  if (plan.durationMinutes && plan.durationMinutes > 0) {
    const durEl = document.querySelector<HTMLSelectElement>('[data-agent="duration"]');
    if (durEl) {
      durEl.value = String(Math.min(12, Math.max(1, plan.durationMinutes)));
      durEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  await click("r" + plan.format, "Je choisis le format " + plan.format);
  await click("gen", "Je lance la génération du script");
  await sleep(1000);
  next();
  await click("inject", "J'ajoute les scènes à la timeline", 300000);
  next();
  await gate();
  await review();
  next();
  await sleep(500);
  await narrate(gate);
  next();
  if (!plan.export && plan.publish === "none") continue;
  await click("open-export", "J'ouvre l'export");
  await click("export", "Je lance l'export");
  await sleep(2000);
  let cancel: HTMLButtonElement | null;
  while ((cancel = document.querySelector('[data-agent="exporting"]'))) {
    if (control.stopped) cancel.click(); // « Arrêter » annule aussi l'export
    await gate();
    await sleep(1000);
  }
  await click("close-export", "Je ferme l'export");
  next();
  if (plan.publish === "none") continue;
  await click("open-youtube", "J'ouvre YouTube (connectez votre chaîne si demandé)");
  await sleep(1500);
  await point('[data-agent="seo"]', "Titre, description et tags générés selon le script", 90000);
  await click("v-" + plan.publish, "Je choisis la visibilité");
  if (plan.publish === "schedule") {
    const day = new Date(`${plan.date}T12:00:00`);
    day.setDate(day.getDate() + index * Math.max(1, plan.everyDays));
    await type('[data-agent="date"]', day.toLocaleDateString("en-CA"), "Je choisis la date");
    await type('[data-agent="time"]', plan.time, "Je choisis l'heure");
  }
  await click("publish", "Je prépare l'envoi", 600000);
  if (plan.publish === "public") log("À vous : confirmez la publication publique.");
  else await click("confirm", "J'envoie la vidéo");
  for (let t = 0; !document.querySelector('[data-agent="published"]') || document.querySelector('[data-agent="confirm"]'); t++) {
    await gate();
    const failed = document.querySelector('[data-agent="upload-error"]');
    if (failed) throw new Error(failed.textContent || "L'envoi a échoué.");
    if (t > 3600) throw new Error("L'envoi n'a pas abouti.");
    await sleep(1000);
  }
  await click("close-youtube", "Vidéo envoyée");
  next();
  }
}
