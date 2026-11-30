#!/usr/bin/env python3
"""The four DORA metrics for this repo, from git history (and GitHub, if the gh CLI is signed in).

  Deployment frequency   how often a change reaches main (each push to main deploys the site)
  Lead time for changes  first commit of a change -> deployed on main
  Change failure rate    share of deployments that needed a revert or a hotfix
  Time to restore        failed deployment -> the revert or hotfix that fixed it
                         (with --gh, also issues labelled "incident": opened -> closed)

Conventions (see docs/dora.md): fix a broken release on a branch named hotfix/..., or with GitHub's Revert button.
Usage: python3 tools/dora_metrics.py [--days 30] [--branch main] [--gh] [--json]"""
import argparse, json, re, statistics, subprocess, sys, time

def git(*a):
    return subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout.strip()

def hours(s):
    return None if s is None else round(s / 3600, 1)

def fmt_h(h):
    if h is None: return "no data"
    return f"{h:.1f} h" if h < 48 else f"{h / 24:.1f} days"

def band(metric, v):
    """Rough performance bands from the DORA State of DevOps research. Check the latest report before quoting them."""
    if v is None: return "–"
    if metric == "freq":   return "Elite" if v >= 7 else "High" if v >= 1 else "Medium" if v >= 0.25 else "Low"        # per week
    if metric == "lead":   return "Elite" if v < 24 else "High" if v < 168 else "Medium" if v < 720 else "Low"           # hours
    if metric == "cfr":    return "Elite" if v <= 5 else "High" if v <= 10 else "Medium" if v <= 15 else "Low"           # percent
    if metric == "mttr":   return "Elite" if v < 1 else "High" if v < 24 else "Medium" if v < 168 else "Low"              # hours

def deployments(branch, since):
    out = []
    for line in git("log", "--first-parent", branch, f"--since={since}", "--format=%H|%P|%ct|%s").splitlines():
        sha, parents, ct, subject = line.split("|", 3)
        parents = parents.split()
        if len(parents) > 1:   # a merged pull request: lead time from its first commit
            firsts = git("log", "--format=%at", f"{parents[0]}..{parents[1]}").split()
            first = min(map(int, firsts)) if firsts else int(ct)
            m = re.search(r"from [^/\s]+/(\S+)", subject)
            branch_name = m.group(1) if m else ""
        else:
            first = int(git("log", "-1", "--format=%at", sha)); branch_name = ""
        fix = bool(re.match(r"^(hotfix|revert)[/-]", branch_name, re.I)) or subject.startswith('Revert "') or bool(re.match(r"^(hotfix|revert)\b", subject, re.I))
        out.append({"sha": sha[:7], "time": int(ct), "lead": int(ct) - first, "subject": subject, "branch": branch_name, "fix": fix})
    return sorted(out, key=lambda d: d["time"])

def incidents(since_ts):
    try:
        raw = subprocess.run(["gh", "issue", "list", "--label", "incident", "--state", "all", "--limit", "200", "--json", "number,createdAt,closedAt"],
                             capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    ts = lambda s: int(time.mktime(time.strptime(s[:19], "%Y-%m-%dT%H:%M:%S")))
    return [ts(i["closedAt"]) - ts(i["createdAt"]) for i in json.loads(raw) if i.get("closedAt") and ts(i["createdAt"]) >= since_ts]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=30); ap.add_argument("--branch", default="main")
    ap.add_argument("--gh", action="store_true"); ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    since_ts = int(time.time()) - a.days * 86400
    deps = deployments(a.branch, f"{a.days} days ago")
    fixes = [d for d in deps if d["fix"]]
    # each fix restores the deployment just before it
    restores = []
    for f in fixes:
        prev = [d for d in deps if d["time"] < f["time"] and not d["fix"]]
        if prev: restores.append(f["time"] - prev[-1]["time"])
    inc = incidents(since_ts) if a.gh else None
    if inc: restores += inc
    changes = [d for d in deps if not d["fix"]]
    r = {
        "window_days": a.days, "deployments": len(deps),
        "deploys_per_week": round(len(deps) / (a.days / 7), 2),
        "lead_time_median_h": hours(statistics.median([d["lead"] for d in deps])) if deps else None,
        "change_failure_rate_pct": round(100 * len(fixes) / len(changes), 1) if changes else None,
        "time_to_restore_median_h": hours(statistics.median(restores)) if restores else None,
        "incidents_from_github": None if inc is None else len(inc),
    }
    if a.json:
        print(json.dumps(r, indent=2)); return
    print(f"## DORA metrics, last {a.days} days ({a.branch})\n")
    print("| Metric | Value | Band (approx.) |\n|---|---|---|")
    print(f"| Deployment frequency | {r['deployments']} deployments ({r['deploys_per_week']} a week) | {band('freq', r['deploys_per_week'])} |")
    print(f"| Lead time for changes (median) | {fmt_h(r['lead_time_median_h'])} | {band('lead', r['lead_time_median_h'])} |")
    cfr = r["change_failure_rate_pct"]
    print(f"| Change failure rate | {'no data' if cfr is None else f'{cfr}% ({len(fixes)} of {len(changes)})'} | {band('cfr', cfr)} |")
    print(f"| Time to restore (median) | {fmt_h(r['time_to_restore_median_h'])} | {band('mttr', r['time_to_restore_median_h'])} |")
    print("\nA deployment is a commit on main (each one publishes the site). Failures are reverts and hotfix/ branches"
          + ("; restore time also counts closed issues labelled incident." if a.gh else ". Run with --gh to include incident issues."))
    if deps:
        print("\n| When | Commit | Change | Lead time |\n|---|---|---|---|")
        for d in reversed(deps[-15:]):
            print(f"| {time.strftime('%d/%m/%y %H:%M', time.localtime(d['time']))} | {d['sha']} | {d['subject'][:70].replace('|', '/')}{' **(fix)**' if d['fix'] else ''} | {fmt_h(hours(d['lead']))} |")

if __name__ == "__main__":
    try: main()
    except subprocess.CalledProcessError as e:
        sys.exit(f"git failed: {e.stderr.strip()}")
