# Handoff Rules

Router selects the current task owner. Load another skill only when the task crosses its boundary; consulting a reference does not transfer ownership.

- Setup owns project/plugin/mailbox preparation; Design owns reference/mockup → templates plus ACF editing UX; Content owns standalone copy, field values and form structure; Delivery verifies the result.
- Standalone CPT/taxonomy/field definitions stay with Content and its model extension checklist. Combined new template/model/content work stays with Design through registration, records and rendering; consulting another reference does not restart routing.
- Distinguish definitions from values, select theme/plugin/code from actual files, and pass affected routes to Delivery. Configure new dependencies through Setup explicitly.
- Keep template-plus-field work in Design while consulting Content's field reference. Do not bounce the same page task between them.
- If Delivery finds missing mail configuration, route through Router to Setup, then return to the unfinished delivery check. Other failed checks return to their corresponding owner with the same return point.
- A new task type returns to Router. Reuse existing authorization and completed evidence; handoff alone does not require another user confirmation.
- Pass the selected [workflow](workflow-routing.md), actual local/live target and unfinished step. A Setup repair returns to that step; a handoff does not grant first-publish authorization or restart imports/design. Existing-template content/menu tasks stay with Content without loading page-design modules.

For an actual transfer between owners/sessions, a changed destination/write scope, or interrupted-task recovery, pass the following information. Consulting a technical reference while retaining the same owner is not a handoff and does not require this format:

1. completed work;
2. changed files/remote data;
3. project mode, target and selected workflow/stage;
4. verification evidence;
5. next skill, next operation and the unfinished acceptance return point;
6. unresolved risks.

Reuse the existing task record and confirmed facts; carry the changed facts and return point rather than restarting initialization or asking again for unchanged authorization.
