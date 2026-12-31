"""Emails a visitor's message to Yug through Resend. Nothing is stored or logged here."""

import json
import os
from urllib.error import URLError
from urllib.request import Request, urlopen

from app.models import Profile, VisitorMessage

RESEND_URL = "https://api.resend.com/emails"
# Resend's shared address. Without a domain of its own, an account can use it to email its owner,
# and nobody else.
DEFAULT_SENDER = "Your website <onboarding@resend.dev>"
TIMEOUT_SECONDS = 10


class MessageError(Exception):
    """The message was not sent."""


def can_send() -> bool:
    return bool(os.environ.get("RESEND_API_KEY"))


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
            "Authorization": f"Bearer {os.environ['RESEND_API_KEY']}",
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
