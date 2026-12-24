import React from "react";
import { ApiKeys } from "./ApiKeys";
import { UpdateButton } from "./UpdateButton";
import { YouTubeChannelFallback } from "./YouTubeChannelFallback";

const Section: React.FC<{ title: string; open?: boolean; children: React.ReactNode }> = ({ title, open, children }) => (
  <details open={open} className="rounded-2xl bg-white/5 border border-white/10">
    <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold text-white">{title}</summary>
    <div className="px-1 pb-3">{children}</div>
  </details>
);

export const Settings: React.FC = () => (
  <div className="flex-1 overflow-y-auto p-3 space-y-3">
    <Section title="Chaîne YouTube (secours @ / ID)" open>
      <YouTubeChannelFallback />
    </Section>
    <Section title="Clés API" open><ApiKeys /></Section>
    <Section title="Mises à jour" open><div className="px-2"><UpdateButton /></div></Section>
  </div>
);
