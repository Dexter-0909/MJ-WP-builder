# Account SSH Key

Use one reusable key per Hostinger hosting account/SSH user:

```bash
node MJ-WP-builder.mjs --project . ssh setup
```

The default path is `~/.ssh/hostinger-<user>_ed25519`.

`ssh setup` establishes the connection and does not require a preexisting `project.json.ssh`. It still requires the project's actual domain, account authorization and eligible project mode; showroom/example projects remain blocked. Ordinary remote SSH operations require the established connection. Let the existing discovery/bootstrap wizard find the hosting user; manual fields are an override only when discovery fails.

For a new hosting user, Setup can bootstrap the key with Hostinger Files and a temporary Cron Job. If automation fails, copy the public key and open hPanel SSH Access. After the one-time handoff, rerun SSH setup.

Do not copy project-specific keys between projects. Do not assume the key works for a different Hostinger hosting user.
