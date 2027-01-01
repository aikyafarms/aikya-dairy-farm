#!/usr/bin/env bash
set -euo pipefail
SCRIPT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/aikya-full-backup.sh"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
export HOME="$T/home"
mkdir -p "$HOME/projects/aikya-dairy-farm/supabase/.temp" "$T/mock"
printf 'pblofeulsgrqsprynhiw\n' > "$HOME/projects/aikya-dairy-farm/supabase/.temp/project-ref"
cat > "$T/mock/npx" <<'MOCK'
#!/usr/bin/env bash
set -e
for a in "$@"; do
 if [[ "$a" == --help ]]; then echo '--remote --file --schema'; exit 0; fi
done
[[ "${MOCK_FAIL:-0}" == 0 ]] || exit 1
while [[ $# -gt 0 ]]; do
 if [[ "$1" == --file ]]; then printf '%s\n' '-- synthetic SQL, no real data' > "$2"; exit 0; fi
 shift
done
exit 2
MOCK
cat > "$T/mock/gpg" <<'MOCK'
#!/usr/bin/env bash
set -e
for a in "$@"; do
  if [[ "$a" == --list-secret-keys || "$a" == --list-keys ]]; then printf 'sec:synthetic\n'; exit 0; fi
done
while [[ $# -gt 0 ]]; do
 case "$1" in
   --output) output="$2"; shift 2 ;;
   --encrypt) openssl enc -aes-256-cbc -pbkdf2 -pass pass:synthetic-test-only -out "$output"; exit 0 ;;
   --decrypt) openssl enc -d -aes-256-cbc -pbkdf2 -pass pass:synthetic-test-only -in "$2"; exit 0 ;;
   *) shift ;;
 esac
done
exit 2
MOCK
cat > "$T/mock/crontab" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == -l ]]; then
  [[ -f "$HOME/.fake-cron" ]] && cat "$HOME/.fake-cron" || { echo 'no crontab for test' >&2; exit 1; }
else
  cp "$1" "$HOME/.fake-cron"
fi
MOCK
chmod +x "$T/mock/"*
export PATH="$T/mock:$PATH"
export AIKYA_BACKUP_RECIPIENT=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
/bin/bash "$SCRIPT" --install
ARC=$(find "$HOME/aikya-backups/full-encrypted" -name '*.tar.gz.gpg' -print -quit)
test -s "$ARC"
gpg --batch --decrypt "$ARC" | tar -tzf - | grep -E '^(auth-data.sql|SHA256SUMS|roles.sql|history-data.sql)$'
grep -q 'AIKYA_FULL_BACKUP' "$HOME/.fake-cron"
sleep 1
unset AIKYA_BACKUP_RECIPIENT
/bin/bash "$HOME/.local/bin/aikya-full-backup" --run
test "$(find "$HOME/aikya-backups/full-encrypted" -name '*.tar.gz.gpg' | wc -l)" = 2
sleep 1
if MOCK_FAIL=1 /bin/bash "$HOME/.local/bin/aikya-full-backup" --run; then exit 5; fi
test "$(find "$HOME/aikya-backups/full-encrypted" -name '*.tar.gz.gpg' | wc -l)" = 2
printf 'wrong-project\n' > "$HOME/projects/aikya-dairy-farm/supabase/.temp/project-ref"
if /bin/bash "$HOME/.local/bin/aikya-full-backup" --run; then exit 6; fi
test -z "$(find "$HOME/aikya-backups/full-encrypted" -name '.work.*' -o -name '.encrypted.*')"
echo 'PASS: encrypted archive plumbing, decrypted checksums, cron install, repeat run, failure handling, wrong-project rejection, temporary-file cleanup'
