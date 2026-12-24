import { SceneClip } from "../types/editor";

// Vignette JPEG de 384 px pour que l'IA « voie » la scène
const thumb = (url: string) =>
  new Promise<string>((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const fail = setTimeout(() => done(""), 20000);
    img.onload = () => {
      clearTimeout(fail);
      const canvas = document.createElement("canvas");
      canvas.width = 384;
      canvas.height = (384 * img.height) / img.width;
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      try { done(canvas.toDataURL("image/jpeg", 0.6).split(",")[1]); } catch { done(""); }
    };
    img.onerror = () => { clearTimeout(fail); done(""); };
    img.src = url;
  });

export async function reviewScenes(scenes: SceneClip[]) {
  const images = [];
  for (const [n, s] of scenes.slice(0, 12).entries()) {
    const data = s.mediaType === "image" ? await thumb(s.mediaUrl) : "";
    if (data) images.push({ n, data });
  }
  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ images, scenes: scenes.map((s, n) => ({ n, narration: s.narration.slice(0, 300), duration: s.duration })) }),
  });
  if (!res.ok) throw new Error((await res.json()).message);
  const fixes: any[] = await res.json();
  return { seen: images.length, fixes };
}
