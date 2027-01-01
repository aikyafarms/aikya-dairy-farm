#!/usr/bin/env bash
# Aikya Farms local encrypted logical backup. No restore or DB writes.
set -Eeuo pipefail
umask 077
REF=pblofeulsgrqsprynhiw
PROJECT="${AIKYA_PROJECT_DIR:-$HOME/projects/aikya-dairy-farm}"
ROOT="${AIKYA_BACKUP_DIR:-$HOME/aikya-backups/full-encrypted}"
CFG="$HOME/.config/aikya-backup"
BIN="$HOME/.local/bin/aikya-full-backup"
MODE="${1:---run}"
SELF="$(realpath "$0")"
die() { printf 'Backup failed: %s\n' "$*" >&2; exit 1; }
[[ "$MODE" == --run || "$MODE" == --install ]] || die "Use --run or --install."
mkdir -p "$CFG" "$ROOT"
chmod 700 "$CFG" "$ROOT"
[[ -d "$PROJECT" ]] || die "Project directory not found: $PROJECT"
cd "$PROJECT"
[[ -f supabase/.temp/project-ref ]] || die "Link the established project using npx supabase@3.8.0 link --project-ref $REF."
[[ "$(tr -d '[:space:]' < supabase/.temp/project-ref)" == "$REF" ]] || die "Linked project does not match Aikya Farms."
if [[ "$MODE" == --install ]]; then
  command -v npx >/dev/null || die "Node/npm/npx not on PATH."
  dirname "$(command -v npx)" > "$CFG/node-bin"
fi
if [[ -f "$CFG/node-bin" ]]; then
  IFS= read -r NODE_BIN < "$CFG/node-bin"
  [[ -d "$NODE_BIN" ]] || die "Saved Node binary directory is missing."
  export PATH="$NODE_BIN:$PATH"
fi
for cmd in npx gpg tar sha256sum timeout flock mktemp; do
  command -v "$cmd" >/dev/null || die "$cmd is missing."
done
if [[ "$MODE" == --install ]]; then
  command -v crontab >/dev/null || die "crontab not installed."
  if ! gpg --batch --list-secret-keys --with-colons 2>/dev/null | grep -q '^sec:'; then
    die "Create and securely back up your own GPG key first: gpg --full-generate-key"
  fi
  if [[ -z "${AIKYA_BACKUP_RECIPIENT:-}" && ! -s "$CFG/recipient" ]]; then
    gpg --list-secret-keys --keyid-format long
    read -r -p "Enter your backup GPG key fingerprint: " AIKYA_BACKUP_RECIPIENT
  fi
fi
if [[ -n "${AIKYA_BACKUP_RECIPIENT:-}" ]]; then
  RECIPIENT="$AIKYA_BACKUP_RECIPIENT"
elif [[ -s "$CFG/recipient" ]]; then
  IFS= read -r RECIPIENT < "$CFG/recipient"
else
  die "Configure a GPG encryption recipient with --install."
fi
[[ "$RECIPIENT" =~ ^[0-9A-Fa-f]{40,64}$ ]] || die "Use a full GPG fingerprint."
# Require the owner's existing private key at setup; unattended backups use its public key.
if [[ "$MODE" == --install ]]; then
  gpg --batch --list-secret-keys "$RECIPIENT" >/dev/null 2>&1 || die "Matching private key not found."
else
  gpg --batch --list-keys "$RECIPIENT" >/dev/null 2>&1 || die "Encryption public key not found."
