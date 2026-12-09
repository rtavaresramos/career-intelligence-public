#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

# Ensure Node/npm are on PATH (nvm, Homebrew, mise, asdf)
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
fi
if [ -x /opt/homebrew/bin/brew ]; then
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi
export PATH="$HOME/.local/share/mise/shims:$HOME/.asdf/shims:/opt/homebrew/bin:/usr/local/bin:$PATH"

export CAREER_INTELLIGENCE_DATA_DIR="${CAREER_INTELLIGENCE_DATA_DIR:-$ROOT/.local-data}"
export OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://127.0.0.1:11434}"
export CAREER_EMBED_MODEL="${CAREER_EMBED_MODEL:-qwen3-embedding:0.6b}"

if [ "${1:-}" = "--local" ]; then
  export OPENAI_BASE_URL="http://127.0.0.1:11434/v1"
  export CAREER_RESUME_MODEL="${CAREER_RESUME_MODEL:-qwen3.5:9b}"
  shift
fi

exec npm run dev "$@"
