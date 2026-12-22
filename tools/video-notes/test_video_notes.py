"""Run with:  uv run pytest"""

import pytest

import video_notes


@pytest.mark.parametrize(
    ("raw", "label"),
    [
        ("https://www.instagram.com/reel/AbC_1-2/?igsh=xyz", "instagram-com"),
        ("https://www.youtube.com/watch?v=abc", "youtube-com"),
        ("youtu.be/abc", "youtu-be"),
        ("https://example.com/clip.mp4", "example-com"),
    ],
)
def test_links_from_any_site_are_accepted(raw, label, monkeypatch):
    monkeypatch.setattr(video_notes, "is_public", lambda host: True)
    url, found = video_notes.clean_url(raw)
    assert url.endswith(raw)
    assert found == label


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "hello",
        "file:///etc/passwd",
        "ftp://example.com/a.mp4",
        "http://localhost:8765/",
        "http://127.0.0.1/a.mp4",
        "http://192.168.1.1/a.mp4",
        "http://169.254.169.254/latest",
        "http://[::1]/a",
    ],
)
def test_other_links_are_refused(raw):
    with pytest.raises(video_notes.UserError):
        video_notes.clean_url(raw)


def test_text_already_on_screen_is_not_repeated():
    flat = [10] * 576
    frames = [
        {"t": 0, "sig": flat, "lines": ["Three tools"]},
        {"t": 2, "sig": flat, "lines": ["Three tools"]},
        {"t": 4, "sig": flat, "lines": ["Three tools", "npx playwright install"]},
    ]
    shots = video_notes.choose_shots(frames)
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
    assert video_notes.choose_shots(frames)[1]["lines"] == ["Planmodefirst"]


def test_notes_hold_every_part():
    notes = video_notes.build_notes(
        {
            "url": "https://www.instagram.com/reel/A/",
            "creator": "Sam",
            "caption": "Try this",
            "seconds": 65,
            "has_audio": True,
        },
        [{"t": 3, "text": "Use plan mode."}],
        [{"t": 4, "lines": ["Plan mode"]}],
        [{"n": 1, "t": 4, "file": "01-0m04s.jpg"}],
    )
    for part in (
        "Creator: Sam",
        "Length: 1:05",
        "Try this",
        "[0:03] Use plan mode.",
        "[0:04] Plan mode",
        "01-0m04s.jpg",
    ):
        assert part in notes


@pytest.mark.parametrize(
    ("scores", "guess"),
    [
        ((0.02, -0.2, 1.3), False),  # clear speech
        ((0.55, -0.87, 1.27), True),  # mumbling: a different guess on every run
        ((0.7, -0.31, 0.87), True),  # an invented subtitle credit
        ((0.1, -0.7, 4.26), True),  # the same words over and over
    ],
)
def test_guesses_are_spotted(scores, guess):
    assert video_notes.is_guess(*scores) is guess
