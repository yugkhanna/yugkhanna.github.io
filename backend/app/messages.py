"""Emails a visitor's message to Yug through Resend. Nothing is stored or logged here."""

import json
import os
import time
from collections import deque
from ipaddress import IPv6Address, ip_address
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
MAX_FROM_EVERYONE = 50


def get_network(address: str) -> str:
    """One IPv6 connection has a whole /64 of addresses to pick from, so those count as one."""
    try:
        ip = ip_address(address)
    except ValueError:
        return address
    return str(int(ip) >> 64) if isinstance(ip, IPv6Address) else address


class Limit:
    """Counts recent messages by address, in memory only."""

    def __init__(self) -> None:
        self._recent: deque[tuple[float, str]] = deque()
        self._lock = Lock()

    def allows(self, visitor: str) -> bool:
        visitor = get_network(visitor)
        now = time.monotonic()
        with self._lock:
            while self._recent and self._recent[0][0] <= now - WINDOW_SECONDS:
                self._recent.popleft()
            from_visitor = sum(address == visitor for _, address in self._recent)
            if from_visitor >= MAX_FROM_ONE_VISITOR or len(self._recent) >= MAX_FROM_EVERYONE:
                return False
            self._recent.append((now, visitor))
            return True

    def forget(self, visitor: str) -> None:
        """Gives back the latest message of a visitor, for when it couldn't be sent."""
        network = get_network(visitor)
        with self._lock:
            for entry in reversed(self._recent):
                if entry[1] == network:
                    self._recent.remove(entry)
                    return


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
                "text": f"{message.message}\n\n"
                f"Name: {message.name or 'not given'}\n"
                f"Email: {message.email}\n\n"
                "Reply to this email to answer.",
            }
        ).encode(),
    )
    try:
        with urlopen(request, timeout=TIMEOUT_SECONDS):
            pass
    except (URLError, TimeoutError) as error:
        raise MessageError from error
