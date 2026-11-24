#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fetch the complete MetroYab dataset (db JSONs + all schedule CSVs).

The site now builds schedule URLs from line metadata:
  /data/schedules/<day>/<lineName>_<terminalNameEn>.csv
So we derive the URL list from the current lines.json + stations.json
(robust against renames), download all, and save under /tmp/myab/
for build_metro_data.py.
"""
import json
import os
from urllib.parse import quote
from urllib.request import Request, urlopen

BASE = "https://metro-yab.ir"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"}
OUT = "/tmp/myab"
DB_FILES = ["stations.json", "lines.json", "holidays.json", "connections.json"]
DAYS = ["saturday_wednesday", "thursday", "friday"]


def getbin(url):
    with urlopen(Request(url, headers=UA), timeout=30) as r:
        return r.read()


def main():
    os.makedirs(f"{OUT}/db", exist_ok=True)
    # 1. db files
    for f in DB_FILES:
        try:
            data = getbin(f"{BASE}/data/db/{f}")
            open(f"{OUT}/db/{f}", "wb").write(data)
            print("db:", f, len(data), "B")
        except Exception as e:  # noqa: BLE001
            print("FAIL db", f, e)
    stations = json.load(open(f"{OUT}/db/stations.json", encoding="utf-8"))
    lines = json.load(open(f"{OUT}/db/lines.json", encoding="utf-8"))
    st_en = {s["id"]: s.get("name_en", "") for s in stations}

    # 2. schedule paths from line metadata
    paths = []
    for L in lines:
        for term in (L["first_station"], L["last_station"]):
            en = st_en.get(term, "")
            if en:
                for day in DAYS:
                    paths.append(f"{day}/{L['name']}_{en}.csv")
    print(f"schedule urls to try: {len(paths)}")

    # 3. download
    ok = fail = 0
    for rel in paths:
        out = f"{OUT}/schedules/{rel}"
        os.makedirs(os.path.dirname(out), exist_ok=True)
        try:
            data = getbin(f"{BASE}/data/schedules/" + quote(rel))
            if data[:15].startswith(b"<!doctype html>"):
                raise ValueError("404 html")
            open(out, "wb").write(data)
            ok += 1
        except Exception:  # noqa: BLE001
            fail += 1
    print(f"schedules ok={ok} fail={fail}")
    with open(f"{OUT}/sched_paths.txt", "w") as f:
        f.write("\n".join(f"/data/schedules/{p}" for p in paths))
    if ok < 30:
        raise SystemExit("too few schedules fetched — site changed?")


if __name__ == "__main__":
    main()
