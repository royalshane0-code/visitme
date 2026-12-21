# VisitMe — Engineering Team Handoff

> **Read this before changing profile, feed, navigation, or shared data-layer code.**
>
> This document is the coordination contract for any engineer or AI coding agent working in this repository. It records the Profile Page work and the integration boundaries that should be preserved to avoid conflicting implementations.

## Current delivery state

- Feature: authenticated **My Profile** page and its supporting data operations.
- Working branch: `feature/profile-page-social-suite`.
- Pull request: [#2](https://github.com/royalshane0-code/visitme/pull/2).
- PR base: `work/initial-source-import`.
- The feature is on the PR branch and is **not merged** into the base branch. Do not assume it is deployed or present on the default branch.
- Latest known feature commit when this handoff was written: `729ff30436c4cdd5afacf63c1300a733057583d6`.
- CI was reported successful for the latest fixes. Re-check the PR checks before merging or releasing.

## Features implemented on the profile branch

### Profile experience

- Adds **My Profile** to the app navigation and account menu.
- Authenticated profile loading and refresh.
- Profile identity area with display name, username, bio, location, visibility state, avatar and cover image.
- Profile editor for display name, username, bio, city/region, country code, profile visibility and discoverability.
- Interest selection persisted through the existing `interests` and `profile_interests` tables.
- Avatar and cover uploads to the existing `avatars` and `profile-covers` Storage buckets.
- Profile summary counts and Posts, About, Photos and Connections tabs.
- Empty/sign-in states and responsive profile presentation.

### Profile timeline and interactions

- Loads the signed-in member's posts and associated media.
- Creates posts through the existing `create-post` Edge Function.
- Optional image attachment upload to `post-media`; profile photo uploads are compressed before upload.
- Likes/reactions use the existing `post_reactions` table. Engagement controls are withheld while a post is awaiting review.
- Comments are submitted through the existing `moderate-comment` Edge Function. Pending-review comments are clearly marked as visible only to their author, and the profile composer prevents duplicate comment submissions while moderation is running.
- Post and comment moderation outcomes are reflected in the UI; posts/comments held for review are not presented as published.
- The owner can delete their own post; the helper also attempts to remove associated Storage objects.
- Comments are loaded on demand when a post's comments panel is opened.

## Code ownership and integration map

| Area | Main files | Coordination guidance |
|---|---|---|
| Profile screen and UI state | `src/components/ProfileView.tsx` | Treat as the owner of the My Profile screen. Extend this component rather than creating a second competing profile screen. |
| Profile data and shared API helpers | `src/lib/visitme-api.ts` | Shared contract used by profile and feed. Check existing helpers and types before adding another implementation. |
| App navigation and view routing | `src/App.tsx` | My Profile is wired into the existing navigation/account flow. Preserve the route/view ID and both desktop/mobile navigation entries when editing navigation. |
| Profile visual styles | Shared application stylesheet containing the `profile-*` selectors | Search for existing `profile-` selectors before adding styles. Avoid broad global selectors that can change Feed, People, Places or Connections. |
| Feed composer and feed interactions | `src/components/FeedView.tsx` | Shares the post creation helper with ProfileView. Keep the API payload consistent. |

## Important API and backend contracts

These are deliberate integration boundaries. Do not silently change them in a UI-only refactor.

### Post creation

`createPost` in `src/lib/visitme-api.ts` accepts only:

```ts
Pick<TablesInsert<'posts'>, 'body' | 'visibility'>
```

It invokes the `create-post` Edge Function with `body` and `visibility`. Both FeedView and ProfileView must follow this contract. Do not pass `category`, `place_id`, or `group_id` unless the Edge Function and its validated server-side contract are intentionally extended as a separate backend change.

The helper handles moderation warning responses and expects the function to return a `post`.

### Comment creation

Use `addComment` from `visitme-api.ts`. It calls `moderate-comment` with `mode: 'create'`, `post_id`, `body`, and `parent_comment_id`. Do not insert comments directly from a new UI component and bypass moderation.

### Profile and media

- Profile rows are read/updated through the authenticated Supabase client and existing RLS policies.
- Profile image buckets are `avatars` and `profile-covers`; post attachments use `post-media`.
- Profile image helper currently returns public Storage URLs. **Profile visibility settings do not make those Storage objects private.** Do not describe avatar/cover files as private unless bucket policies and URL delivery are deliberately changed and tested.
- Post media is stored with a `post_media` metadata row and read by the profile helper using a short-lived signed URL.
- Do not put Supabase service-role credentials in browser code. Continue using the publishable key and server-side authorization/RLS.

### Interests

The profile editor only saves interest names that already exist in the `interests` catalog, up to 12. It does not create new catalog entries.

## Conflict-prevention rules for all contributors

1. **Start from the current PR head.** Before editing, fetch the latest branch and check whether another contributor has pushed changes. Do not work from a stale copy.
2. **Do not replace ProfileView with a parallel profile implementation.** Extend the existing component and its API helpers.
3. **Do not rename or remove the `profile` view ID, My Profile navigation entry, or account-menu entry** without coordinating the app-level routing change.
4. **Do not duplicate API helpers.** Search `visitme-api.ts` first and reuse the existing functions/types.
5. **Do not bypass moderation.** Post creation and comment creation must continue through their Edge Functions.
6. **Do not invent database columns, RPCs, tables, or Storage buckets.** Check `src/lib/database.types.ts`, Supabase migrations, policies and deployed Edge Functions first. If a schema/backend change is required, make it explicit, versioned and coordinated.
7. **Keep shared styling scoped.** Profile-specific changes should use existing `profile-*` classes and must not unintentionally alter Feed, navigation, global cards or mobile layout.
8. **Preserve authentication and RLS boundaries.** Never trust a client-supplied user ID as authorization; server/database policies remain the security boundary.
9. **Run the project checks after changes.** At minimum run the repository's typecheck, lint and production build scripts; run relevant tests and responsive checks where available. Confirm the latest PR checks rather than relying on an older green run.
10. **Do not merge or deploy without the project owner's explicit instruction.** A green CI run is not permission to merge.

## Suggested workflow before touching overlapping code

- Read this file and the root `README.md`.
- Inspect the current PR head and changed files.
- Search for the existing helper/component before creating a new one.
- If changing a shared contract, update every caller in the same change and add/update tests.
- Explain any intentional contract change in the PR description, including required Edge Function, schema, RLS or Storage changes.

## Known boundaries / not implied by this feature

- This work does not by itself complete public member discovery, connection request workflows, guardian/age assurance, messaging, visits, reports or blocks.
- The Profile page displays the signed-in member's own connections; it does not introduce a new public connections/discovery system.
- No new database migration was part of the Profile Page implementation.
- Public profile image URLs remain public according to the current Storage bucket configuration.
- UI presence is not proof that a backend capability is production-ready; verify deployed policies and Edge Function behavior before enabling broader access.

## Change log

- **Profile Page feature branch:** added My Profile navigation, profile editor and media, interests, profile timeline, reactions, moderated comments, and owner post deletion.
- **CI contract fixes:** aligned FeedView and ProfileView post creation calls with the `body` + `visibility` Edge Function contract.
- **Profile moderation UX hardening:** show private-review states, suppress engagement controls for held posts, prevent duplicate comment submissions, align the comment length limit with the Edge Function, and revoke temporary post-image preview URLs when replaced or cleared.

---

If you are an AI coding agent joining this repository: treat this document as project-specific engineering context, inspect the current branch before making changes, and ask before changing shared contracts or overlapping functionality.
