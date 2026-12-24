import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
YOUTUBE_SCOPES.forEach((scope) => provider.addScope(scope));
// Always prompt account selection so creators with multiple Google accounts can choose the right channel
provider.setCustomParameters({ prompt: "select_account" });

let isSigningIn = false;
// Strictly in-memory OAuth access token caching (never persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export interface YouTubeChannelInfo {
  id: string;
  title: string;
  customUrl: string;
  avatarUrl: string;
  subscriberCount: string;
  videoCount: string;
  viewCount: string;
}

export interface YouTubeVideoSummary {
  id: string;
  title: string;
  publishedAt: string;
  thumbnailUrl: string;
}

export function initYouTubeAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleForYouTube(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Impossible de récupérer le jeton d'accès Google pour YouTube.");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || "";
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    if (code === "auth/unauthorized-domain") {
      const wrapped = new Error(
        `Domaine non autorisé par Firebase (${host}). Ajoutez « ${host} » dans Firebase Console → Authentication → Paramètres → Domaines autorisés, ou utilisez l'option secours @chaine / ID ci-dessous.`
      ) as Error & { code?: string; unauthorizedHost?: string };
      wrapped.code = "auth/unauthorized-domain";
      wrapped.unauthorizedHost = host;
      throw wrapped;
    }
    if (code === "auth/popup-blocked") {
      throw new Error("La fenêtre de connexion Google a été bloquée. Autorisez les pop-ups ou utilisez l'option secours @chaine / ID.");
    }
    if (code === "auth/popup-closed-by-user") {
      throw new Error("Connexion Google annulée avant la fin.");
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export function getCachedYouTubeToken(): string | null {
  return cachedAccessToken;
}

export async function signOutYouTube(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export async function fetchMyYouTubeChannel(accessToken: string): Promise<YouTubeChannelInfo | null> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error("AUTH_EXPIRED");
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur YouTube API (${res.status}) : ${errText.slice(0, 160)}`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        videoCount?: string;
        viewCount?: string;
      };
    }>;
  };
  const ch = data.items?.[0];
  if (!ch || !ch.id) return null;
  return {
    id: ch.id,
    title: ch.snippet?.title ?? "Chaîne YouTube",
    customUrl: ch.snippet?.customUrl ?? "",
    avatarUrl: ch.snippet?.thumbnails?.medium?.url ?? ch.snippet?.thumbnails?.default?.url ?? "",
    subscriberCount: ch.statistics?.subscriberCount ?? "0",
    videoCount: ch.statistics?.videoCount ?? "0",
    viewCount: ch.statistics?.viewCount ?? "0",
  };
}

export async function fetchMyRecentVideos(accessToken: string): Promise<YouTubeVideoSummary[]> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/search?part=snippet&forMine=true&type=video&order=date&maxResults=4",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error("AUTH_EXPIRED");
  }
  if (!res.ok) return [];
  const data = (await res.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        publishedAt?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
    }>;
  };
  return (data.items ?? [])
    .filter((i) => Boolean(i.id?.videoId))
    .map((i) => ({
      id: i.id!.videoId!,
      title: i.snippet?.title ?? "Vidéo",
      publishedAt: i.snippet?.publishedAt ?? "",
      thumbnailUrl: i.snippet?.thumbnails?.medium?.url ?? i.snippet?.thumbnails?.default?.url ?? "",
    }));
}

export interface UploadYouTubeParams {
  accessToken: string;
  videoBlob: Blob;
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  privacyStatus: "public" | "unlisted" | "private";
  publishAtIso?: string;
  onProgress?: (percent: number) => void;
}

export async function uploadYouTubeVideoResumable(params: UploadYouTubeParams): Promise<{ videoId: string; url: string }> {
  const { accessToken, videoBlob, title, description, tags, categoryId, privacyStatus, publishAtIso, onProgress } = params;

  const statusObj: Record<string, unknown> = {
    privacyStatus: publishAtIso ? "private" : privacyStatus,
    selfDeclaredMadeForKids: false,
  };
  if (publishAtIso) {
    statusObj.publishAt = publishAtIso;
  }

  const metadata = {
    snippet: {
      title: title.slice(0, 100),
      description: description.slice(0, 5000),
      tags: tags.slice(0, 25),
      categoryId,
      defaultLanguage: "fr",
      defaultAudioLanguage: "fr",
    },
    status: statusObj,
  };

  onProgress?.(5);
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBlob.size),
        "X-Upload-Content-Type": videoBlob.type || "video/webm",
      },
      body: JSON.stringify(metadata),
    }
  );

  if (initRes.status === 401) {
    cachedAccessToken = null;
    throw new Error("Session Google expirée. Reconnectez-vous à votre chaîne YouTube.");
  }
  if (!initRes.ok) {
    const msg = await initRes.text().catch(() => "");
    throw new Error(`Initialisation de l'envoi YouTube échouée (${initRes.status}) : ${msg.slice(0, 220)}`);
  }

  const uploadUrl = initRes.headers.get("Location");
  if (!uploadUrl) {
    throw new Error("L'API YouTube n'a pas renvoyé d'URL d'envoi.");
  }

  onProgress?.(12);

  // Use XMLHttpRequest to report real upload byte progress
  const videoId = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", videoBlob.type || "video/webm");

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(92, 12 + Math.round((ev.loaded / ev.total) * 80));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { id?: string };
          if (!parsed.id) {
            reject(new Error("Identifiant vidéo manquant dans la réponse YouTube."));
            return;
          }
          resolve(parsed.id);
        } catch {
          reject(new Error("Réponse YouTube illisible après l'envoi."));
        }
      } else {
        reject(new Error(`Envoi interrompu (${xhr.status}) : ${xhr.responseText.slice(0, 180)}`));
      }
    };

    xhr.onerror = () => reject(new Error("Erreur réseau pendant le transfert vers YouTube."));
    xhr.send(videoBlob);
  });

  onProgress?.(95);
  return {
    videoId,
    url: `https://youtu.be/${videoId}`,
  };
}

export async function uploadYouTubeThumbnail(
  accessToken: string,
  videoId: string,
  thumbnailBlob: Blob
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": thumbnailBlob.type || "image/png",
      },
      body: thumbnailBlob,
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Miniature non appliquée (${res.status}) : ${txt.slice(0, 160)}`);
  }
}
