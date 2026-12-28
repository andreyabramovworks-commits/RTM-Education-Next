from pathlib import Path
import re
import sys

static = Path("backend/app/static")
graph = Path("graphify-out/graph.html").read_text(encoding="utf-8")
graph = graph.replace("var pref = null;", "var pref = 'light';", 1)
graph = graph.replace("pref = localStorage.getItem('graphify-theme');", "pref = localStorage.getItem('graphify-theme') || 'light';", 1)
graph = graph.replace("Search nodes...", "Найти файл или функцию").replace("NODE INFO", "Сведения об узле")
marker = "const nodesDS = new vis.DataSet"
assert marker in graph
focus = """
// Limit to the chosen file and its immediate neighbors before layout.
const focusPath = new URLSearchParams(location.search).get('focus');
const focusIds = new Set(RAW_NODES.filter(node => node.source_file === focusPath).map(node => node.id));
if (focusIds.size) {
  const visible = new Set(focusIds);
  for (const edge of RAW_EDGES) {
    if (focusIds.has(edge.from)) visible.add(edge.to);
    if (focusIds.has(edge.to)) visible.add(edge.from);
  }
  for (let i = RAW_NODES.length - 1; i >= 0; i--) {
    if (!visible.has(RAW_NODES[i].id)) RAW_NODES.splice(i, 1);
  }
  for (let i = RAW_EDGES.length - 1; i >= 0; i--) {
    const edge = RAW_EDGES[i];
    if (!visible.has(edge.from) || !visible.has(edge.to)) RAW_EDGES.splice(i, 1);
  }
}
"""
(static / "project-graph.html").write_text(graph.replace(marker, focus + marker, 1), encoding="utf-8")

if "--diagram" in sys.argv:
    diagram = static / "project-map.html"
    html = diagram.read_text(encoding="utf-8")
    # The generated promotion describes tools that require a local Archify session.
    html = re.sub(r'<button id="code-analysis-info".*?</button>', "", html, count=1, flags=re.S)
    if 'id="rtm-module"' not in html:
        details = Path("scripts/project_map_details.html").read_text(encoding="utf-8")
        html = html.replace("</body>", details + "\n</body>", 1)
    diagram.write_text(html, encoding="utf-8")
