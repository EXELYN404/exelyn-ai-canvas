#!/usr/bin/env python3
"""Point the Vercel project at a deployed Worker and redeploy production.

Usage: python3 update_vercel.py https://exelyn-control.<subdomain>.workers.dev
Requires VERCEL_TOKEN in the environment.
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request

API = "https://api.vercel.com"
PROJECT = "prj_qTQ8ghxRbylFYBhXpYoXRAckOMsS"
TEAM = "team_sofg1c5R1TpGmYUyXcePCAxk"


def call(method, path, body=None):
    token = os.environ["VERCEL_TOKEN"]
    data = None
    headers = {"Authorization": f"Bearer {token}"}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(
        f"{API}{path}{'&' if '?' in path else '?'}teamId={TEAM}",
        data=data,
        method=method,
        headers=headers,
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{method} {path} -> {error.code}: {error.read().decode()[:800]}")


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    backend_url = sys.argv[1].rstrip("/")

    envs = call("GET", f"/v9/projects/{PROJECT}/env")["envs"]
    for entry in envs:
        if entry["key"] != "VITE_BACKEND_BASE_URL":
            continue
        call(
            "PATCH",
            f"/v9/projects/{PROJECT}/env/{entry['id']}",
            {"value": backend_url, "target": entry.get("target") or ["production", "preview"]},
        )
        print(f"updated {entry['key']} {entry.get('target')} -> {backend_url}")

    deployments = call(
        "GET", f"/v6/deployments?projectId={PROJECT}&limit=1&target=production"
    )["deployments"]
    latest = deployments[0]

    deployment = call(
        "POST",
        "/v13/deployments",
        {"name": "exelyn-ai-cloud", "deploymentId": latest["uid"], "target": "production"},
    )
    print(f"redeploy {deployment.get('id') or deployment.get('uid')}")

    deployment_id = deployment.get("id") or deployment.get("uid")
    for _ in range(60):
        state = call("GET", f"/v13/deployments/{deployment_id}").get("readyState")
        if state == "READY":
            print("ready: https://exelyn-ai-cloud.vercel.app")
            return
        if state in ("ERROR", "CANCELED"):
            raise SystemExit(f"deployment {state}")
        time.sleep(10)
    raise SystemExit("deployment did not become ready in time")


if __name__ == "__main__":
    main()
