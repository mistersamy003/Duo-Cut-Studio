import React, { useState } from "react";
import { Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Never show when already running as an installed standalone app
  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Installer Duo Cut Studio sur cette tablette ou cet appareil"
        className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#E4E4E7] bg-[#1F1F28] hover:bg-[#2B2B38] border border-[#343444] transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#A78BFA]" />
        <span className="hidden md:inline">Installer</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          title="Installer sur iPad / iPhone"
          className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#E4E4E7] bg-[#1F1F28] hover:bg-[#2B2B38] border border-[#343444] transition-colors whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span className="hidden md:inline">Installer</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-xl bg-[#18181C] border border-[#2C2C36] p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={`${import.meta.env.BASE_URL}apple-touch-icon.png`}
                    alt="Duo Cut Studio"
                    className="w-10 h-10 rounded-xl border border-[#32323E]"
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Installer sur iPad / iPhone
                    </h3>
                    <p className="text-[11px] text-[#9A9AA6]">
                      Application plein écran hors ligne
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Fermer"
                  className="p-1 rounded text-[#9A9AA6] hover:text-white hover:bg-[#262630]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-2.5 text-xs text-[#D4D4D8] leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#242136] text-[#A78BFA] font-semibold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Appuyez sur le bouton{" "}
                    <strong className="text-white inline-flex items-center gap-1">
                      Partager <Share className="w-3 h-3" />
                    </strong>{" "}
                    dans la barre de Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#242136] text-[#A78BFA] font-semibold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Faites défiler puis appuyez sur{" "}
                    <strong className="text-white">Sur l&apos;écran d&apos;accueil</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#242136] text-[#A78BFA] font-semibold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Validez avec <strong className="text-white">Ajouter</strong> pour ouvrir Duo
                    Cut Studio comme une vraie application tablette.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 rounded-lg bg-[#7C5CFF] hover:bg-[#8A6EFF] text-xs font-semibold text-white transition-colors"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
