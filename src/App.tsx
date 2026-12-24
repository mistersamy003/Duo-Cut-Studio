/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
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

const StudioShell: React.FC = () => {
  const { toast } = useEditor();

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0F0F12] text-[#F4F4F6]">
      {/* Zone 1: Barre supérieure */}
      <TopBar />

      {/* Zones 2 & 3: Panneau gauche + Moniteur central + Inspecteur droit */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        <LeftPanel />
        <VideoPreview />
        <InspectorPanel />
      </main>

      {/* Zone 4: Timeline multi-pistes inférieure */}
      <Timeline />

      {/* Modales */}
      <AutoVideoModal />
      <ExportModal />
      <ThumbnailModal />
      <YouTubePublishModal />

      {/* Feedback discret */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-lg bg-[#20202A] border border-[#7C5CFF]/60 text-xs font-medium text-white shadow-xl pointer-events-none"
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
