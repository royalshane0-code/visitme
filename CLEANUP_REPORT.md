# VISITME preview-content cleanup report

## Scope

This update removes invented member identities and activity from the preview source while preserving the existing page structure, navigation, visual theme, destination discovery and existing destination examples.

## Changes made

- Removed the four hard-coded fictional member profiles from the People data source.
- Removed the fabricated Jordan Smith account identity and replaced it with an explicit account-setup / preview state.
- Removed the invented recent-activity events and profile-completion percentage.
- Removed the fabricated notification dot/count and the hard-coded Connections navigation count.
- Removed the preloaded fictional connection and preloaded saved destination. Saved-place interactions now explicitly say they are local to the preview session.
- Removed fabricated pending-reminder and visit-request totals from Connections.
- Kept the People and Connections pages, but their empty states now explain that secure account/member services are not connected yet.
- Kept the three Places destination entries unchanged.
- Kept four destination/culture showcase examples: Victoria Falls, City Arts Gallery, Lagos waterfront and Krka paths. Their attribution is now labelled as a source/venue rather than a member/creator.
- Removed member-only showcase filters and social actions from destination-example detail dialogs.
- Kept the original page layout and styling direction; CSS additions are limited to the replacement account and empty-activity states.

## Verification

### Passed

- TypeScript/TSX transpilation syntax check for all four application source files: no syntax diagnostics.
- CSS brace-balance check: 360 opening and 360 closing braces.
- Fabricated identity/activity scan across application source: no matches for the removed names or invented activity/count labels.
- Showcase data audit: four intended destination/culture examples remain.

### Not completed in this environment

- Full TypeScript typecheck, ESLint and production build were not completed because project dependencies could not be installed in this environment. `npm ci` stalled while contacting the npm registry; an offline retry failed because the required `yocto-queue` package was not cached. The global TypeScript compiler consequently could not resolve the project's React and other type packages.
- The package defines no `test` script.
- Browser and responsive visual checks were not run here.

## Important boundary

This is a frontend preview cleanup. It does not connect authentication, member discovery, notifications, connections, messaging or saved-place persistence to a backend. No Supabase records, production data, GitHub branches, pull requests or deployments were changed.
