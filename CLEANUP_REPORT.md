# VISITME performance and cleanup audit

## Scope

This audit targets the primary page loading paths, repeated Supabase reads, responsive page coverage, and unused static assets. It preserves the approved page designs and does not change database records or schema.

## Findings

- People previously waited for member records, discovery records, and the signed-in member profile together. Secondary discovery data could delay the member directory.
- People and Home Discovery requested overlapping public discovery data without a shared short-lived cache.
- Discovery subscribed to realtime changes but also refreshed immediately after subscription acknowledgement and polled every 60 seconds.
- The Home Feed kept its loading state active until comments, reactions, and impression counts had all loaded, even after the posts themselves were available.
- The My Profile member-places refresh callback depended on a parent toast callback whose identity changed on app renders. That could recreate the refresh and realtime effects unnecessarily.
- Saving a profile with no interests still sent an empty `name=in.()` lookup to Supabase.
- Connections is currently a static empty-state page. It does not issue a connection query, so it is not suffering from a slow data request; the page's connection-management functionality remains a separate product gap.

## Changes in this audit branch

- Added a 20-second cache with in-flight request deduplication for public member directory and discovery reads.
- Changed People to render its member directory as soon as its primary member/profile data is ready, then load discovery content separately.
- Changed Discovery realtime handling to keep one subscription across category changes, remove duplicate subscription-acknowledgement refreshes, and remove the unnecessary 60-second polling loop. Realtime events and browser reconnects still trigger refreshes.
- Changed the Home Feed to display the first batch of posts before secondary comments, reactions, and view counts finish loading. Secondary failures no longer hide the posts.
- Stabilized the shared toast callback and made MemberPlacesManager keep its latest toast handler in a ref, preventing callback churn from re-running its data refresh and realtime subscription effects.
- Skipped the empty interest lookup while still clearing saved interests when the member intentionally leaves the field blank.
- Limited the My Profile member-places query to the fields used by its list and editor.
- Expanded responsive browser smoke coverage to Home, People, Connections, and My Profile at desktop, laptop, tablet, phone, small-phone, and phone-landscape sizes.

## Static asset cleanup

Removed 14 image files that were not referenced by the app's TS, TSX, CSS, or HTML source. This included exact duplicate copies of the logo, community image, and rounded image, plus unused alternate and preview images. Assets referenced by the live UI and StoryGallery were retained.

## Live request telemetry review

The Supabase edge logs for the previous 24-hour window showed typical successful REST origin times around 0.2–0.4 seconds on the main discovery/feed queries, with p95 values around 0.7–1.1 seconds. The logs also contained two 522 responses for the signed-in member-places read (about 20–21 seconds each) and one 522 for an empty interests lookup (about 100 seconds). No matching PostgreSQL ERROR/FATAL entries appeared in the surrounding ten-minute window. These are edge-origin timings, not complete browser page-load timings. The empty interests request and avoidable refresh-effect churn have been addressed; the member-places 522s still need post-deploy monitoring to confirm whether they recur.

## Database review

- Existing indexes cover the leading lookup columns for both requester and recipient connection queries, member discovery, profile interests, posts, and post media.
- Supabase's performance advisor reported nine unindexed foreign keys and ten indexes with no recorded usage. These were reviewed but not changed: most findings are outside the audited page queries, and low recorded usage alone is not sufficient evidence that an index is safe to remove.
- No schema changes, data updates, or Supabase migrations were made.

## Verification

The GitHub Actions workflow runs TypeScript, ESLint, production build, dependency audits, and responsive browser checks. Results for this branch are pending until the pull-request workflow completes.

## Protected areas

No page styling, layout, assets, copy, or responsive dimensions were changed. The performance changes are limited to data loading and request lifecycle behavior. Welcome, Login, and the approved Home visual design remain protected.
