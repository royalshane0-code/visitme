import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";

const url = process.env.VISITME_TEST_SUPABASE_URL;
const publishableKey = process.env.VISITME_TEST_PUBLISHABLE_KEY;
const serviceRoleKey = process.env.VISITME_TEST_SERVICE_ROLE_KEY;
const previewUrl = process.env.VISITME_PREVIEW_URL ?? "http://127.0.0.1:4173";
if (!url || !publishableKey || !serviceRoleKey) {
  throw new Error("Missing isolated VISITME-TEST browser-test configuration.");
}

const admin = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const runTag = randomUUID();
const identities = [
  {
    email: `visitme.browser.member.${runTag}@example.com`,
    password: `VtBrowser!Member-${runTag}-8x`,
    displayName: "VISITME Browser Test Member",
    role: "member",
  },
  {
    email: `visitme.browser.moderator.${runTag}@example.com`,
    password: `VtBrowser!Moderator-${runTag}-8x`,
    displayName: "VISITME Browser Test Moderator",
    role: "moderator",
  },
];
const createdIds = [];
const results = [];
function assert(name, condition, detail = undefined) {
  results.push({ name, pass: Boolean(condition), ...(detail === undefined ? {} : { detail }) });
  if (!condition) throw new Error(`${name} failed: ${JSON.stringify(detail)}`);
}

async function createIdentities() {
  for (const identity of identities) {
    const { data, error } = await admin.auth.admin.createUser({
      email: identity.email,
      password: identity.password,
      email_confirm: true,
      user_metadata: { display_name: identity.displayName },
    });
    if (error || !data.user) {
      throw new Error(`Could not create isolated browser identity: ${error?.message ?? "missing user"}`);
    }
    identity.userId = data.user.id;
    createdIds.push(data.user.id);
  }

  const moderator = identities[1];
  const { error } = await admin.rpc("set_report_moderator_role", {
    _target_user_id: moderator.userId,
    _role: "safety_admin",
    _active: true,
    _actor_id: moderator.userId,
    _reason: "Temporary isolated authenticated browser test identity",
  });
  if (error) throw new Error(`Could not provision isolated browser moderator: ${error.message}`);
}

