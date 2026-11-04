#!/usr/bin/env python3
"""Native client regression suite (macOS/Xcode CLI, no extra dependencies).

Compiles the real ChatGPTClient/Security/Protocol with in-memory boundary
adapters. Never reads Keychain or connects to the network. Each test runs in a
separate process with a Python watchdog: a Swift lock deadlock cannot hang CI.
Usage: python3 scripts/ios-client-regression.py [--case models] [--output FILE]
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time


def text(value):
    return value.decode(errors="replace") if isinstance(value, bytes) else value or ""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", action="append", dest="cases")
    parser.add_argument("--timeout", type=float, default=5)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.timeout <= 0:
        parser.error("--timeout must be positive")
    root = Path(__file__).resolve().parents[1]
    sources = [root / "ios/App/App" / name for name in
               ("ChatGPTClient.swift", "ChatGPTSecurity.swift", "ChatGPTProtocol.swift")]
    sources.append(root / "tests/ios/ChatGPTClientRegression.swift")
    sources.append(root / "tests/ios/SyntheticIdentity.swift")
    report = {
        "scope": "Real Swift client; synthetic storage/transport/browser/loopback only; no live AI",
        "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip(),
        "source_sha256": {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sources},
        "swift": subprocess.check_output(["xcrun", "swiftc", "--version"], text=True).strip(),
        "watchdog_seconds": args.timeout,
        "results": [],
    }
    # Honor the agent/CI scratch directory; do not retain compiled test binaries.
    with tempfile.TemporaryDirectory(prefix="ios-client-regression-", dir=os.environ.get("TMPDIR")) as temp:
        binary = Path(temp) / "client-regression"
        cmd = ["xcrun", "swiftc", "-swift-version", "5", "-module-cache-path",
               str(Path(temp) / "module-cache"), "-o", str(binary), *map(str, sources)]
        build = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        report["build"] = {"returncode": build.returncode, "stdout": build.stdout, "stderr": build.stderr}
        if build.returncode == 0:
            available = subprocess.check_output([str(binary), "--list"], text=True, timeout=args.timeout).splitlines()
            cases = args.cases or available
            unknown = set(cases) - set(available)
            if unknown:
                parser.error("Unknown cases: " + ", ".join(sorted(unknown)))
            for name in cases:
                start = time.monotonic()
                try:
                    run = subprocess.run([str(binary), name], capture_output=True, text=True, timeout=args.timeout)
                    result = {"case": name, "timed_out": False, "returncode": run.returncode,
                              "stdout": run.stdout, "stderr": run.stderr,
                              "passed": run.returncode == 0 and f"PASS {name}\n" in run.stdout}
                except subprocess.TimeoutExpired as error:
                    result = {"case": name, "timed_out": True, "returncode": None,
                              "stdout": text(error.stdout), "stderr": text(error.stderr), "passed": False}
                result["seconds"] = round(time.monotonic() - start, 3)
                report["results"].append(result)
                print(json.dumps(result), flush=True)
        else:
            print(build.stdout + build.stderr, flush=True)
    report["passed"] = build.returncode == 0 and bool(report["results"]) and all(r["passed"] for r in report["results"])
    report["passed_count"] = sum(r["passed"] for r in report["results"])
    report["total_count"] = len(report["results"])
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(f"{'PASS' if report['passed'] else 'FAIL'}: {report['passed_count']}/{report['total_count']} native client cases")
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
