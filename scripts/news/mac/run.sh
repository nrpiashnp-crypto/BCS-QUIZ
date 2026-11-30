#!/bin/bash
# launchd প্রতি ঘণ্টায় এটা চালায় (~/Library/LaunchAgents/com.lyanna.news.plist)। কাজ: scripts/news/mac/mac_daily.py
# দ-১০৪ (৩০/১১/২০২৬): বটের ফোল্ডার এখন কাজের SSD-তে (/Volumes/LyannaKaj/lyanna-news/news-bot);
# ~/Lyanna-Backup/news-bot তার সিমলিংক। SSD লাগানো না থাকলে বট থামে, ভেতরের ডিস্কে নতুন কপি বানায় না।
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
BOT="${LYANNA_NEWS_BOT:-$HOME/Lyanna-Backup/news-bot}"
if [ ! -d "$BOT/" ]; then
  echo "$(date '+%Y-%m-%d %H:%M:%S') SSD লাগানো নেই ($BOT পাওয়া গেল না), খবরের বট থামা" >> "$HOME/Lyanna-Backup/news-bot-ssd.log"
  osascript -e 'display notification "SSD (LyannaKaj) লাগানো নেই, খবরের বট থামা" with title "দৈনিক লিয়ানা"' 2>/dev/null
  exit 0
fi
LOG="$BOT/news-bot.log"
exec >>"$LOG" 2>&1
# দ-১৩১: হৃদস্পন্দন (pahara.py ২ ঘণ্টা না পেলে বার্তা দেয়)
HB="$(dirname "$(cd "$BOT" 2>/dev/null && pwd -P)")/logs/heartbeat"   # সিমলিংক পেরিয়ে SSD-র lyanna-news/logs
mkdir -p "$HB" 2>/dev/null && date '+%Y-%m-%dT%H:%M:%S' > "$HB/news"
if [ ! -d "$BOT/BCS-QUIZ/.git" ]; then
  case "$(cd "$BOT" && pwd -P)" in
    /Volumes/*) git clone -q --depth 20 https://github.com/nrpiashnp-crypto/BCS-QUIZ.git "$BOT/BCS-QUIZ" || exit 1 ;;
    *) echo "$(date '+%Y-%m-%d %H:%M:%S') BCS-QUIZ নেই আর বট SSD-তে নয়; ভেতরের ডিস্কে ক্লোন নয়, থামা"; exit 1 ;;
  esac
fi
# বটের আলাদা রাস্তা (PIASH, ২০২৬-১১-১৫; scripts/bot_lane.py): বটের কপি প্রতি খেপে GitHub-এর সর্বশেষ main-এ ফেরে,
# আর প্রকাশের সময় শুধু news/ আর circular/ GitHub-এ যায়।
# কাজ চলার সময় Mac ঘুমাবে না (caffeinate), শেষ হলে আবার স্বাভাবিক
# দ-১০৭: push শুধু শেষে খেপ-ফটক দিয়ে (খবর + নিয়োগ মিলে এক খেপে এক push)
export LYANNA_NEWS_BOT="$BOT"
[ -f "$BOT/BCS-QUIZ/scripts/news/mac/slots.py" ] && export LYANNA_SLOTS_BY_RUNSH=1
caffeinate -i python3 "$BOT/BCS-QUIZ/scripts/news/mac/mac_daily.py"
# নিয়োগ বিজ্ঞপ্তির বট (দিনে তিন খেপ; খেপের সময় না হলে সঙ্গে সঙ্গে ফেরে)
if [ -f "$BOT/BCS-QUIZ/scripts/jobs/mac_jobs.py" ]; then
  caffeinate -i python3 "$BOT/BCS-QUIZ/scripts/jobs/mac_jobs.py" >>"$BOT/jobs.log" 2>&1
fi
if [ "${LYANNA_SLOTS_BY_RUNSH:-}" = "1" ]; then
  caffeinate -i python3 "$BOT/BCS-QUIZ/scripts/news/mac/slots.py" flush
fi
tail -n 3000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
