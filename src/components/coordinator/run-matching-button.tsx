"use client";

import React, { useState, useTransition } from "react";
import { runMatchingAction } from "@/app/actions/coordinator";
import { Play, Loader2, CheckCircle2, AlertCircle, Lock } from "lucide-react";

interface MatchingSettingsProp {
  matchingStartAt: string | null;
  matchingEndAt: string | null;
  matchingStatus: "IDLE" | "RUNNING" | "COMPLETED";
  executedAt: string | null;
  executedBy: { firstName: string; lastName: string; email: string } | null;
}

export function RunMatchingButton({ matchingSettings }: { matchingSettings?: MatchingSettingsProp }) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const now = new Date();
  const start = matchingSettings?.matchingStartAt ? new Date(matchingSettings.matchingStartAt) : null;
  const end = matchingSettings?.matchingEndAt ? new Date(matchingSettings.matchingEndAt) : null;
  const status = matchingSettings?.matchingStatus ?? "IDLE";

  const isWindowMissing = !start || !end;
  const isBeforeWindow = Boolean(start && now < start);
  const isAfterWindow = Boolean(end && now > end);
  const isLocked = status !== "IDLE" || isWindowMissing || isBeforeWindow || isAfterWindow;

  let disabledReason = "";
  if (status === "COMPLETED") {
    disabledReason = "Rularea globală a fost deja finalizată (COMPLETED).";
  } else if (status === "RUNNING") {
    disabledReason = "Rularea globală este în curs de execuție (RUNNING).";
  } else if (isWindowMissing) {
    disabledReason = "Fereastra de matching nu este configurată în Setări Admin.";
  } else if (isBeforeWindow && start) {
    disabledReason = `Fereastra se deschide la ${start.toLocaleString("ro-RO")}.`;
  } else if (isAfterWindow && end) {
    disabledReason = `Fereastra s-a încheiat la ${end.toLocaleString("ro-RO")}.`;
  }

  const handleRunMatching = () => {
    if (isLocked) return;
    const confirmed = window.confirm(
      "Sunteți sigur că doriți să rulați algoritmul Gale-Shapley?\n\nToți studenții neconfirmați vor fi repartizați stabil către ofertele alese. Plasamentele existente CONFIRMED vor fi protejate și nu vor fi modificate."
    );

    if (!confirmed) return;

    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await runMatchingAction();
        setFeedback({
          type: "success",
          message: `Algoritm finalizat: ${result.created} plasamente create, ${result.updated} actualizate, ${result.unassigned.length} studenți nealocați.`,
        });
      } catch (err: any) {
        setFeedback({
          type: "error",
          message: err.message || "A apărut o eroare la rularea algoritmului Gale-Shapley.",
        });
      }
    });
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        onClick={handleRunMatching}
        disabled={isPending || isLocked}
        title={disabledReason || "Rulează algoritmul global Gale-Shapley"}
        className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-sm font-bold rounded-xl shadow-[0_0_20px_rgba(14,165,233,0.35)] hover:shadow-[0_0_25px_rgba(14,165,233,0.5)] transition-all cursor-pointer disabled:cursor-not-allowed"
      >
        {isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
            <span>Se execută Gale-Shapley...</span>
          </>
        ) : isLocked ? (
          <>
            <Lock className="w-4 h-4 text-slate-950" />
            <span>
              {status === "COMPLETED"
                ? "Matching Finalizat"
                : status === "RUNNING"
                ? "Matching în Execuție"
                : "Fereastră Inactivă"}
            </span>
          </>
        ) : (
          <>
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Rulează Gale-Shapley</span>
          </>
        )}
      </button>

      {feedback && (
        <div
          className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border ${
            feedback.type === "success"
              ? "bg-emerald-950/50 text-emerald-300 border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.15)]"
              : "bg-rose-950/50 text-rose-300 border-rose-500/40 shadow-[0_0_10px_rgba(244,63,94,0.15)]"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  );
}
