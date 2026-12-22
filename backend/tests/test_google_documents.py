import pytest

from app import google_documents


def test_extracts_current_document_across_tabs_and_tables():
    document = {"tabs": [{"documentTab": {"body": {"content": [
        {"paragraph": {"paragraphStyle": {"namedStyleType": "HEADING_1"},
                       "elements": [{"textRun": {"content": "Правила\n"}}]}},
        {"table": {"tableRows": [{"tableCells": [
            {"content": [{"paragraph": {"elements": [{"textRun": {"content": "А"}}]}}]},
            {"content": [{"paragraph": {"elements": [{"textRun": {"content": "Б"}}]}}]},
        ]}]}}
    ]}}, "childTabs": [{"documentTab": {"body": {"content": [
        {"paragraph": {"elements": [{"textRun": {"content": "Вложенная вкладка"}}]}}
    ]}}}]}]}
    blocks = google_documents.document_blocks(document)
    assert [block["type"] for block in blocks] == ["paragraph", "table", "paragraph"]
    assert {key: blocks[0][key] for key in ("type", "style", "text")} == {
        "type": "paragraph", "style": "HEADING_1", "text": "Правила"}
    assert google_documents.block_text(blocks[1]) == "А\tБ"
    assert blocks[2]["text"] == "Вложенная вкладка"


def test_revision_snapshot_keeps_source_and_fails_closed(monkeypatch):
    monkeypatch.setattr(google_documents, "read_document", lambda file_id: {
        "file_id": file_id, "revision_id": "rev-1", "text": "Текст документа", "fetched_at": "2026-11-26T00:00:00Z",
        "sha256": "digest", "title": "Источник", "blocks": []})
    source = {"type": "doc", "content": [{"type": "google_document", "attrs": {"fileId": "source12345"}}]}
    result = google_documents.snapshot_google_nodes(source)
    assert result["content"][0]["attrs"]["snapshot"]["revision_id"] == "rev-1"
    assert "snapshot" not in source["content"][0]["attrs"]
    monkeypatch.setattr(google_documents, "read_spreadsheet", lambda _file_id: (_ for _ in ()).throw(
        google_documents.GoogleReadError("GOOGLE_SHEET_TOO_LARGE")))
    with pytest.raises(google_documents.GoogleReadError, match="GOOGLE_SHEET_TOO_LARGE"):
        google_documents.snapshot_google_nodes({"type": "doc", "content": [
            {"type": "google_spreadsheet", "attrs": {"fileId": "source12345"}}]})


def test_document_paragraph_preserves_safe_text_formatting():
    blocks = google_documents.structural_blocks([{"paragraph": {"elements": [
        {"textRun": {"content": "Важное ", "textStyle": {"bold": True}}},
        {"textRun": {"content": "ссылка", "textStyle": {"italic": True,
            "link": {"url": "https://example.com/page"}}}},
        {"textRun": {"content": " и текст\n", "textStyle": {
            "link": {"url": "javascript:alert(1)"}}}},
    ]}}])
    assert blocks[0]["text"] == "Важное ссылка и текст"
    assert blocks[0]["runs"][0]["bold"] is True
    assert blocks[0]["runs"][1]["italic"] is True
    assert blocks[0]["runs"][1]["link"] == "https://example.com/page"
    assert blocks[0]["runs"][2]["link"] == ""


def test_document_preserves_visual_paragraph_and_run_style():
    block = google_documents.structural_blocks([{"paragraph": {
        "paragraphStyle": {"alignment": "CENTER", "lineSpacing": 150,
                           "spaceAbove": {"magnitude": 12, "unit": "PT"},
                           "indentStart": {"magnitude": 18, "unit": "PT"}},
        "elements": [{"textRun": {"content": "Заголовок\n", "textStyle": {
            "weightedFontFamily": {"fontFamily": "Arial"}, "fontSize": {"magnitude": 16, "unit": "PT"},
            "foregroundColor": {"color": {"rgbColor": {"red": 1, "green": 0, "blue": 0}}},
            "backgroundColor": {"color": {"rgbColor": {"red": 1, "green": 1, "blue": 0}}}}}}],
    }}])[0]
    assert block["alignment"] == "CENTER"
    assert block["line_spacing"] == 150
    assert block["space_above_pt"] == 12
    assert block["indent_start_pt"] == 18
    assert block["runs"][0]["font_family"] == "Arial"
    assert block["runs"][0]["font_size_pt"] == 16
    assert block["runs"][0]["color"] == "#ff0000"
    assert block["runs"][0]["highlight"] == "#ffff00"


