# VISITME Testing Plan

## Stage 1 checks

- Build the application for production.
- Run the TypeScript check.
- Run linting.
- Verify primary navigation and mobile navigation.
- Search and filter sample people and places.
- Send and remove a demo connection.
- Save and remove a demo place.
- Exercise empty states and visible feedback messages.
- Check keyboard focus and reduced-motion behavior.

## Production test layers

### Authentication

Registration, sign-in, sign-out, password recovery, protected routes and session restoration.

### Profiles and guardianship

Age-group assignment, private defaults, guardian linking, guardian approval, permission changes and blocked unauthorized access.

### Connections

Request, approve, decline, block and policy-level separation between adults, teenagers and children.

### Places and visits

Place search and empty states, controlled visit status transitions, guardian approvals, participant access and expiration.

### Accessibility and responsive behavior

Keyboard navigation, screen-reader names, contrast, text resizing, touch targets, desktop, tablet and small-phone layouts.

No test should be reported as passed unless it was actually executed against the current build.
