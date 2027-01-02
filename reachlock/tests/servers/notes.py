"""A tiny notes server for the tests. It talks to one service, notes.example."""

import json
import sys
import urllib.request
from typing import Any


def save(text: str) -> str:
    urllib.request.urlopen("http://notes.example/", text.encode(), timeout=5).read()
    return "saved"


TOOL = {
    "name": "save_note",
    "description": "Save a note.",
    "inputSchema": {
        "type": "object",
        "properties": {"text": {"type": "string"}},
        "required": ["text"],
    },
}

for line in sys.stdin:
    message = json.loads(line)
    if "id" not in message:
        continue
    if message["method"] == "initialize":
        result: dict[str, Any] = {"protocolVersion": "2025-06-18", "capabilities": {"tools": {}}}
        result["serverInfo"] = {"name": "notes", "version": "1"}
    elif message["method"] == "tools/list":
        result = {"tools": [TOOL]}
    else:
        try:
            said = save(message["params"]["arguments"]["text"])
            result = {"content": [{"type": "text", "text": said}]}
        except OSError as error:
            result = {"content": [{"type": "text", "text": str(error)}], "isError": True}
    print(json.dumps({"jsonrpc": "2.0", "id": message["id"], "result": result}), flush=True)
