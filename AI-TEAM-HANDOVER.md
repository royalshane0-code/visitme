# VISITME — AI Team Handover & Shared Implementation Notes

**Last updated:** 21 December 2026  
**Repository:** `royalshane0-code/visitme`  
**Active working branch:** `feat/connection-notifications-settings` (PR #56; release-gated)  
**Production URL:** https://visitme-7sy3.onrender.com  
**Supabase project ref:** `eoglvwystpfmvmcyxjgk` (eu-west-1)

> **Read this before changing code, database objects, Edge Functions, or shared UI.** This document is the coordination point for every AI/team soldier working on VISITME. It records the implementation contracts and safety boundaries that prevent one worker from accidentally breaking another worker's feature.

## 1. Working agreements — mandatory

1. **Do not touch `main`.** Work on `work/initial-source-import` unless the project owner explicitly changes this instruction. Do not reset, merge, force-push, or rewrite `main`.
2. **Inspect before editing.** Read this handover, inspect the current branch and the latest version of every file you plan to change, and check recent commits/deployments. The notes here are a map, not a substitute for the current source.
3. **Preserve other workers' changes.** Do not replace whole files from an old snapshot, revert another worker's commit, or overwrite uncommitted work. Make the smallest targeted change. If two workers are editing the same component/API/migration, coordinate first.
4. **One task at a time.** Keep changes scoped, test the affected workflow, and report exact files, migration names, commit SHA, and deployment status.
5. **No paid services or spending.** The project is being built under a strict $0 policy. Do not add paid APIs, subscriptions, billing, or usage-based services without explicit owner approval. Do not ask the owner to paste secrets into chat.
6. **Protect production data and security.** Never disable RLS, weaken authorization, expose service-role/secret keys, bypass moderation, or run destructive data/schema changes without a reviewed migration and explicit owner authorization.
7. **Do not seed fake members or fake engagement.** Real account activity and real post metrics only.
8. **Keep the established BASE V1 design and working behavior.** Do not redesign unrelated screens or alter routes/navigation unless the task asks for it.
9. **Deploy only the intended branch.** Render's production service is configured to build from `work/initial-source-import`. Confirm the exact commit and deploy result; never assume a commit is live just because it was pushed.

## 2. Product architecture at a glance

- **Frontend:** React + TypeScript + Vite.
- **UI:** `src/App.tsx`, feature components under `src/components/`, component styles alongside them.
- **Data/API layer:** `src/lib/visitme-api.ts`; shared Supabase client in `src/lib/supabase.ts`; authentication context in `src/lib/AuthContext.tsx`.
- **Database types:** `src/lib/database.types.ts`. Update when schema changes require new generated/manual types; inspect current conventions first.
- **Backend:** Supabase Postgres with RLS, Storage, and Edge Functions.
- **Production hosting:** Render static site `srv-dcju3a56e07s73e7pnbg`, https://visitme-7sy3.onrender.com.
- **Supabase:** project `eoglvwystpfmvmcyxjgk`, region `eu-west-1`.
- **Local development:** Vite normally runs at `http://localhost:5173`.

The database contains core tables for profiles, interests, connections/blocks, places, posts/media/comments/reactions, groups/members, conversations/messages, notifications and reports. Verify the live schema before assuming a table or column is unchanged.

## 3. Implemented systems and ownership map

### A. Home and feed

- The Home view renders `FeedView` before the existing discovery/showcase content. Feed is integrated into Home; do not add another primary navigation item for it without approval.
- Main component: `src/components/FeedView.tsx`; styles: `src/components/FeedView.css`.
- API functions: `src/lib/visitme-api.ts`.
- Feed fetches visible posts, author display details, media signed URLs, comments, reactions and unique-view counts.
- Keep Home discovery/showcase, People, Places and Connections intact when changing the feed.

### B. Posts / Smart Share

- Text posts and one-image posts share the same feed composer.
- Posts require a caption; composer supports public or connections visibility.
- Images are client-compressed to WebP, maximum 1600 px dimension and maximum 1 MiB (1,048,576 bytes), then stored in the private `post-media` bucket.
- Image objects use the member's own staging path before the trusted `create-post` Edge Function validates and attaches them.
- Create/edit moderation and publishing are handled by `supabase/functions/create-post/index.ts`; do not reintroduce direct browser writes that bypass this function.
- Edit and delete are owner-only. Edits are re-moderated. Deletion removes related media where possible.
- Publishing has a client request UUID and database uniqueness protection. The same request is reused for retries to prevent duplicate posts after network errors. Do not remove this idempotency contract.
- On successful publish the composer clears immediately and secondary feed refresh runs in the background. Preserve this responsive behavior.

### C. Comments and replies — protected workflow

- Comment UI and threaded replies are in `FeedView.tsx`.
- Comment create/edit goes through `supabase/functions/moderate-comment/index.ts`; direct authenticated insert/update to the comments table is intentionally blocked.
- Moderation outcomes include allow, warn, review and block semantics; ambiguous/high-risk content is held for review rather than silently published.
- Rate limiting and audit events are handled server-side. Raw rejected text is not written to the moderation audit.
- Suspected child sexual exploitation text is screened locally and is not sent to the external moderation provider.
- **Private messages are not sent to the comment/post moderation provider.**
- The OpenAI moderation secret is configured as a Supabase Edge Function secret by the owner. Its value is not available to client code and must never be requested or committed.

### D. Unique post views / impressions — current shared contract

- UI is in `src/components/FeedView.tsx`; API is in `src/lib/visitme-api.ts`.
- A view is recorded for a signed-in member when a meaningful portion of a post is visible: at least 160 px of the post card, or half of a shorter card.
- The author's own view is excluded. A unique constraint on `(post_id, viewer_id)` means the same member contributes at most one view per post.
- The feed displays **unique views** alongside likes and comments. The count is now visible to any signed-in member who is authorized to view that post, not just the author.
- Post visibility remains enforced: public posts can be seen by signed-in members; connections-only posts require an accepted connection; group posts require active group membership. Do not make private post content or counts accessible to users who cannot view the post.
- Count reads use `public.get_post_impression_counts(uuid[])`, which calls a private helper. The public wrapper is SECURITY DEFINER with a fixed empty search_path; the private helper is not executable by authenticated/anon directly. Do not expose the `post_impressions` table or grant direct table reads to the client.
- Count visibility was added in migration `make_unique_post_views_visible_to_members`; private helper execution was tightened in `lock_down_public_post_view_count_rpc`.
- The observer fix for long/tall cards was committed as `f6e2c94b6cfb5265e3fb2752a725149f6f8f5d81` (“Fix impressions for long feed posts”).
- **Terminology:** “public views” here means visible to all signed-in members who can access the post. It does not mean exposing post metrics or private content to anonymous/unauthenticated visitors.

### E. Authentication and profile basics

- Supabase email/password sign-in and registration are connected.
- Registration collects full name; the Auth profile trigger writes `profiles.display_name`.
- Password show/hide eye control is included.
- “Forgot password?” uses Supabase Auth reset flow. Do not add a Confirm Password field unless the owner changes the requirement.
- Do not change profile privacy defaults or discovery rules without reviewing RLS and the product safety requirements.

### F. Messaging security

- Conversation membership and message RLS were hardened in:
  - `20261221051210_secure_conversation_membership_and_messages_rls`
  - `20261221051306_resolve_messaging_rls_policy_recursion`
- Membership checks must be tied to the actual conversation; never use tautological self-comparisons such as `cm.conversation_id = cm.conversation_id`.
- Only the conversation creator can create the initial membership rows; identity fields cannot be reassigned by ordinary members. Read receipts are limited to `last_read_at`.
- Do not loosen conversation membership policies to “fix” a client query. Test cross-conversation access and arbitrary membership insertion when changing this area.

## 4. Important production migrations already applied

These are known completed migrations. Check Supabase migration history and live definitions before creating a duplicate or editing history.

| Migration | Purpose |
|---|---|
| `20261221051210_secure_conversation_membership_and_messages_rls` | Harden conversation membership and message access |
| `20261221051306_resolve_messaging_rls_policy_recursion` | Resolve messaging RLS recursion |
| `20261221051645_comment_moderation_enforcement_foundation` | Comment moderation fields, audit table and protected write path |
| `20261221051745_comment_moderation_service_role_audit_rpcs` | Service-role-only comment moderation audit RPCs |
| `20261221091823_remove_legacy_jwt_claim_guard_from_post_moderation_rpcs` | Remove obsolete JWT role-claim guard from post moderation RPCs while preserving ACLs |
| `20261221093623_post_publish_idempotency_key` | Idempotent post publishing |
| `20261221094200_remove_legacy_jwt_guard_from_comment_moderation_rpcs` | Remove obsolete JWT role-claim guard from comment moderation RPCs while preserving ACLs |
| `20261221120000_post_moderation_and_server_publish` | Server-side post moderation and publishing |
| `20261221124500_post_media_authenticated_read_visible` | Authenticated media access for visible posts |
| `20261221130000_post_impressions` | Unique post-view storage and counting foundation |
| `20261221131000_harden_post_impression_rpc` | Move impression helpers behind protected RPC boundary |
| `20261221143000_make_unique_post_views_visible_to_members` | Allow authorized members to read unique-view counts for posts they can see |
| `lock_down_public_post_view_count_rpc` | Keep private impression helper inaccessible; expose only authenticated public wrapper |

Some migration filenames may use timestamps not shown in this summary. Always inspect the actual `supabase/migrations/` directory and Supabase migration history before applying schema changes. Never edit an already-applied migration to try to change production; add a new forward migration.

## 5. Shared files — coordinate before touching

These files are shared by multiple features and are common conflict points:

- `src/App.tsx` — Home composition, routing/navigation and global view state.
- `src/components/FeedView.tsx` and `FeedView.css` — composer, post cards, likes, comments, replies, view tracking and count display.
- `src/lib/visitme-api.ts` — shared data access for many features, not only the feed.
- `src/lib/database.types.ts` — schema contract used by client features.
- `src/lib/AuthContext.tsx` and `src/lib/supabase.ts` — session/client behavior.
- `supabase/functions/create-post/` — post publishing/editing and media attachment.
- `supabase/functions/moderate-comment/` — comment creation/edit moderation.
- `supabase/migrations/` — production schema, policies and RPC contracts.

If a task requires one of these files, first inspect the current file and recent commits. Keep changes narrow, preserve exports/function signatures used by other components, and tell the other worker what changed.

## 6. Verification checklist before reporting “done”

For frontend changes:
- Run the existing project typecheck, lint and production build scripts (inspect `package.json` for exact script names first).
- Test the affected flow at desktop and narrow mobile widths.
- Check browser console/network errors.
- Verify the actual signed-in user flow, not just a static/demo state.

For database/security changes:
- Use a forward-only migration with a clear name.
- Verify function/table grants and RLS policies after applying it.
- Check that unauthenticated users cannot call authenticated-only RPCs.
- Check that a member cannot read a post, media, comments or metrics outside their post visibility.
- Run Supabase security advisors and review new findings.

For deployment:
- Confirm the commit belongs to `work/initial-source-import`.
- Confirm Render service is still configured for that branch.
- Wait for the exact deploy to become `live`; a commit alone is not proof of deployment.
- Report deploy ID/status and any tests not yet performed.

## 7. Current known testing notes

- User has confirmed that normal post creation, edit/delete, likes and comments work after the recent feed fixes.
- User confirmed the duplicate-post/retry behavior was improved.
- The long-post impression tracker fix is deployed.
- Public unique-view count support is deployed. The owner confirmed the count appeared on PC; mobile layout/visibility should still be checked after refresh on the phone.
- Do not treat a single desktop check as proof of mobile success.

## 8. How every worker should update this handover

When you add/change a feature that could interact with another system, update this file in the same task/commit with:
- feature behavior and user-visible scope;
- exact frontend/API/Edge Function files touched;
- database migrations, RLS policies, RPCs or storage changes;
- authorization and privacy boundaries;
- tests run and gaps remaining;
- commit SHA and deployment status.

Append a dated entry to the change log below. Do not delete older entries; correct outdated statements explicitly and explain why.

## 9. Change log

- **2026-12-21 — Feed and social interactions:** documented Smart Share, compressed private post images, post publishing idempotency, edit/delete, reactions, comments/replies, moderation paths and unique views. Added member-visible view counts while preserving post visibility rules. Latest handover update commit: to be recorded by the commit that adds this document.


## 2026-12-21 — Welcome page story imagery
- Added `src/components/StoryGallery.tsx` and its isolated stylesheet `src/components/StoryGallery.css`.
- Integrated the seven approved images from `public/images/visitme-story/` into the Home welcome experience, between the welcome hero and destination-example gallery.
- The section presents broad themes (family, culture, style, friendship, gaming and music) without inventing member names, accounts, posts, engagement counts or live listings.
- Images use descriptive alt text, lazy loading and responsive layouts; reduced-motion preference is respected.
- Existing hero/background treatment, destination showcase, feed, navigation, authentication, database and `main` were not changed.
- Validation note: source was inspected against the active branch before this targeted change. A local install/build was not run in this environment; rely on the branch's CI/Render build result before treating it as production-verified.


## 2026-12-21 — Welcome hero visual refinement
- Refined only the Home welcome hero's scoped styling in `src/index.css` to align with the approved VISITME palette: turquoise/cyan primary action, ocean/navy headings, slate body text, and soft sky/frosted-white surface.
- Preserved hero copy, CTA destinations, image source, dimensions, responsive layout, existing background treatment, and all app functionality.
- No global tokens, navigation, feed, showcase, authentication, database, or production data changed.
- Render auto-deploy status is recorded after the commit; visual verification on phone and desktop remains with the owner.


## 2026-12-21 — Global VISITME theme foundation
- Updated the shared CSS design tokens in `src/index.css` to the approved VISITME palette: navy/ocean/turquoise/cyan, gold, green, slate and light neutral values.
- Updated shared app-shell, top bar, search field, sidebar divider and active navigation treatment to use the official white/frosted/sky environment and restrained turquoise accents.
- Kept typography, component structure, routes, spacing, interaction behavior, feed, welcome gallery, authentication and data contracts unchanged.
- This is the first global token pass, not a claim that every hard-coded legacy color on every page has been fully normalized. Continue page-by-page after owner visual checks.
- No database/schema/storage changes.

## My Profile rebuild — 2026-12-21

- Integrated the My Profile view into `work/initial-source-import`; the feature branch remains separate and has not been merged.
- Rebuilt the profile screen in `src/components/ProfileView.tsx` using the existing profile, interests, connections, post, reaction, comment, and Storage contracts.
- Profile completion remains separate from email/password authentication. The unauthenticated profile view offers sign-in without changing the registration form.
- The avatar remains centered over the cover and is explicitly excluded from hover scaling. Profile layout has dedicated responsive tablet/mobile breakpoints.
- Profile post publishing uses the current idempotent `createPost` contract (including the request ID and optional compressed WebP image); it does not use the older feature-branch text-only helper.
- Comments continue through `moderate-comment`; posts continue through `create-post`. No schema, RLS, Storage bucket, Edge Function, or secret changes were made.
- Profile visibility is described accurately: avatar and cover image URLs still use the existing public Storage buckets and are not made private by the profile visibility selector.
- Added only profile-specific API helpers and CSS selectors. Existing FeedView and its image/idempotency workflow were not replaced.
- Corrected the generated Supabase RPC type map to include the already-deployed `get_post_impression_counts` function used by the current API helper. This resolves the existing TypeScript type mismatch without changing the RPC or database.


## 2026-12-21 — Reference-matched global app atmosphere
- Reused the existing repository assets `public/BACKGROUND IMAGE.jpg` and `public/BACKGROUND IMAGE2.jpg`; no duplicate assets or uploads were added.
- Applied the primary background image to the app shell with a light readability overlay and fixed desktop / scrolling mobile behavior.
- Restyled the shared desktop sidebar as a turquoise/ocean navigation rail with a bright frosted active state; retained existing labels, routes, handlers and navigation structure.
- Refined topbar and existing feed/profile surfaces with translucent white glass styling.
- Secondary `BACKGROUND IMAGE2.jpg` remains available for a later targeted community section; it is not forced into unrelated screens.
- CSS-only visual change in `src/index.css`; no component logic, APIs, database, Storage, authentication, or post workflows changed.
- Validation and deployment must be recorded after CI and visual responsive checks complete.


## 2026-12-21 — Reference theme verification and production deployment
- Confirmed the theme implementation is on `work/initial-source-import`; `main` remains unchanged.
- GitHub Actions run `50834865549` completed successfully for commit `79a131342390d10bda56666a660f0937fb903a7d`.
- The quality job passed locked dependency installation, TypeScript typecheck, ESLint, production build, full dependency audit and production dependency audit.
- The responsive browser smoke job passed and captured desktop (1440px), tablet (768px), phone (390px) and small-phone (360px) screenshots. Artifact: `visitme-responsive-review` (run 50834865549).
- Render production service `srv-dcju3a56e07s73e7pnbg` reported deployment `dep-dckkcldt4t2c7396vj30` for commit `79a131342390d10bda56666a660f0937fb903a7d` as `live`.
- Verification is based on CI builds and responsive smoke screenshots; no pixel-by-pixel comparison against the original reference image set is claimed. Owner should still confirm the appearance on their own signed-in phone and desktop browsers.
- No database, Storage, Edge Function, authentication or post workflow changes were made for this theme task.


## 2026-12-21 — Exact Community reference alignment
- Owner reconfirmed the supplied `VISITME app GUI look` image as the exact target appearance.
- Refined `src/index.css` to match the reference shell: full-bleed repository background image with a much lighter readability wash, translucent white 68px topbar, logo/search/account proportions, white left navigation rail, cyan rounded active navigation, spacious content column and turquoise-to-gold primary action.
- Refined `src/components/FeedView.css` to match the reference Smart Share composer and post cards: frosted white surfaces, rounded geometry, larger author/avatar hierarchy, spacious textarea and pill controls.
- Preserved existing React structure, routes, post creation/edit/delete, comments, reactions, visibility, authentication and database/storage contracts. CSS-only changes.
- Latest visual-alignment commits: `154e200292510ef068f1c66fcbd4bd2e8d384257` and `d06177ef8882695ced40ba625ed51a9fab1ce7e3`.
- CI and live deployment verification for these latest commits pending; do not mark this visual pass complete until both checks finish and responsive screenshots are reviewed.


## 2026-12-21 — Exact Community reference alignment verification follow-up
- Follow-up to the pending-verification note above: GitHub Actions run 50837341745 completed successfully for commit `d2736e46161a7f6d58bc5ca9a63486f5fc558e12`.
- Build/lint/typecheck/security job passed: locked dependency install, TypeScript typecheck, ESLint, production build, full dependency audit and production dependency audit.
- Responsive browser smoke job passed and captured desktop, tablet and phone screenshots. Artifact: `visitme-responsive-review` (artifact ID 17454410243; available until 2027-03-21).
- Render production service `srv-dcju3a56e07s73e7pnbg` reports deploy `dep-dckkid7gffes73a0nnjg` for this commit as `live`.
- Connected browser inspection confirms the live page contains the Community heading, Smart Share composer, image upload, audience selector and existing posts/comments; this is a DOM/content check, not a pixel-by-pixel screenshot comparison against the supplied guide.
- CSS-only visual scope remains unchanged; no database, Storage, Edge Function, authentication or post workflow changes. Owner visual comparison on their own devices remains the final subjective sign-off.


## 2026-12-21 — Responsive and orientation adaptation pass
- Updated only `src/index.css` with a responsive override layer for large desktop displays, compact laptops, tablets, small phones and landscape phones.
- Added viewport-height fallbacks (`100vh`, `100svh`, `100dvh`), horizontal overflow protection, flexible topbar sizing, constrained media/form controls, responsive grid reflow, safe-area insets and touch interaction tuning.
- Added explicit `orientation: landscape` rules for short phone screens. CSS media queries automatically recalculate on device rotation; no reload or orientation lock is required.
- Portrait remains the natural default; the same layout reflows when the viewport rotates to landscape and returns when rotated back.
- Preserved the approved VISITME Community reference styling and all component behavior, routes, feed/auth/profile functions, APIs, database, Storage and Edge Functions. CSS-only.
- Commit: `556b316c9b75f16697076a2180da40325c6102a6`. CI and Render deployment are pending. Automated checks should cover desktop, tablet, narrow phone, and landscape phone sizes; real-device rotation and touch testing remain recommended.


## 2026-12-21 — Warm background overlay refinement
- Updated only the primary `.app-shell` background overlay in `src/index.css` to a restrained warm-brown tint (approximately 16–20% opacity) to increase the overall warmth while retaining the approved repository photograph and its recognisable colours.
- Used a single CSS gradient layer over the existing image. No image edits, duplicate assets, blur filters, additional network requests, JavaScript, component logic, routes, feed behavior, authentication, APIs, database, Storage or Edge Functions were changed.
- The overlay is a lightweight composited CSS background and inherits the existing responsive/orientation behavior; the same treatment applies across screen sizes.
- Commit: 05d6e2895f1ad32cdd2ae4460e3f63da5ef3c091. CI and Render deployment verification pending; check desktop, tablet, phone and landscape after deployment.


## 2026-12-21 — Background scaling correction
- Owner reported that the background photograph appeared badly stretched/zoomed across device sizes. The earlier page-container background sizing allowed the image's visual scale/crop to vary with the growing feed height.
- Moved the image and warm-brown overlay to a single fixed viewport pseudo-element behind app content. The image keeps its intrinsic aspect ratio under `background-size: cover`; only proportional cropping is used to fill each viewport, never independent horizontal/vertical stretching.
- Kept the original `public/BACKGROUND IMAGE.jpg`, the lightweight warm overlay, and CSS-only implementation. No new asset requests, blur, JavaScript, app logic, data, authentication or API changes.
- Verify desktop, tablet, narrow phone and landscape screenshot outputs plus CI and Render deployment before declaring complete. Real-device review remains recommended.


## 2026-12-21 — Consolidated authoritative app background
- Removed obsolete app-shell background image/gradient declarations from the base stylesheet and earlier VISITME theme blocks. The original global .app-shell rule now only provides its minimum height; responsive .app-shell rules retain layout sizing/overflow only.
- Removed all background-attachment declarations and responsive overrides, including the mobile scroll/fixed toggles. Background rendering is no longer altered by device breakpoint or scroll mode.
- Kept one authoritative viewport background: .app-shell::before paints the existing /BACKGROUND%20IMAGE.jpg once with the existing warm-brown gradient, centered and proportionally covered. .app-shell establishes the stacking context and fallback color. No feed, authentication, navigation, API, database, Storage or Edge Function code changed.
- CSS commit: 80e0df85c7c152c881748e77d6f3a6c1184215db. Run CI and confirm the production Render deploy before calling the cleanup verified live; inspect desktop, tablet, phone and landscape views after deployment.


## 2026-12-21 — Final app-shell background CSS consolidation
- Moved the single fixed viewport background layer into the base `.app-shell` definition, alongside its stacking context and fallback color; removed the trailing duplicate app-shell/background block.
- Kept responsive `.app-shell` sizing and overflow rules in their existing responsive section; they do not redefine the photograph, overlay, position, or attachment behavior.
- Confirmed the stylesheet contains exactly one reference to `/BACKGROUND%20IMAGE.jpg` and zero `background-attachment` declarations. The separate profile-cover and decorative card gradients are component surfaces, not competing page backgrounds, and were left intact.
- Preserved the original background asset, warm tint, centered proportional cover behavior, and all page/component appearance outside the shell background. No feed, navigation, authentication, profile, API, database, Storage, or Edge Function code changed.
- CSS commit: `1f64c8e64102c3f83f68697dc99bdf4ef93939e4`. CI and Render verification pending; inspect automated desktop/tablet/phone screenshots before calling the final cleanup verified.


## 2026-12-21 — Background portrait framing adjustment
- Inspected the actual `public/BACKGROUND IMAGE.jpg` source: a wide community photo with multiple people positioned close to the upper edge.
- Adjusted only the single authoritative `.app-shell::before` background position from centered vertically to `center 16%`, biasing the crop toward the upper part of the source so heads/faces are less likely to be clipped on unusually wide/tall viewport ratios.
- Kept `background-size: cover`, the original image asset, warm overlay, and all layout/feature code unchanged.
- CSS commit: `e80514060dc6ac35d5fd878314b6b9682edafe9a`. Verify CI, Render deployment, and responsive screenshots before marking the framing pass complete.


## 2026-12-21 — Stronger background portrait framing across devices
- Updated only the authoritative `.app-shell::before` background positioning in `src/index.css`; retained the original `public/BACKGROUND IMAGE.jpg`, warm-brown overlay, `background-size: cover`, and no-stretch behavior.
- Shifted the visible photo focal area downward by a responsive viewport-based offset so the heads/faces are less likely to sit behind the sticky top bar. Added tuned offsets for large desktop, phone, small phone, landscape, and short-landscape viewports.
- This is a framing adjustment only: no image asset edits, duplicated background declarations, component logic, feed, navigation, authentication, API, database, Storage, or Edge Function changes.
- CSS commit: `c6e7584f0d7a35f219e0e0956e5679511e1e71d9`. CI, Render deployment and responsive screenshot review are pending; real-device checks are still recommended.


## 2026-12-21 — Increase warm background overlay transparency setting
- Updated the single authoritative app-shell background gradient in `src/index.css`: first side opacity `.20` → `.40` (60% transparent); second side opacity `.16` → `.36` (64% transparent).
- Original photo, framing offsets, responsive rules, and all app functionality remain unchanged.
- CSS commit: `88ba586dd2f95287ded141f96dba98e00b9626f4`. CI and Render deployment pending.


## 2026-12-21 — Warm overlay transparency adjustment
- Updated the single authoritative app-shell background gradient in `src/index.css` to `rgba(139,91,52,.60)` and `rgba(177,125,76,.56)`. This means 40% transparent on the first side and 44% transparent on the second side (60% and 56% opacity respectively).
- Kept the existing background image, responsive focal positioning, sizing, and all app functionality unchanged.
- CSS commit: `c5e213cd3a3a7a3c55a114f93346d39e99940efd`. CI and Render deployment pending.


## 2026-12-21 — Reduce background zoom on small phones
- Updated the existing small-phone portrait media query in `src/index.css` to use `background-size: 100% auto` and `background-position: center top`. This fits the complete photo to the narrow viewport width rather than letting `cover` crop/zoom excessively.
- Preserves image proportions, current warm overlay, image asset, larger-device framing, and all app functionality.
- CSS commit: `6e29cf03eeaeb43214daa0d7c86be3506ffe8dc6`. CI and Render deployment pending.


## 2026-12-21 — Background top-edge and phone head-framing correction
- Updated only `src/index.css` after owner reported the mobile photograph still clipped heads at the top and the desktop warm background did not visually reach the very top edge.
- Raised the single fixed app-shell background pseudo-element into the app-shell content stacking order (`z-index: 0`) and explicitly layered the topbar/page layout above it (`position: relative; z-index: 1`). This keeps the image/overlay behind interface content while preventing it from being buried beneath the shell fallback paint.
- Kept the small-phone portrait image at `background-size: 100% auto` and moved its image position down by 18px to provide headroom without changing the proportional fit or larger-device framing.
- No image asset, feed, navigation, authentication, API, database, Storage, or Edge Function changes. CSS commit: `c2c23e32b93aa939a9697312e06ad3111e886342`. CI and Render deployment verification pending.


## 2026-12-21 — Independent background overlay and small-phone headroom
- Split the app-shell background into two fixed viewport layers: ::before renders the original photo and ::after renders the warm-brown overlay. This lets the photograph move independently without pulling the gradient away from the top edge.
- Kept the exact existing overlay values (rgba(139,91,52,.60) and rgba(177,125,76,.56)), so the requested 40% / 44% transparency is unchanged.
- On narrow phones, retained the proportional 100% auto photo fit and moved the image down 18px to add headroom at the top. Desktop/tablet framing rules remain unchanged.
- The topbar and page layout remain above both background layers; no feed, navigation, authentication, API, database, Storage or Edge Function behavior changed.
- CSS commit: 8280f8592d1bcc42de4cf017cdf9a2b61a780791. CI and Render deployment verification pending; inspect phone and desktop screenshots after build.


## 2026-12-21 — Small-phone background headroom follow-up
- Owner clarified that on phones the background subjects' heads and upper bodies were hidden, leaving only the lower chest area visible; desktop framing was already correct.
- Changed only the existing narrow-phone portrait override in `src/index.css`: kept `background-size: 100% auto` and moved the photo from `background-position: center 18px` to `center 82px`. This places the top of the photo below the 78px sticky topbar so faces and upper bodies can be seen instead of sitting behind the opaque header.
- Desktop/tablet focal positions, full-viewport warm overlay, requested 40% / 44% transparency, image asset, and all application functionality remain unchanged.
- CSS commit: 24ed02687425941e7fb9f2d1872a81c97a4e76b7. CI and Render deployment verification pending; check a narrow phone screenshot and confirm desktop remains unchanged.


## 6. Welcome cover and login entry screens — 22 December 2026

- The unauthenticated entry flow now starts with a dedicated VISITME welcome cover in `src/App.tsx`. “Get started” opens the full-page sign-in screen; “Explore as a guest” preserves the public guest-browsing route.
- The full-page login presentation is implemented as a page variant of the existing `src/components/AuthPanel.tsx`, retaining Supabase email/password sign-in, sign-up, password visibility, password recovery, and account feedback. It includes a route back to the welcome cover and a guest continuation.
- The screen styling is scoped in `src/index.css` under `visitme-welcome` and `auth-page-*` selectors.
- The owner's exact images are already present in `public/images/visitme-story/`: `WELCOME PAGE.jpg` and `Screenshot 2026-12-22 033106.jpg`. The CSS references these exact paths; do not rename, replace, crop destructively, or substitute other stock/generated imagery.
- Do not change Supabase auth, RLS, database schema, or protected `main` for this screen work. Verify both images load, test guest bypass and the complete sign-in/sign-up/recovery flow, and run the production build before treating the entry-screen work as ready.


### Login artwork alignment follow-up — 22 December 2026

- The login reference JPG is used as the full-screen background artwork. The functional Supabase login form is now a transparent, dimension-matched overlay aligned to the reference's central login panel; it no longer adds a second frosted card on top of the screenshot.
- The live form retains email/password, show/hide password, Sign in, Forgot password, Sign up, and guest continuation. Forgot password and Sign up links are placed beneath the sign-in button to match the supplied composition.
- Desktop uses the full reference image contained in the viewport; small screens use height-fit centered framing so the central form remains visible. Verify on real devices and tune only if screenshots show misalignment.
- Final checks must run against the latest branch head after these alignment commits.


### Login background removal — 22 December 2026

- Removed the login reference screenshot as a CSS background from `.auth-page-backdrop`. The login page now uses a clean pale blue/white gradient background with subtle ambient cyan and gold light, plus a standalone frosted-glass form card.
- The original login reference JPG remains in `public/images/visitme-story/` as a design reference only; it is no longer rendered behind the live form. The Welcome Cover still uses its exact approved photo.
- This also removes the visual duplication seen when the static screenshot's printed LOGIN/Email/Password/button labels appeared underneath the live form controls.
- Verify mobile/desktop alignment and auth actions with the current branch build. Do not alter auth logic or the welcome-cover image.


### Recreated login visual — 22 December 2026

- Recreated the previously supplied login visual as native responsive UI/CSS rather than placing a static screenshot behind the form.
- Visual elements: soft cool-grey background, large translucent circular glass panel, glossy gold and blue floating spheres, centered LOGIN title, compact grey email/password fields, rounded muted-grey Sign In button, and centered Forgot password / Sign up links.
- Added decorative orb markup in `src/components/AuthPanel.tsx` and scoped responsive styling in `src/index.css`.
- The login remains functional and connected to the existing Supabase Auth handlers. Password visibility, password recovery, registration, feedback, and guest continuation remain.
- The login reference image is not used as a background. Welcome Cover image and behavior are unchanged.
- Run latest branch CI/build and inspect desktop/mobile screenshots before production deployment.


### Mandatory responsive standard — 22 December 2026

- Every future VISITME UI change must be designed and checked across small/large phones, tablets, laptops, desktops and large displays, in portrait and landscape. Responsive behavior is part of acceptance, not deferred polish.
- Avoid fixed screen-sized positioning that clips content. Respect safe areas and dynamic viewport height, prevent horizontal overflow, preserve readable touch targets, and make panels/forms scroll safely when a short viewport requires it.
- Login responsive follow-up: reduced mobile glass-panel padding so the form fits inside the circle, added compact landscape layout for short-height phones/tablets, extra-small portrait tuning, and large-display sizing. Verify at representative widths/heights and both orientations before release.


### Account-entry completion pass — 22 December 2026

- `src/App.tsx`: the unauthenticated Welcome/Login decision now waits for `AuthContext.loading` to finish, preventing the Welcome screen flashing before a persisted Supabase session is restored.
- `src/components/AuthPanel.tsx`: signup without an immediate session now exposes a Resend confirmation email action; resend uses Supabase Auth `resend({ type: 'signup', email })`.
- Password reset redirect now uses the current origin instead of a hard-coded production URL, supporting the active deployment origin. Ensure each intended origin is allowed in Supabase Auth URL Configuration.
- Recovery mode now offers Back to Sign in, clearing the local recovery mode and password field.
- `src/index.css`: added a full-viewport, safe-area-aware session-check screen with dynamic viewport sizing.
- No database schema, RLS, existing user records, or Supabase project settings were changed. Email delivery and redirect allow-list still require live end-to-end verification.
- Re-run the full GitHub workflow on the latest branch head. Confirm signup confirmation resend, reset email, recovery callback, existing-session restoration, and mobile/tablet/laptop/desktop portrait/landscape behavior before production deployment.


### Welcome cover center-alignment refinement — 22 December 2026

- Used the owner's annotated welcome-cover reference image to clarify the intended hierarchy: the VISITME logo is enlarged and centered; the main centered headline is now “Meet people. Discover places. Feel connected.”
- Removed the former large “Your world. Your people.” headline and removed “A little closer to the world” / “CLOSER TO THE WORLD” wording completely.
- Moved the existing “Meet people. Discover places. Feel connected.” message from the bottom-right footer into the center as the prominent large headline.
- Kept the exact approved welcome background image (`public/images/visitme-story/WELCOME PAGE.jpg`), existing logo asset (`/LOGO.webp`), and both working actions (Get started and Explore as a guest).
- Updated only the WelcomeCover markup in `src/App.tsx` and welcome-specific CSS in `src/index.css`. Login page markup, login styles, Supabase authentication, routes, database, Storage and other app features were not changed.
- Added responsive centering, flexible headline sizing, safe-area padding, wrapping actions, and short-landscape sizing. Verify small/large phones, tablets, laptops, desktops and wide displays in portrait/landscape; confirm no clipping or horizontal overflow.
- Commits: `c3c90d7ba70036f6e344c4be111c6d354f359cde` (welcome markup), `e9c15b42e58402763fc8aa4301f4f3c54a58c259` (welcome styles). Build/CI and Render deployment checks must be completed before calling this change live.


### Welcome logo and headline styling refinement — 22 December 2026

- Rounded the existing welcome logo presentation into a very soft, rounded-square tile (36% radius) with a clean white surface and subtle shadow; the source logo image itself was not edited.
- Restored the reference headline's elegant lighter-weight typography and white/warm-gold contrast for the centered message: “Meet people.” in white, “Discover places.” in warm gold, and “Feel connected.” with a gold accent on “connected.”
- Kept the exact existing welcome photo, centered placement, and working entry actions. Changes remain scoped to the WelcomeCover and welcome-specific CSS; the login page remains locked and unchanged.
- Responsive sizes and headline wrapping continue to adapt for phones/tablets/laptops/desktops and short landscape viewports. Run current CI/build and inspect all responsive breakpoints before release.


### Welcome cover original artwork replacement — 22 December 2026

- Replaced the previous welcome-cover background photograph with the exact original VISITME community artwork supplied in the Library as `visitme-background.jpg`.
- Confirmed the supplied original artwork is already present byte-for-byte as the repository asset `public/BACKGROUND IMAGE.jpg`; no duplicate binary asset was added and no existing image was overwritten.
- Updated only the welcome-cover background URL in `src/index.css`. Kept the centered logo, white/gold headline, welcome actions, responsive sizing, and current contrast overlay. The login page and authentication UI remain locked and untouched.
- The old `public/images/visitme-story/WELCOME PAGE.jpg` asset remains in the repository for other references; it is no longer the welcome-cover background.
- Verify the new artwork's framing and text contrast at phone/tablet/laptop/desktop sizes in portrait and landscape before release.
- Implementation commit: `9c850c6c41d33caa83ae5e4402042627bbe84e76`.


### Welcome cover photo framing and stronger text contrast — 22 December 2026

- Owner reported that the heads of two young people near the top of the original VISITME background were clipped, and requested substantially stronger darkening so the centered headline stands out clearly.
- Updated only the welcome-cover styles in `src/index.css`: shifted the original `/BACKGROUND%20IMAGE.jpg` background downward with responsive offsets (larger offset on regular screens, tuned smaller offset on phones, and a compact offset for short landscape screens).
- Strengthened the welcome-only shade to a substantially darker, even charcoal overlay (approximately 62–66% opacity) so white and warm-gold text remains legible across the center and edges while the community photo remains visible.
- Kept the exact original image asset, centered logo, headline, buttons, and all welcome interactions. The login page, authentication UI/logic, app-shell background, feed, routes, database, Storage and Edge Functions were not changed.
- Responsive review is required at small/large phones, tablets, laptops, desktops and wide displays in portrait and landscape; automated build/screenshot checks and physical-device viewing must be reported separately.
- CSS implementation commit: e2d1959bc34598787e37c9264ca7004a17d84e63.


### Welcome cover framing and contrast — second correction — 22 December 2026

- Owner confirmed that the two young people's heads were still clipped after the prior adjustment and requested the photo be moved farther down and the background darkened more.
- Increased welcome-only background focal offsets substantially: regular screens now use `center calc(50% + clamp(140px,18vh,210px))`; phones use `center calc(50% + clamp(112px,15vh,156px))`; short landscape screens use a 76px offset. These are CSS background-position offsets only; the image remains proportional with `cover` and is not stretched.
- Increased the welcome-only charcoal shade to approximately 82–86% opacity across the image for much stronger white/gold headline contrast. Original photo, logo, copy, buttons and functionality remain intact.
- No login/authentication, app-shell background, feed, routes, database, Storage, or Edge Function changes.
- Implementation commit: 84ad1a35cc84a6b7dce3cc1458a3ec15d1b0707f. Check the actual welcome cover at representative phone/tablet/laptop/desktop portrait and landscape sizes; automated CI and physical-device validation are not implied by this CSS change.


### Welcome cover photo framing rollback — 22 December 2026

- Owner reported that the larger downward focal offsets introduced a black bar/gap along the top of the welcome cover. Restored the earlier, moderate responsive offsets while keeping the stronger charcoal darkening unchanged.
- Regular screens: `center calc(50% + clamp(52px,7vh,96px))`; phones: `center calc(50% + clamp(38px,6vh,64px))`; short landscape: `center calc(50% + 24px)`.
- The welcome shade remains at the stronger 82–86% charcoal gradient. The original `/BACKGROUND%20IMAGE.jpg`, centered logo, white/gold headline and welcome actions are unchanged.
- Only welcome-specific background positioning was adjusted. Login/authentication UI and logic, app-shell background, feed, routes, database, Storage and Edge Functions were not changed.
- CSS commit: `b3e904a7491371cae13dec40edb997d37da34a54`. Verify phone/tablet/laptop/desktop portrait and landscape screenshots for full-bleed coverage and no top gap; automated CI and physical-device validation must be reported separately.


### Login glass-panel circular geometry correction — 22 December 2026

- Owner reopened only the previously locked login page for one narrowly scoped correction: the central translucent glass panel appeared stretched/oval.
- Root cause: responsive rules constrained the panel's maximum height independently from its width. On shorter viewports this overrode the intended 1:1 aspect ratio.
- Updated only the login-specific .auth-page-dialog CSS in src/index.css: width and height now use the same responsive diameter variable at base, phone, narrow-phone, landscape, short-height and large-display breakpoints. Removed independent max-height caps that could distort the circle.
- Preserved the existing glass appearance, colours, floating spheres, typography, form controls, buttons, and all Supabase authentication behavior. No JSX, auth logic, welcome-screen CSS/markup, routes, data, or database changes.
- Responsive sizing uses dynamic viewport units and constrains the diameter to available width and height, keeping the panel geometrically circular across portrait/landscape and varied aspect ratios. Review actual screenshots at small/large phones, tablets, compact laptops, desktops and wide displays before release.
- CSS implementation commit: 77e5553813d327606353745c32559ee761e60fc8. Automated CI and physical-device validation are pending; do not claim those checks until run.

### Prominent login Sign up button — 22 December 2026

- Owner explicitly reopened the login page for a focused usability improvement: make “Sign up” large, unmistakable and a button.
- Replaced the small Sign up text action on the full-page login screen with a full-width, high-contrast turquoise/ocean gradient button labelled “Sign up”. Increased type size/weight and tap target; added clear keyboard focus styling.
- Kept “Forgot password?” as a separate accessible action above the button. The existing Sign up mode transition and registration logic are reused; no duplicate registration flow introduced. Signup mode continues to show the existing Sign in action.
- Responsive styling covers phone, tablet, landscape and desktop sizes while keeping the button inside the existing circular glass panel. The panel geometry itself is unchanged.
- Preserved the welcome screen, existing login fields, password visibility, password recovery, confirmation/resend flow, guest continuation and Supabase integration. No database/schema/auth configuration changes.
- Files changed: src/components/AuthPanel.tsx and src/index.css. Automated checks and deployment are pending at the time of this note.


### Home Feed hierarchy and image carousel — 22 December 2026

- Reordered only the authenticated/guest Home Feed's `HomeView` in `src/App.tsx`: the Home Feed hero now leads with “Welcome to VisitMe.”, its supporting sentence, and the two real navigation actions (Discover people → People; Explore places → Places). The live Community Feed / Smart Share follows immediately after the hero, then the image carousel and destination showcase.
- Removed the decorative “A little closer to the world” eyebrow and the low-value “Thoughtful discovery, at your pace” footnote from the Home Feed hero.
- Removed the non-functional/placeholder “See all interests” action, duplicate interest-card block (including the toast-only “Plan a safe visit” card), and the empty Recent Activity / Profile Snapshot dashboard placeholders. Their content described functionality that is not implemented yet; it should not be presented as if it works.
- Converted the existing seven local StoryGallery images into a responsive image carousel in `src/components/StoryGallery.tsx` and `src/components/StoryGallery.css`. It completes a full seven-image cycle in 20 seconds (approximately 2.86 seconds per image), with previous/next, direct slide selection, pause/play, reduced-motion support, and responsive phone/tablet/desktop styling. The existing image assets are reused; no images were replaced or duplicated.
- Scope is the Home Feed only. The standalone locked Welcome Cover function and its styles, the locked Login page/AuthPanel, authentication flows, routing, Supabase/database/Storage/Edge Functions, and protected `main` were not changed.
- Verify the latest branch head with typecheck, lint, production build, and responsive browser screenshots at phone/tablet/laptop/desktop widths and portrait/landscape. Automated CI and physical-device validation must be reported separately.


## 2026-12-22 — Site-wide simplicity and finishing sweep

- Applied a restrained copy and interaction cleanup across the app shell, Home, Community Feed, People, Places, Connections, My Profile, and destination showcase.
- Removed the inactive Notifications preview control and the sidebar safety-guide toast action. Removed the duplicate mobile preview banner and redundant account-menu explanations.
- People and Connections now show concise, honest empty states instead of long explanations or preview-only connection actions. Removed the unused placeholder profile/filter/connect UI; no dummy member records were added.
- Places retains its existing illustrative destination cards and category filters, but no longer shows toast-only suggestion, safety-guide, extra-options, or visit-request actions. Preview-only local save controls were removed rather than presented as persistent saves.
- Community Feed copy was shortened: removed repeated SMART SHARE / safety labels, technical image-compression notes, and the word-count display. Post publishing, image compression, moderation, comments, reactions, editing/deleting, unique views, and sign-in gating remain unchanged.
- My Profile copy and empty states were shortened. Profile editing, uploads, posts, comments, reactions, tabs, and account actions remain. Kept a concise privacy note because profile visibility does not make profile photos private.
- Destination showcase copy was reduced and repeated modal safety/explanation blocks removed; example labels remain so illustrative content is not mistaken for live member posts or available visits.
- Protected screens: the standalone WelcomeCover markup and its styling were not edited. AuthPanel and all Login/authentication UI and styles were not edited. Changes in src/App.tsx were limited to the signed-in/guest app shell and non-entry page components; no shared CSS or global styling was changed.
- Files changed: src/App.tsx, src/components/FeedView.tsx, src/components/ProfileView.tsx, src/components/ShowcaseGallery.tsx, and this handover.
- No backend changes: no Supabase schema, RLS, Storage, Edge Functions, secrets, user records, or production data were changed. main remains untouched.
- Validation status: source-level review completed. Typecheck, lint, production build, browser screenshots, and physical-device checks must be run against the final handover commit before claiming the sweep is fully verified.
- Implementation commits: 1dcdf2ca51ed9db50dc592730044f4ca0f461879, 54b2577a46d9891646891bfd6ab5423c7c4bb3ca, 969f306f171277b93ef35b8b70e06dc36a35cae6, aee7f3a6bf608186503c5ec7d282bb30bf46e60d, e8dcc303e72e79e793a692c4daf8ee53f94745b5.


### Home Feed hero — compact premium typography refinement — 22 December 2026
- Updated only the signed-in/guest Home Feed hero in `src/App.tsx` and its tightly scoped styles at the end of `src/index.css`.
- Removed the decorative logo image from the hero so the exact headline and supporting sentence remain the visual focus. Kept the wording and both working navigation actions unchanged.
- Replaced oversized fixed hero heights with content-sized compact card proportions, refined rounded corners, a subtle premium glass finish, a large bold headline and a larger supporting sentence. Desktop uses a slim two-column composition; tablet and phone stack naturally without becoming full-screen or excessively tall.
- All new selectors are scoped under `.home-community-view > .hero-card`; Welcome Cover, Login/AuthPanel, authentication flows, shared global styles, routes, database and saved member data are untouched.
- Responsive CSS covers wide screens, tablets, phones down to 320px, and narrow-width button wrapping. Automated checks and production deployment must be confirmed before calling this complete; no physical-device testing is implied.


### Home Feed adventure carousel directly below the locked hero — 22 December 2026
- Owner confirmed the compact premium Home hero is locked. No hero markup, content, dimensions, styling, responsive behavior or assets were changed.
- Moved the carousel to sit immediately after the hero and before Community Feed/Smart Share.
- Replaced the previous family/social story slideshow with a focused destination/adventure preview using existing destination showcase data and images: Victoria Falls, Lagos waterfront and Krka nature paths. Only destination, local experience and nature categories are included.
- Each slide shows a concise destination location and title, with a working “Preview adventure” action opening the existing showcase detail modal. The 3-slide cycle completes in 20 seconds, with previous/next, direct slide selection, pause/play and reduced-motion support.
- Updated only HomeView section ordering and the carousel component/styles. The Welcome Cover, Login/AuthPanel, locked Home hero, authentication, routing beyond the existing modal callback, database, member data and backend were not modified.
- Verify typecheck, lint, production build, dependency audits, and responsive browser checks on the final commit. Physical-device checks are separate and must not be claimed unless performed.


### Discover section simplification — 22 December 2026
- Replaced the four repeated static destination/example cards with a compact Discover section containing the Examples label and five requested category labels: All discoveries, Places & Travel, Art & Design, Local Experiences, Nature & Wildlife.
- Category labels are deliberately non-interactive placeholders. They are not connected to Places, destination records, or people's profile displays yet; do not add navigation or data wiring until the owner explicitly requests it.
- Positioned Discover directly after the locked Home Feed hero and adventure carousel. Removed the redundant “Community” heading from the feed toolbar while preserving the working Refresh control and all feed functionality.
- Kept the adventure carousel and its existing destination-preview modal intact. The ShowcaseModal remains available to the carousel; the duplicate showcase cards were removed.
- Did not modify the locked hero, Welcome Cover, Login/AuthPanel, authentication, routing, backend, Supabase data, or member profiles. Category labels remain fully responsive with horizontal scrolling on narrow screens.


## 2026-12-22 — Live member discovery foundation
- Added the `member_places` table with `visited` / `want_to_visit` types, category mapping, safe location labels, public/private visibility, owner-only writes, and public discovery restricted to profiles explicitly marked both public and discoverable.
- Added indexes and registered `member_places` for Supabase Realtime. Public discovery is read-only; no connection-request actions were added.
- Added responsive Discover layout with All discoveries, Places & Travel, Art & Design, Local Experiences, Nature & Wildlife filters, member-linked cards, profile previews, search, refresh, live subscriptions, and reconnect refresh.
- Added My Profile place manager for members to add, edit, remove, and privately/publicly share places they have visited or want to visit.
- Replaced the static Discover examples component with the real member discovery view. The locked Home hero markup and Welcome/Login screens were not changed.
- Automated build, lint, responsive browser checks, Edge Function category support, and production deployment remain to be verified.


### Discovery category publishing and data wiring — 22 December 2026
- Feed and profile post composers now let members choose Places & Travel, Art & Design, Local Experiences, or Nature & Wildlife.
- The post publishing API and authenticated moderation Edge Function validate and persist the selected category, including category-preserving edits and idempotent retry matching.
- Generated Supabase TypeScript database definitions now include the new member_places table.
- Member Places remains private by default; public discovery requires both the entry to be public and the owner's profile to be public and discoverable.


### Deployment and verification record — 22 December 2026
- Latest feature commit at this verification point: `3294de038a6e1557445daadce7c411455cb48fc7` (live discovery refresh/reconnect safeguard).
- Render production service `visitme` deployed that commit successfully: deploy `dep-dcl0q549v7es739qb6lg`, status `live`.
- GitHub Actions run `50982942959`: locked dependency installation, TypeScript typecheck, ESLint, production build, full dependency audit and production dependency audit all passed. The separate Chromium responsive screenshot job was still running at handover update time; do not report its result until checked.
- Supabase migration created `public.member_places` with RLS enabled, owner-only writes, private-by-default entries, and public reads only when the entry is public and its owner profile is both public and discoverable. The table is registered in `supabase_realtime`; profile eligibility changes are also published for live discovery.
- Supabase `create-post` Edge Function is active at version 6 with validated category support. Existing moderation, authentication and idempotency protections were retained.
- The Supabase security issue check reported two pre-existing warnings: leaked-password protection disabled and authenticated access to the existing `get_post_impression_counts` SECURITY DEFINER function. No new member_places warning was reported. These were not changed as part of this feature.
- No physical-device testing was performed. The automated Chromium responsive job is the remaining device-layout verification.


### Royalty social footer — 22 December 2026
- Added a full-width Royalty social footer at the bottom of the signed-in/guest app shell, after the page content and before the mobile navigation overlay.
- Added large, responsive, logo-only clickable destinations for YouTube, Gmail, Facebook, WhatsApp, Instagram, Pinterest and TikTok using the owner's supplied destinations. No raw URLs or visible social-link text are displayed.
- Embedded the supplied Elfsight Audio Player app ID `8100a531-df91-4c9b-9a43-c4b88c2f5953` and load the Elfsight platform script once when the footer mounts.
- Footer styling is isolated in `src/components/RoyaltySocialFooter.css`; component is `src/components/RoyaltySocialFooter.tsx`. It supports wrapping on narrow screens, keyboard focus, reduced motion, and mobile safe-area spacing.
- The footer renders only inside the authenticated/guest app shell. The locked Welcome Cover and Login/AuthPanel are not rendered with it and were not modified. The locked Home Feed hero and its styles were not modified.
- No Supabase schema/data, auth, navigation destinations, or member content were changed. Build, lint, typecheck, responsive browser screenshots and production deployment must be verified before claiming completion.


### Royalty music player separation — 22 December 2026
- Moved the Elfsight Audio Player out of the social footer into its own full-width `RoyaltyMusicSection` immediately above the footer.
- The dedicated section contains the supplied Elfsight app instance and loads `https://elfsightcdn.com/platform.js` after the widget mount, so the embed is no longer nested in the social footer.
- The social footer now contains only the seven clickable logo links. The section is responsive and uses its own isolated CSS.
- No Welcome/Login/Home hero, authentication, navigation, database or member-discovery code changed. Verify the live Elfsight widget itself in a browser; third-party widget rendering still depends on Elfsight availability and the app ID/account configuration.

### Expanded lifestyle discovery categories — 22 December 2026
- Expanded Discover filters and member post categories to Music, Games, Business, and Fun & Entertainment alongside Places & Travel, Art & Design, Local Experiences, and Nature & Wildlife.
- Discovery now includes opted-in public profile interests from the existing `interests` / `profile_interests` tables, as well as public approved posts and public member places. Profile-interest changes refresh through Supabase Realtime; no duplicate interest table was introduced.
- The existing member_places model remains specific to visited / want-to-visit physical places. New lifestyle categories use the existing categorized posts and profile-interest relations instead of misusing place records.
- Expanded the create-post Edge Function category allowlist and added database validation/indexes plus interest-catalog entries for Music, Games, Business, and Fun & Entertainment.
- Public discovery continues to require a public, discoverable profile; posts must be public and moderation-approved. Profile interest writes remain owner-only. No connection requests or invitations were added.

### Expanded lifestyle discovery deployment and verification — 22 December 2026
- Latest feature source commit: `7dfd185df96767f6a4140e06fc8753f05151e368`; Render production deploy `dep-dcl15klckfvc73ai5r20` reached `live`.
- Supabase migration `expand_discovery_categories` applied successfully. Added the database allowlist constraint for the eight discovery categories plus legacy `general`, seeded Music / Games / Business / Fun & Entertainment interest tags, normalized existing Gaming and Business Ventures interest categories, and added category/query indexes.
- Added `profile_interests` to `supabase_realtime`; Discover refreshes when a member changes their interests.
- `create-post` Edge Function version 7 is active with Music, Games, Business and Fun & Entertainment added to its validated category allowlist. JWT verification remains enabled.
- Discover now merges public approved categorized posts, public member places in the existing place taxonomy, and selected profile interests. Public profile visibility and discoverability remain required; no connection requests were added.
- Database verification confirmed the new category constraint, all four interest categories seeded (7 catalog entries per category), and Realtime publication membership. There are currently no profile-interest selections in the live database, so the new interest cards will appear as members select interests.
- Render production build/deploy succeeded. GitHub Actions run `50986398991` remained pending with no jobs at last check; the previously successful CI run `50982942959` tested an earlier commit, not this feature commit. Do not report latest typecheck, lint, dependency audit or responsive screenshot checks as passed until a new run completes.
- No physical-device testing was performed. Welcome, Login and the locked Home Feed hero remain protected.


### Remove sample destination and example content — 22 December 2026
- Removed the “Examples” badge from the live Discover section and removed its now-unused component styling.
- Removed the Home Feed sample destination carousel and its static destination showcase/modal implementation. Deleted `StoryGallery.tsx`, `StoryGallery.css`, `ShowcaseGallery.tsx`, and `src/data/showcase.ts` because they existed solely to present sample destinations.
- Removed the hardcoded Lagos, Krka and City Arts Gallery sample place records and their static category filters/cards from the Places page. Places now shows an honest empty state until real public member places are shared.
- Removed the obsolete showcase/demo CSS and sidebar “Example destinations” status styling. The locked Home Feed hero, Welcome Cover, Login/AuthPanel, live Discover categories, member-generated discovery backend, music section and social footer were not changed.
- No database rows, member content, authentication, Supabase schema, or production user data were deleted or modified. No dummy records were added.
- Run the full CI build/lint/typecheck/dependency checks and responsive browser screenshot job against the resulting commit before claiming validation. Physical-device testing remains separate.


### Remove standalone Places page and navigation — 22 December 2026
- Removed the Places item from the shared navigation list, which removes it from the desktop sidebar, mobile menu, and mobile bottom navigation together.
- Removed the standalone Places page component and its route rendering from `src/App.tsx`, including the old “Explore somewhere new” banner and empty-state panel.
- Removed the now-unused Places-page CSS for the banner, destination cards, image treatments, save controls, and responsive overrides from `src/index.css`. Kept the shared profile-name styling that had previously shared one selector with a Places-only title row.
- The existing Home Feed hero remains visually unchanged. Its legacy “Explore places” action is safely routed back to Home rather than opening a page that no longer exists. Member Places data and the live Discover Places & Travel category/backend remain intact; no database rows, profile data, or saved member content were deleted.
- Files changed: `src/App.tsx`, `src/index.css`, and this handover.
- Validate typecheck, lint, production build, and responsive browser checks against the final commit. Physical-device testing is separate.

## 2026-12-24 — Connection lifecycle security and notification automation
- Added source migration `supabase/migrations/20261224100000_secure_connection_lifecycle_and_notifications.sql`.
- Connection writes now use `public.request_connection(uuid)` and `public.respond_to_connection(uuid,text)`; ordinary authenticated clients retain participant-scoped reads but no direct connection insert/update/delete privileges.
- Only the recipient can accept/decline a pending request; only the requester can cancel. Closed states are terminal. A member may re-request once the previous request is closed; closed rows remain as history. No 24-hour cooldown is implemented.
- A partial unique index on the unordered member pair prevents two simultaneous pending requests in opposite directions. Pair advisory locks serialize requests/responses with block/unblock operations.
- A database trigger creates the existing four notification event types and reads `visitme_preferences.notifications.connectionRequests` / `connectionUpdates` from Auth user metadata. Disabled preferences suppress the corresponding notification.
- Added transaction-scoped pgTAP coverage in `supabase/tests/connection_lifecycle.sql` (26 planned assertions) for role authorization, reciprocal requests, terminal states, re-request after closure/history, direct table-write denial, notification preferences, and pending-row visibility/closure for blocked or suspended participants. An isolated PostgreSQL 16 + pgTAP CI harness is in `.github/workflows/connection-lifecycle-regression.yml`; it uses test-only schema scaffolding and never targets production.
- Added request-version and active-account guards to Connections data/avatar loads and realtime callbacks. Added active-account guards to NotificationBell realtime refresh callbacks.
- Regenerated `src/lib/database.types.ts` from the live production public schema. This corrected the previous 21-table source type snapshot to the 23 tables present in production and restored four existing production RPC type definitions, then added the two new connection RPC signatures.
- **Not deployed or applied to production.** The recovery ZIP supplies candidate SQL bodies for the first 24 production history entries, but 15 bodies differ from the feature branch and the archive's schema baseline is empty. The exact production-executed SQL and a complete schema export are not yet proven. `supabase/MIGRATION_RECONCILIATION.md` records the mismatch and required replay steps. Do not run `db push`, migration repair, or manual history edits until the source baseline is reconstructed and replay-tested.
- Verification status: PR CI #712 passed frontend build, typecheck, lint, dependency audits, the isolated PostgreSQL 16 + pgTAP regression (26/26 assertions), and six-viewport responsive smoke. PR CI #713 is rechecking the same suite with the Settings route added to responsive coverage. The database harness never targets production. Real two-account acceptance/decline/cancel and live notification tests remain outstanding.
