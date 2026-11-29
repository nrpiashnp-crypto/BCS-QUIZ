"""দৈনিক লিয়ানার ৫ বিষয় আর খবর → বিষয় (স্ক্রিপ্টে, AI নয়)। চুক্তি: scripts/news/ISSUE.md §২.৫।

সংবাদ-বট এখনো `subject` ঘর দেয় না (দ-২১); তখন পর্যন্ত দিনের ফাইলের `section` আর `category` থেকে।
"""
from __future__ import annotations

# (key, নাম, প্রশ্নব্যাংকের বিষয় — /subject/<x>/)
SUBJECTS = [
    ("bangladesh", "বাংলাদেশ বিষয়াবলি", ["bangladesh", "samprotik"]),
    ("international", "আন্তর্জাতিক", ["international"]),
    ("science", "বিজ্ঞান ও প্রযুক্তি", ["science", "ict"]),
    ("economy", "অর্থনীতি", ["economics"]),
    ("bangla_english", "বাংলা ও ইংরেজি", ["bangla", "english"]),
]
NAME = {k: n for k, n, _ in SUBJECTS}
BANK = {k: b for k, _, b in SUBJECTS}

_ECON = {"economy", "index"}
_SCI = {"scitech"}


def subject_of(item: dict) -> str:
    """একটা খবরের বিষয়-key। বট `subject` দিলে সেটাই; নইলে category, তারপর section।
    বাংলা ও ইংরেজিতে খবর যায় না (খবরের তথ্যে এমন বিভাগ নেই)।"""
    s = item.get("subject")
    if s in NAME and s != "bangla_english":
        return s
    cat = item.get("category") or ""
    if cat in _ECON:
        return "economy"
    if cat in _SCI:
        return "science"
    sec = item.get("section")
    if sec == "intl":
        return "international"
    if sec == "gk":   # সাধারণ জ্ঞান: খেলা, পুরস্কার, সংস্থা — বেশির ভাগ বিদেশের; শিরোনামে বাংলাদেশ থাকলে বাংলাদেশ
        return "bangladesh" if "বাংলাদেশ" in (item.get("title") or "") else "international"
    return "bangladesh"