async function signInThroughUi(browser, identity) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(previewUrl, { waitUntil: "domcontentloaded" });

  // Verify the complete public account-entry navigation before authenticating.
  const signUpButton = page.getByRole("button", { name: "Sign Up", exact: true });
  const logInButton = page.getByRole("button", { name: "Log In", exact: true });
  await signUpButton.waitFor({ state: "visible" });
  await logInButton.waitFor({ state: "visible" });

  await signUpButton.click();
  await page.getByRole("heading", { name: "Create your account", exact: true }).waitFor({ state: "visible" });
  await page.locator("#visitme-auth-full-name").waitFor({ state: "visible" });
  await page.locator("#visitme-auth-email").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Create account", exact: true }).waitFor({ state: "visible" });
  const signUpBack = page.getByRole("button", { name: "Back to welcome", exact: true });
  await signUpBack.waitFor({ state: "visible" });
  assert("Sign Up opens the registration form with the full-name field", await page.locator("#visitme-auth-full-name").isVisible());
  assert("Sign Up page exposes a distinct Back to welcome button", await signUpBack.isVisible());
  await signUpBack.click();
  await page.locator(".visitme-welcome").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Sign Up", exact: true }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Log In", exact: true }).waitFor({ state: "visible" });
  assert("Back from Sign Up returns to the Welcome screen", await page.locator(".visitme-welcome").isVisible());

  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await page.getByRole("heading", { name: "LOGIN", exact: true }).waitFor({ state: "visible" });
  await page.locator("#visitme-auth-full-name").waitFor({ state: "hidden" });
  await page.locator("#visitme-auth-email").waitFor({ state: "visible" });
  await page.locator("#visitme-auth-password").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor({ state: "visible" });
  const logInBack = page.getByRole("button", { name: "Back to welcome", exact: true });
  await logInBack.waitFor({ state: "visible" });
  assert("Log In opens the sign-in form without the registration-only full-name field", await page.locator("#visitme-auth-full-name").count() === 0);
  assert("Log In page exposes a distinct Back to welcome button", await logInBack.isVisible());
  await logInBack.click();
  await page.locator(".visitme-welcome").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Sign Up", exact: true }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Log In", exact: true }).waitFor({ state: "visible" });
  assert("Back from Log In returns to the Welcome screen", await page.locator(".visitme-welcome").isVisible());

  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await page.getByRole("heading", { name: "LOGIN", exact: true }).waitFor({ state: "visible" });
  await page.locator("#visitme-auth-email").fill(identity.email);
  await page.locator("#visitme-auth-password").fill(identity.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".app-shell").waitFor({ state: "visible", timeout: 20000 });
  await page.locator(".sidebar-nav").getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator(".account-safety").waitFor({ state: "visible", timeout: 15000 });
  await page.locator(".account-safety-current")
    .getByText("You have not muted, restricted or blocked anyone.", { exact: true })
    .waitFor({ state: "visible", timeout: 15000 });

  const waitForSettingsPreferenceSave = async (selector) => {
    await page.waitForFunction((controlSelector) => {
      const control = document.querySelector(controlSelector);
      const toast = document.querySelector(".toast");
      return control instanceof HTMLElement && !("disabled" in control && control.disabled) &&
        Boolean(toast?.textContent?.includes("Preferences saved."));
    }, selector, { timeout: 15000 });
  };

  // Exercise Dim Mode and adjustable contrast with a real authenticated account.
  const appearance = page.locator("#settings-appearance");
  const dimMode = appearance.getByRole("checkbox", { name: /Dim Mode/ });
  const contrast = appearance.getByRole("combobox", { name: "Interface contrast" });
  await dimMode.check();
  await waitForSettingsPreferenceSave("#settings-appearance input[type='checkbox']");
  await page.waitForFunction(() => document.documentElement.classList.contains("visitme-dim-mode"));
  assert("Dim Mode applies the low-light interface", await page.locator("html").evaluate((root) => root.classList.contains("visitme-dim-mode")));
  await contrast.selectOption("high");
  await waitForSettingsPreferenceSave("#settings-appearance select[aria-label='Interface contrast']");
  await page.waitForFunction(() => document.documentElement.dataset.visitmeContrast === "high");
  assert("High contrast preference applies to the interface", await page.locator("html").getAttribute("data-visitme-contrast") === "high");

  // Exercise Part 1 accessibility controls against a real authenticated account.
  const accessibility = page.locator("#settings-accessibility");
  await accessibility.getByRole("heading", { name: "Accessibility & Easy Mode", exact: true })
    .waitFor({ state: "visible" });
  const easyMode = accessibility.getByRole("checkbox", { name: /Easy Mode/ });
  const textScale = accessibility.locator(".settings-accessibility-scale select");
  await easyMode.check();
  await waitForSettingsPreferenceSave("#settings-accessibility input[type='checkbox']");
  await page.waitForFunction(() => document.documentElement.classList.contains("visitme-easy-mode"));
  assert("Easy Mode applies clearer navigation and larger controls", await page.locator("html").evaluate((root) => root.classList.contains("visitme-easy-mode")));
  const settingsNavTarget = await page.locator(".settings-nav a").first().evaluate((element) => ({
    minHeight: Number.parseFloat(getComputedStyle(element).minHeight),
  }));
  assert("Easy Mode settings navigation targets are at least 48px high", settingsNavTarget.minHeight >= 48, settingsNavTarget);

  const standardHeadingSize = await accessibility.locator(".settings-card-heading h2").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  await textScale.selectOption("large");
  await waitForSettingsPreferenceSave("#settings-accessibility .settings-accessibility-scale select");
  await page.waitForFunction(() => document.documentElement.dataset.visitmeTextScale === "large");
  const largeHeadingSize = await accessibility.locator(".settings-card-heading h2").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  assert("Large text preference increases actual interface text", largeHeadingSize > standardHeadingSize, { standardHeadingSize, largeHeadingSize });

  // Confirm the account-synced preferences survive a fresh authenticated page load.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".app-shell").waitFor({ state: "visible", timeout: 20000 });
  await page.locator(".sidebar-nav").getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator("#settings-accessibility").waitFor({ state: "visible" });
  await page.waitForFunction(() => document.documentElement.classList.contains("visitme-easy-mode") &&
    document.documentElement.classList.contains("visitme-dim-mode") &&
    document.documentElement.dataset.visitmeContrast === "high" &&
    document.documentElement.dataset.visitmeTextScale === "large");
  assert("Dim Mode preference persists after reload", await page.locator("#settings-appearance").getByRole("checkbox", { name: /Dim Mode/ }).isChecked());
  assert("High contrast preference persists after reload", await page.locator("#settings-appearance select[aria-label='Interface contrast']").inputValue() === "high");
  assert("Easy Mode preference persists after reload", await page.locator("#settings-accessibility").getByRole("checkbox", { name: /Easy Mode/ }).isChecked());
  assert("Large text preference persists after reload", await page.locator("#settings-accessibility .settings-accessibility-scale select").inputValue() === "large");

  await page.locator("#settings-accessibility .settings-accessibility-scale select").selectOption("largest");
  await waitForSettingsPreferenceSave("#settings-accessibility .settings-accessibility-scale select");
  await page.waitForFunction(() => document.documentElement.dataset.visitmeTextScale === "largest");
  assert("Extra large text preference applies successfully", await page.locator("html").getAttribute("data-visitme-text-scale") === "largest");

  // Verify the profile menu exposes the same account-synced controls.
  await page.locator(".account-button").click();
  const quickEasyMode = page.getByRole("button", { name: /Easy Mode/ });
  await quickEasyMode.waitFor({ state: "visible" });
  assert("Profile menu reflects the saved Easy Mode state", await quickEasyMode.getAttribute("aria-pressed") === "true");
  const quickTextSize = page.locator('.account-menu-text-size select[aria-label="Text size"]');
  assert("Profile menu reflects the saved text size", await quickTextSize.inputValue() === "largest");
  const quickDimMode = page.getByRole("button", { name: /Dim Mode/ });
  const quickContrast = page.locator('.account-menu-text-size select[aria-label="Interface contrast"]');
  assert("Profile menu reflects the saved Dim Mode state", await quickDimMode.getAttribute("aria-pressed") === "true");
  assert("Profile menu reflects the saved contrast level", await quickContrast.inputValue() === "high");
  await quickDimMode.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains("visitme-dim-mode"));
  await page.waitForFunction(() => document.querySelector(".toast")?.textContent?.includes("Appearance preferences saved."));
  assert("Profile menu can switch Dim Mode off", await quickDimMode.getAttribute("aria-pressed") === "false");
  await quickDimMode.click();
  await page.waitForFunction(() => document.documentElement.classList.contains("visitme-dim-mode"));
  await page.waitForFunction(() => document.querySelector(".toast")?.textContent?.includes("Appearance preferences saved."));
  await quickContrast.selectOption("standard");
  await page.waitForFunction(() => document.documentElement.dataset.visitmeContrast === "standard");
  await page.waitForFunction(() => {
    const control = document.querySelector('.account-menu-text-size select[aria-label="Interface contrast"]');
    const toast = document.querySelector(".toast");
    return control instanceof HTMLSelectElement && !control.disabled &&
      Boolean(toast?.textContent?.includes("Appearance preferences saved."));
  }, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("#settings-appearance select[aria-label='Interface contrast']")?.value === "standard");
  assert("Profile menu appearance changes synchronize back to Settings", await page.locator("#settings-appearance select[aria-label='Interface contrast']").inputValue() === "standard");
  await quickEasyMode.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains("visitme-easy-mode"));
  assert("Profile menu can switch Easy Mode off", await quickEasyMode.getAttribute("aria-pressed") === "false");
  await quickEasyMode.click();
  await page.waitForFunction(() => document.documentElement.classList.contains("visitme-easy-mode"));
  await quickTextSize.selectOption("large");
  await page.waitForFunction(() => document.documentElement.dataset.visitmeTextScale === "large");
  await page.waitForFunction(() => {
    const control = document.querySelector(".account-menu-text-size select");
    const toast = document.querySelector(".toast");
    return control instanceof HTMLSelectElement && !control.disabled &&
      Boolean(toast?.textContent?.includes("Accessibility preferences saved."));
  }, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("#settings-accessibility .settings-accessibility-scale select")?.value === "large");
  assert("Profile menu text-size change applies across the app", await page.locator("html").getAttribute("data-visitme-text-scale") === "large");
  assert("Settings reflects profile-menu text-size changes", await page.locator("#settings-accessibility .settings-accessibility-scale select").inputValue() === "large");

  return { context, page, pageErrors };
}

