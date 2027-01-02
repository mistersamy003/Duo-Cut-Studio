/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { EditorProvider, useEditor } from "./store/useEditorStore";
import { TopBar } from "./components/TopBar";
import { LeftPanel } from "./components/LeftPanel";
import { VideoPreview } from "./components/VideoPreview";
import { InspectorPanel } from "./components/InspectorPanel";
import { Timeline } from "./components/Timeline";
import { AutoVideoModal } from "./components/AutoVideoModal";
import { ExportModal } from "./components/ExportModal";
import { ThumbnailModal } from "./components/ThumbnailModal";
import { YouTubePublishModal } from "./components/YouTubePublishModal";
import { VidiqStudioModal } from "./components/VidiqStudioModal";
import { AssistantChat } from "./components/AssistantChat";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { UpdateNotification } from "./components/UpdateButton";

type MobileDrawer = "none" | "left" | "inspector";

const StudioShell: React.FC = () => {
  const { toast, vidiqModalOpen, vidiqInitialSection, closeVidiq } = useEditor();
  const [mobileDrawer, setMobileDrawer] = useState<MobileDrawer>("none");

  const toggleLeft = () =>
    setMobileDrawer((prev) => (prev === "left" ? "none" : "left"));
  const toggleInspector = () =>
    setMobileDrawer((prev) => (prev === "inspector" ? "none" : "inspector"));

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#0F0F12] text-[#F4F4F6]">
      {/* Zone 1: Barre supérieure */}
      <TopBar
        activeDrawer={mobileDrawer}
        onToggleLeft={toggleLeft}
        onToggleInspector={toggleInspector}
      />

      {/* Zones 2 & 3: Panneau gauche + Moniteur central + Inspecteur droit */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Backdrop tactile pour tablette/mobile quand un tiroir est ouvert */}
        {mobileDrawer !== "none" && (
          <div
            onClick={() => setMobileDrawer("none")}
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[1px] lg:hidden"
          />
        )}

        {/* Panneau gauche (fixe sur desktop, tiroir latéral sur tablette/mobile) */}
        <div
          className={`${
            mobileDrawer === "left"
              ? "fixed inset-y-0 left-0 z-40 flex shadow-2xl"
              : "hidden"
          } lg:static lg:z-auto lg:flex lg:shadow-none min-h-0`}
        >
          <LeftPanel onClose={() => setMobileDrawer("none")} />
        </div>

        {/* Moniteur central temps réel */}
        <VideoPreview />

        {/* Inspecteur droit (fixe sur desktop, tiroir latéral sur tablette/mobile) */}
        <div
          className={`${
            mobileDrawer === "inspector"
              ? "fixed inset-y-0 right-0 z-40 flex shadow-2xl"
              : "hidden"
          } lg:static lg:z-auto lg:flex lg:shadow-none min-h-0`}
        >
          <InspectorPanel onClose={() => setMobileDrawer("none")} />
        </div>
      </main>

      {/* Zone 4: Timeline multi-pistes inférieure */}
      <Timeline />

      {/* Modales */}
      <AutoVideoModal />
      <ExportModal />
      <ThumbnailModal />
      <YouTubePublishModal />
      <VidiqStudioModal
        open={vidiqModalOpen}
        initialSection={vidiqInitialSection}
        onClose={closeVidiq}
      />

      {/* Indicateur hors ligne PWA & notification MAJ desktop */}
      <OfflineIndicator />
      <UpdateNotification />
      <AssistantChat />

      {/* Feedback discret */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-lg bg-[#20202A] border border-[#7C5CFF]/60 text-xs font-medium text-white shadow-xl pointer-events-none max-w-[calc(100vw-2.5rem)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <EditorProvider>
      <StudioShell />
    </EditorProvider>
  );
}
