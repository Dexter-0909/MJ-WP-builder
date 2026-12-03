# Starter Versus Existing

Default to a new owned Classic PHP custom site and its ongoing maintenance. The existing-site path is retained for explicit requests; it does not add compatibility requirements to ordinary Starter/custom builds.

Starter is a runnable technical example for new B2B sites: plugin installation, inquiry capture/delivery, content models and editable templates. Client-specific visual design is the expected path.

Default new sites to Starter; do not ask nontechnical users to choose between equal-looking scaffolds without a concrete reason. Accepting its appearance is not a prerequisite; rebuild presentation from the user's reference sites or chosen design image through the Design skill. Preserve or deliberately update data/form bindings as the project evolves.

Keep this default even if the client design or field model differs completely. Visual difference alone is not a reason to choose generic init; apply Design's [Starter refactoring prompt](../../MJ-WP-builder-design/references/page-template-acf.md#基于-starter-重构的执行提示). An explicit choice not to copy Starter remains valid and must meet the same design, CMS and business verification standard.

Use generic source for an explicit independent-scaffold choice or a concrete technical constraint that prevents starting from Starter; record the reason. Continue an already owned custom implementation in its current source for controlled local deployment. Not copying Starter does not mean discarding its implementation knowledge or lowering the quality bar.

## Functional code reference for independent custom source

Skills describe decisions, ownership and acceptance; Starter supplies concrete implementation examples. For a required capability that Starter already implements, inspect the relevant code and its callers before inventing another implementation. Read only the module needed for the task. This also applies to Starter-based redesigns; it does not trigger code changes during ordinary record maintenance.

Resolve the Builder repository from the customer's AGENTS.md CLI installation path. Paths below are relative to that repository, not the customer site or the installed Skill folder. Record the inspected revision in the existing project implementation notes. If a separate Skill installation lacks these sources, locate the matching Builder checkout/package before relying on the example; do not assume the customer's files match it.

| Needed capability | Concrete implementation entry points | Contract to consult |
| --- | --- | --- |
| Plugin installation and initial language settings | `harness/init.mjs`, `config/wordpress-plugins.json`, `harness/lib/ops.mjs`, `harness/lib/gtranslate.mjs` | Setup [plugins](../../MJ-WP-builder-setup/references/plugins.md) and [multilingual](../../MJ-WP-builder-setup/references/multilingual.md); installing a plugin does not prove frontend integration |
| Language switching in a custom theme | `examples/classic-b2b-starter/theme/parts/language-switcher.php`, its callers/enqueue in `theme/functions.php` and `theme/parts/site-header.php` under the same Starter | Same multilingual contract; reuse provider invocation and accessibility behavior, design the customer's own placement/markup/styles |
| Inquiry form, first/last attribution and attachments | `examples/classic-b2b-starter/plugin/starter-model.php`, `plugin/includes/inquiry-attribution.php`, `plugin/includes/inquiry-attachments.php`, their assets and custom-field includes under the same Starter | Content [forms](../../MJ-WP-builder-content/references/forms.md); inspect registration, initialization, hidden fields, validation, notifications and dependencies together |
| CPT/taxonomy and editable ACF templates | `examples/classic-b2b-starter/plugin/starter-model.php`, `plugin/includes/category-pages.php`, `plugin/includes/category-fields.php`, `plugin/includes/industry-fields.php` under the same Starter | Content [model extension](../../MJ-WP-builder-content/references/model-extension.md), Design [page-template/ACF](../../MJ-WP-builder-design/references/page-template-acf.md); adapt identifiers, field locations, relationships and consumers to the actual project |
| Product reading, data output and page interactions | `examples/classic-b2b-starter/theme/templates/products/standard.php`, `theme/parts/product-reading.php`, and the actual helpers/assets they call under the same Starter | Design's matching [page module](../../MJ-WP-builder-design/SKILL.md#页面专项-skill-模块); reuse data handling and applicable interactions without inheriting the example's composition |

Before reuse, follow the entrypoint's includes, hooks, scripts and configuration reads. Check plugin/version assumptions, identifiers, field keys and initialization side effects. Generic `init` already copies and boots attribution/attachment modules: inspect the customer source first to avoid duplicate hooks or a second tracker. Other features require explicit integration; copying `starter-model.php` wholesale can introduce unwanted example types, fields or form initialization.

Implement the selected capability inside the owned customer theme/business plugin, adapting dependencies as a coherent unit and preserving applicable license notices. Deployed customer code must run without the local Builder/Starter checkout; do not use runtime includes pointing into that repository. Reuse or change field names based on their meaning, not to satisfy the example. UI, section order, CSS and field models remain client-specific.

Current project requirements and Skill contracts govern the result. Example code is evidence of an implementation, not proof of universal best practice or complete compatibility. If it conflicts with the required behavior or installed API, inspect the actual call conditions and relevant official documentation, record the limitation, and verify the adaptation. Verify affected native CMS save/reopen, frontend behavior and business outcomes under Delivery's existing scope; example tests passing elsewhere do not accept this customer implementation.

Use external only when the user explicitly asks to adopt an existing WordPress site and local ownership of code is not established.

A Starter/custom source site already published from its owned project remains `source`. Existing live WordPress is not automatically `external`; source custody determines mode. Use [workflow routing](workflow-routing.md) to choose local preview, first publish or maintenance; do not initialize/adopt again for content or code updates.

Never copy Starter over an external or custom site without explicit authorization, backup and source-custody migration.
