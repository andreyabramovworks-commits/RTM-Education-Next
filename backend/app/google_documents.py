"""Server-side Google Docs reading and compact historical snapshots."""

import hashlib
import json
import os
import re
import threading
import time
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen

import requests
from google.auth import load_credentials_from_file
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest


GOOGLE_CREDENTIALS_FILE = Path(os.environ.get("GOOGLE_CREDENTIALS_FILE", "/data/google-credentials.json"))
DOC_SCOPE = "https://www.googleapis.com/auth/documents.readonly"
SHEET_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly"
FILE_ID = re.compile(r"^[A-Za-z0-9_-]{8,200}$")
MAX_RESPONSE_BYTES = 12 * 1024 * 1024
MAX_SHEET_CELLS = 100_000
MAX_IMAGE_BYTES = 8 * 1024 * 1024
INLINE_OBJECT_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,200}$")
_credentials = None
_credential_lock = threading.Lock()
_response_cache: dict[str, tuple[float, dict]] = {}
_response_cache_lock = threading.Lock()
_http_local = threading.local()


class GoogleReadError(Exception):
    pass


def credentials_ready() -> bool:
    return GOOGLE_CREDENTIALS_FILE.is_file()


def request_google_json(file_id: str, url: str) -> dict:
    if not FILE_ID.fullmatch(file_id):
        raise GoogleReadError("INVALID_DOCUMENT_ID")
    with _response_cache_lock:
        cached = _response_cache.get(url)
        if cached and cached[0] > time.monotonic():
            return deepcopy(cached[1])
    if not credentials_ready():
        raise GoogleReadError("GOOGLE_CREDENTIALS_UNAVAILABLE")
    try:
        global _credentials
        with _credential_lock:
            if _credentials is None:
                _credentials, _ = load_credentials_from_file(str(GOOGLE_CREDENTIALS_FILE), scopes=[DOC_SCOPE, SHEET_SCOPE])
            if not _credentials.valid:
                _credentials.refresh(GoogleRequest())
            token = _credentials.token
        session = getattr(_http_local, "session", None)
        if session is None:
            session = requests.Session()
            _http_local.session = session
        with session.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
                         timeout=15, stream=True) as response:
            response.raise_for_status()
            chunks, size = [], 0
            for chunk in response.iter_content(65536):
                size += len(chunk)
                if size > MAX_RESPONSE_BYTES:
                    raise GoogleReadError("GOOGLE_DOCUMENT_TOO_LARGE")
                chunks.append(chunk)
            raw = b"".join(chunks)
        data = json.loads(raw)
        with _response_cache_lock:
            _response_cache[url] = (time.monotonic() + 600, data)
            if len(_response_cache) > 64:
                for key, value in list(_response_cache.items()):
                    if value[0] <= time.monotonic():
                        _response_cache.pop(key, None)
                if len(_response_cache) > 64:
                    _response_cache.pop(next(iter(_response_cache)))
        return deepcopy(data)
    except (GoogleAuthError, OSError, ValueError, requests.RequestException, HTTPError, URLError, TimeoutError) as exc:
        raise GoogleReadError("GOOGLE_DOCUMENT_UNAVAILABLE") from exc


def read_document(file_id: str) -> dict:
    document = request_google_json(file_id, f"https://docs.googleapis.com/v1/documents/{file_id}?includeTabsContent=true")
    blocks = document_blocks(document)
    text = "\n".join(block_text(block) for block in blocks).strip()
    if not blocks or not text:
        raise GoogleReadError("GOOGLE_DOCUMENT_EMPTY")
    return {"file_id": file_id, "title": str(document.get("title", ""))[:240],
            "revision_id": str(document.get("revisionId", ""))[:240],
            "blocks": blocks, "text": text,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "sha256": hashlib.sha256(text.encode()).hexdigest()}


