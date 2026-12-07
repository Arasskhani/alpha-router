"""Lightweight PPTX artifact validation for the sandbox broker image.

The broker image ships only a subset of ``app/``; this module avoids
``app.core.archive_safety`` (and ``app.config``). The API uses full
``validate_ooxml_archive`` for workspace ingress; egress from the sandbox
mirrors the checks in ``sandbox/runner.py``.
"""

from __future__ import annotations

import zipfile
from io import BytesIO


class PptxArtifactError(ValueError):
    pass


def validate_pptx_artifact(content: bytes) -> None:
    if not content.startswith(b"PK"):
        raise PptxArtifactError("Invalid PPTX artifact")
    try:
        with zipfile.ZipFile(BytesIO(content)) as archive:
            names = {entry.replace("\\", "/") for entry in archive.namelist()}
    except zipfile.BadZipFile as exc:
        raise PptxArtifactError("Invalid PPTX artifact") from exc
    if "ppt/presentation.xml" not in names or "[Content_Types].xml" not in names:
        raise PptxArtifactError("Invalid PPTX artifact")