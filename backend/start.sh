#!/bin/bash
# QuestAI V2 Backend — quick start script
# Run from: questai-v2/backend/

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== QuestAI V2 Backend Startup ==="

# 1. Check for .env
if [ ! -f "$SCRIPT_DIR/.env" ]; then
  echo "[setup] Copying .env.example → .env"
  cp "$SCRIPT_DIR/.env.example" "$SCRIPT_DIR/.env"
  echo "[setup] ✓ Created .env — edit OPENAI_API_KEY before running pipeline"
fi

# 2. Start Postgres via Docker Compose (if Docker available)
if command -v docker &> /dev/null; then
  echo "[db] Starting PostgreSQL + pgvector via Docker..."
  cd "$SCRIPT_DIR"
  docker compose up -d
  echo "[db] ✓ PostgreSQL running on localhost:5432"
  sleep 2
else
  echo "[db] Docker not found — assuming PostgreSQL is already running."
  echo "     Install Docker Desktop: https://www.docker.com/products/docker-desktop/"
fi

# 3. Install Python deps
echo "[deps] Installing Python dependencies..."
pip3 install -r "$SCRIPT_DIR/requirements.txt" -q

# 4. Start uvicorn
echo "[api] Starting FastAPI server on http://localhost:8000"
echo "      API docs: http://localhost:8000/docs"
echo ""
cd "$PROJECT_DIR"
python3 -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
