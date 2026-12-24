import { useCallback, useEffect, useState, type FormEvent } from "react";
import { requireSupabase } from "@/lib/supabase";
import "./ReportWorkflow.css";

type MemberCase = {
  id: string; target_type: string; category: string; status: string;
  created_at: string; closed_at: string | null; can_appeal: boolean; appeal_status: string | null;
};
type CaseRecord = {
  id: string; reporter_id: string | null; reported_user_id: string | null;
  target_type: string; target_id: string | null; category: string;
  reason: string; details: string; status: string; created_at: string;
  assigned_moderator_id: string | null; resolution_code: string | null;
  moderator_note: string | null; updated_at: string;
};
type CaseDetail = {
  report: CaseRecord;
  evidence: Array<{ id: string; evidence_type: string; source_type: string; source_id: string | null; snapshot: Record<string, unknown>; captured_at: string }>;
  events: Array<{ id: string; actor_id: string | null; event_type: string; from_status: string | null; to_status: string | null; note: string | null; created_at: string }>;
  appeals: Array<{ id: string; appellant_id: string | null; grounds: string; status: string; decision_reason: string | null; created_at: string }>;
};
type AppealRecord = { id: string; report_id: string; appellant_id: string | null; grounds: string; status: string; created_at: string };

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke("report-case-management", { body });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as T;
}
function statusLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function ReportHistory() {
  const [cases, setCases] = useState<MemberCase[]>([]);
  const [appealFor, setAppealFor] = useState<string | null>(null);
  const [grounds, setGrounds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const { data, error: rpcError } = await requireSupabase().rpc("get_my_report_cases");
    if (rpcError) throw rpcError;
    setCases((data ?? []) as MemberCase[]);
  }, []);
  useEffect(() => { void refresh().catch((cause) => setError(cause instanceof Error ? cause.message : "Report history could not be loaded.")); }, [refresh]);

  const submitAppeal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!appealFor || grounds.trim().length < 20 || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await invoke({ action: "submit-appeal", report_id: appealFor, grounds: grounds.trim() });
      setAppealFor(null); setGrounds(""); setNotice("Your appeal has been submitted for independent review.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your appeal could not be submitted.");
    } finally { setBusy(false); }
  };

  return (
    <section className="visitme-report-history" aria-labelledby="visitme-report-history-title">
      <div><span>COMMUNITY SAFETY</span><h3 id="visitme-report-history-title">Your reports and appeals</h3><p>See the status of reports you submitted or cases involving your account. Other members' identities and private case evidence are never shown here.</p></div>
      {error && <p className="visitme-workflow-error" role="alert">{error}</p>}
      {notice && <p className="visitme-workflow-notice" role="status">{notice}</p>}
      {cases.length ? <div className="visitme-report-history-list">{cases.map((item) => (
        <article key={item.id}>
          <div><strong>{statusLabel(item.target_type)} · {item.category.replace(/_/g, " ")}</strong><small>{statusLabel(item.status)}{item.appeal_status ? " · appeal " + statusLabel(item.appeal_status) : ""} · {new Date(item.created_at).toLocaleString()}</small></div>
          {item.can_appeal && <button type="button" disabled={busy} onClick={() => { setAppealFor(item.id); setGrounds(""); }}>Appeal decision</button>}
          {appealFor === item.id && <form onSubmit={(event) => void submitAppeal(event)}>
            <label htmlFor={"appeal-" + item.id}>Why should this decision be reviewed? (at least 20 characters)</label>
            <textarea id={"appeal-" + item.id} value={grounds} onChange={(event) => setGrounds(event.target.value)} maxLength={4000} rows={3} />
            <div><button type="button" disabled={busy} onClick={() => setAppealFor(null)}>Cancel</button><button type="submit" disabled={busy || grounds.trim().length < 20}>{busy ? "Submitting…" : "Submit appeal"}</button></div>
          </form>}
        </article>
      ))}</div> : <p className="visitme-workflow-empty">You have not submitted a report, and there are no report decisions to show.</p>}
    </section>
  );
}

