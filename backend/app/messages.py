"""Emails a visitor's message to Yug through Resend. Nothing is stored or logged here."""

import json
import os
import time
from collections import deque
from threading import Lock
from urllib.error import URLError
from urllib.request import Request, urlopen

from app.models import Profile, VisitorMessage

RESEND_URL = "https://api.resend.com/emails"
# Resend's shared address. Without a domain of its own, an account can use it to email its owner,
# and nobody else.
DEFAULT_SENDER = "Your website <onboarding@resend.dev>"
TIMEOUT_SECONDS = 10


# Each running copy of the back end counts for itself, so these slow a script down but don't
# replace a rate limit in Vercel's firewall.
WINDOW_SECONDS = 3600
MAX_FROM_ONE_VISITOR = 5
MAX_FROM_EVERYONE = 20


class Limit:
    """Counts recent messages by address, in memory only."""

    def __init__(self) -> None:
        self._recent: deque[tuple[float, str]] = deque()
        self._lock = Lock()

    def allows(self, visitor: str) -> bool:
        now = time.monotonic()
        with self._lock:
            while self._recent and self._recent[0][0] <= now - WINDOW_SECONDS:
                self._recent.popleft()
            from_visitor = sum(address == visitor for _, address in self._recent)
            if from_visitor >= MAX_FROM_ONE_VISITOR or len(self._recent) >= MAX_FROM_EVERYONE:
                return False
            self._recent.append((now, visitor))
            return True


limit = Limit()


class MessageError(Exception):
    """The message was not sent."""


def get_key() -> str:
    return os.environ.get("RESEND_API_KEY", "").strip()


def can_send() -> bool:
    return bool(get_key())


def get_recipient(profile: Profile) -> str | None:
    """The address behind the site's own email link."""
    for link in profile.links:
        if link.url.startswith("mailto:"):
            return link.url.removeprefix("mailto:")
    return None


def send(message: VisitorMessage, recipient: str) -> None:
    sender = f"{message.name} <{message.email}>" if message.name else message.email
    request = Request(
        RESEND_URL,
        method="POST",
        headers={
            "Authorization": f"Bearer {get_key()}",
            "Content-Type": "application/json",
            "User-Agent": "website-backend",
        },
        data=json.dumps(
            {
                "from": os.environ.get("MESSAGES_FROM") or DEFAULT_SENDER,
                "to": recipient,
                "reply_to": message.email,
                "subject": "New message from your website",
                "text": f"{message.message}\n\nFrom {sender}. Reply to this email to answer.",
            }
        ).encode(),
    )
    try:
        with urlopen(request, timeout=TIMEOUT_SECONDS):
            pass
    except (URLError, TimeoutError) as error:
        raise MessageError from error