let browser;
try {
  await createIdentities();
  browser = await chromium.launch({ headless: true });

  const memberSession = await signInThroughUi(browser, identities[0]);
  try {
    await memberSession.page.getByRole("heading", { name: "Your reports and appeals", exact: true })
      .waitFor({ state: "visible" });
    const moderatorConsoleCount = await memberSession.page.locator(".visitme-moderator-console").count();
    assert(
      "Ordinary authenticated member can sign in and reach Account Safety settings",
      await memberSession.page.locator(".account-safety").isVisible(),
    );
    assert(
      "Ordinary member can see privacy-limited report history",
      await memberSession.page.getByRole("heading", { name: "Your reports and appeals", exact: true }).isVisible(),
    );
    assert(
      "Ordinary member is not shown the restricted moderator console",
      moderatorConsoleCount === 0,
      { moderatorConsoleCount },
    );
    assert(
      "Ordinary member browser journey has no uncaught page errors",
      memberSession.pageErrors.length === 0,
      memberSession.pageErrors,
    );
  } finally {
    await memberSession.context.close();
  }

  const moderatorSession = await signInThroughUi(browser, identities[1]);
  try {
    const console = moderatorSession.page.locator(".visitme-moderator-console");
    await console.waitFor({ state: "visible", timeout: 20000 });
    await console.getByRole("heading", { name: "Report review", exact: true })
      .waitFor({ state: "visible" });
    await console.locator(".visitme-moderator-filter").waitFor({ state: "visible" });
    const workflowErrors = await console.locator(".visitme-workflow-error").allTextContents();
    assert(
      "Authorized safety moderator can sign in and open the restricted case workspace",
      await console.isVisible(),
    );
    assert(
      "Moderator case queue loads without an authorization or API error",
      workflowErrors.length === 0,
      workflowErrors,
    );
    assert(
      "Moderator browser journey has no uncaught page errors",
      moderatorSession.pageErrors.length === 0,
      moderatorSession.pageErrors,
    );
  } finally {
    await moderatorSession.context.close();
  }

  console.log(JSON.stringify({
    passed: results.filter((item) => item.pass).length,
    total: results.length,
    results,
  }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ error: String(error), results }, null, 2));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  for (const id of createdIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.error("Browser test cleanup warning: isolated Auth user deletion failed:", error.message);
  }
}
