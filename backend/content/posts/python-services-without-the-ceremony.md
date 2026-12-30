---
title: Python services without the ceremony
summary: A queue of work that happens to be a python.
answer: Start with one file.
published_at: 2026-04-20
topic: software
program: python
tags: [api, backend, server, simple, queue, software, build]
sample: true
---

The words go here. This one also shows how code looks inside a post:

```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/hello")
def hello(name: str = "world") -> dict[str, str]:
    return {"message": f"Hello, {name}. This line is long on purpose, so you can see it scroll."}
```

Short names such as `app` can sit inside a sentence.
