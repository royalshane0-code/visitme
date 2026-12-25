# VISITME accessibility contrast exception register

**Status:** Temporary, documented exceptions. These findings are not a claim of WCAG 2.1 AA contrast conformance.

## Scope and test evidence

The automated axe-core scan covers Home, People, Connections, My Profile and Settings at desktop, laptop, tablet, phone, small-phone and phone-landscape viewports. The baseline run is GitHub Actions run [51701348066](https://github.com/royalshane0-code/visitme/actions/runs/51701348066), completed on 2026-12-25.

The scan found the following serious color-contrast targets. Ratios are the values reported by axe; expected values are the WCAG 2.1 AA thresholds for the detected text size and weight.

| Selector | Observed contrast | Expected minimum | Affected surface |
| --- | ---: | ---: | --- |
| **.brand-wordmark > span** | 2.10:1 | 3:1 | Shared header brand on Home, People, Connections, My Profile and Settings when visible |
| **.gallery-filter > .active[type="button"]** | 4.17:1 | 4.5:1 | Home discovery filters |
| **.gallery-filter > button[type="button"]:nth-child(4)** | 4.17:1 | 4.5:1 | Home discovery filter in the tablet scan |
| **.discover-results-heading > div > span** | 3.91:1 | 4.5:1 | Home discovery result count |
| **.discover-error > button[type="button"]** | 4.28:1 | 4.5:1 | Home discovery retry action |
| **.discover-empty > p** | 3.91:1 | 4.5:1 | Home discovery empty-state copy |
| **.button-outline** | 3.82:1 | 4.5:1 | Home feed refresh action and People actions |
| **.button** | 3.82:1 | 4.5:1 | People page outlined action |

The shared brand contrast finding appears on larger viewports and phone landscape; it is not reported on portrait phone layouts where that wordmark is not visible. The discovery and outlined-action findings are limited to the surfaces listed above. Connections, My Profile and Settings had no additional contrast targets beyond the shared header brand in the larger viewport scans.

## Handling

- These findings are recorded as temporary exceptions because the established visual treatment is protected from unapproved redesign. No colours, typography, layout, Home hero, Discovery hero, or Profile cover were changed to make this scan pass.
- The CI scan still prints the exact targets and axe failure summaries. Only the selectors listed above are allowlisted; any new or changed contrast target, and any other critical/serious accessibility finding, fails the responsive browser job.
- This register must be updated deliberately if a finding is remediated or a new finding is accepted for a protected surface. Removing a selector from the CI allowlist is part of closing its exception.
- These exceptions remain open for a separately approved visual-accessibility change. They must not be described as fixed or as WCAG-conformant.

## Retest

After any approved contrast correction, rerun the responsive browser smoke across all six viewports, confirm the selector no longer appears in axe output, then remove it from both this register and the CI allowlist.
