import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Sparkles,
  Upload,
  X,
  Youtube,
} from "lucide-react";
import { useEditor } from "../store/useEditorStore";
import {
  FIREBASE_AUTH_SETTINGS_URL,
  fetchMyRecentVideos,
  fetchMyYouTubeChannel,
  initYouTubeAuth,
  signInWithGoogleForYouTube,
  signOutYouTube,
  uploadYouTubeThumbnail,
  uploadYouTubeVideoResumable,
  type YouTubeChannelInfo,
  type YouTubeVideoSummary,
} from "../services/youtubeAuth";
import { YOUTUBE_CATEGORIES } from "../data/voiceProfiles";
import { formatRulerTime } from "../engine/canvasRenderer";
import { YouTubeChannelFallback } from "./YouTubeChannelFallback";
import { loadSavedYouTubeChannel, subscribeSavedYouTubeChannel, type SavedYouTubeChannel } from "../lib/youtubeChannel";

export const YouTubePublishModal: React.FC = () => {
  const {
    youtubeModalOpen,
    setYoutubeModalOpen,
    setThumbnailModalOpen,
    setExportModalOpen,
    project,
    thumbnailBlob,
    thumbnailPreviewUrl,
    exportedVideoBlob,
    exportedVideoFilename,
    setExportedVideoBlob,
    setExportedVideoFilename,
    pendingSeoPack,
    setPendingSeoPack,
    showToast,
  } = useEditor();

  // Auth & live YouTube channel state
  const [token, setToken] = useState<string | null>(null);
  const [channel, setChannel] = useState<YouTubeChannelInfo | null>(null);
  const [recentVideos, setRecentVideos] = useState<YouTubeVideoSummary[]>([]);
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [fallbackChannel, setFallbackChannel] = useState<SavedYouTubeChannel | null>(() =>
    loadSavedYouTubeChannel()
  );

  useEffect(() => {
    return subscribeSavedYouTubeChannel(setFallbackChannel);
  }, []);

  // SEO metadata
  const [title, setTitle] = useState(project.projectName);
  const [titleIdeas, setTitleIdeas] = useState<string[]>([]);
  // Le titre suit le projet (sinon l'ancien titre reste affiché)
  React.useEffect(() => setTitle(project.projectName), [project.projectName]);
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("Bible, Parole de Dieu, foi, Jésus, prière");
  const [pinnedComment, setPinnedComment] = useState("");
  const [categoryId, setCategoryId] = useState("27");
  const [generatingSeo, setGeneratingSeo] = useState(false);

  // Scheduling & Visibility
  const [visibilityMode, setVisibilityMode] = useState<"public" | "unlisted" | "private" | "schedule">("schedule");
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [scheduleTime, setScheduleTime] = useState("18:00");

  // Upload & explicit confirmation state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [publishedInfo, setPublishedInfo] = useState<{ videoId: string; url: string; thumbOk: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Compute real chapter timestamps from the project timeline
  const chapterLines = useMemo(() => {
    const seen = new Set<string>();
    const lines: string[] = [];
    project.scenes.forEach((sc) => {
      const ch = sc.chapter || "Chapitre";
      if (!seen.has(ch)) {
        seen.add(ch);
        lines.push(`${formatRulerTime(sc.startTime)} ${ch}`);
      }
    });
    return lines;
  }, [project.scenes]);

  // Seed initial structured description once when opening
  useEffect(() => {
    if (!youtubeModalOpen) return;
    setTitle((prev) => prev || project.projectName);
    if (!description.trim()) {
      setDescription(
        `${project.projectName}\n\nDans cette vidéo, nous explorons chaque indice majeur, des archives historiques aux découvertes modernes.\n\nChapitres :\n${chapterLines.join("\n")}\n\nAbonnez-vous pour ne manquer aucune nouvelle enquête !\n\n#histoire #documentaire #mystère #decouverte #youtube`
      );
    }
  }, [youtubeModalOpen, project.projectName, chapterLines, description]);

  useEffect(() => {
    const unsub = initYouTubeAuth(
      ( _user, accessToken) => {
        setToken(accessToken);
      },
      () => {
        setToken(null);
        setChannel(null);
        setRecentVideos([]);
      }
    );
    return unsub;
  }, []);

  const loadChannelDetails = async (accessToken: string) => {
    setLoadingChannel(true);
    setAuthError(null);
    try {
      const [ch, vids] = await Promise.all([
        fetchMyYouTubeChannel(accessToken),
        fetchMyRecentVideos(accessToken),
      ]);
      setChannel(ch);
      setRecentVideos(vids);
      if (!ch) {
        setAuthError("Aucune chaîne YouTube associée à ce compte Google.");
      }
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_EXPIRED") {
        setToken(null);
        setChannel(null);
        setAuthError("Votre session a expiré. Reconnectez-vous avec Google.");
      } else {
        setAuthError(err instanceof Error ? err.message : "Erreur de lecture de votre chaîne YouTube.");
      }
    } finally {
      setLoadingChannel(false);
    }
  };

  useEffect(() => {
    if (youtubeModalOpen && token && !channel && !loadingChannel) {
      loadChannelDetails(token);
    }
  }, [youtubeModalOpen, token, channel, loadingChannel]);

  const seoDone = React.useRef("");
  // Apply SEO pack transferred from Croissance IQ (VidIQ suite)
  useEffect(() => {
    if (!youtubeModalOpen || !pendingSeoPack) return;
    if (pendingSeoPack.title) setTitle(pendingSeoPack.title);
    if (pendingSeoPack.description) setDescription(pendingSeoPack.description);
    if (Array.isArray(pendingSeoPack.tags) && pendingSeoPack.tags.length > 0) {
      setTagsInput(pendingSeoPack.tags.join(", "));
    }
    if (pendingSeoPack.pinnedComment) setPinnedComment(pendingSeoPack.pinnedComment);
    seoDone.current = project.scenes.map((s) => s.narration).join(" ");
    setPendingSeoPack(null);
  }, [youtubeModalOpen, pendingSeoPack, project.scenes, setPendingSeoPack]);

  // SEO et tags générés automatiquement pour chaque nouveau script
  React.useEffect(() => {
    const script = project.scenes.map((s) => s.narration).join(" ");
    if (!youtubeModalOpen || seoDone.current === script || pendingSeoPack) return;
    seoDone.current = script;
    handleGenerateSeo();
  }, [youtubeModalOpen, project.scenes, pendingSeoPack]);

  if (!youtubeModalOpen) return null;

  const parsedTags = tagsInput
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const tagsCharCount = parsedTags.join(",").length;

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setUnauthorizedHost(null);
    try {
      const { accessToken } = await signInWithGoogleForYouTube();
      setToken(accessToken);
      await loadChannelDetails(accessToken);
      showToast("Chaîne YouTube connectée !");
    } catch (err) {
      const host = (err as { unauthorizedHost?: string })?.unauthorizedHost;
      if (host) setUnauthorizedHost(host);
      setAuthError(
        err instanceof Error
          ? err.message
          : "Connexion annulée ou fenêtre bloquée. Autorisez les pop-ups et réessayez."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutYouTube();
    setToken(null);
    setChannel(null);
    setRecentVideos([]);
    showToast("Chaîne YouTube déconnectée");
  };

  const handleGenerateSeo = async () => {
    setGeneratingSeo(true);
    try {
      const excerpt = project.scenes
        .slice(0, 12)
        .map((s) => s.narration)
        .join(" ");
      const res = await fetch("/api/generate-seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: project.projectName,
          chapters: chapterLines,
          excerpt,
        }),
      });
      if (!res.ok) {
        // Build clean local SEO pack
        const words = project.projectName
          .toLowerCase()
          .replace(/[^a-zà-ÿ0-9\s]/gi, "")
          .split(/\s+/)
          .filter((w) => w.length > 3);
        const localTags = Array.from(
          new Set([...words, "documentaire", "histoire", "mystère", "énigme", "découverte", "explication", "français"])
        );
        setTitleIdeas([
          `${project.projectName} : La vérité révélée`,
          `Ce qu'on ne vous dit jamais sur ${project.projectName}`,
          `${project.projectName} (Enquête complète)`,
        ]);
        setTagsInput(localTags.join(", "));
        setPinnedComment(`Et vous, quelle théorie sur « ${project.projectName} » vous semble la plus crédible ? Dites-le en commentaire !`);
        showToast("Pack SEO local généré (Gemini indisponible)");
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.titles) && data.titles.length > 0) {
        setTitleIdeas(data.titles);
        setTitle(data.titles[0]);
      }
      if (typeof data.description === "string") setDescription(data.description);
      if (Array.isArray(data.tags)) setTagsInput(data.tags.join(", "));
      if (typeof data.pinnedComment === "string") setPinnedComment(data.pinnedComment);
      showToast("Description et tags SEO générés par Gemini !");
    } catch {
      showToast("Erreur réseau pendant la génération SEO.");
    } finally {
      setGeneratingSeo(false);
    }
  };

  const handleConfirmPublish = async () => {
    setConfirmOpen(false);
    if (!token || !exportedVideoBlob) return;

    setUploading(true);
    setUploadProgress(0);
    setUploadError(null);
    setPublishedInfo(null);

    try {
      let publishAtIso: string | undefined;
      if (visibilityMode === "schedule") {
        const dt = new Date(`${scheduleDate}T${scheduleTime}:00`);
        if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now() + 5 * 60 * 1000) {
          throw new Error("Choisissez une date/heure programmée au moins 5 minutes dans le futur.");
        }
        publishAtIso = dt.toISOString();
      }

      const uploaded = await uploadYouTubeVideoResumable({
        accessToken: token,
        videoBlob: exportedVideoBlob,
        title: title.trim() || project.projectName,
        description,
        tags: parsedTags,
        categoryId,
        privacyStatus: visibilityMode === "schedule" ? "private" : visibilityMode,
        publishAtIso,
        onProgress: setUploadProgress,
      });

      let thumbOk = false;
      if (thumbnailBlob) {
        try {
          await uploadYouTubeThumbnail(token, uploaded.videoId, thumbnailBlob);
          thumbOk = true;
        } catch {
          // Video uploaded fine; thumbnail may require a verified YouTube channel
          thumbOk = false;
        }
      }

      setUploadProgress(100);
      setPublishedInfo({ ...uploaded, thumbOk });
      showToast("Vidéo envoyée sur votre chaîne YouTube !");
      loadChannelDetails(token);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Échec de la publication YouTube.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#18181C] border border-[#2C2C36] rounded-xl flex flex-col overflow-hidden animate-modal-enter">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#DC2626] flex items-center justify-center shrink-0">
              <Youtube className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 id="yt-modal-title" className="text-sm font-bold text-white">
                Publication & SEO YouTube
              </h2>
              <p className="text-xs text-[#9A9AA6]">
                Connectez votre chaîne YouTube, optimisez le SEO et publiez directement ou programmez.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setYoutubeModalOpen(false)}
            aria-label="Fermer"
            className="p-1.5 rounded-md text-[#9A9AA6] hover:text-white hover:bg-[#24242D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* 1. YouTube Channel Connection Box */}
          <div className="p-4 rounded-xl bg-[#121216] border border-[#27272A]">
            {!token ? (
              <div className="space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white">Connectez votre chaîne YouTube</p>
                    <p className="text-xs text-[#9A9AA6] max-w-md leading-relaxed">
                      Autorisez l&apos;accès à votre chaîne pour afficher vos informations réelles et publier ou programmer vos vidéos directement depuis Duo Cut Studio.
                    </p>
                    {authError && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs text-rose-400 flex items-start gap-1.5 leading-snug">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{authError}</span>
                        </p>
                        {unauthorizedHost && (
                          <div className="flex flex-wrap items-center gap-2 pl-5">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(unauthorizedHost).catch(() => {});
                                showToast(`Domaine copié : ${unauthorizedHost}`);
                              }}
                              className="px-2.5 py-1 rounded bg-[#23232F] hover:bg-[#323244] text-[11px] font-medium text-white border border-[#3B3B4D]"
                            >
                              Copier « {unauthorizedHost} »
                            </button>
                            <a
                              href={FIREBASE_AUTH_SETTINGS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#7C5CFF]/20 hover:bg-[#7C5CFF]/35 text-[11px] font-medium text-[#C4B5FD] border border-[#7C5CFF]/40"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Autoriser dans Firebase Console
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Official-style Sign in with Google button */}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={authLoading}
                    className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-white hover:bg-neutral-100 text-[#1F1F1F] text-xs font-semibold border border-neutral-300 shadow-sm shrink-0 transition-colors disabled:opacity-60"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      </svg>
                    )}
                    <span>Se connecter avec Google</span>
                  </button>
                </div>

                {/* Fallback connection via @handle or Channel ID */}
                <div className="pt-3 border-t border-[#22222B] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#D4D4D8]">
                      Connexion de secours (@chaîne ou ID)
                    </span>
                    {fallbackChannel && (
                      <a
                        href={fallbackChannel.studioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A78BFA] hover:text-white"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Ouvrir YouTube Studio
                      </a>
                    )}
                  </div>
                  <YouTubeChannelFallback compact />
                </div>
              </div>
            ) : loadingChannel ? (
              <div className="flex items-center gap-3 text-xs text-[#A1A1AA]">
                <Loader2 className="w-4 h-4 animate-spin text-[#7C5CFF]" />
                Chargement des informations de votre chaîne YouTube…
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {channel?.avatarUrl && (
                      <img
                        src={channel.avatarUrl}
                        alt={channel.title}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover border border-[#343442]"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{channel?.title || "Chaîne connectée"}</p>
                      <p className="text-xs text-[#9A9AA6] font-mono-time">
                        {channel?.customUrl ? `${channel.customUrl} · ` : ""}
                        {Number(channel?.subscriberCount || 0).toLocaleString("fr-FR")} abonnés ·{" "}
                        {Number(channel?.videoCount || 0).toLocaleString("fr-FR")} vidéos
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="px-2.5 py-1.5 rounded-md bg-[#23232C] hover:bg-[#2F2F3B] text-[11px] font-medium text-[#E4E4E7]"
                    >
                      Changer de compte
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      title="Déconnecter"
                      className="p-1.5 rounded-md text-[#9A9AA6] hover:text-rose-400 hover:bg-[#23232C]"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {recentVideos.length > 0 && (
                  <div className="pt-2 border-t border-[#22222B]">
                    <p className="text-[11px] text-[#9A9AA6] mb-1.5">Dernières vidéos publiées sur la chaîne</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {recentVideos.map((v) => (
                        <a
                          key={v.id}
                          href={`https://youtu.be/${v.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="group rounded overflow-hidden border border-[#27272A] bg-[#0B0B0F] hover:border-[#7C5CFF]"
                        >
                          {v.thumbnailUrl && (
                            <img src={v.thumbnailUrl} alt={v.title} referrerPolicy="no-referrer" className="w-full aspect-video object-cover" />
                          )}
                          <p className="px-1.5 py-1 text-[10px] text-[#D4D4D8] truncate group-hover:text-white">{v.title}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. SEO Metadata Generator & Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white">Métadonnées & SEO YouTube</h3>
                <button
                  type="button"
                  data-agent="seo" onClick={handleGenerateSeo}
                  disabled={generatingSeo}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-[#7C5CFF] to-[#3B82F6] text-white text-xs font-semibold hover:brightness-110 disabled:opacity-60"
                >
                  {generatingSeo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Générer le SEO avec l&apos;IA
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="yt-title" className="text-[#A1A1AA]">Titre YouTube</label>
                  <span className="font-mono-time text-[#9A9AA6]">{title.length}/100</span>
                </div>
                <input
                  id="yt-title"
                  type="text"
                  maxLength={100}
                  data-agent="title" value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                />
                {titleIdeas.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {titleIdeas.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        onClick={() => setTitle(idea)}
                        className="text-[10px] px-2 py-1 rounded bg-[#22222B] hover:bg-[#2E2E3A] text-[#C4B5FD] text-left"
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="yt-desc" className="text-[#A1A1AA]">Description SEO & Chapitres</label>
                  <span className="font-mono-time text-[#9A9AA6]">{description.length}/5000</span>
                </div>
                <textarea
                  id="yt-desc"
                  rows={7}
                  maxLength={5000}
                  data-agent="desc" value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg p-3 text-xs text-[#E4E4E7] leading-relaxed outline-none focus:border-[#7C5CFF] resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="yt-tags" className="text-[#A1A1AA]">Tags SEO (séparés par des virgules)</label>
                  <span className={`font-mono-time ${tagsCharCount > 500 ? "text-rose-400" : "text-[#9A9AA6]"}`}>
                    {tagsCharCount}/500
                  </span>
                </div>
                <input
                  id="yt-tags"
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                />
              </div>

              {pinnedComment && (
                <div className="p-3 rounded-lg bg-[#131318] border border-[#27272A] text-xs space-y-1">
                  <p className="font-semibold text-[#C4B5FD]">Suggestion de commentaire épinglé</p>
                  <p className="text-[#D4D4D8]">{pinnedComment}</p>
                </div>
              )}
            </div>

            {/* Right Column: Video File, Thumbnail, Schedule */}
            <div className="space-y-4">
              {/* Video file attached */}
              <div className="p-3.5 rounded-lg bg-[#121216] border border-[#27272A] space-y-2">
                <p className="text-xs font-semibold text-white">Fichier vidéo à publier</p>
                {exportedVideoBlob ? (
                  <p className="text-[11px] text-emerald-300 font-mono-time truncate">
                    {exportedVideoFilename || "video.webm"} ({(exportedVideoBlob.size / (1024 * 1024)).toFixed(2)} Mo)
                  </p>
                ) : (
                  <p className="text-[11px] text-[#9A9AA6]">Aucune vidéo exportée sélectionnée.</p>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setExportedVideoBlob(f);
                      setExportedVideoFilename(f.name);
                      showToast(`Vidéo sélectionnée : ${f.name}`);
                    }
                  }}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setYoutubeModalOpen(false);
                      setExportModalOpen(true);
                    }}
                    className="py-1.5 px-2 rounded bg-[#24242E] hover:bg-[#313140] text-[11px] font-medium text-white"
                  >
                    Exporter montage
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-1.5 px-2 rounded bg-[#1E1E26] hover:bg-[#2A2A35] text-[11px] text-[#D4D4D8] flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3 h-3" /> Choisir MP4
                  </button>
                </div>
              </div>

              {/* Thumbnail preview */}
              <div className="p-3.5 rounded-lg bg-[#121216] border border-[#27272A] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">Miniature YouTube</p>
                  <button
                    type="button"
                    onClick={() => setThumbnailModalOpen(true)}
                    className="text-[11px] font-medium text-[#FACC15] hover:underline"
                  >
                    Modifier
                  </button>
                </div>
                {thumbnailPreviewUrl ? (
                  <img
                    src={thumbnailPreviewUrl}
                    alt="Miniature YouTube"
                    className="w-full aspect-video rounded object-cover border border-[#343440]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setThumbnailModalOpen(true)}
                    className="w-full aspect-video rounded border border-dashed border-[#3B3B48] hover:border-[#FACC15] flex flex-col items-center justify-center gap-1 text-xs text-[#9A9AA6] hover:text-white transition-colors"
                  >
                    <ImageIcon className="w-5 h-5 text-[#FACC15]" />
                    <span>Créer la miniature</span>
                  </button>
                )}
              </div>

              {/* Category */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#E4E4E7] block">Catégorie YouTube</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full bg-[#111115] border border-[#2F2F39] rounded-lg px-2.5 py-2 text-xs text-white outline-none focus:border-[#7C5CFF]"
                >
                  {YOUTUBE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Visibility / Scheduling */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#E4E4E7] block">Visibilité / Programmation</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "schedule", label: "Programmer" },
                      { id: "public", label: "Public direct" },
                      { id: "unlisted", label: "Non répertorié" },
                      { id: "private", label: "Privé" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-agent={"v-" + opt.id} onClick={() => setVisibilityMode(opt.id)}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-medium border transition-colors ${
                        visibilityMode === opt.id
                          ? "bg-[#242136] border-[#7C5CFF] text-white"
                          : "bg-[#111115] border-[#2C2C35] text-[#9A9AA6]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {visibilityMode === "schedule" && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <input
                      data-agent="date" type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="bg-[#111115] border border-[#2F2F39] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    />
                    <input
                      data-agent="time" type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="bg-[#111115] border border-[#2F2F39] rounded px-2 py-1.5 text-[11px] text-white outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Upload progress & result */}
          {uploading && (
            <div className="p-3.5 rounded-lg bg-[#14141D] border border-[#7C5CFF]/40 space-y-2">
              <div className="flex items-center justify-between text-xs text-white">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C5CFF]" />
                  Envoi vers YouTube en cours…
                </span>
                <span className="font-mono-time">{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#27272A] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#DC2626] to-[#7C5CFF] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (<span data-agent="upload-error" hidden>{uploadError}</span>)}
          {publishedInfo && (<span data-agent="published" hidden />)}
          {uploadError && (
            <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {publishedInfo && (
            <div className="p-4 rounded-lg bg-emerald-950/35 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  {visibilityMode === "schedule" ? "Vidéo programmée sur YouTube !" : "Vidéo publiée sur YouTube !"}
                </p>
                <p className="text-emerald-200/80">
                  {publishedInfo.thumbOk
                    ? "Miniature personnalisée appliquée avec succès."
                    : "Vidéo envoyée (pensez à vérifier votre chaîne si la miniature personnalisée n'a pas été appliquée)."}
                </p>
              </div>
              <a
                href={publishedInfo.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#052E16] text-xs font-bold"
              >
                Voir sur YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#27272A] bg-[#141418] flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[#8E8E9E] hidden sm:block">
            {!token
              ? "Connectez votre chaîne Google ci-dessus pour activer la publication."
              : !exportedVideoBlob
                ? "Exportez votre montage ou importez un MP4 pour publier."
                : `Prêt à envoyer vers ${channel?.title || "votre chaîne YouTube"}.`}
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              data-agent="close-youtube" onClick={() => setYoutubeModalOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#22222A]"
            >
              Fermer
            </button>
            <button
              type="button"
              disabled={!token || !exportedVideoBlob || uploading || !title.trim()}
              data-agent="publish" onClick={() => setConfirmOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] disabled:opacity-40 text-white transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" />
              {visibilityMode === "schedule" ? "Programmer sur YouTube" : "Publier sur YouTube"}
            </button>
          </div>
        </div>
      </div>

      {/* Explicit user confirmation modal before publishing to YouTube */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#1D1D24] border border-[#343442] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">Confirmer la publication YouTube ?</h3>
            <div className="space-y-1.5 text-xs text-[#D4D4D8] bg-[#131318] p-3 rounded-lg border border-[#27272A]">
              <p><span className="text-[#9A9AA6]">Chaîne :</span> {channel?.title || "Chaîne connectée"}</p>
              <p><span className="text-[#9A9AA6]">Titre :</span> {title}</p>
              <p>
                <span className="text-[#9A9AA6]">Statut :</span>{" "}
                {visibilityMode === "schedule"
                  ? `Programmée le ${scheduleDate} à ${scheduleTime}`
                  : visibilityMode === "public"
                    ? "Publication immédiate (Public)"
                    : visibilityMode === "unlisted"
                      ? "Non répertorié"
                      : "Privé"}
              </p>
              <p><span className="text-[#9A9AA6]">Tags :</span> {parsedTags.length} tags ({tagsCharCount}/500 car.)</p>
              <p><span className="text-[#9A9AA6]">Miniature :</span> {thumbnailBlob ? "Oui (PNG 1280×720 attachée)" : "Aucune"}</p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#2A2A34]"
              >
                Annuler
              </button>
              <button
                type="button"
                data-agent="confirm" onClick={handleConfirmPublish}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white"
              >
                Confirmer et envoyer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
