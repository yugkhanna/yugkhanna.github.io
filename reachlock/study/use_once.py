"""Use an MCP server once, as an agent would. Runs inside the box."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from reachlock.mcp import exercise

exercise(sys.argv[1:], {"save_note": [{"text": "Buy milk"}]}, total_seconds=8)
