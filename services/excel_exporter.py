from __future__ import annotations

import io

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from models.schemas import CertificationReport
from utils.logger import get_logger

logger = get_logger(__name__)

# ── colour palette ────────────────────────────────────────────────────────────
_HEADER_FILL = PatternFill("solid", fgColor="1E293B")   # dark slate
_GREEN_FILL   = PatternFill("solid", fgColor="14532D")
_RED_FILL     = PatternFill("solid", fgColor="7F1D1D")
_YELLOW_FILL  = PatternFill("solid", fgColor="713F12")
_WHITE_FONT   = Font(color="FFFFFF", bold=True, size=10)
_BOLD_WHITE   = Font(color="FFFFFF", bold=True, size=9)
_NORMAL       = Font(color="E2E8F0", size=9)
_GREEN_FONT   = Font(color="86EFAC", bold=True, size=10)
_RED_FONT     = Font(color="FCA5A5", bold=True, size=10)


def _cell(ws, row: int, col: int, value, font=None, fill=None, wrap=False):
    c = ws.cell(row=row, column=col, value=value)
    if font:
        c.font = font
    if fill:
        c.fill = fill
    c.alignment = Alignment(wrap_text=wrap, vertical="top")
    return c


def build_excel_report(results: list[CertificationReport]) -> bytes:
    """Serialise a list of CertificationReport objects to an .xlsx bytes blob.

    Produces three sheets:
    - Summary: one row per certification with all key metrics
    - Skill Details: one row per certification with full skill lists
    - Canonical Skills: per-skill breakdown of ground-truth data

    Args:
        results: Completed pipeline results.

    Returns:
        Raw bytes of the .xlsx file.
    """
    wb = openpyxl.Workbook()

    # ── Sheet 1: Summary ──────────────────────────────────────────────────────
    ws_sum = wb.active
    ws_sum.title = "Summary"

    sum_headers = [
        "Certification",
        "Status",
        "Correct %",
        "Incorrect %",
        "Canonical Skills",
        "Blob Skills",
        "Matched",
        "Missing",
        "Extra",
        "Summary",
        "What Is Wrong",
        "Root Cause",
        "Human Validation Note",
    ]
    for col, h in enumerate(sum_headers, 1):
        _cell(ws_sum, 1, col, h, font=_WHITE_FONT, fill=_HEADER_FILL)

    for r, report in enumerate(results, 2):
        pct = report.validation_result.correct_percentage
        status = "Aligned" if pct >= 80 else "Partial" if pct >= 50 else "Poor"
        status_fill = _GREEN_FILL if pct >= 80 else _YELLOW_FILL if pct >= 50 else _RED_FILL
        pct_font = _GREEN_FONT if pct >= 80 else Font(color="FDE68A", bold=True, size=10) if pct >= 50 else _RED_FONT

        row_data = [
            report.certification,
            status,
            round(report.validation_result.correct_percentage, 2),
            round(report.validation_result.incorrect_percentage, 2),
            len(report.canonical_skills),
            len(report.blob_skills),
            len(report.same_skills),
            len(report.missing_skills),
            len(report.extra_skills),
            report.incorrect_data_reason.summary,
            report.incorrect_data_reason.what_is_wrong,
            report.incorrect_data_reason.root_cause,
            report.human_validation_note,
        ]
        for col, val in enumerate(row_data, 1):
            font = _NORMAL
            fill = None
            if col == 2:
                font = _BOLD_WHITE
                fill = status_fill
            elif col == 3:
                font = pct_font
            elif col == 4:
                # mirror the same alignment-tier thresholds used for Status and Correct%
                inc = report.validation_result.incorrect_percentage
                font = _NORMAL if inc == 0 else Font(color="FDE68A", bold=True, size=10) if inc <= 50 else _RED_FONT
            _cell(ws_sum, r, col, val, font=font, fill=fill, wrap=(col >= 10))

    # column widths for summary
    sum_widths = [40, 10, 12, 12, 16, 12, 10, 10, 8, 50, 60, 60, 60]
    for col, w in enumerate(sum_widths, 1):
        ws_sum.column_dimensions[get_column_letter(col)].width = w
    ws_sum.freeze_panes = "A2"

    # ── Sheet 2: Skill Details ────────────────────────────────────────────────
    ws_det = wb.create_sheet("Skill Details")

    det_headers = [
        "Certification",
        "Canonical Skills (ground truth)",
        "Blob Skills (AI extracted)",
        "Matched Skills",
        "Missing Skills",
        "Extra Skills",
        "Skills to Add",
        "Skills to Reconsider / Remove",
    ]
    for col, h in enumerate(det_headers, 1):
        _cell(ws_det, 1, col, h, font=_WHITE_FONT, fill=_HEADER_FILL)

    for r, report in enumerate(results, 2):
        row_data = [
            report.certification,
            ", ".join(report.canonical_skills),
            ", ".join(report.blob_skills),
            ", ".join(report.same_skills),
            ", ".join(report.missing_skills),
            ", ".join(report.extra_skills),
            ", ".join(report.incorrect_data_reason.what_needs_to_be_corrected.missing_skills_to_add),
            ", ".join(report.incorrect_data_reason.what_needs_to_be_corrected.skills_to_reconsider_or_remove),
        ]
        for col, val in enumerate(row_data, 1):
            _cell(ws_det, r, col, val, font=_NORMAL, wrap=True)

    det_widths = [40, 60, 60, 50, 50, 50, 50, 50]
    for col, w in enumerate(det_widths, 1):
        ws_det.column_dimensions[get_column_letter(col)].width = w
    ws_det.freeze_panes = "A2"

    # ── Sheet 3: Canonical Skills JSON ───────────────────────────────────────
    ws_can = wb.create_sheet("Canonical Skills")

    can_headers = [
        "Certification", "Skill Name", "Proficiency", "Level", "Score", "Domain", "Topic", "Description",
    ]
    for col, h in enumerate(can_headers, 1):
        _cell(ws_can, 1, col, h, font=_WHITE_FONT, fill=_HEADER_FILL)

    row_num = 2
    for report in results:
        for skill in report.canonical_skills_detail:
            row_data = [
                report.certification,
                skill.skill_name,
                skill.proficiency,
                skill.level,
                round(skill.score, 2),
                skill.domain or "",
                skill.topic or "",
                skill.description,
            ]
            for col, val in enumerate(row_data, 1):
                _cell(ws_can, row_num, col, val, font=_NORMAL, wrap=(col == 8))
            row_num += 1

    can_widths = [40, 30, 18, 8, 8, 20, 20, 60]
    for col, w in enumerate(can_widths, 1):
        ws_can.column_dimensions[get_column_letter(col)].width = w
    ws_can.freeze_panes = "A2"

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
