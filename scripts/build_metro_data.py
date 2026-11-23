#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build consolidated Tehran-metro dataset from MetroYab data (updated 1405).

Outputs /tmp/metro_consolidated.json:
  stations: [{id, name, name_en, lat, lon, address, is_transfer, facilities[], lines[]}]
  connections: [{line, st1, st2, time}]
  lines: [{id, name, number, first_station, last_station}]
  timetables: {"sat_wed"|"thu"|"fri": {"<csvKey>": {"stations": [...], "trains": [[...]]}}}
  working_hours: {"sat_wed"|"thu"|"fri": {"<lineName>": {dir: {first, last, trains}}}}
  holidays: [{date, description}]
  line_colors: {line_number: color}   (from Metrino dataset where available)
"""
import csv
import glob
import io
import json
ROOT = Path(__file__).resolve().parent.parent
import os
from datetime import datetime

SRC = "/tmp/myab"
OUT = str(ROOT / "data" / "metro_consolidated.json")

DAY_MAP = {"saturday_wednesday": "sat_wed", "thursday": "thu", "friday": "fri"}

# ---------- stations / connections / lines / holidays ----------
stations = json.load(open(f"{SRC}/db/stations.json", encoding="utf-8"))
connections = json.load(open(f"{SRC}/db/connections.json", encoding="utf-8"))
lines = json.load(open(f"{SRC}/db/lines.json", encoding="utf-8"))
holidays = json.load(open(f"{SRC}/db/holidays.json", encoding="utf-8"))

# station -> lines map from connections
st_lines = {}
for c in connections:
    st_lines.setdefault(c["st1"], set()).add(c["line"])
    st_lines.setdefault(c["st2"], set()).add(c["line"])

# line colors keyed by line name (l1, l2, ...)
line_colors = {}
LINE_NUM = {"l1": 1, "l1w": 1, "l2": 2, "l3": 3, "l4": 4, "l4s": 4, "l5": 5, "l5w": 5, "l6": 6, "l7": 7}
KNOWN = {1: "#E0001F", 2: "#0A7D7B", 3: "#007BC2", 4: "#F0A80E", 5: "#8A4FBF", 6: "#E96E9A", 7: "#6C6C6C"}
for ln in LINE_NUM:
    line_colors[ln] = KNOWN[LINE_NUM[ln]]

# ---------- timetable CSVs ----------
timetables = {}
working = {}
for path in sorted(glob.glob(f"{SRC}/schedules/*/*.csv")):
    day_dir = os.path.basename(os.path.dirname(path))
    day = DAY_MAP.get(day_dir)
    if not day:
        continue
    fname = os.path.basename(path)[:-4]          # e.g. l1_Tajrish
    line_name, dest = fname.split("_", 1)
    rows = list(csv.reader(io.StringIO(open(path, encoding="utf-8-sig").read())))
    if not rows or not rows[0]:
        continue
    stops = rows[0]
    trains = []
    for r in rows[1:]:
        if any(c.strip() for c in r):
            trains.append(r)
    timetables.setdefault(day, {})[fname] = {
        "line": line_name, "dest": dest, "stations": stops, "trains": trains,
    }
    # working hours summary (first/last non-empty time overall)
    def parse(t):
        try:
            return datetime.strptime(t.strip(), "%H:%M")
        except ValueError:
            return None
    all_times = [parse(c) for r in trains for c in r if c.strip()]
    all_times = [t for t in all_times if t]
    if all_times:
        working.setdefault(day, {}).setdefault(line_name, {})[dest] = {
            "first": min(all_times).strftime("%H:%M"),
            "last": max(all_times).strftime("%H:%M"),
            "trains": len(trains),
        }

# ---------- station lines list ----------
out_stations = []
for s in stations:
    out_stations.append({
        "id": s["id"], "name": s["name"], "name_en": s.get("name_en", ""),
        "lat": s["lat"], "lon": s["lon"], "address": s.get("address", ""),
        "is_transfer": s.get("is_transfer", False),
        "facilities": s.get("facilities", []),
        "lines": sorted(st_lines.get(s["id"], [])),
    })

data = {
    "stations": out_stations,
    "connections": connections,
    "lines": lines,
    "timetables": timetables,
    "working_hours": working,
    "holidays": holidays,
    "line_colors": line_colors,
    "source": "metro-yab.ir/data/db + data/schedules (updated 1405-02-14)",
}
json.dump(data, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
print("stations:", len(out_stations), "| connections:", len(connections),
      "| lines:", len(lines), "| holidays:", len(holidays))
for day, by in working.items():
    print(f"\n{day}:")
    for ln, dirs in sorted(by.items(), key=lambda x: x[0]):
        for dest, info in dirs.items():
            print(f"  {ln:5s} -> {dest:35s} {info['first']} تا {info['last']}  ({info['trains']} قطار)")
print("\nsaved ->", OUT, os.path.getsize(OUT), "bytes")
