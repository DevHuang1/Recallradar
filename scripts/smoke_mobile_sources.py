#!/usr/bin/env python3
"""Drive the Expo app to the Sources tab and assert the source-health fields.

Requires a booted Android device/emulator with Expo Go installed and the app
already opened. See docs/evidence/mobile-sources-tab-2026-12-08.md.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

ADB = os.environ.get("ADB", "adb")
DUMP = Path(tempfile.gettempdir()) / "recallradar-window.xml"


def adb(*args: str, check: bool = True) -> str:
    result = subprocess.run([ADB, *args], text=True, capture_output=True, check=False)
    if check and result.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def dump() -> ET.Element:
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
    adb("pull", "/sdcard/window.xml", str(DUMP))
    return ET.parse(DUMP).getroot()


def nodes(root: ET.Element):
    return list(root.iter("node"))


def visible_text(root: ET.Element) -> list[str]:
    return [n.attrib.get("text", "") for n in nodes(root) if n.attrib.get("text")]


def find_text(root: ET.Element, needle: str):
    for node in nodes(root):
        if needle.lower() in node.attrib.get("text", "").lower():
            return node
    return None


def bounds(node: ET.Element) -> tuple[int, int, int, int]:
    match = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
    if not match:
        raise ValueError(f"no bounds: {node.attrib}")
    return tuple(int(value) for value in match.groups())  # type: ignore[return-value]


def tap(node: ET.Element) -> None:
    x1, y1, x2, y2 = bounds(node)
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def swipe_tabs(y: int) -> None:
    adb("shell", "input", "swipe", "950", str(y), "150", str(y), "350")


def main() -> int:
    print("waiting for Expo Go...")
    deadline = time.time() + 120
    while time.time() < deadline:
        packages = adb("shell", "pm", "list", "packages", check=False)
        if "host.exp.exponent" in packages:
            break
        time.sleep(2)
    else:
        print("FAIL: Expo Go is not installed")
        return 1

    time.sleep(5)
    root = dump()
    for _ in range(2):
        dismiss = find_text(root, "Continue")
        if dismiss is None:
            break
        tap(dismiss)
        time.sleep(2)
        root = dump()

    if find_text(root, "Sources") is None:
        check = find_text(root, "Check") or find_text(root, "Helper")
        if check is None:
            print("FAIL: app tabs not visible")
            print("\n".join(visible_text(root)[:40]))
            return 1
        _, y1, _, y2 = bounds(check)
        for _ in range(3):
            swipe_tabs((y1 + y2) // 2)
            time.sleep(1)
            root = dump()
            if find_text(root, "Sources"):
                break

    sources = find_text(root, "Sources")
    if sources is None:
        print("FAIL: Sources tab not found after horizontal swipe")
        print("\n".join(visible_text(root)[:40]))
        return 1
    tap(sources)
    time.sleep(3)
    root = dump()

    required = [
        "Source coverage",
        "Refresh source status",
        "Failed",
        "Stale",
        "SLA",
        "Parser",
        "Manifest",
    ]
    missing = [text for text in required if find_text(root, text) is None]
    print("visible after opening Sources:")
    print("\n".join(visible_text(root)[:60]))

    if missing:
        print(f"FAIL: missing from Sources view: {missing}")
        return 1

    print("PASS: Sources tab rendered source status, freshness SLA, parser, and manifest")
    return 0


if __name__ == "__main__":
    sys.exit(main())
