"""Describe graph freshness by source content, which survives the commit that ships it."""

import json
import re
from pathlib import Path

from check_project_map import ROOT, snapshot


def main() -> None:
    graph_path = ROOT / "graphify-out" / "graph.json"
    report_path = ROOT / "graphify-out" / "GRAPH_REPORT.md"
    graph = json.loads(graph_path.read_text(encoding="utf-8"))
    graph["built_at_commit"] = None
    graph_path.write_text(json.dumps(graph, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    report = report_path.read_text(encoding="utf-8")
    digest = snapshot()["source_digest"]
    freshness = (
        "## Graph Freshness\n"
        f"- Source snapshot SHA-256: `{digest}`\n"
        "- Run `python scripts/check_project_map.py` to verify current source files.\n\n"
    )
    report, count = re.subn(r"## Graph Freshness\r?\n.*?(?=## |\Z)", freshness, report, count=1, flags=re.S)
    if count != 1:
        raise RuntimeError("Graph freshness section is missing")
    report_path.write_text(report, encoding="utf-8")


if __name__ == "__main__":
    main()
