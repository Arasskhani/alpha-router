"""A cited knowledge source never runs script on the application's origin.

``GET /api/agents/citations/{run}/{citation}/content`` replayed the stored type
of the source, inline. The knowledge base accepts ``.html`` as ``text/html`` and
a URL connector keeps whatever type the remote site sent, so "view source" on an
HTML document executed it on Alpharouter's own origin, where the CSRF cookie is
readable by design. Only types that cannot run script are shown inline now;
everything else is an opaque download, and every non-PDF answer is sandboxed.
"""

from __future__ import annotations

import pytest

from app.api.agents import download_citation_source
from app.models.agent_runtime import AgentCitation, AgentRun
from app.models.knowledge import KnowledgeBase, KnowledgeDocument, KnowledgeDocumentVersion
from app.services.attachment_policy import (
    CITATION_INLINE_MIMES,
    UNSAFE_MEDIA_MIMES,
    citation_response_type_and_disposition,
)

PAYLOAD = b"<html><script>alert(document.cookie)</script></html>"


async def _cited(db_session, user, *, file_name: str, mime: str) -> tuple[str, str]:
    base = KnowledgeBase(id="kb-1", name="Handbook", slug="handbook")
    document = KnowledgeDocument(id="doc-1", knowledge_base_id=base.id, canonical_key=file_name, title="Source")
    version = KnowledgeDocumentVersion(
        id="ver-1",
        document_id=document.id,
        version_number=1,
        storage_key="kb/doc-1/v1",
        file_name=file_name,
        mime_type=mime,
        size_bytes=len(PAYLOAD),
        sha256="b" * 64,
    )
    run = AgentRun(
        id="run-1",
        correlation_id="corr-1",
        user_id=user.id,
        source="chat",
        status="succeeded",
        routing_outcome="explicit",
        query_sha256="a" * 64,
    )
    db_session.add_all([base, document, version, run])
    await db_session.flush()
    db_session.add(
        AgentCitation(
            id="cit-1",
            agent_run_id=run.id,
            citation_id="c1",
            knowledge_base_id=base.id,
            document_id=document.id,
            document_version_id=version.id,
            title="Source",
            file_name=file_name,
            mime_type=mime,
            authority="reference",
            classification="internal",
            content_hash="c" * 64,
        )
    )
    await db_session.flush()
    return run.id, "c1"


@pytest.fixture
def stored_source(monkeypatch):
    class _Store:
        async def get(self, key, **_kwargs):
            return b"envelope"

    monkeypatch.setattr("app.api.agents.default_knowledge_object_store", lambda: _Store())
    monkeypatch.setattr("app.api.agents.decrypt_bytes", lambda envelope, associated_data: PAYLOAD)


@pytest.mark.parametrize(
    ("file_name", "mime"),
    [
        ("page.html", "text/html"),
        ("page.htm", "text/html; charset=utf-8"),
        ("logo.svg", "image/svg+xml"),
        ("doc.xhtml", "application/xhtml+xml"),
        ("feed.xml", "application/xml"),
        ("feed.xml", "text/xml"),
        ("unknown.bin", ""),
        ("odd.dat", "application/x-unknown"),
    ],
)
async def test_an_active_or_unknown_source_is_only_ever_downloaded(db_session, user, stored_source, file_name, mime):
    run_id, citation_id = await _cited(db_session, user, file_name=file_name, mime=mime)

    response = await download_citation_source(run_id, citation_id, db_session, user)

    assert response.media_type == "application/octet-stream"
    assert response.headers["content-disposition"].startswith("attachment;")
    assert "sandbox" in response.headers["content-security-policy"]
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize(
    ("file_name", "mime", "served"),
    [
        ("policy.pdf", "application/pdf", "application/pdf"),
        ("notes.txt", "text/plain", "text/plain; charset=utf-8"),
        ("readme.md", "text/markdown", "text/plain; charset=utf-8"),
        ("table.csv", "text/csv", "text/plain; charset=utf-8"),
        ("chart.png", "image/png", "image/png"),
    ],
)
async def test_a_passive_source_can_still_be_viewed(db_session, user, stored_source, file_name, mime, served):
    run_id, citation_id = await _cited(db_session, user, file_name=file_name, mime=mime)

    response = await download_citation_source(run_id, citation_id, db_session, user)

    assert response.media_type == served
    assert response.headers["content-disposition"].startswith("inline;")
    if served == "application/pdf":
        # The browser's PDF viewer cannot load inside a sandboxed document.
        assert "content-security-policy" not in response.headers
    else:
        assert "sandbox" in response.headers["content-security-policy"]


def test_no_unsafe_type_is_ever_inline():
    assert not CITATION_INLINE_MIMES & UNSAFE_MEDIA_MIMES
    for mime in sorted(UNSAFE_MEDIA_MIMES):
        media_type, disposition = citation_response_type_and_disposition(file_name="x", stored_mime=mime)
        assert media_type == "application/octet-stream", mime
        assert disposition.startswith("attachment;"), mime


def test_the_file_name_cannot_break_the_header():
    _media_type, disposition = citation_response_type_and_disposition(
        file_name='evil"\r\nSet-Cookie: x=1.html', stored_mime="text/html"
    )
    assert "\r" not in disposition and "\n" not in disposition
    assert disposition.count('"') == 2
