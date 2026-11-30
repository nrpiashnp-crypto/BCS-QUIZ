# Mac-এর সময়সূচি (দ-১৩১, ৩০/১১/২০২৬)
সব `~/Library/LaunchAgents/com.lyanna.*.plist`। দৈনিক লিয়ানার নিজের কাজ **মোটা**; বাকিগুলো অন্য প্রজেক্টের — শুধু তালিকা, হাত নয়।
মিলিয়ে দেখা: `launchctl list | grep com.lyanna` (৩০/১১ ২২:৪৯-এ মেলানো: ২৩টা চালু; `dainik-pahara` তখনো বসানো হয়নি)।

| launchd নাম | কখন | কী চালায় | কার |
|---|---|---|---|
| **com.lyanna.news** | প্রতি ঘণ্টা (৩৬০০ সে.) + চালুতে | `~/Lyanna-Backup/news-bot/run.sh` (SSD-তে) → `mac_daily.py` (ঘণ্টার হালনাগাদ, দিন বন্ধ, প্রতিবেদন, পরামর্শের সারি) → `mac_jobs.py` → `slots.py flush` (দিনে ৫ খেপ: ৭, ৯, ১৪, ১৮, ২২টা) | দৈনিক লিয়ানা |
| **com.lyanna.dainik-review** | সবসময় চালু | `review_server.py` — অনুমোদন-সারি http://127.0.0.1:8765 (দিনে একবার বার্তা) | দৈনিক লিয়ানা |
| **com.lyanna.dainik-pahara** | ৩০ মিনিটে একবার | `pahara.py` — বটের হৃদস্পন্দন ২ ঘণ্টার বেশি পুরোনো বা অনুমোদন-সারি বন্ধ হলে Mac-এর বার্তা (একবার), ফিরলে একবার | দৈনিক লিয়ানা |
| com.lyanna.chalao | ১২০ সে. | `~/Lyanna-Backup/chalao` জবের সারি | সাধারণ |
| com.lyanna.claude-chalok, claude-chalok-ghonta | মিনিট ৪০ | Claude চালক | সাধারণ |
| com.lyanna.mem-pahara | ১২০ সে. | মেমরি পাহারা | সাধারণ |
| com.lyanna.backup | ১৮০০ সে. | ব্যাকআপ | সাধারণ |
| com.lyanna.fbcollector, fbpathok | ১২০০ সে. / — | ফেসবুক-সংগ্রাহক (শুধু পড়া আমাদের) | LY Data |
| com.lyanna.fe3prosno | ৩৬০০ সে. | প্রশ্ন | LY Data |
| com.lyanna.firecrawl, whisper-pahara (৯০০) | — | স্থানীয় টুল | সাধারণ |
| com.lyanna.gdrive-firstcopy, namano-dhara (১৮০০) | — | নামানো | সাধারণ |
| com.lyanna.gemini-viva | ১৪:৩০ | ভাইভা (স্ক্রিপ্ট `~/Downloads`-এ) | অন্য |
| com.lyanna.image/video/music-watch | — | মিডিয়া | LY Video |
| com.lyanna.jobs-bot | — | পুরোনো নিয়োগ-বট (এখন নিয়োগ চলে `news`-এর ভেতরে `mac_jobs.py`) | পুরোনো |
| com.lyanna.office.screen, office.sokal | — | AI অফিস | অন্য |
| com.lyanna.jagoe | সবসময় | `caffeinate` | সাধারণ |
| com.lyanna.osi4-pahara (৬০০), remind-sources (২৭০০) | — | পাহারা/মনে করানো | অন্য |

(`fbpathok` ২২:৪৯-এ শেষ-কোড -১৫ দেখাচ্ছিল — LY Data-র, আমাদের নয়।)

## হৃদস্পন্দন
- `run.sh` প্রতি খেপের শুরুতে লেখে `/Volumes/LyannaKaj/lyanna-news/logs/heartbeat/news`; না থাকলে পাহারা `news-bot/news-bot.log`-এর বদলের সময় দেখে।
- পাহারা নিজে লেখে `logs/heartbeat/pahara`; অবস্থা `logs/pahara.json`, বার্তার খাতা `logs/pahara.log`।
- `python3 scripts/news/mac/pahara.py status` — সব কাজের শেষ স্পন্দন।