export function ModeratorCaseConsole() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [filter, setFilter] = useState("open");
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [appeals, setAppeals] = useState<AppealRecord[]>([]);
  const [note, setNote] = useState("");
  const [resolutionCode, setResolutionCode] = useState("policy_violation");
  const [nextStatus, setNextStatus] = useState("reviewing");
  const [appealReason, setAppealReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const [caseResult, appealResult] = await Promise.all([
      invoke<{ cases: CaseRecord[] }>({ action: "list-cases", status: filter }),
      invoke<{ appeals: AppealRecord[] }>({ action: "list-appeals" }),
    ]);
    setCases(caseResult.cases ?? []);
    setAppeals(appealResult.appeals ?? []);
  }, [filter]);
  useEffect(() => { void refresh().catch((cause) => setError(cause instanceof Error ? cause.message : "The moderator queue could not be loaded.")); }, [refresh]);

  const openCase = async (id: string) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await invoke<CaseDetail>({ action: "get-case", report_id: id });
      setDetail(result); setNote(result.report.moderator_note ?? "");
      setNextStatus(result.report.status === "open" ? "reviewing" : result.report.status);
      setResolutionCode(result.report.resolution_code ?? "policy_violation");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Case evidence could not be loaded."); }
    finally { setBusy(false); }
  };

  const saveDecision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || note.trim().length < 8 || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await invoke({ action: "update-case", report_id: detail.report.id, status: nextStatus, note: note.trim(), resolution_code: resolutionCode });
      setNotice("The case decision and its audit event were saved together.");
      await openCase(detail.report.id);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The case decision could not be saved."); }
    finally { setBusy(false); }
  };

  const decideAppeal = async (appealId: string, decision: "accepted" | "rejected") => {
    if (appealReason.trim().length < 8 || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await invoke({ action: "decide-appeal", appeal_id: appealId, decision, reason: appealReason.trim() });
      setAppealReason(""); setNotice("The appeal decision and audit event were saved.");
      await refresh();
      if (detail) await openCase(detail.report.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The appeal could not be decided."); }
    finally { setBusy(false); }
  };

  return (
    <section className="visitme-moderator-console" aria-labelledby="visitme-moderator-title">
      <div className="visitme-workflow-heading"><div><span>RESTRICTED ADMINISTRATOR AREA</span><h3 id="visitme-moderator-title">Report review and case management</h3><p>Only active VISITME administrators can load this queue. Evidence is limited to the item selected by the reporting member.</p></div><button type="button" disabled={busy} onClick={() => void refresh()}>Refresh queue</button></div>
      {error && <p className="visitme-workflow-error" role="alert">{error}</p>}
      {notice && <p className="visitme-workflow-notice" role="status">{notice}</p>}
      <div className="visitme-moderator-filter"><label htmlFor="visitme-case-filter">Case status</label><select id="visitme-case-filter" value={filter} onChange={(event) => { setFilter(event.target.value); setDetail(null); }}><option value="">All cases</option><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></div>
      <div className="visitme-moderator-queue">{cases.length ? cases.map((item) => <article key={item.id}>
        <div><strong>{item.category.replace(/_/g, " ")} · {item.target_type}</strong><small>{statusLabel(item.status)} · {new Date(item.created_at).toLocaleString()}</small></div>
        <button type="button" disabled={busy} onClick={() => void openCase(item.id)}>Review case</button>
      </article>) : <p className="visitme-workflow-empty">No cases in this queue.</p>}</div>
      {detail && <section className="visitme-case-detail" aria-labelledby="visitme-case-detail-title">
        <div><h4 id="visitme-case-detail-title">Case {detail.report.id.slice(0, 8)}</h4><p>{detail.report.category.replace(/_/g, " ")} · {detail.report.target_type} · {statusLabel(detail.report.status)}</p></div>
        <dl><dt>Reporter reference</dt><dd>{detail.report.reporter_id?.slice(0, 8) ?? "Former member"}</dd><dt>Reported account reference</dt><dd>{detail.report.reported_user_id?.slice(0, 8) ?? "Not available"}</dd><dt>Member's explanation</dt><dd>{detail.report.details || "No additional details provided."}</dd></dl>
        <h5>Submitted evidence</h5>
        {detail.evidence.map((item) => <article className="visitme-evidence-card" key={item.id}><small>{item.source_type} snapshot · {new Date(item.captured_at).toLocaleString()}</small><pre>{JSON.stringify(item.snapshot, null, 2)}</pre></article>)}
        <h5>Decision and audit history</h5>
        <ol className="visitme-case-events">{detail.events.map((item) => <li key={item.id}><strong>{item.event_type.replace(/_/g, " ")}</strong><small>{new Date(item.created_at).toLocaleString()}</small>{item.from_status && <span>{item.from_status} → {item.to_status}</span>}{item.note && <p>{item.note}</p>}</li>)}</ol>
        <form className="visitme-case-decision" onSubmit={(event) => void saveDecision(event)}>
          <h5>Record moderator decision</h5>
          <label htmlFor="visitme-case-next-status">Case status</label><select id="visitme-case-next-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="open">Return to open queue</option></select>
          <label htmlFor="visitme-case-resolution">Resolution code</label><select id="visitme-case-resolution" value={resolutionCode} onChange={(event) => setResolutionCode(event.target.value)}><option value="policy_violation">Policy violation confirmed</option><option value="no_violation">No violation found</option><option value="insufficient_context">Insufficient context</option><option value="duplicate_report">Duplicate report</option><option value="referred_for_safety">Referred for safety follow-up</option></select>
          <label htmlFor="visitme-case-note">Moderator rationale (required)</label><textarea id="visitme-case-note" value={note} onChange={(event) => setNote(event.target.value)} minLength={8} maxLength={4000} rows={4} />
          <button type="submit" disabled={busy || note.trim().length < 8}>{busy ? "Saving…" : "Save decision"}</button>
        </form>
        {detail.appeals.length > 0 && <div className="visitme-case-appeals"><h5>Appeals on this case</h5>{detail.appeals.map((item) => <article key={item.id}><strong>{statusLabel(item.status)} appeal</strong><p>{item.grounds}</p>{item.decision_reason && <small>Decision: {item.decision_reason}</small>}</article>)}</div>}
      </section>}
      <section className="visitme-appeal-queue"><h4>Appeal queue</h4>{appeals.filter((item) => item.status === "pending").length ? appeals.filter((item) => item.status === "pending").map((item) => <article key={item.id}>
        <div><strong>Appeal · case {item.report_id.slice(0, 8)}</strong><small>{new Date(item.created_at).toLocaleString()}</small><p>{item.grounds}</p></div>
        <div className="visitme-appeal-actions"><textarea aria-label="Appeal decision reason" value={appealReason} onChange={(event) => setAppealReason(event.target.value)} rows={2} placeholder="Reason for decision (at least 8 characters)" /><button type="button" disabled={busy || appealReason.trim().length < 8} onClick={() => void decideAppeal(item.id, "accepted")}>Accept appeal</button><button type="button" disabled={busy || appealReason.trim().length < 8} onClick={() => void decideAppeal(item.id, "rejected")}>Reject appeal</button></div>
      </article>) : <p className="visitme-workflow-empty">No pending appeals.</p>}</section>
    </section>
  );
}