def test_document_inherits_named_styles_and_keeps_explicit_overrides():
    styles = {"styles": [
        {"namedStyleType": "NORMAL_TEXT", "textStyle": {
            "weightedFontFamily": {"fontFamily": "Arial"}, "fontSize": {"magnitude": 11, "unit": "PT"}},
         "paragraphStyle": {"lineSpacing": 120}},
        {"namedStyleType": "HEADING_1", "textStyle": {
            "fontSize": {"magnitude": 20, "unit": "PT"}, "bold": True},
         "paragraphStyle": {"spaceBelow": {"magnitude": 9, "unit": "PT"}}},
    ]}
    document = {"tabs": [{"documentTab": {"namedStyles": styles, "body": {"content": [
        {"paragraph": {"paragraphStyle": {"namedStyleType": "HEADING_1"},
                       "elements": [{"textRun": {"content": "Заголовок\n"}}]}},
        {"paragraph": {"paragraphStyle": {"namedStyleType": "HEADING_1", "lineSpacing": 150},
                       "elements": [{"textRun": {"content": "Исключение", "textStyle": {"bold": False}}}]}},
    ]}}}]}
    first, second = google_documents.document_blocks(document)
    assert first["line_spacing"] == 120 and first["space_below_pt"] == 9
    assert first["runs"][0]["font_family"] == "Arial"
    assert first["runs"][0]["font_size_pt"] == 20 and first["runs"][0]["bold"] is True
    assert second["line_spacing"] == 150 and second["runs"][0]["bold"] is False


def test_google_lists_keep_ordered_markers_and_nested_symbols():
    levels = [{"glyphType": "DECIMAL", "glyphFormat": "%0."},
              {"glyphSymbol": "○", "glyphFormat": "%1"}]
    document = {"lists": {"list-1": {"listProperties": {"nestingLevels": levels}}},
                "body": {"content": [
                    {"paragraph": {"bullet": {"listId": "list-1", "nestingLevel": level},
                                   "elements": [{"textRun": {"content": text + "\n"}}]}}
                    for level, text in [(0, "Первый"), (1, "Подпункт"), (0, "Второй")] ]}}
    blocks = google_documents.document_blocks(document)
    assert [(block["list_marker"], block["list_level"], block["text"]) for block in blocks] == [
        ("1.", 0, "Первый"), ("○", 1, "Подпункт"), ("2.", 0, "Второй")]


def test_document_keeps_inline_image_position_without_exposing_google_uri():
    document = {"tabs": [{"documentTab": {"inlineObjects": {
        "image-1": {"inlineObjectProperties": {"embeddedObject": {
            "imageProperties": {"contentUri": "https://lh3.googleusercontent.com/private"},
            "size": {"width": {"magnitude": 300, "unit": "PT"}, "height": {"magnitude": 120, "unit": "PT"}},
            "description": "Схема"}}}},
        "body": {"content": [{"paragraph": {"elements": [
            {"textRun": {"content": "До "}}, {"inlineObjectElement": {"inlineObjectId": "image-1"}},
            {"textRun": {"content": " после\n"}},
        ]}}]}}}]}
    block = google_documents.document_blocks(document)[0]
    assert block["runs"][1]["image_object_id"] == "image-1"
    assert block["runs"][1]["width_pt"] == 300
    assert block["runs"][1]["alt"] == "Схема"
    assert "contentUri" not in str(block)


def test_image_only_paragraph_is_preserved():
    blocks = google_documents.structural_blocks([{"paragraph": {"elements": [
        {"inlineObjectElement": {"inlineObjectId": "image-1"}}
    ]}}], {"image-1": {"inlineObjectProperties": {"embeddedObject": {
        "imageProperties": {"contentUri": "https://docs.google.com/images/private"}
    }}}})
    assert len(blocks) == 1
    assert blocks[0]["runs"][0]["image_object_id"] == "image-1"


