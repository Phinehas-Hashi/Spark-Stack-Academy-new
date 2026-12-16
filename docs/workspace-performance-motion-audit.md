# Academy workspace performance and motion audit

## Findings

- The global opening ceremony was mounted in the root layout and covered every route for roughly five seconds on a fresh browser session.
- Dashboard artwork used `background-attachment: fixed`, which can cause scroll and paint overhead, especially on mobile browsers.
- Student, instructor, institution, founder and admin workspace headers used backdrop blur; mobile navigation overlays and the course curriculum overlay also used blur.
- The authentication backdrop rendered multiple continuously animated gold SVG waves with drop-shadow filters. The sign-in transition also pulsed and animated its progress indicator.
- The global loading skeleton pulsed continuously while route data was loading.

## Changes in this branch

- Restrict the opening ceremony to the public landing page, shorten it to about 1.7 seconds, make the overlay click-through and add a Skip intro control.
- Hide the opening ceremony when the browser requests reduced motion.
- Remove fixed background attachment from dashboard artwork.
- Remove backdrop blur from workspace headers, mobile navigation overlays and the course curriculum overlay.
- Reduce authentication wave motion and filter intensity; slow the wave cycle and transition animations.
- Replace pulsing loading placeholders with static placeholders.
- Shorten the sign-out door animation.

## Validation still required

- Run type-check, lint and the production build on this branch.
- Test student, instructor, institution, admin and founder portals on a mobile viewport.
- Verify the opening ceremony appears only on the public landing page and does not block clicks.
- Compare real-world route timings and browser performance traces before and after deployment. No measured performance benchmark is claimed by this source audit alone.