def read_document_image(file_id: str, object_id: str) -> tuple[bytes, str]:
    if not FILE_ID.fullmatch(file_id) or not INLINE_OBJECT_ID.fullmatch(object_id):
        raise GoogleReadError("INVALID_IMAGE_ID")
    document = request_google_json(file_id, f"https://docs.googleapis.com/v1/documents/{file_id}?includeTabsContent=true")
    objects = dict(document.get("inlineObjects") or {})

    def gather(tabs: list[dict]) -> None:
        for tab in tabs:
            objects.update(tab.get("documentTab", {}).get("inlineObjects") or {})
            gather(tab.get("childTabs") or [])

    gather(document.get("tabs") or [])
    image = objects.get(object_id, {}).get("inlineObjectProperties", {}).get("embeddedObject", {}).get("imageProperties", {})
    uri = image.get("contentUri") if isinstance(image, dict) else None
    if not isinstance(uri, str):
        raise GoogleReadError("GOOGLE_IMAGE_UNAVAILABLE")

    def allowed(url: str) -> bool:
        parsed = urlparse(url)
        return parsed.scheme == "https" and (parsed.hostname == "docs.google.com" or parsed.hostname == "googleusercontent.com" or
            bool(parsed.hostname and parsed.hostname.endswith(".googleusercontent.com")))

    if not allowed(uri):
        raise GoogleReadError("GOOGLE_IMAGE_UNAVAILABLE")

    class SafeRedirect(HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            if not allowed(newurl):
                raise GoogleReadError("GOOGLE_IMAGE_UNAVAILABLE")
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    try:
        for attempt in range(3):
            try:
                with build_opener(SafeRedirect).open(Request(uri, headers={"User-Agent": "Mozilla/5.0"}), timeout=15) as response:
                    media_type = response.headers.get_content_type()
                    data = response.read(MAX_IMAGE_BYTES + 1)
                break
            except (OSError, HTTPError, URLError, TimeoutError):
                if attempt == 2:
                    raise
                time.sleep(0.25 * (attempt + 1))
        if len(data) > MAX_IMAGE_BYTES:
            raise GoogleReadError("GOOGLE_IMAGE_TOO_LARGE")
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            media_type = "image/png"
        elif data.startswith(b"\xff\xd8\xff"):
            media_type = "image/jpeg"
        elif data.startswith(b"GIF87a") or data.startswith(b"GIF89a"):
            media_type = "image/gif"
        elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
            media_type = "image/webp"
        else:
            raise GoogleReadError("GOOGLE_IMAGE_UNAVAILABLE")
        return data, media_type
    except (OSError, HTTPError, URLError, TimeoutError) as exc:
        raise GoogleReadError("GOOGLE_IMAGE_UNAVAILABLE") from exc


def read_spreadsheet(file_id: str) -> dict:
    metadata = request_google_json(file_id, f"https://sheets.googleapis.com/v4/spreadsheets/{file_id}?" +
        urlencode({"fields": "properties(title),sheets(properties(title,gridProperties(rowCount,columnCount)))"}))
    sheets = metadata.get("sheets", [])
    if not sheets:
        raise GoogleReadError("GOOGLE_SHEET_EMPTY")
    estimated_cells = sum(int(sheet.get("properties", {}).get("gridProperties", {}).get("rowCount", 0)) *
                          int(sheet.get("properties", {}).get("gridProperties", {}).get("columnCount", 0))
                          for sheet in sheets)
    if estimated_cells > MAX_SHEET_CELLS:
        raise GoogleReadError("GOOGLE_SHEET_TOO_LARGE")
    blocks = []
    for sheet in sheets:
        title = str(sheet.get("properties", {}).get("title", ""))
        if not title:
            continue
        a1 = "'" + title.replace("'", "''") + "'"
        values = request_google_json(file_id, f"https://sheets.googleapis.com/v4/spreadsheets/{file_id}/values/{quote(a1, safe='')}?" +
            urlencode({"valueRenderOption": "FORMATTED_VALUE"})).get("values", [])
        rows = [[str(cell) for cell in row] for row in values]
        blocks.append({"type": "sheet", "title": title, "rows": rows})
    text = "\n".join(block["title"] + "\n" + "\n".join("\t".join(row) for row in block["rows"])
                     for block in blocks).strip()
    if not text:
        raise GoogleReadError("GOOGLE_SHEET_EMPTY")
    return {"file_id": file_id, "title": str(metadata.get("properties", {}).get("title", ""))[:240],
            "revision_id": "", "blocks": blocks, "text": text,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "sha256": hashlib.sha256(text.encode()).hexdigest()}


def block_text(block: dict) -> str:
    if block["type"] == "table":
        return "\n".join("\t".join(cell for cell in row) for row in block["rows"])
    return block["text"]


def content_text(elements: list[dict], inline_objects: dict | None = None) -> str:
    return "\n".join(block_text(block) for block in structural_blocks(elements, inline_objects)).strip()


def css_color(value: object) -> str:
    if not isinstance(value, dict):
        return ""
    color = value.get("color", value)
    rgb = color.get("rgbColor") if isinstance(color, dict) else None
    if not isinstance(rgb, dict):
        return ""
    try:
        parts = [round(max(0, min(1, float(rgb.get(channel, 0)))) * 255) for channel in ("red", "green", "blue")]
    except (TypeError, ValueError):
        return ""
    return "#" + "".join(f"{part:02x}" for part in parts)


def points(value: object, maximum: float = 200) -> float | None:
    if not isinstance(value, dict) or value.get("unit") != "PT":
        return None
    try:
        amount = float(value["magnitude"])
    except (KeyError, TypeError, ValueError):
        return None
    return round(amount, 2) if 0 <= amount <= maximum else None


def named_style_map(value: object) -> dict[str, dict]:
    if not isinstance(value, dict):
        return {}
    return {style["namedStyleType"]: style for style in value.get("styles", [])
            if isinstance(style, dict) and isinstance(style.get("namedStyleType"), str)}


def list_marker(bullet: object, lists: dict | None, counters: dict[str, dict[int, int]]) -> str:
    if not isinstance(bullet, dict) or not isinstance(bullet.get("listId"), str):
        return ""
    list_id = bullet["listId"]
    levels = (lists or {}).get(list_id, {}).get("listProperties", {}).get("nestingLevels", [])
    level = bullet.get("nestingLevel", 0)
    if not isinstance(level, int) or not 0 <= level < min(len(levels), 9):
        return "•"
    style = levels[level]
    if not isinstance(style, dict):
        return "•"
    symbol = style.get("glyphSymbol")
    if isinstance(symbol, str) and symbol:
        return symbol[:8]
    glyph_type = style.get("glyphType")
    if glyph_type == "NONE":
        return ""
    if glyph_type not in {"DECIMAL", "ZERO_DECIMAL", "UPPER_ALPHA", "ALPHA", "UPPER_ROMAN", "ROMAN"}:
        return "•"
    counts = counters.setdefault(list_id, {})
    for deeper in [depth for depth in counts if depth > level]:
        del counts[deeper]
    counts[level] = counts.get(level, int(style.get("startNumber") or 1) - 1) + 1

    def numeral(number: int, kind: str) -> str:
        if kind == "ZERO_DECIMAL":
            return f"{number:02d}"
        if kind in {"ALPHA", "UPPER_ALPHA"}:
            letters = ""
            while number > 0:
                number, remainder = divmod(number - 1, 26)
                letters = chr(97 + remainder) + letters
            return letters.upper() if kind == "UPPER_ALPHA" else letters
        if kind in {"ROMAN", "UPPER_ROMAN"}:
            roman = ""
            for value, letter in ((1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"),
                                  (90, "XC"), (50, "L"), (40, "XL"), (10, "X"), (9, "IX"),
                                  (5, "V"), (4, "IV"), (1, "I")):
                repeats, number = divmod(number, value)
                roman += letter * repeats
            return roman if kind == "UPPER_ROMAN" else roman.lower()
        return str(number)

    marker = str(style.get("glyphFormat") or f"%{level}.")
    for depth, number in counts.items():
        if depth < len(levels) and isinstance(levels[depth], dict):
            marker = marker.replace(f"%{depth}", numeral(number, str(levels[depth].get("glyphType") or "DECIMAL")))
    return marker[:40]


def structural_blocks(elements: list[dict], inline_objects: dict | None = None,
                      named_styles: dict[str, dict] | None = None, lists: dict | None = None,
                      counters: dict[str, dict[int, int]] | None = None) -> list[dict]:
    result = []
    counters = counters if counters is not None else {}
    for element in elements:
        paragraph = element.get("paragraph")
        if paragraph is not None:
            declared_paragraph_style = paragraph.get("paragraphStyle", {})
            style_type = declared_paragraph_style.get("namedStyleType", "NORMAL_TEXT")
            normal_style = (named_styles or {}).get("NORMAL_TEXT", {})
            named_style = (named_styles or {}).get(style_type, {})
            paragraph_style = {**normal_style.get("paragraphStyle", {}),
                               **named_style.get("paragraphStyle", {}), **declared_paragraph_style}
            inherited_text_style = {**normal_style.get("textStyle", {}), **named_style.get("textStyle", {})}
            runs = []
            for item in paragraph.get("elements", []):
                inline = item.get("inlineObjectElement")
                if isinstance(inline, dict):
                    object_id = inline.get("inlineObjectId", "")
                    embedded = (inline_objects or {}).get(object_id, {}).get("inlineObjectProperties", {}).get("embeddedObject", {})
                    if isinstance(object_id, str) and INLINE_OBJECT_ID.fullmatch(object_id) and embedded.get("imageProperties"):
                        size = embedded.get("size", {})
                        runs.append({"text": "[Изображение]", "image_object_id": object_id,
                                     "width_pt": points(size.get("width"), 2000), "height_pt": points(size.get("height"), 2000),
                                     "alt": str(embedded.get("description") or embedded.get("title") or "Изображение")[:240]})
                    continue
                run = item.get("textRun", {})
                content = run.get("content", "")
                if not content:
                    continue
                style = {**inherited_text_style, **run.get("textStyle", {})}
                link = style.get("link", {}).get("url", "")
                font_family = style.get("weightedFontFamily", {}).get("fontFamily", "")
                if not isinstance(font_family, str) or not re.fullmatch(r"[\w .,-]{1,80}", font_family):
                    font_family = ""
                runs.append({"text": content.rstrip("\n"), "bold": bool(style.get("bold")),
                             "italic": bool(style.get("italic")), "underline": bool(style.get("underline")),
                             "link": link if isinstance(link, str) and link.startswith("https://") else "",
                             "font_family": font_family, "font_size_pt": points(style.get("fontSize")),
                             "color": css_color(style.get("foregroundColor")),
                             "highlight": css_color(style.get("backgroundColor"))})
            text = "".join(run["text"] for run in runs).strip()
            if text or any(run.get("image_object_id") for run in runs):
                block = {"type": "paragraph", "style": style_type, "text": text, "runs": runs,
                    "alignment": paragraph_style.get("alignment", "START"),
                    "line_spacing": paragraph_style.get("lineSpacing"),
                    "space_above_pt": points(paragraph_style.get("spaceAbove")),
                    "space_below_pt": points(paragraph_style.get("spaceBelow")),
                    "indent_start_pt": points(paragraph_style.get("indentStart")),
                    "indent_first_line_pt": points(paragraph_style.get("indentFirstLine"))}
                if paragraph.get("bullet"):
                    block["list_marker"] = list_marker(paragraph["bullet"], lists, counters)
                    block["list_level"] = min(8, max(0, int(paragraph["bullet"].get("nestingLevel") or 0)))
                result.append(block)
        table = element.get("table")
        if table is not None:
            cells = [[{"blocks": structural_blocks(cell.get("content", []), inline_objects, named_styles, lists),
                       "row_span": max(1, min(100, int(cell.get("rowSpan") or 1))),
                       "column_span": max(1, min(100, int(cell.get("columnSpan") or 1))),
                       "background": css_color(cell.get("tableCellStyle", {}).get("backgroundColor"))}
                      for cell in row.get("tableCells", [])] for row in table.get("tableRows", [])]
            rows = [[content_text(cell.get("content", []), inline_objects) for cell in row.get("tableCells", [])]
                    for row in table.get("tableRows", [])]
            if rows:
                result.append({"type": "table", "rows": rows, "cells": cells})
        toc = element.get("tableOfContents")
        if toc is not None:
            result.extend(structural_blocks(toc.get("content", []), inline_objects, named_styles, lists, counters))
    return result


def document_blocks(document: dict) -> list[dict]:
    result = []

    def tabs(items: list[dict]) -> None:
        for tab in items:
            document_tab = tab.get("documentTab", {})
            result.extend(structural_blocks(document_tab.get("body", {}).get("content", []),
                                            document_tab.get("inlineObjects", {}),
                                            named_style_map(document_tab.get("namedStyles") or document.get("namedStyles")),
                                            document_tab.get("lists") or document.get("lists")))
            tabs(tab.get("childTabs", []))

    if document.get("tabs"):
        tabs(document["tabs"])
    else:
        result.extend(structural_blocks(document.get("body", {}).get("content", []), document.get("inlineObjects", {}),
                                        named_style_map(document.get("namedStyles")), document.get("lists")))
    return result


def snapshot_google_nodes(body: dict) -> dict:
    snapshot = deepcopy(body)

    def visit(value: object) -> None:
        if isinstance(value, dict):
            if value.get("type") == "google_document":
                attrs = value.get("attrs")
                if not isinstance(attrs, dict) or not isinstance(attrs.get("fileId"), str):
                    raise GoogleReadError("INVALID_DOCUMENT_ID")
                data = read_document(attrs["fileId"])
                attrs["snapshot"] = {key: data[key] for key in ("file_id", "revision_id", "text", "blocks", "title", "fetched_at", "sha256")}
            elif value.get("type") == "google_spreadsheet":
                attrs = value.get("attrs")
                if not isinstance(attrs, dict) or not isinstance(attrs.get("fileId"), str):
                    raise GoogleReadError("INVALID_DOCUMENT_ID")
                data = read_spreadsheet(attrs["fileId"])
                attrs["snapshot"] = {key: data[key] for key in ("file_id", "revision_id", "text", "fetched_at", "sha256")}
            for item in value.values():
                visit(item)
        elif isinstance(value, list):
            for item in value:
                visit(item)

    visit(snapshot)
    return snapshot
