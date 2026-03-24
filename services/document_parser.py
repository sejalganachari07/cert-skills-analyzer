from __future__ import annotations

import io
import re

import httpx
import pdfplumber

from utils.logger import get_logger

logger = get_logger(__name__)

_PDF_CONTENT_CAP = 12_000
_PAGE_CONTENT_CAP = 4_000


def _table_to_markdown(table: list[list[str | None]]) -> str:
    """Convert a pdfplumber table (list of rows) into a Markdown table string."""
    if not table:
        return ""
    rows = [[cell or "" for cell in row] for row in table]
    header = rows[0]
    divider = ["---"] * len(header)
    body = rows[1:]

    def fmt_row(r: list[str]) -> str:
        return "| " + " | ".join(r) + " |"

    return "\n".join([fmt_row(header), fmt_row(divider)] + [fmt_row(r) for r in body])


def _extract_pdf_content(pdf_bytes: bytes) -> str:
    """Extract text and tables from PDF bytes using pdfplumber.

    Tables are converted to Markdown so Agent 1 can read domain/weighting
    tables in structured form.

    Returns a single Markdown-like string with page text and tables interleaved.
    """
    sections: list[str] = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables()
            table_markdown = [_table_to_markdown(t) for t in tables if t]
            text = page.extract_text() or ""
            text = re.sub(r"\n{3,}", "\n\n", text).strip()
            if text:
                sections.append(text)
            sections.extend(md for md in table_markdown if md)
    return "\n\n".join(sections)


def _strip_html(html: str) -> str:
    """Remove HTML tags and collapse whitespace to plain text.

    Script and style blocks are removed entirely (including their content)
    before tag stripping to prevent minified JS/CSS polluting the output.
    """
    # drop <script>...</script> and <style>...</style> content
    html = re.sub(r"<script[^>]*>.*?</script>", " ", html, flags=re.IGNORECASE | re.DOTALL)
    html = re.sub(r"<style[^>]*>.*?</style>", " ", html, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def _is_pdf_response(response: httpx.Response) -> bool:
    """Return True if the response content is a PDF."""
    content_type = response.headers.get("content-type", "").lower()
    if "pdf" in content_type:
        return True
    # also check magic bytes — PDFs start with %PDF
    return response.content[:4] == b"%PDF"


async def fetch_url_content(url: str, cap: int = _PDF_CONTENT_CAP) -> str:
    """Fetch a URL and extract its text content.

    Automatically detects whether the response is a PDF or an HTML page:
    - PDF  → pdfplumber text + table extraction (Markdown output)
    - HTML → HTML tag stripping to plain text

    Args:
        url: The URL to fetch (PDF or webpage).
        cap: Maximum characters to return.

    Returns:
        Extracted text string capped at `cap` chars, or empty string on failure.
    """
    if not url:
        return ""
    try:
        async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
            response = await client.get(
                url,
                headers={"User-Agent": "Mozilla/5.0 (compatible; CertSkillsBot/1.0)"},
            )
            response.raise_for_status()
    except Exception as exc:
        logger.warning("Failed to fetch %s: %s", url, exc)
        return ""

    try:
        if _is_pdf_response(response):
            logger.info("Detected PDF at %s — using pdfplumber extraction", url)
            content = _extract_pdf_content(response.content)
        else:
            logger.info("Detected HTML/text at %s — stripping tags", url)
            content = _strip_html(response.text)

        if len(content) > cap:
            logger.warning("Content from %s truncated from %d to %d chars", url, len(content), cap)
            content = content[:cap]
        return content
    except Exception as exc:
        logger.error("Content extraction failed for %s: %s", url, exc)
        return ""


# ── Convenience wrappers kept for backward compatibility ──────────────────────

async def fetch_pdf_markdown(pdf_url: str) -> str:
    """Fetch exam guide PDF and extract text (alias for fetch_url_content)."""
    return await fetch_url_content(pdf_url, cap=_PDF_CONTENT_CAP)


async def fetch_cert_page_text(cert_url: str) -> str:
    """Fetch cert page (PDF or HTML) and extract text (alias for fetch_url_content)."""
    return await fetch_url_content(cert_url, cap=_PAGE_CONTENT_CAP)
