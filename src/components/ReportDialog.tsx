import { useState, type FormEvent } from "react";
import { requireSupabase } from "@/lib/supabase";
import "./ReportDialog.css";

export type ReportTargetType = "member" | "post" | "comment" | "message";

const reasons = [
  ["harassment", "Harassment"],
  ["bullying", "Bullying"],
  ["hate", "Hateful or discriminatory content"],
  ["threats", "Threats or encouragement of harm"],
  ["sexual_exploitation", "Sexual exploitation or coercion"],
  ["scam_or_fraud", "Scam, fraud or phishing"],
  ["impersonation", "Impersonation"],
  ["spam", "Spam or unwanted promotion"],
  ["privacy_violation", "Privacy violation or sharing private information"],
  ["unsafe_content", "Unsafe or harmful content"],
  ["other", "Something else"],
] as const;

export function ReportDialog({ targetType, targetId, targetLabel, onClose, onSubmitted }: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [category, setCategory] = useState<string>("harassment");
  const [requestId] = useState(() => crypto.randomUUID());
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: invokeError } = await requireSupabase().functions.invoke("report-case-management", {
        body: {
          action: "submit-report",
          target_type: targetType,
          target_id: targetId,
          category,
          details: details.trim(),
          request_id: requestId,
        },
      });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || "Your report could not be submitted.");
      onSubmitted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your report could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="visitme-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="visitme-report-dialog" role="dialog" aria-modal="true" aria-labelledby="visitme-report-title">
        <div className="visitme-report-heading">
          <div><span>COMMUNITY SAFETY</span><h2 id="visitme-report-title">Report {targetLabel}</h2></div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close report dialog">×</button>
        </div>
        <p>Reports are confidential. Only authorized moderators can review the case and its limited evidence. Please choose the closest reason and share only details that help explain the concern.</p>
        <form onSubmit={(event) => void submit(event)}>
          <label htmlFor="visitme-report-reason">Reason for reporting</label>
          <select id="visitme-report-reason" value={category} onChange={(event) => setCategory(event.target.value)} disabled={busy}>
            {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor="visitme-report-details">Additional details <span>(optional)</span></label>
          <textarea id="visitme-report-details" value={details} onChange={(event) => setDetails(event.target.value)} maxLength={2000} rows={4} placeholder="Tell us what happened, without sharing unnecessary personal information." disabled={busy} />
          {error && <p className="visitme-report-error" role="alert">{error}</p>}
          <div className="visitme-report-actions">
            <button type="button" className="visitme-report-cancel" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="visitme-report-submit" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