def test_table_keeps_cell_structure_and_formatting():
    blocks = google_documents.structural_blocks([{"table": {"tableRows": [{"tableCells": [{
        "rowSpan": 2, "columnSpan": 2, "tableCellStyle": {"backgroundColor": {
            "color": {"rgbColor": {"red": 0, "green": 1, "blue": 0}}}},
        "content": [{"paragraph": {"elements": [{"textRun": {"content": "Выделено",
            "textStyle": {"bold": True}}}]}}]},
    ]}]}}])
    cell = blocks[0]["cells"][0][0]
    assert cell["row_span"] == 2 and cell["column_span"] == 2
    assert cell["background"] == "#00ff00"
    assert cell["blocks"][0]["runs"][0]["bold"] is True
    assert blocks[0]["rows"] == [["Выделено"]]


def test_image_proxy_rejects_non_google_content_uri(monkeypatch):
    monkeypatch.setattr(google_documents, "request_google_json", lambda *_args: {
        "inlineObjects": {"image-1": {"inlineObjectProperties": {"embeddedObject": {
            "imageProperties": {"contentUri": "https://example.com/private"}}}}}})
    with pytest.raises(google_documents.GoogleReadError, match="GOOGLE_IMAGE_UNAVAILABLE"):
        google_documents.read_document_image("source12345", "image-1")


def test_image_proxy_accepts_google_docs_content_uri(monkeypatch):
    monkeypatch.setattr(google_documents, "request_google_json", lambda *_args: {
        "inlineObjects": {"image-1": {"inlineObjectProperties": {"embeddedObject": {
            "imageProperties": {"contentUri": "https://docs.google.com/images/private"}}}}}})
    class ImageResponse:
        headers = type("Headers", (), {"get_content_type": lambda self: "image/png"})()
        def __enter__(self): return self
        def __exit__(self, *_args): pass
        def read(self, _size): return b"\x89PNG\r\n\x1a\nimage"
    class ImageOpener:
        def open(self, request, timeout):
            assert request.full_url.startswith("https://docs.google.com/")
            assert timeout == 15
            return ImageResponse()
    monkeypatch.setattr(google_documents, "build_opener", lambda *_args: ImageOpener())
    data, media_type = google_documents.read_document_image("source12345", "image-1")
    assert data.startswith(b"\x89PNG")
    assert media_type == "image/png"


def test_image_proxy_retries_transient_network_failure(monkeypatch):
    monkeypatch.setattr(google_documents, "request_google_json", lambda *_args: {
        "inlineObjects": {"image-1": {"inlineObjectProperties": {"embeddedObject": {
            "imageProperties": {"contentUri": "https://docs.google.com/images/private"}}}}}})
    calls = []

    class ImageResponse:
        headers = type("Headers", (), {"get_content_type": lambda self: "image/png"})()
        def __enter__(self): return self
        def __exit__(self, *_args): pass
        def read(self, _size): return b"\x89PNG\r\n\x1a\nimage"

    class ImageOpener:
        def open(self, _request, timeout):
            calls.append(timeout)
            if len(calls) == 1:
                raise OSError("temporary network failure")
            return ImageResponse()

    monkeypatch.setattr(google_documents, "build_opener", lambda *_args: ImageOpener())
    monkeypatch.setattr(google_documents.time, "sleep", lambda _delay: None)
    data, media_type = google_documents.read_document_image("source12345", "image-1")
    assert len(calls) == 2
    assert data.startswith(b"\x89PNG")
    assert media_type == "image/png"


def test_reads_all_sheet_tabs_without_truncating(monkeypatch):
    calls = []

    def fake_request(_file_id, url):
        calls.append(url)
        if "fields=" in url:
            return {"properties": {"title": "Операции"}, "sheets": [
                {"properties": {"title": "Лист 1", "gridProperties": {"rowCount": 2, "columnCount": 2}}},
                {"properties": {"title": "Данные", "gridProperties": {"rowCount": 1, "columnCount": 1}}},
            ]}
        return {"values": [["А", "Б"]] if len(calls) == 2 else [["В"]]}

    monkeypatch.setattr(google_documents, "request_google_json", fake_request)
    data = google_documents.read_spreadsheet("sheet12345")
    assert [block["title"] for block in data["blocks"]] == ["Лист 1", "Данные"]
    assert "А\tБ" in data["text"] and "В" in data["text"]
    assert len(calls) == 3
