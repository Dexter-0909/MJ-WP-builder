# Accessibility

Minimum checks:

1. one clear H1;
2. no skipped heading levels;
3. meaningful alt text;
4. visible focus;
5. keyboard-operable navigation and controls;
6. contrast for text and controls;
7. target sizes on mobile;
8. no color-only meaning;
9. semantic landmarks and lists;
10. unchanged reading order after responsive layout.

When a breakpoint moves text or controls over a hero image, check their contrast and keyboard focus against that actual image and overlay. A readable desktop layout does not establish readability after the mobile media/layout overrides.

For horizontally scrollable navigation, set the intended overflow axes explicitly. Keep active indicators inside the scroll box and reserve space for focus, or use a visible inset focus outline. Even a 1px absolutely positioned indicator outside the box can create unwanted vertical scrolling. Verify actual `scrollHeight <= clientHeight`, hover/wheel behavior, keyboard focus and access to the last item on narrow screens; hiding the scrollbar alone does not resolve the overflow.
