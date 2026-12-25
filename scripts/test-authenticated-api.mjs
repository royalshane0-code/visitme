import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.VISITME_TEST_SUPABASE_URL;
const publishableKey = process.env.VISITME_TEST_PUBLISHABLE_KEY;
const serviceRoleKey = process.env.VISITME_TEST_SERVICE_ROLE_KEY;
if (!url || !publishableKey || !serviceRoleKey) {
  throw new Error("Missing isolated VISITME-TEST environment configuration.");
}

const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
const authClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const runTag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const users = [
  { email: `visitme.reporter.${runTag}@example.com`, password: `VtTest!Reporter-${runTag}-8x`, label: "VISITME API Test Reporter" },
  { email: `visitme.target.${runTag}@example.com`, password: `VtTest!Target-${runTag}-8x`, label: "VISITME API Test Target" },
  { email: `visitme.moderator.${runTag}@example.com`, password: `VtTest!Moderator-${runTag}-8x`, label: "VISITME API Test Moderator" },
];
const createdUserIds = [];
let reportId;
const results = [];
function assert(name, condition, detail = undefined) {
  results.push({ name, pass: Boolean(condition), ...(detail === undefined ? {} : { detail }) });
  if (!condition) throw new Error(`${name} failed: ${JSON.stringify(detail)}`);
}
async function rest(path, token, method = "GET", body = undefined) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.text()).slice(0, 800) };
}
async function reportAction(token, payload) {
  const response = await fetch(`${url}/functions/v1/report-case-management`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

try {
  const ids = [];
  for (const user of users) {
    const { data, error } = await admin.auth.admin.createUser({
      email: user.email,
      password: user.password,
      email_confirm: true,
      user_metadata: { display_name: user.label },
    });
    if (error || !data.user) throw new Error(`Could not create isolated Auth test user: ${error?.message ?? "missing user"}`);
    ids.push(data.user.id);
    createdUserIds.push(data.user.id);
  }
  const [reporterId, targetId, moderatorId] = ids;

  const { error: roleError } = await admin.rpc("set_report_moderator_role", {
    _target_user_id: moderatorId,
    _role: "safety_admin",
    _active: true,
    _actor_id: moderatorId,
    _reason: "Temporary isolated automated API integration test identity",
  });
  if (roleError) throw new Error(`Could not provision isolated moderator role: ${roleError.message}`);

  const sessions = [];
  for (const user of users) {
    const { data, error } = await authClient.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });
    if (error || !data.session) throw new Error(`Could not sign in isolated Auth test identity: ${error?.message ?? "missing session"}`);
    sessions.push(data.session);
  }
  const [reporter, , moderator] = sessions;

  const directRead = await rest("reports?select=id", reporter.access_token);
  assert("Authenticated member cannot read confidential reports through PostgREST",
    [401, 403].includes(directRead.status), directRead);

  const directInsert = await rest("reports", reporter.access_token, "POST", {
    reporter_id: reporterId,
    reported_user_id: targetId,
    target_type: "member",
    target_id: targetId,
    category: "harassment",
    reason: "harassment",
  });
  assert("Authenticated member cannot insert reports directly through PostgREST",
    [401, 403].includes(directInsert.status), directInsert);

  const directTransition = await rest("rpc/transition_report_case", reporter.access_token, "POST", {
    _report_id: "00000000-0000-4000-8000-000000000001",
    _actor_id: reporterId,
    _status: "resolved",
    _note: "Unauthorized direct API attempt",
    _resolution_code: "policy_violation",
  });
  assert("Authenticated member cannot call privileged case transition RPC",
    [401, 403].includes(directTransition.status), directTransition);

  const directModeratorProvision = await rest("rpc/set_report_moderator_role", reporter.access_token, "POST", {
    _target_user_id: targetId,
    _role: "safety_admin",
    _active: true,
    _actor_id: reporterId,
    _reason: "Unauthorized moderator role escalation test",
  });
  assert("Authenticated member cannot provision moderator roles",
    [401, 403].includes(directModeratorProvision.status), directModeratorProvision);

  const privateEvidence = await fetch(`${url}/rest/v1/report_evidence?select=id`, {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${reporter.access_token}`,
      "Accept-Profile": "private",
    },
  });
  const privateBody = (await privateEvidence.text()).slice(0, 400);
  assert("Private report evidence is unavailable through member Data API",
    [401, 403, 404, 406].includes(privateEvidence.status),
    { status: privateEvidence.status, body: privateBody });

  const requestId = randomUUID();
  const payload = {
    action: "submit-report",
    target_type: "member",
    target_id: targetId,
    category: "harassment",
    details: "Automated isolated API integration test report.",
    request_id: requestId,
  };
  const submitted = await reportAction(reporter.access_token, payload);
  assert("Signed-in member can submit a report through trusted Edge Function",
    submitted.status === 200 && submitted.body.success === true && Boolean(submitted.body.report?.id),
    submitted);
  reportId = submitted.body.report.id;

  const repeated = await reportAction(reporter.access_token, payload);
  assert("Report submission is idempotent for the same request ID",
    repeated.status === 200 && repeated.body.report?.id === reportId, repeated);

  const selfReport = await reportAction(reporter.access_token, {
    ...payload,
    target_id: reporterId,
    request_id: randomUUID(),
  });
  assert("Member cannot report their own account", selfReport.status === 400, selfReport);

  const memberQueue = await reportAction(reporter.access_token, { action: "list-cases" });
  assert("Ordinary member cannot access moderator case queue", memberQueue.status === 403, memberQueue);

  const moderatorQueue = await reportAction(moderator.access_token, { action: "list-cases" });
  assert("Authorized safety moderator can access case queue",
    moderatorQueue.status === 200 &&
      Array.isArray(moderatorQueue.body.cases) &&
      moderatorQueue.body.cases.some((item) => item.id === reportId),
    {
      status: moderatorQueue.status,
      matchingCase: moderatorQueue.body.cases?.some((item) => item.id === reportId),
    });

  console.log(JSON.stringify({ passed: results.filter((item) => item.pass).length, total: results.length, results }, null, 2));
  if (results.some((item) => !item.pass)) process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ error: String(error), results }, null, 2));
  process.exitCode = 1;
} finally {
  if (reportId) {
    const { error } = await admin.from("reports").delete().eq("id", reportId);
    if (error) console.error("Test cleanup warning: report deletion failed:", error.message);
  }
  for (const id of createdUserIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.error("Test cleanup warning: Auth test user deletion failed:", error.message);
  }
}
