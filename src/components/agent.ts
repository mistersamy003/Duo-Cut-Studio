// Le curseur de l'assistant : il clique sur les vrais boutons de l'outil
export type Plan = { topic: string; format: string; export: boolean };
export type Control = { paused: boolean; stopped: boolean };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runPlan(
  plan: Plan,
  control: Control,
  move: (x: number, y: number) => void,
  log: (text: string) => void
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

  await click("open-auto", "J'ouvre la création automatique");
  const input = (await point("#ai-topic", "J'écris le sujet")) as unknown as HTMLInputElement;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, plan.topic);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await click("r" + plan.format, "Je choisis le format " + plan.format);
  await click("gen", "Je lance la génération du script");
  await sleep(1000);
  await click("inject", "J'ajoute les scènes à la timeline", 300000);
  if (!plan.export) return;
  await click("open-export", "J'ouvre l'export");
  await click("export", "Je lance l'export");
  await sleep(2000);
  let cancel: HTMLButtonElement | null;
  while ((cancel = document.querySelector('[data-agent="exporting"]'))) {
    if (control.stopped) cancel.click(); // « Arrêter » annule aussi l'export
    await gate();
    await sleep(1000);
  }
}
