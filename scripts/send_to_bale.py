#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Send the built TehranYab apps to a Bale messenger bot.

Usage:
  BALE_TOKEN=<bot token>  python3 send_to_bale.py --list          # verify + list chats
  BALE_TOKEN=<bot token>  python3 send_to_bale.py --chat <id>     # send files + caption
  BALE_TOKEN=<bot token>  python3 send_to_bale.py --chat <id> --files a.exe b.apk

Bale Bot API is Telegram-compatible: https://tapi.bale.ai/bot<TOKEN>/<method>
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
import uuid


def call(token, method, data=None, is_json=True):
    url = f"https://tapi.bale.ai/bot{token}/{method}"
    if data is None:
        req = urllib.request.Request(url, method="GET")
    elif is_json:
        req = urllib.request.Request(url, data=json.dumps(data).encode(),
                                     headers={"Content-Type": "application/json"},
                                     method="POST")
    else:
        req = urllib.request.Request(url, data=data, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode())
        except Exception:  # noqa: BLE001
            return {"ok": False, "error_code": e.code}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "description": str(e)}


def upload(token, method, fields, file_field, path):
    """Multipart upload (no external deps)."""
    boundary = uuid.uuid4().hex
    body = []
    for k, v in fields.items():
        body.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
    with open(path, "rb") as f:
        payload = f.read()
    fname = os.path.basename(path)
    body.append((f"--{boundary}\r\nContent-Disposition: form-data; name=\"{file_field}\"; "
                 f"filename=\"{fname}\"\r\nContent-Type: application/octet-stream\r\n\r\n").encode())
    body.append(payload)
    body.append(f"\r\n--{boundary}--\r\n".encode())
    data = b"".join(body)
    req = urllib.request.Request(
        f"https://tapi.bale.ai/bot{token}/{method}", data=data, method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chat", help="target chat id (from --list)")
    ap.add_argument("--list", action="store_true", help="verify token + list recent chats")
    ap.add_argument("--files", nargs="*", default=[
        "/home/z/my-project/download/TehranYab-Portable.exe",
        "/home/z/my-project/download/TehranYab.apk"])
    ap.add_argument("--caption", default=None)
    a = ap.parse_args()

    token = os.environ.get("BALE_TOKEN") or os.environ.get("BALE_BOT_TOKEN")
    if not token:
        sys.exit("Set BALE_TOKEN env var (bot token of @akharinbarnamebot).")

    me = call(token, "getMe")
    if not me.get("ok"):
        sys.exit(f"Token invalid: {me}")
    print("✓ bot:", me["result"].get("username"), "—", me["result"].get("first_name"))

    if a.list or not a.chat:
        upd = call(token, "getUpdates")
        chats = {}
        for u in (upd.get("result") or []):
            for k in ("message", "channel_post", "edited_message"):
                m = u.get(k)
                if m:
                    c = m["chat"]
                    chats[c["id"]] = (c.get("username") or c.get("title") or
                                      (c.get("first_name", "") + " " + c.get("last_name", "")).strip())
        if not chats:
            print("No chats found — send /start to the bot first, then rerun.")
        for cid, name in chats.items():
            print(f"  chat_id {cid}  ←  {name}")
        if not a.chat:
            print("\n(re-run with --chat <id> to deliver files)")
        return

    cap = a.caption or ("🚀 تهران‌یاب — مسیریاب آفلاین مترو و اتوبوس تهران\n\n"
                        "🪟 TehranYab-Portable.exe — ویندوز (بدون نصب)\n"
                        "📱 TehranYab.apk — اندروید\n\n"
                        "هر دو کاملاً آفلاین اجرا می‌شوند؛ اینترنت فقط برای دکمه «⏱ زنده» لازم است.")
    msg = call(token, "sendMessage", {"chat_id": a.chat, "text": cap})
    print("sendMessage:", "ok" if msg.get("ok") else msg)

    for f in a.files:
        if not os.path.exists(f):
            print("missing file:", f)
            continue
        mb = os.path.getsize(f) / 1e6
        print(f"sending {os.path.basename(f)} ({mb:.1f} MB) ...")
        r = upload(token, "sendDocument", {"chat_id": a.chat, "caption": os.path.basename(f)},
                   "document", f)
        print("  →", "ok" if r.get("ok") else r)


if __name__ == "__main__":
    main()
