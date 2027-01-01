# Aikya Farms: local encrypted database backup

Production project: `pblofeulsgrqsprynhiw`. Tested CLI on the owner's laptop: Supabase CLI 3.8.0. The original full backup and isolated restoration were verified on 31 December 2026.

## One-time setup on the Aikya laptop (Ubuntu)

The script refuses to run against a different linked project. Use the already-linked repository at `~/projects/aikya-dairy-farm`, with Docker, npm, GPG and cron available. Use an existing personal GPG key capable of encryption, or create one locally with `gpg --full-generate-key`. Securely back up the private key separately; losing it makes encrypted backups unrecoverable. Never send a password, private key, token or unencrypted dump to GitHub or chat.

```bash
cd ~/projects/aikya-dairy-farm
git fetch origin feature/supabase-integration
git show origin/feature/supabase-integration:scripts/aikya-full-backup.sh > ~/aikya-full-backup.sh
chmod 700 ~/aikya-full-backup.sh
bash ~/aikya-full-backup.sh --install
```

The install performs a real backup and decrypts it locally to validate all internal checksums before adding a tagged 02:00 daily cron entry. It asks for the GPG recipient fingerprint if not configured. Existing cron jobs are preserved. CLI commands use the prior linked project and noninteractive auth. If the link or authentication fails, no cron entry is installed. A cron job cannot run while the laptop is powered off. Check the local cron service and log after the first scheduled execution.

## Storage and verification

Archives are GPG-encrypted in `~/aikya-backups/full-encrypted/` with individual SHA-256 checksum files, owner-only permissions, and no automatic deletion. Raw SQL is temporarily staged inside an owner-only directory and removed when the script exits normally or handles termination; abrupt power loss may leave that temporary directory. Use full-disk encryption and inspect any stale `.work.*` directories. Copy encrypted archives and checksums to an independently protected, private off-site location; retain the decryption key separately. The script never writes to production.

The package captures roles, schema, public data, auth data, migration history and storage metadata. Auth data contains password hashes and may include session/MFA secrets: treat the archive as highly sensitive. Underlying storage objects, Vault secrets/root keys, hosted auth/provider settings, API keys, edge functions and other platform configuration are not included. As of 1 January 2027 this project had zero Storage objects and zero Vault secrets. The multiple CLI exports are separate snapshots rather than one transaction; schedule during quiet hours, and validate restoration into an isolated environment. The existing daily private business JSON snapshot is a separate backup layer, not a substitute for this archive.

Use `sha256sum -c` for an encrypted archive's sidecar from its containing directory, and decrypt only in a protected test environment. Follow the official Supabase restore procedure and the prior isolated recovery test; never restore into production just to test. No backup is complete until the restore procedure has been exercised.

## Testing status

Bash syntax and a simulated install, repeated run, checksum validation, encryption/decryption plumbing, cron registration, wrong-project refusal and failed-export cleanup passed using synthetic CLI/cron/GPG substitutes (OpenSSL for test encryption only). Production CLI/GPG/cron testing and the first fresh encrypted export must take place on the owner's actual linked laptop.

References:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/auth/password-security
