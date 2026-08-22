"""
parser.py — Analyseur de logs Apache/Nginx (Common & Combined Log Format)

Formats supportés :
- Common Log Format (CLF)
- Combined Log Format (CLF + Referer + User-Agent)

Exemple de ligne (Combined) :
127.0.0.1 - frank [10/Oct/2023:13:55:36 +0000] "GET /apache_pb.gif HTTP/1.0" 200 2326 "http://ref.com" "Mozilla/5.0"
"""

import re
from datetime import datetime
from collections import Counter, defaultdict

# Regex tolérante : capture le Referer et le User-Agent seulement s'ils sont présents (Common vs Combined)
LOG_PATTERN = re.compile(
    r'(?P<ip>\S+) \S+ \S+ \[(?P<datetime>[^\]]+)\] '
    r'"(?P<method>[A-Z]+) (?P<url>\S+) (?P<protocol>[^"]+)" '
    r'(?P<status>\d{3}) (?P<size>\S+)'
    r'(?: "(?P<referer>[^"]*)" "(?P<user_agent>[^"]*)")?'
)

DATE_FORMAT = "%d/%b/%Y:%H:%M:%S %z"

BOT_KEYWORDS = ["bot", "spider", "crawl", "slurp", "curl", "wget", "python-requests"]


class LogParseError(Exception):
    pass


def parse_line(line):
    """Parse une ligne de log. Retourne un dict ou None si la ligne ne correspond pas."""
    match = LOG_PATTERN.match(line.strip())
    if not match:
        return None

    data = match.groupdict()

    try:
        dt = datetime.strptime(data["datetime"], DATE_FORMAT)
    except ValueError:
        dt = None

    size = data["size"]
    size = 0 if size == "-" else int(size)

    return {
        "ip": data["ip"],
        "datetime": dt,
        "raw_datetime": data["datetime"],
        "method": data["method"],
        "url": data["url"],
        "protocol": data["protocol"],
        "status": int(data["status"]),
        "size": size,
        "referer": data.get("referer") or "-",
        "user_agent": data.get("user_agent") or "-",
    }


def is_bot(user_agent):
    ua = (user_agent or "").lower()
    return any(kw in ua for kw in BOT_KEYWORDS)


def analyze(text):
    """Analyse un bloc de texte de logs et retourne toutes les statistiques agrégées."""
    entries = []
    malformed = 0

    for line in text.splitlines():
        if not line.strip():
            continue
        parsed = parse_line(line)
        if parsed is None:
            malformed += 1
            continue
        entries.append(parsed)

    if not entries:
        return {
            "total_lines": malformed,
            "parsed_count": 0,
            "malformed_count": malformed,
            "error": "Aucune ligne n'a pu être analysée. Vérifie que le fichier est au format Apache/Nginx (Common ou Combined Log Format).",
        }

    total = len(entries)

    status_counter = Counter(e["status"] for e in entries)
    status_class_counter = Counter(f"{e['status'] // 100}xx" for e in entries)

    ip_counter = Counter(e["ip"] for e in entries)
    url_counter = Counter(e["url"] for e in entries)
    method_counter = Counter(e["method"] for e in entries)
    referer_counter = Counter(
        e["referer"] for e in entries if e["referer"] not in ("-", "")
    )
    ua_counter = Counter(
        e["user_agent"] for e in entries if e["user_agent"] not in ("-", "")
    )

    bot_hits = sum(1 for e in entries if is_bot(e["user_agent"]))

    total_bandwidth = sum(e["size"] for e in entries)

    error_entries = [e for e in entries if e["status"] >= 400]
    error_urls = Counter(e["url"] for e in error_entries)

    # Traffic dans le temps (par heure)
    hourly = defaultdict(int)
    valid_dates = [e for e in entries if e["datetime"] is not None]
    for e in valid_dates:
        key = e["datetime"].strftime("%Y-%m-%d %H:00")
        hourly[key] += 1
    hourly_sorted = dict(sorted(hourly.items()))

    date_range = None
    if valid_dates:
        dts = [e["datetime"] for e in valid_dates]
        date_range = {
            "start": min(dts).strftime("%d/%m/%Y %H:%M:%S"),
            "end": max(dts).strftime("%d/%m/%Y %H:%M:%S"),
        }

    # Slowest / heaviest requests (par taille, proxy de "coûteux")
    heaviest = sorted(entries, key=lambda e: e["size"], reverse=True)[:10]

    recent = entries[-25:][::-1]

    return {
        "total_lines": total + malformed,
        "parsed_count": total,
        "malformed_count": malformed,
        "date_range": date_range,
        "total_bandwidth": total_bandwidth,
        "total_bandwidth_mb": round(total_bandwidth / (1024 * 1024), 2),
        "unique_ips": len(ip_counter),
        "unique_urls": len(url_counter),
        "bot_hits": bot_hits,
        "bot_ratio": round(100 * bot_hits / total, 1) if total else 0,
        "status_counter": dict(status_counter.most_common()),
        "status_class_counter": dict(sorted(status_class_counter.items())),
        "top_ips": ip_counter.most_common(10),
        "top_urls": url_counter.most_common(10),
        "top_methods": method_counter.most_common(),
        "top_referers": referer_counter.most_common(10),
        "top_user_agents": ua_counter.most_common(8),
        "error_count": len(error_entries),
        "error_rate": round(100 * len(error_entries) / total, 1) if total else 0,
        "top_error_urls": error_urls.most_common(10),
        "hourly_traffic": hourly_sorted,
        "heaviest_requests": [
            {"url": e["url"], "size": e["size"], "status": e["status"], "ip": e["ip"]}
            for e in heaviest
        ],
        "recent_entries": [
            {
                "ip": e["ip"],
                "datetime": e["raw_datetime"],
                "method": e["method"],
                "url": e["url"],
                "status": e["status"],
                "size": e["size"],
            }
            for e in recent
        ],
    }