fi
exec 9>"$ROOT/.backup.lock"
flock -n 9 || die "Another backup is already running."
WORK="$(mktemp -d "$ROOT/.work.XXXXXXXX")"
OUT=""
cleanup() {
  rm -rf -- "$WORK"
  [[ -z "$OUT" || ! -f "$OUT" ]] || rm -f -- "$OUT"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FINAL="$ROOT/aikya-${REF}-${STAMP}.tar.gz.gpg"
[[ ! -e "$FINAL" ]] || die "Backup filename already exists."
CLI=(npx --yes supabase@3.8.0)
# Do not expose CLI diagnostics containing possible connection details in cron logs.
timeout 90 "${CLI[@]}" db dump --help > "$WORK/cli-help" 2>"$WORK/cli-error" </dev/null || die "CLI unavailable."
grep -q -- '--remote' "$WORK/cli-help" || die "Expected --remote support not found."
dump() {
  local file="$1"; shift
  timeout 600 "${CLI[@]}" db dump --remote "$@" --file "$WORK/$file" >"$WORK/cli-output" 2>"$WORK/cli-error" </dev/null || die "$file export failed; check local CLI authentication and Docker."
  [[ -s "$WORK/$file" ]] || die "$file export empty."
}
dump roles.sql --role-only
dump schema.sql
dump data.sql --data-only --schema public --use-copy
dump auth-data.sql --data-only --schema auth --use-copy
dump history-schema.sql --schema supabase_migrations
dump history-data.sql --data-only --schema supabase_migrations --use-copy
dump storage-data.sql --data-only --schema storage --use-copy
# Keep only the intended dump files; CLI stdout/stderr can contain connection details.
rm -f -- "$WORK/cli-help" "$WORK/cli-output" "$WORK/cli-error"
printf 'project_ref=%s\ncreated_utc=%s\ncli_version=3.8.0\nscope=roles, schema, public data, auth data, migration history and storage metadata; excludes storage blobs, Vault secrets/root keys, edge functions and hosted Auth settings\n' "$REF" "$STAMP" > "$WORK/MANIFEST.txt"
FILES=(roles.sql schema.sql data.sql auth-data.sql history-schema.sql history-data.sql storage-data.sql MANIFEST.txt)
(cd "$WORK"; sha256sum "${FILES[@]}" > SHA256SUMS; sha256sum -c SHA256SUMS >/dev/null)
OUT="$(mktemp "$ROOT/.encrypted.XXXXXXXX")"
# Stream archive directly into public-key encryption; avoid an extra plaintext archive.
tar -C "$WORK" -czf - "${FILES[@]}" SHA256SUMS | gpg --batch --yes --trust-model always --recipient "$RECIPIENT" --output "$OUT" --encrypt
[[ -s "$OUT" ]] || die "Encrypted archive is empty."
if [[ "$MODE" == --install ]]; then
  # One-time actual decryption validation before scheduling (may require your GPG passphrase).
  mkdir -m 700 "$WORK/verify"
  gpg --decrypt "$OUT" | tar -C "$WORK/verify" -xzf -
  (cd "$WORK/verify"; sha256sum -c SHA256SUMS >/dev/null) || die "Decrypted archive verification failed."
fi
mv -- "$OUT" "$FINAL"
OUT=""
chmod 600 "$FINAL"
(cd "$ROOT"; sha256sum "$(basename "$FINAL")" > "$(basename "$FINAL").sha256")
chmod 600 "$FINAL.sha256"
printf 'Encrypted backup created: %s\n' "$FINAL"
if [[ "$MODE" == --install ]]; then
  printf '%s\n' "$RECIPIENT" > "$CFG/recipient"
  mkdir -p "$HOME/.local/bin"
  # Store the scheduled copy outside the Git repo. Do not schedule if the project has moved.
  [[ "$PROJECT" == "$HOME/projects/aikya-dairy-farm" && "$ROOT" == "$HOME/aikya-backups/full-encrypted" ]] || die "Install mode uses the established default paths."
  [[ "$HOME" =~ ^[A-Za-z0-9_./-]+$ ]] || die "Unsupported home path for cron."
  if [[ "$SELF" != "$BIN" ]]; then
    install -m 700 "$SELF" "$BIN"
  fi
  touch "$ROOT/backup.log"
  chmod 600 "$ROOT/backup.log"
  JOB="0 2 * * * $BIN --run >> $ROOT/backup.log 2>&1 # AIKYA_FULL_BACKUP"
  # Preserve all unrelated cron entries, and replace only our tagged entry.
  crontab -l > "$WORK/cron.old" 2>"$WORK/cron.err" || {
    grep -qi 'no crontab' "$WORK/cron.err" || die "Could not read existing crontab."
    : > "$WORK/cron.old"
  }
  { grep -v '# AIKYA_FULL_BACKUP$' "$WORK/cron.old" || true; printf '%s\n' "$JOB"; } > "$WORK/cron.new"
  crontab "$WORK/cron.new"
  crontab -l | grep -Fx "$JOB" >/dev/null || die "Cron entry verification failed."
  printf 'Daily full backup scheduled at 02:00 local laptop time. Laptop must be running.\n'
fi
