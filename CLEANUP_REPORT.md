# VISITME performance and cleanup audit

## Scope

This audit targets the primary page loading paths, repeated Supabase reads, responsive page coverage, and unused static assets. It preserves the approved page designs and does not change database records or schema.

## Findings

- People previously waited for member records, discovery records, and the signed-in member profile together. Secondary discovery data could delay the member directory.
- People and Home Discovery requested overlapping public discovery data without a shared short-lived cache.
- Discovery subscribed to realtime changes but also refreshed immediately after subscription acknowledgement and polled every 60 seconds.
- The Home Feed kept its loading state active until comments, reactions, and impression counts had all loaded, even after the posts themselves were available.
- Connections is currently a static empty-state page. It does not issue a connection query, so it is not suffering from a slow data request; the page's connection-management functionality remains a separate product gap.

## Changes in this audit branch

- Added a 20-second cache with in-flight request deduplication for public member directory and discovery reads.
- Changed People to render its member directory as soon as its primary member/profile data is ready, then load discovery content separately.
- Changed Discovery realtime handling to keep one subscription across category changes, remove duplicate subscription-acknowledgement refreshes, and remove the unnecessary 60-second polling loop. Realtime events and browser reconnects still trigger refreshes.
- Changed the Home Feed to display the first batch of posts before secondary comments, reactions, and view counts finish loading. Secondary failures no longer hide the posts.
- Expanded responsive browser smoke coverage to Home, People, Connections, and My Profile at desktop, laptop, tablet, phone, small-phone, and phone-landscape sizes.

## Static asset cleanup

Removed 14 image files that were not referenced by the app's TS, TSX, CSS, or HTML source. This included exact duplicate copies of the logo, community image, and rounded image, plus unused alternate and preview images. Assets referenced by the live UI and StoryGallery were retained.

## Database review

- Existing indexes cover the leading lookup columns for both requester and recipient connection queries, member discovery, profile interests, posts, and post media.
- Supabase's performance advisor reported nine unindexed foreign keys and ten indexes with no recorded usage. These were reviewed but not changed: most findings are outside the audited page queries, and low recorded usage alone is not sufficient evidence that an index is safe to remove.
- No schema changes, data updates, or Supabase migrations were made.

## Verification

The GitHub Actions workflow runs TypeScript, ESLint, production build, dependency audits, and responsive browser checks. Results for this branch are pending until the pull-request workflow completes.

## Protected areas

No page styling, layout, assets, copy, or responsive dimensions were changed. The performance changes are limited to data loading and request lifecycle behavior. Welcome, Login, and the approved Home visual design remain protected.
