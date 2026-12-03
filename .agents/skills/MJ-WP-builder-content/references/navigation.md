# Navigation

First inspect the real navigation mechanism and the route that will be changed.

## Read-only diagnosis

```bash
node MJ-WP-builder.mjs --project . project inspect --json
node MJ-WP-builder.mjs --project . project inspect --routes /,/about/ --json
node MJ-WP-builder.mjs --project . project inspect --route-set core --json
```

`--route-set core` samples the homepage, a normal page, a post, CPT archive/single routes, a taxonomy route, search and 404 when representative content exists. Explicit `--routes` is for a targeted page. Route output is compact: template slug/id/source/hash, selected template parts, `wp_navigation` IDs, owners and confidence. Full block markup is not written into `project.json`.

Interpretation rules:

1. A published `wp_navigation` post is only a candidate. It is **used** only when the selected route template or selected template part references its ID.
2. An inline Navigation block is block navigation even when it has no `wp_navigation` ref.
3. An assigned Classic menu is proven navigation only on a Classic PHP route. On Block/FSE or hybrid sites, a menu location alone does not prove that the current header renders it.
4. A Site Editor custom template/part (`source: custom`) overrides the theme file of the same slug. Report that source; do not tell the user to edit only the theme file.
5. Missing parts, malformed block attributes, failed probing or a non-JSON response produce low confidence. Do not turn that into a write capability.

## Write boundaries

Classic menu operations are supported only when route/site shape proves Classic rendering:

```bash
node MJ-WP-builder.mjs --project . nav add Products --url /products/
node MJ-WP-builder.mjs --project . nav add 'New category' --url /product-category/new-category/ --parent Products
node MJ-WP-builder.mjs --project . nav remove 'Old label'
```

Existing Header labels/links/parent relationships are [content maintenance](content-maintenance.md); dropdown appearance and interaction are Design. Inspect actual menu items and duplicate labels before mutation. Current helpers add/remove (with parent/position on add); targeted native menu APIs handle unsupported rename/reorder cases with snapshot/readback. Do not rerun the site seed or rebuild the whole menu for a single change. Add public links after destination records are ready, then verify desktop/mobile navigation and preserved siblings.

### Classic menu preservation

Before a write, capture the actual menu item IDs, labels, links, parent IDs, type/object/target object IDs, target, classes, title attributes, description/XFN, positions and menu location assignments. Use the [official WP-CLI fields](https://developer.wordpress.org/cli/commands/menu/item/list/) explicitly; the default list does not include parents or classes. `nav add/remove` saves complete before/after snapshots and fails verification when unrelated records change. Missing fields block the write rather than count as unchanged.

Compare each untouched item's fields and the relative order of surviving siblings under each parent. Absolute positions can be renumbered; a changed global ID sequence alone does not prove a changed hierarchy, because children can be regrouped. Preserve those diagnostics without treating either equal counts or different numeric positions as sufficient evidence. If the before snapshot lacks parents or sibling order, keep preservation unverified.

Verify a new item by its returned ID, actual link and actual parent; an old item with the same label cannot prove success. An ambiguous parent label blocks `nav add`. `nav remove` removes all matching labels; inspect those IDs first. Removing a parent while retaining its children requires an explicit native reparent/subtree operation. Reorder/rename or richer native operations use the same preservation checks for the agreed affected IDs; do not require a deliberately changed field to stay unchanged.

When the write reply or readback fails, preserve the private snapshot and inspect the actual menu before retrying. The helpers retain a failed verification and any obtainable after-state; they do not replay the write or restore an entire menu automatically. Configuration differences use the existing [Delivery protection rules](../../MJ-WP-builder-delivery/references/release-verification.md), with business settings distinguished from health/transient data; a missing baseline value remains unknown.

Check menu record identity, location, parent and target separately from rendered interaction. A closed submenu may have empty `innerText` or be excluded from accessible-role queries while its link exists in the DOM; use `textContent`/href for structure, then open the real disclosure controls at each tested breakpoint and verify the visible link and destination. Count duplicates within the actual navigation owner, rather than assuming every link in the header is currently visible. Do not force an open CSS class or rebuild the menu to make the test pass.

## Supported `wp_navigation` write

Only a flat `wp:navigation-link` list referenced by the selected route can be updated through the two-phase workflow:

```bash
node MJ-WP-builder.mjs --project . nav block plan --route / --file content/block-nav.json
node MJ-WP-builder.mjs --project . nav block apply --plan <plan-id>
```

Input:

```json
{
  "links": [
    {"label": "Home", "path": "/"},
    {"label": "Products", "path": "/products/"}
  ]
}
```

`plan` is local-only. It records the selected template, selected parts, navigation owner, impact and before/after hashes. `apply` rechecks route ownership and content drift, creates a restore snapshot, updates `wp_navigation`, reads it back, flushes cache, verifies every label in the original route HTML and automatically restores the previous content if live verification fails.

Multiple `wp_navigation` candidates require `--navigation <id>`. Inline navigation, submenus, locked/custom blocks and missing/low-confidence owners are not supported by this path. FSE template/template-part editing remains a source-custody workflow; do not use classic menu commands as a workaround.
