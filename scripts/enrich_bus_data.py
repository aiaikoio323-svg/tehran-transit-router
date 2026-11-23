#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Enrich bus routes with real timetable data (first/last/headway per day-type)
from BusETA API, and calibrate inter-station bus speed from DurationToNextBusStops."""
import json
ROOT = Path(__file__).resolve().parent.parent
import math
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

BASE = "https://application2.irantracking.com/modsapi/api/PublicTransport"
HDRS = {"Content-Type": "application/json", "Accept": "application/json"}
DUMP = str(ROOT / "data" / "bus_routes_stations_600d_2026-11-21.json")
OUT_TT = str(ROOT / "data" / "bus_timetables.json")
OUT_SPD = str(ROOT / "data" / "bus_speed_calibration.json")


def call(path, payload, retries=2):
    body = json.dumps(payload).encode()
    for i in range(retries + 1):
        try:
            req = urllib.request.Request(f"{BASE}/{path}", data=body, method="POST", headers=HDRS)
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read().decode() or "null")
        except Exception:  # noqa: BLE001
            if i == retries:
                return None
            time.sleep(1.2 * (i + 1))


def hm(t):
    return datetime.strptime(t, "%H:%M")


def summarize(times):
    if not times:
        return None
    ts = sorted(hm(t) for t in times)
    gaps = [(b - a).seconds for a, b in zip(ts, ts[1:]) if (b - a).seconds > 0]
    gaps.sort()
    median_gap = gaps[len(gaps) // 2] if gaps else 900
    return {"first": ts[0].strftime("%H:%M"), "last": ts[-1].strftime("%H:%M"),
            "trains": len(ts), "median_gap_min": round(median_gap / 60)}


def main():
    dump = json.load(open(DUMP))
    routes = dump["Routes"]
    rs = dump["RouteStations"]
    stations = {s["StationCode"]: s for s in dump["Stations"]}

    # first station (order=1) per route
    first_station = {}
    for r in rs:
        if r.get("StationOrder") == 1:
            first_station[r["RouteID"]] = r["StationCode"]
    station_by_order = {}
    for r in rs:
        station_by_order.setdefault(r["RouteID"], []).append((r["StationOrder"], r["StationCode"]))
    for k in station_by_order:
        station_by_order[k].sort()

    def fetch_tt(route):
        rid = route["RouteID"]
        st = first_station.get(rid)
        if not st:
            return rid, None
        resp = call("BusStationStaticTimeTable",
                    {"StationCode": st, "Route": {"RouteCode": route["RouteCode"],
                                                  "Direction": route["Direction"]}})
        if not isinstance(resp, dict) or "Normal" not in resp:
            return rid, None
        out = {}
        for key, day in (("Normal", "normal"), ("HalfHoliday", "half_holiday"), ("Holiday", "holiday")):
            times = [x.get("StaticTime") for x in (resp.get(key) or []) if x.get("StaticTime")]
            s = summarize(times)
            if s:
                out[day] = s
        return rid, out or None

    print(f"fetching timetables for {len(routes)} routes ...")
    results = {}
    with ThreadPoolExecutor(max_workers=6) as ex:
        for i, (rid, tt) in enumerate(ex.map(fetch_tt, routes), 1):
            if tt:
                results[rid] = tt
            if i % 60 == 0:
                print(f"  {i}/{len(routes)} done, {len(results)} with timetables")
    json.dump(results, open(OUT_TT, "w"), ensure_ascii=False)
    print("timetables:", len(results), "->", OUT_TT)

    # ---- speed calibration on a sample of routes ----
    def haversine(a, b):
        r = 6371000
        p1, p2 = math.radians(a[0]), math.radians(b[0])
        dp = p2 - p1
        dl = math.radians(b[1] - a[1])
        return 2 * r * math.asin(math.sqrt(
            math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))

    sample = routes[::15][:25]
    segs = []
    for route in sample:
        rid = route["RouteID"]
        order = station_by_order.get(rid, [])
        resp = call("DurationToNextBusStops",
                    {"StationCode": order[0][1] if order else None,
                     "Route": {"RouteCode": route["RouteCode"]}})
        if not isinstance(resp, list):
            continue
        by_code = {x.get("BusStopCode"): x for x in resp}
        for (o1, s1), (o2, s2) in zip(order, order[1:]):
            d = by_code.get(str(s1))
            if not d or s1 not in stations or s2 not in stations:
                continue
            a = (stations[s1]["Latitude"], stations[s1]["Longitude"])
            b = (stations[s2]["Latitude"], stations[s2]["Longitude"])
            dist = haversine(a, b)
            dur = d.get("DurationToNext")
            if dist > 50 and dur and dur > 10:
                segs.append({"dist_m": round(dist), "dur_s": dur,
                             "kmh": round(dist / dur * 3.6, 1)})
    if segs:
        speeds = sorted(s["kmh"] for s in segs)
        stats = {"segments": len(segs),
                 "median_kmh": speeds[len(speeds)//2],
                 "p25_kmh": speeds[len(speeds)//4],
                 "p75_kmh": speeds[3*len(speeds)//4],
                 "mean_kmh": round(sum(speeds)/len(speeds), 1)}
        json.dump({"stats": stats, "segments": segs}, open(OUT_SPD, "w"), ensure_ascii=False)
        print("speed calibration:", stats)


if __name__ == "__main__":
    main()
