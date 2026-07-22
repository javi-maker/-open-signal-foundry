#!/usr/bin/env bash
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

mapfile -d '' candidates < <(git ls-files -co --exclude-standard -z)

if ((${#candidates[@]} == 0)); then
  echo "preflight: no candidate files found"
  exit 1
fi

unsafe_names=()
oversized_files=()
suspected_secret_files=()
max_bytes=$((95 * 1024 * 1024))

secret_pattern='-----BEGIN ((RSA|DSA|EC|OPENSSH|ENCRYPTED) )?PRIVATE KEY-----|(AKIA|ASIA)[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}'

for file in "${candidates[@]}"; do
  [[ -f "$file" ]] || continue

  basename_lower="${file##*/}"
  basename_lower="${basename_lower,,}"
  case "$basename_lower" in
    .env|.env.*|*.pem|*.p12|*.pfx|*.key|id_rsa|id_dsa|id_ecdsa|id_ed25519|credentials.json|service-account.json)
      unsafe_names+=("$file")
      ;;
  esac

  bytes="$(wc -c < "$file")"
  if ((bytes >= max_bytes)); then
    oversized_files+=("$file ($bytes bytes)")
  fi

  if LC_ALL=C grep -Iq -- . "$file" && LC_ALL=C grep -qE -- "$secret_pattern" "$file"; then
    suspected_secret_files+=("$file")
  fi
done

failure=0

if ((${#unsafe_names[@]})); then
  echo "preflight: unsafe credential-like filenames detected:"
  printf '  %s\n' "${unsafe_names[@]}"
  failure=1
fi

if ((${#oversized_files[@]})); then
  echo "preflight: files at or above the 95 MiB public-Git threshold:"
  printf '  %s\n' "${oversized_files[@]}"
  failure=1
fi

if ((${#suspected_secret_files[@]})); then
  echo "preflight: suspected high-confidence secret patterns detected in:"
  printf '  %s\n' "${suspected_secret_files[@]}"
  failure=1
fi

if ((failure)); then
  echo "preflight: blocked before build checks"
  exit 1
fi

git diff --check
npm run lint
npm run typecheck
npm test

echo "preflight: public-push checks passed for ${#candidates[@]} candidate files"
