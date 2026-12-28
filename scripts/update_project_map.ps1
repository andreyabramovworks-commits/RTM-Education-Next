param([switch]$Diagram)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
Push-Location $projectRoot
try {
    if (-not (Get-Command graphify -ErrorAction SilentlyContinue)) {
        throw 'graphify CLI is missing.'
    }
    New-Item -ItemType Directory -Force -Path 'graphify-out' | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $projectRoot 'graphify-out/.graphify_root'), $projectRoot)
    if (Test-Path -LiteralPath 'graphify-out/graph.json') {
        graphify update .
    } else {
        graphify . --code-only --directed
    }
    if ($LASTEXITCODE -ne 0) { throw 'Code graph update failed.' }
    graphify cluster-only .
    if ($LASTEXITCODE -ne 0) { throw 'Graphify report update failed.' }
    python scripts/normalize_project_map_report.py
    if ($LASTEXITCODE -ne 0) { throw 'Graph freshness normalization failed.' }

    if ($Diagram) {
        $archifyCli = Join-Path $env:USERPROFILE '.codex/skills/archify/bin/archify.mjs'
        if (-not (Test-Path -LiteralPath $archifyCli)) { throw 'archify CLI is missing.' }
        node $archifyCli finalize architecture docs/project-map.architecture.json backend/app/static/project-map.html --repo-root . --quality showcase
        if ($LASTEXITCODE -ne 0) { throw 'Architecture diagram update failed.' }
    }
    if ($Diagram) { python scripts/customize_project_map.py --diagram }
    else { python scripts/customize_project_map.py }
    if ($LASTEXITCODE -ne 0) { throw 'Project map customization failed.' }
    python scripts/check_project_map.py --write
    if ($LASTEXITCODE -ne 0) { throw 'Source snapshot update failed.' }
} finally {
    Pop-Location
}
