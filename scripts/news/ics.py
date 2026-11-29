"""দৈনিক লিয়ানা: খোলা নিয়োগ বিজ্ঞপ্তির আবেদনের শেষ তারিখ এক ক্যালেন্ডার-ফাইলে (দ-৩২ক)। AI নয়।

`/news/deadlines.ics` — খুললে (বা ক্যালেন্ডারে সাবস্ক্রাইব করলে) প্রতিটা খোলা বিজ্ঞপ্তির শেষ দিন
সারাদিনের ঘটনা হিসেবে আসে, আগের দিন সকালে মনে করায়। উৎস নিয়োগ-বটের `circular/data/*.json`; শুধু যার মূল নোটিশ
আর সাইটের পাতা আছে (সংখ্যার নিয়োগ-ভাগের একই নিয়ম)। ফাইল বদলায় শুধু বিজ্ঞপ্তি বদলালে (DTSTAMP বিজ্ঞপ্তির তোলার দিন)।
"""
from __future__ import annotations

import datetime as dt
from pathlib import Path

from issue import _job_row, bn, circulars

SITE = "https://lyannabooks.com"


def _esc(s: str) -> str:
    return str(s).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r", "").replace("\n", "\\n")


def _fold(line: str) -> str:
    """RFC 5545: লাইন ৭৫ অক্টেটের বেশি হলে ভাঙা (UTF-8 অক্ষর মাঝখানে না কেটে)।"""
    out, cur = [], b""
    for ch in line:
        b = ch.encode("utf-8")
        if len(cur) + len(b) > (75 if not out else 74):
            out.append(cur.decode("utf-8"))
            cur = b""
        cur += b
    out.append(cur.decode("utf-8"))
    return "\r\n ".join(out)


def deadlines(root: Path, today: str) -> list[dict]:
    rows = []
    for c in circulars(root):
        row = _job_row(c)
        if not row or not row["deadline"] or row["deadline"] < today:
            continue
        if not (root / "circular" / c["id"] / "index.html").exists():
            continue
        row["added"] = str(c.get("added") or row["deadline"])[:10]
        rows.append(row)
    return sorted(rows, key=lambda r: (r["deadline"], r["id"]))


def calendar(rows: list[dict]) -> str:
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lyanna Books//Dainik Lyanna//BN", "CALSCALE:GREGORIAN",
         "METHOD:PUBLISH", "X-WR-CALNAME:লিয়ানা: আবেদনের শেষ তারিখ", "X-WR-TIMEZONE:Asia/Dhaka",
         "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H"]
    for r in rows:
        d = dt.date.fromisoformat(r["deadline"])
        stamp = r["added"].replace("-", "") + "T000000Z"
        title = f"আবেদনের শেষ দিন: {r['org']} · {r['post']}" + (f" ({bn(r['posts'])} পদ)" if r["posts"] else "")
        L += ["BEGIN:VEVENT", f"UID:{r['id']}@lyannabooks.com", f"DTSTAMP:{stamp}",
              f"DTSTART;VALUE=DATE:{d:%Y%m%d}", f"DTEND;VALUE=DATE:{d + dt.timedelta(days=1):%Y%m%d}",
              f"SUMMARY:{_esc(title)}", f"URL:{SITE}{r['href']}",
              f"DESCRIPTION:{_esc('বিস্তারিত: ' + SITE + r['href'] + chr(10) + 'মূল নোটিশ: ' + r['notice'])}",
              "TRANSP:TRANSPARENT",
              "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_esc('কাল আবেদনের শেষ দিন: ' + r['org'])}",
              "TRIGGER:-PT15H", "END:VALARM", "END:VEVENT"]
    L.append("END:VCALENDAR")
    return "\r\n".join(_fold(x) for x in L) + "\r\n"
