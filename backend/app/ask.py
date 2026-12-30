"""Matches a question to the blog posts. People and AI agents both come through here.

This compares words, not meaning. Each word of the question scores a post once, by the best
place it was found, and the scores become shares that add up to 1.
"""

import math
import re

from app.models import AskResult, Match, Post

EXACT = 1.4  # in the title or the tags
RELATED = 0.8  # starts the same as a title word or tag, such as "test" and "testing"
IN_BODY = 0.4
MIN_PREFIX = 4

IGNORED_WORDS = frozenset(
    """
    a about an and any are can did do does for from had has have how into is it its me my not of on
    or our should tell that the their them they this to use was were what when where which who why
    will with would you your yug
    """.split()  # noqa: SIM905
)


def words(text: str) -> set[str]:
    """The words worth comparing, with a plural "s" taken off."""
    found = set(re.findall(r"[^\W_]+", text.lower())) - IGNORED_WORDS
    return {
        word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word
        for word in found
        if len(word) > 1
    }


def score_post(terms: set[str], post: Post) -> float:
    headline = words(" ".join([post.title, *post.tags]))
    body = words(f"{post.summary} {post.answer} {post.body_markdown}")
    score = 0.0
    for term in terms:
        if term in headline:
            score += EXACT
        elif any(
            min(len(term), len(word)) >= MIN_PREFIX
            and (word.startswith(term) or term.startswith(word))
            for word in headline
        ):
            score += RELATED
        elif term in body:
            score += IN_BODY
    return score


def ask(question: str, posts: list[Post]) -> AskResult:
    terms = words(question)
    scored = [(score, post) for post in posts if (score := score_post(terms, post)) > 0]
    # Exponentials make a clear winner stand out. Subtracting the best keeps them small.
    best = max((score for score, _ in scored), default=0.0)
    total = sum(math.exp(score - best) for score, _ in scored)
    matches = [
        Match(
            slug=post.slug,
            title=post.title,
            answer=post.answer,
            share=round(math.exp(score - best) / total, 4),
        )
        for score, post in sorted(scored, key=lambda item: item[0], reverse=True)
    ]
    return AskResult(question=question, matches=matches)
