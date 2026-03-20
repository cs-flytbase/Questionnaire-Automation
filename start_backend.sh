#!/usr/bin/env bash
# QuestAI V2 — Backend startup script
# Run from the questai-v2/ directory

set -e
cd "$(dirname "$0")"

# Load environment variables if .env exists
if [ -f .env ]; then
  export $(grep -v '^#' .env | xargs)
fi

# Install dependencies if needed
if ! python3 -c "import fastapi" 2>/dev/null; then
  echo "Installing dependencies..."
  pip install -r backend/requirements.txt
fi

echo "Starting QuestAI V2 backend on http://localhost:8000"
uvicorn backend.api.main:app --host 0.0.0.0 --port 8000 --reload
