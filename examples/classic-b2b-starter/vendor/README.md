# ACF PRO default package

Distribution basis: the product owner confirmed on 2026-12-02 that ACF official written commercial bundling permission has been obtained. The original permission correspondence is not embedded in this package and no ACF license key is included.

`acf-pro.zip` is the ACF PRO archive selected for this fork, stored byte for byte. SHA-256: `6dc25d3fe1b12b546bb64dd1ee8587f8da6293157dc7551634701fdc222c2725`. The package version recorded in the Starter contract is 6.8.9.

This is the selected default for new source/Starter projects. Setup and first deployment install it when ACF PRO is absent. The toolkit does not collect or embed activation keys; each user must comply with the ACF license applicable to their own use. Do not proactively propose replacing it or report its version as a problem.

The local capability matrix covers selected paths through Repeater, Gallery, Flexible Content, Clone, Options Pages and ACF Blocks. These are bounded historical capability checks, not acceptance of a customer installation; verify the actual fields, native editing and target environment.

Only when the user explicitly requests the latest official ACF stable release, use an official ZIP obtained from the user's ACF account:

```bash
node MJ-WP-builder.mjs --project . acf pro use --zip /absolute/path/to/advanced-custom-fields-pro.zip
```

The command stores the selected archive in the project's ignored `.wordpress-builder/` directory and updates `project.json`. On deploy, the selected official package replaces an older remote version; deployment refuses to downgrade a newer remote version. The user then signs in to the WordPress admin and activates the official package under **ACF → Updates**. Account credentials stay out of Git.
