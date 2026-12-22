# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["pytest"]
# ///
"""Run with:  uv run test_app.py"""

import sys
from pathlib import Path

import pytest

import app


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("https://www.instagram.com/reel/AbC_1-2/?igsh=xyz", "https://www.instagram.com/reel/AbC_1-2/"),
        ("instagram.com/reels/AbC/", "https://www.instagram.com/reel/AbC/"),
        ("https://www.instagram.com/some.creator/reel/AbC/", "https://www.instagram.com/reel/AbC/"),
        ("https://www.instagram.com/p/AbC/", "https://www.instagram.com/p/AbC/"),
        ("https://www.instagram.com/share/reel/AbC", "https://www.instagram.com/share/reel/AbC"),
    ],
)
def test_reel_links_are_cleaned(raw, expected):
    assert app.clean_reel_url(raw)[0] == expected


@pytest.mark.parametrize(
    "raw",
    ["", "https://example.com/reel/AbC/", "https://instagram.com.evil.com/reel/AbC/",
     "https://www.instagram.com/some.creator/", "http://127.0.0.1/reel/AbC", "file:///etc/passwd"],
)
def test_other_links_are_refused(raw):
    with pytest.raises(app.UserError):
        app.clean_reel_url(raw)


def test_text_already_on_screen_is_not_repeated():
    flat = [10] * 576
    frames = [
        {"t": 0, "sig": flat, "lines": ["Three tools"]},
        {"t": 2, "sig": flat, "lines": ["Three tools"]},
        {"t": 4, "sig": flat, "lines": ["Three tools", "npx playwright install"]},
    ]
    shots = app.choose_shots(frames)
    assert [(s["t"], s["lines"]) for s in shots] == [
        (0, ["Three tools"]),
        (4, ["npx playwright install"]),
    ]


def test_a_line_read_without_spaces_still_counts_as_new():
    flat = [10] * 576
    frames = [
        {"t": 0, "sig": flat, "lines": ["Three tools"]},
        {"t": 2, "sig": flat, "lines": ["Threetools", "Planmodefirst"]},
    ]
    assert app.choose_shots(frames)[1]["lines"] == ["Planmodefirst"]


def test_notes_hold_every_part():
    notes = app.build_notes(
        {"url": "https://www.instagram.com/reel/A/", "creator": "Sam", "caption": "Try this", "seconds": 65, "has_audio": True},
        [{"t": 3, "text": "Use plan mode."}],
        [{"t": 4, "lines": ["Plan mode"]}],
        [{"n": 1, "t": 4, "file": "01-0m04s.jpg"}],
        Path("/notes"),
    )
    for part in ("Creator: Sam", "Length: 1:05", "Try this", "[0:03] Use plan mode.", "[0:04] Plan mode", "01-0m04s.jpg"):
        assert part in notes


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q", "-p", "no:cacheprovider"]))
