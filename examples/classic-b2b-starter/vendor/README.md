# ACF PRO for a project

Classic Starter uses Gallery, Repeater and other ACF PRO field types. Obtain the official plugin ZIP from your ACF account. After initializing the project and before its first preview or deployment, stage the ZIP:

```sh
node MJ-WP-builder.mjs --project <site-directory> acf pro use --zip <absolute-zip-path>
```

The tool checks the archive layout, integrity, version and SHA-256 and keeps a project-private copy. Activate the plugin using the normal ACF account flow for the site. Keep the package and license credentials out of source control and shared distributions.

For an existing site, verify the installed version and take a backup before replacing the plugin. Keep the same WordPress records and field values, then check the Plugins screen and relevant ACF edit screens.
