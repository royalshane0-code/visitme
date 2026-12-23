# VISITME Architecture

## Current application

- React and TypeScript provide the responsive application interface.
- Vite provides the production build and static-site output.
- Supabase Auth manages member sessions.
- Supabase Postgres stores profiles, connections, member places, interests, posts, comments, reactions, and related records.
- Row Level Security governs member access to exposed tables.
- Supabase Storage serves profile, cover, and post media.
- Edge Functions enforce server-side moderation, account-safety, and privileged publishing workflows.

## Page composition

- Home combines the approved hero, StoryGallery, DiscoveryView, FeedView, and Royalty Music section.
- People shows public member profiles and recent public discoveries.
- Connections is currently an empty-state placeholder; connection query helpers exist, but this page does not yet present or manage connection records.
- My Profile loads the signed-in member's profile, posts, interests, connections summary, member places, and account-safety controls.

## Data loading principles

- Load independent primary requests concurrently where appropriate.
- Render primary content before nonessential secondary details.
- Reuse short-lived public discovery results across page visits and deduplicate concurrent requests.
- Prefer Supabase Realtime for discovery updates; refresh on browser reconnection rather than polling continuously.
- Keep media URLs and profile data scoped to the access rules of their respective Supabase buckets and tables.
- Preserve existing content and user data when optimizing reads or page transitions.

## Security boundaries

- The browser uses only the public Supabase client key.
- Row access is enforced by database policies; sensitive administrator actions use server-side authorization and private audit records.
- User-editable profile metadata is not an authorization source.
- Account deletion preserves community content under anonymous attribution according to the approved retention policy.
