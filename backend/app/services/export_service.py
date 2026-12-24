import io
import re
from datetime import UTC, datetime
from typing import Any
from xml.sax.saxutils import escape as xml_escape

from docx import Document
from docx.shared import Inches as DocxInches
from docx.shared import Pt as DocxPt
from docx.shared import RGBColor as DocxRGBColor
from pptx import Presentation
from pptx.dml.color import RGBColor as PptxRGBColor
from pptx.util import Inches as PptxInches
from pptx.util import Pt as PptxPt
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas as pdf_canvas
from reportlab.platypus import (
    HRFlowable,
    ListFlowable,
    ListItem,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.schemas.business_plan import (
    BusinessPlanFinancialSnapshot,
    BusinessPlanResponse,
)
from app.schemas.pitch_deck import PitchDeckResponse, PitchDeckSlide

MIME_PDF = "application/pdf"
MIME_DOCX = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)
MIME_PPTX = (
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
)

EXPORT_MIME_TYPES: dict[str, str] = {
    "pdf": MIME_PDF,
    "docx": MIME_DOCX,
    "pptx": MIME_PPTX,
}

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9_-]+")
_FINANCIAL_MISSING_NOTICE = (
    "Financial estimates have not yet been calculated for this project."
)

# Color palette (clean navy + slate + subtle teal accent)
_NAVY_HEX = "#0F172A"
_ACCENT_HEX = "#0D9488"
_SLATE_HEX = "#334155"
_MUTED_HEX = "#64748B"
_LIGHT_BG_HEX = "#F1F5F9"
_BORDER_HEX = "#CBD5E1"

_PPTX_NAVY = PptxRGBColor(0x0F, 0x17, 0x2A)
_PPTX_ACCENT = PptxRGBColor(0x0D, 0x94, 0x88)
_PPTX_SLATE = PptxRGBColor(0x33, 0x41, 0x55)
_PPTX_MUTED = PptxRGBColor(0x64, 0x74, 0x8B)
_PPTX_LIGHT_BG = PptxRGBColor(0xF1, 0xF5, 0xF9)
_PPTX_WHITE = PptxRGBColor(0xFF, 0xFF, 0xFF)
_PPTX_WARN_BG = PptxRGBColor(0xFE, 0xF3, 0xC7)
_PPTX_WARN_TEXT = PptxRGBColor(0x92, 0x40, 0x0E)


def sanitize_filename(project_title: str, suffix: str, ext: str) -> str:
    """Build a safe ASCII Content-Disposition filename without traversal/CRLF/quotes."""
    safe_title = _SAFE_FILENAME_RE.sub("_", project_title).strip("_-") or "startupgen"
    safe_suffix = _SAFE_FILENAME_RE.sub("_", suffix).strip("_-") or "report"
    cleaned = f"{safe_title}-{safe_suffix}"[:80].strip("_-") or f"startupgen-{safe_suffix}"
    safe_ext = _SAFE_FILENAME_RE.sub("", ext.lower())[:8] or "bin"
    return f"{cleaned}.{safe_ext}"


def _esc(value: object) -> str:
    return xml_escape(str(value if value is not None else ""))


def _format_dt(value: datetime | None) -> str:
    if value is None:
        return "Unavailable"
    dt = value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
    return dt.strftime("%Y-%m-%d %H:%M UTC")


def _format_money(value: float | int | None, currency: str) -> str:
    if value is None:
        return "N/A"
    code = (currency or "INR").strip().upper()
    return f"{code} {float(value):,.2f}"


def _format_percent(value: float | None) -> str:
    if value is None:
        return "N/A"
    return f"{float(value):.2f}%"


def _financial_calc_rows(snapshot: BusinessPlanFinancialSnapshot) -> list[tuple[str, str]]:
    c = snapshot.calculations
    cur = snapshot.currency
    return [
        ("Total Setup Costs", _format_money(c.total_setup_costs, cur)),
        ("Monthly Fixed Expenses", _format_money(c.total_monthly_fixed_expenses, cur)),
        ("Monthly Variable Expenses", _format_money(c.total_variable_expenses, cur)),
        ("Monthly Revenue", _format_money(c.monthly_revenue, cur)),
        ("Monthly Total Expenses", _format_money(c.monthly_total_expenses, cur)),
        ("Monthly Profit / Loss", _format_money(c.monthly_profit_or_loss, cur)),
        ("Profit Margin", _format_percent(c.profit_margin_percent)),
        ("Contribution Margin / Unit", _format_money(c.contribution_margin_per_unit, cur)),
        (
            "Break-Even Units",
            str(c.break_even_units) if c.break_even_achievable and c.break_even_units is not None else "Not achievable",
        ),
        (
            "Break-Even Revenue",
            _format_money(c.break_even_revenue, cur) if c.break_even_achievable else "Not achievable",
        ),
        ("Total Available Capital", _format_money(c.total_available_capital, cur)),
        ("Budget Remaining After Setup", _format_money(c.budget_remaining_after_setup, cur)),
        ("Budget Shortfall", _format_money(c.budget_shortfall, cur)),
    ]


class _NumberedCanvas(pdf_canvas.Canvas):
    """Two-pass ReportLab canvas rendering 'Page X of Y' footers."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict[str, Any]] = []

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_footer(total_pages)
            super().showPage()
        super().save()

    def _draw_footer(self, total_pages: int) -> None:
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor(_MUTED_HEX))
        page_width = letter[0]
        self.drawString(0.75 * inch, 0.45 * inch, "StartupGen AI — Generated Report Export")
        self.drawRightString(
            page_width - 0.75 * inch,
            0.45 * inch,
            f"Page {self._pageNumber} of {total_pages}",
        )
        self.restoreState()


def build_business_plan_pdf(
    project_title: str,
    report: BusinessPlanResponse,
) -> bytes:
    """Render a saved BusinessPlanResponse into an in-memory PDF byte string."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title=f"{project_title} - Business Plan",
        author="StartupGen AI",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SGTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=22,
        leading=26,
        textColor=colors.white,
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "SGSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#CBD5E1"),
    )
    h1_style = ParagraphStyle(
        "SGH1",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=13,
        leading=17,
        textColor=colors.HexColor(_NAVY_HEX),
        spaceBefore=14,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "SGBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor(_SLATE_HEX),
        spaceAfter=6,
    )
    small_style = ParagraphStyle(
        "SGSmall",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=11,
        textColor=colors.HexColor(_MUTED_HEX),
    )
    callout_style = ParagraphStyle(
        "SGCallout",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor(_SLATE_HEX),
    )

    story: list[Any] = []

    # Cover / Header banner
    banner = Table(
        [
            [Paragraph(_esc(project_title), title_style)],
            [Paragraph("Comprehensive Business Plan Report", subtitle_style)],
        ],
        colWidths=[7.0 * inch],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(_NAVY_HEX)),
                ("LEFTPADDING", (0, 0), (-1, -1), 16),
                ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                ("TOPPADDING", (0, 0), (0, 0), 16),
                ("BOTTOMPADDING", (0, 1), (0, 1), 14),
                ("LINEBELOW", (0, 1), (0, 1), 3, colors.HexColor(_ACCENT_HEX)),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 10))

    # Metadata table
    meta_rows = [
        [Paragraph("<b>Report ID</b>", small_style), Paragraph(_esc(report.id), small_style),
         Paragraph("<b>Project ID</b>", small_style), Paragraph(_esc(report.project_id), small_style)],
        [Paragraph("<b>Model ID</b>", small_style), Paragraph(_esc(report.model_id or "N/A"), small_style),
         Paragraph("<b>Generated At</b>", small_style), Paragraph(_esc(_format_dt(report.created_at)), small_style)],
    ]
    meta_tbl = Table(meta_rows, colWidths=[1.1 * inch, 2.4 * inch, 1.1 * inch, 2.4 * inch])
    meta_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(_LIGHT_BG_HEX)),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER_HEX)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(meta_tbl)
    story.append(Spacer(1, 8))

    # Disclaimer box
    disc_tbl = Table([[Paragraph(_esc(report.disclaimer), callout_style)]], colWidths=[7.0 * inch])
    disc_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FEF9C3")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#F59E0B")),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(disc_tbl)

    def _add_section_heading(title: str) -> None:
        story.append(Paragraph(_esc(title), h1_style))
        story.append(HRFlowable(width="100%", thickness=0.6, color=colors.HexColor(_BORDER_HEX)))
        story.append(Spacer(1, 4))

    def _add_bullets(items: list[str]) -> None:
        if not items:
            story.append(Paragraph("None provided.", body_style))
            return
        flow = ListFlowable(
            [ListItem(Paragraph(_esc(item), body_style)) for item in items],
            bulletType="bullet",
            leftIndent=14,
            bulletFontSize=8,
        )
        story.append(flow)
        story.append(Spacer(1, 4))

    sec = report.sections
    narrative_sections = [
        ("1. Executive Summary", sec.executive_summary),
        ("2. Problem Statement", sec.problem_statement),
        ("3. Proposed Solution", sec.proposed_solution),
        ("4. Product / Service Description", sec.product_service_description),
        ("5. Target Market", sec.target_market),
        ("6. Market and Competitor Analysis", sec.market_and_competitor_analysis),
        ("7. Marketing and Sales Strategy", sec.marketing_and_sales_strategy),
        ("8. Business Model", sec.business_model),
        ("9. Operations Plan", sec.operations_plan),
        ("10. Financial Estimates Narrative", sec.financial_estimates_narrative),
    ]
    for heading, text in narrative_sections:
        _add_section_heading(heading)
        story.append(Paragraph(_esc(text), body_style))

    # Financial Snapshot tables
    _add_section_heading("Deterministic Financial Snapshot")
    if report.financial_snapshot is None:
        story.append(Paragraph(_esc(_FINANCIAL_MISSING_NOTICE), callout_style))
    else:
        fin = report.financial_snapshot
        calc_data = [
            [Paragraph("<b>Metric</b>", small_style), Paragraph("<b>Value</b>", small_style)]
        ]
        for label, val in _financial_calc_rows(fin):
            calc_data.append(
                [Paragraph(_esc(label), small_style), Paragraph(_esc(val), small_style)]
            )
        calc_tbl = Table(calc_data, colWidths=[3.5 * inch, 3.5 * inch], repeatRows=1)
        calc_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_LIGHT_BG_HEX)),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER_HEX)),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(calc_tbl)
        story.append(Spacer(1, 6))
        story.append(Paragraph(f"<i>Note:</i> {_esc(fin.calculations.break_even_note)}", small_style))
        story.append(Spacer(1, 6))

        if fin.scenarios:
            scen_data = [
                [
                    Paragraph("<b>Scenario</b>", small_style),
                    Paragraph("<b>Units</b>", small_style),
                    Paragraph("<b>Revenue</b>", small_style),
                    Paragraph("<b>Expenses</b>", small_style),
                    Paragraph("<b>Profit / Loss</b>", small_style),
                    Paragraph("<b>Margin</b>", small_style),
                ]
            ]
            for s in fin.scenarios:
                scen_data.append(
                    [
                        Paragraph(_esc(s.name.capitalize()), small_style),
                        Paragraph(_esc(s.units_sold), small_style),
                        Paragraph(_esc(_format_money(s.monthly_revenue, fin.currency)), small_style),
                        Paragraph(_esc(_format_money(s.monthly_total_expenses, fin.currency)), small_style),
                        Paragraph(_esc(_format_money(s.monthly_profit_or_loss, fin.currency)), small_style),
                        Paragraph(_esc(_format_percent(s.profit_margin_percent)), small_style),
                    ]
                )
            scen_tbl = Table(
                scen_data,
                colWidths=[0.95 * inch, 0.65 * inch, 1.4 * inch, 1.4 * inch, 1.4 * inch, 1.2 * inch],
                repeatRows=1,
            )
            scen_tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_LIGHT_BG_HEX)),
                        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER_HEX)),
                        ("LEFTPADDING", (0, 0), (-1, -1), 4),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                        ("TOPPADDING", (0, 0), (-1, -1), 3),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                    ]
                )
            )
            story.append(scen_tbl)

    _add_section_heading("11. Risks and Challenges")
    _add_bullets(sec.risks_and_challenges)

    _add_section_heading("12. Future Growth Opportunities")
    _add_bullets(sec.future_growth_opportunities)

    _add_section_heading("Research Findings (Source-Backed)")
    _add_bullets(sec.research_findings)

    _add_section_heading("AI Suggestions")
    _add_bullets(sec.ai_suggestions)

    _add_section_heading("Assumptions and Limitations")
    _add_bullets(sec.assumptions_and_limitations)

    _add_section_heading("Upstream Report Coverage")
    used_str = ", ".join(report.source_reports_used) if report.source_reports_used else "None"
    missing_str = ", ".join(report.missing_source_reports) if report.missing_source_reports else "None"
    story.append(Paragraph(f"<b>Saved reports used:</b> {_esc(used_str)}", body_style))
    story.append(Paragraph(f"<b>Missing upstream reports:</b> {_esc(missing_str)}", body_style))

    _add_section_heading("Source References")
    if not report.research_sources:
        story.append(Paragraph("No external research sources were attached to this report.", body_style))
    else:
        src_data = [
            [
                Paragraph("<b>Title</b>", small_style),
                Paragraph("<b>URL</b>", small_style),
                Paragraph("<b>Dates</b>", small_style),
            ]
        ]
        for src in report.research_sources:
            pub = src.published_date or "Publication date unavailable"
            date_cell = f"Published: {pub}\nRetrieved: {_format_dt(src.retrieved_at)}"
            src_data.append(
                [
                    Paragraph(_esc(src.title), small_style),
                    Paragraph(_esc(src.url), small_style),
                    Paragraph(_esc(date_cell).replace("\n", "<br/>"), small_style),
                ]
            )
        src_tbl = Table(src_data, colWidths=[2.0 * inch, 3.0 * inch, 2.0 * inch], repeatRows=1)
        src_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_LIGHT_BG_HEX)),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER_HEX)),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(src_tbl)

    doc.build(story, canvasmaker=_NumberedCanvas)
    return buf.getvalue()


def build_business_plan_docx(
    project_title: str,
    report: BusinessPlanResponse,
) -> bytes:
    """Render a saved BusinessPlanResponse into an editable in-memory DOCX file."""
    document = Document()
    title_para = document.add_heading(project_title, level=0)
    if title_para.runs:
        title_para.runs[0].font.color.rgb = DocxRGBColor(0x0F, 0x17, 0x2A)
    subtitle = document.add_paragraph("Comprehensive Business Plan Report — StartupGen AI")
    if subtitle.runs:
        subtitle.runs[0].italic = True
        subtitle.runs[0].font.color.rgb = DocxRGBColor(0x64, 0x74, 0x8B)

    meta_tbl = document.add_table(rows=2, cols=4)
    meta_tbl.style = "Light List Accent 1"
    meta_entries = [
        ("Report ID", report.id, "Project ID", report.project_id),
        ("Model ID", report.model_id or "N/A", "Generated At", _format_dt(report.created_at)),
    ]
    for row_idx, (k1, v1, k2, v2) in enumerate(meta_entries):
        cells = meta_tbl.rows[row_idx].cells
        cells[0].text = k1
        cells[1].text = v1
        cells[2].text = k2
        cells[3].text = v2

    disc = document.add_paragraph()
    disc_run = disc.add_run(f"Disclaimer: {report.disclaimer}")
    disc_run.italic = True
    disc_run.font.size = DocxPt(9)

    sec = report.sections
    narrative_sections = [
        ("1. Executive Summary", sec.executive_summary),
        ("2. Problem Statement", sec.problem_statement),
        ("3. Proposed Solution", sec.proposed_solution),
        ("4. Product / Service Description", sec.product_service_description),
        ("5. Target Market", sec.target_market),
        ("6. Market and Competitor Analysis", sec.market_and_competitor_analysis),
        ("7. Marketing and Sales Strategy", sec.marketing_and_sales_strategy),
        ("8. Business Model", sec.business_model),
        ("9. Operations Plan", sec.operations_plan),
        ("10. Financial Estimates Narrative", sec.financial_estimates_narrative),
    ]
    for heading, text in narrative_sections:
        document.add_heading(heading, level=1)
        document.add_paragraph(text)

    document.add_heading("Deterministic Financial Snapshot", level=1)
    if report.financial_snapshot is None:
        p = document.add_paragraph()
        r = p.add_run(_FINANCIAL_MISSING_NOTICE)
        r.italic = True
    else:
        fin = report.financial_snapshot
        calc_rows = _financial_calc_rows(fin)
        calc_tbl = document.add_table(rows=len(calc_rows) + 1, cols=2)
        calc_tbl.style = "Light Grid Accent 1"
        calc_tbl.rows[0].cells[0].text = "Metric"
        calc_tbl.rows[0].cells[1].text = "Value"
        for idx, (label, val) in enumerate(calc_rows, start=1):
            calc_tbl.rows[idx].cells[0].text = label
            calc_tbl.rows[idx].cells[1].text = val
        note_p = document.add_paragraph()
        note_p.add_run(f"Note: {fin.calculations.break_even_note}").italic = True

        if fin.scenarios:
            document.add_heading("Sales Scenarios", level=2)
            scen_tbl = document.add_table(rows=len(fin.scenarios) + 1, cols=6)
            scen_tbl.style = "Light Grid Accent 1"
            headers = ("Scenario", "Units", "Revenue", "Expenses", "Profit / Loss", "Margin")
            for c_idx, h in enumerate(headers):
                scen_tbl.rows[0].cells[c_idx].text = h
            for r_idx, s in enumerate(fin.scenarios, start=1):
                cells = scen_tbl.rows[r_idx].cells
                cells[0].text = s.name.capitalize()
                cells[1].text = str(s.units_sold)
                cells[2].text = _format_money(s.monthly_revenue, fin.currency)
                cells[3].text = _format_money(s.monthly_total_expenses, fin.currency)
                cells[4].text = _format_money(s.monthly_profit_or_loss, fin.currency)
                cells[5].text = _format_percent(s.profit_margin_percent)

    def _add_bullets(heading: str, items: list[str]) -> None:
        document.add_heading(heading, level=1)
        if not items:
            document.add_paragraph("None provided.")
            return
        for item in items:
            document.add_paragraph(item, style="List Bullet")

    _add_bullets("11. Risks and Challenges", sec.risks_and_challenges)
    _add_bullets("12. Future Growth Opportunities", sec.future_growth_opportunities)
    _add_bullets("Research Findings (Source-Backed)", sec.research_findings)
    _add_bullets("AI Suggestions", sec.ai_suggestions)
    _add_bullets("Assumptions and Limitations", sec.assumptions_and_limitations)

    document.add_heading("Upstream Report Coverage", level=1)
    document.add_paragraph(
        f"Saved reports used: {', '.join(report.source_reports_used) or 'None'}"
    )
    document.add_paragraph(
        f"Missing upstream reports: {', '.join(report.missing_source_reports) or 'None'}"
    )

    document.add_heading("Source References", level=1)
    if not report.research_sources:
        document.add_paragraph("No external research sources were attached to this report.")
    else:
        src_tbl = document.add_table(rows=len(report.research_sources) + 1, cols=3)
        src_tbl.style = "Light Grid Accent 1"
        src_tbl.rows[0].cells[0].text = "Title"
        src_tbl.rows[0].cells[1].text = "URL"
        src_tbl.rows[0].cells[2].text = "Dates"
        for idx, src in enumerate(report.research_sources, start=1):
            pub = src.published_date or "Publication date unavailable"
            cells = src_tbl.rows[idx].cells
            cells[0].text = src.title
            cells[1].text = src.url
            cells[2].text = f"Published: {pub}\nRetrieved: {_format_dt(src.retrieved_at)}"
        src_tbl.columns[0].width = DocxInches(2.0)

    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def _set_slide_bg(slide: Any, color: PptxRGBColor) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def _add_rect(
    slide: Any,
    left: float,
    top: float,
    width: float,
    height: float,
    fill_color: PptxRGBColor,
) -> Any:
    shape = slide.shapes.add_shape(
        1,  # MSO_SHAPE.RECTANGLE
        PptxInches(left),
        PptxInches(top),
        PptxInches(width),
        PptxInches(height),
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    shape.line.fill.background()
    return shape


def _add_bullets_textbox(
    slide: Any,
    left: float,
    top: float,
    width: float,
    height: float,
    bullets: list[str],
    *,
    font_size: int = 16,
    color: PptxRGBColor = _PPTX_SLATE,
) -> None:
    box = slide.shapes.add_textbox(
        PptxInches(left),
        PptxInches(top),
        PptxInches(width),
        PptxInches(height),
    )
    tf = box.text_frame
    tf.word_wrap = True
    for idx, text in enumerate(bullets):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.text = f"• {text}"
        p.font.size = PptxPt(font_size)
        p.font.color.rgb = color
        p.space_after = PptxPt(10)


def _set_notes(slide: Any, text: str) -> None:
    notes_slide = slide.notes_slide
    notes_slide.notes_text_frame.text = text


def build_pitch_deck_pptx(
    project_title: str,
    report: PitchDeckResponse,
) -> bytes:
    """Render a saved PitchDeckResponse into a 16:9 11-slide in-memory PPTX deck."""
    prs = Presentation()
    prs.slide_width = PptxInches(13.333)
    prs.slide_height = PptxInches(7.5)
    blank = prs.slide_layouts[6]

    deck = report.deck

    # Slide 1: Cover / Title and Overview
    s1 = prs.slides.add_slide(blank)
    _set_slide_bg(s1, _PPTX_NAVY)
    _add_rect(s1, 0, 0, 13.333, 0.14, _PPTX_ACCENT)

    meta_box = s1.shapes.add_textbox(
        PptxInches(0.8), PptxInches(0.9), PptxInches(11.5), PptxInches(0.4)
    )
    mp = meta_box.text_frame.paragraphs[0]
    mp.text = f"STARTUPGEN AI  |  PITCH DECK  |  {_format_dt(report.created_at)}"
    mp.font.size = PptxPt(11)
    mp.font.color.rgb = _PPTX_ACCENT

    t_box = s1.shapes.add_textbox(
        PptxInches(0.8), PptxInches(1.45), PptxInches(11.5), PptxInches(1.2)
    )
    tp = t_box.text_frame.paragraphs[0]
    tp.text = project_title
    tp.font.size = PptxPt(40)
    tp.font.bold = True
    tp.font.color.rgb = _PPTX_WHITE

    hl_box = s1.shapes.add_textbox(
        PptxInches(0.8), PptxInches(2.65), PptxInches(11.5), PptxInches(0.9)
    )
    htf = hl_box.text_frame
    htf.word_wrap = True
    hp = htf.paragraphs[0]
    hp.text = deck.title_and_overview.headline
    hp.font.size = PptxPt(20)
    hp.font.color.rgb = PptxRGBColor(0xCB, 0xD5, 0xE1)

    _add_bullets_textbox(
        s1,
        0.8,
        3.8,
        11.2,
        2.8,
        deck.title_and_overview.bullet_points,
        font_size=16,
        color=PptxRGBColor(0xE2, 0xE8, 0xF0),
    )
    _set_notes(s1, deck.title_and_overview.speaker_notes)

    # Slides 2-10
    ordered_slides: list[tuple[int, PitchDeckSlide, bool]] = [
        (2, deck.problem, False),
        (3, deck.solution, False),
        (4, deck.product_or_service, False),
        (5, deck.target_market_and_opportunity, False),
        (6, deck.competitor_analysis, False),
        (7, deck.business_model, False),
        (8, deck.financial_overview, True),
        (9, deck.growth_strategy, False),
        (10, deck.investor_summary, False),
    ]

    for num, slide_data, is_financial in ordered_slides:
        slide = prs.slides.add_slide(blank)
        _set_slide_bg(slide, _PPTX_WHITE)
        _add_rect(slide, 0, 0, 13.333, 1.15, _PPTX_NAVY)
        _add_rect(slide, 0, 1.15, 13.333, 0.06, _PPTX_ACCENT)

        num_box = slide.shapes.add_textbox(
            PptxInches(0.75), PptxInches(0.22), PptxInches(3.0), PptxInches(0.3)
        )
        np = num_box.text_frame.paragraphs[0]
        np.text = f"SLIDE {num} / 10"
        np.font.size = PptxPt(10)
        np.font.bold = True
        np.font.color.rgb = _PPTX_ACCENT

        title_box = slide.shapes.add_textbox(
            PptxInches(0.75), PptxInches(0.48), PptxInches(11.8), PptxInches(0.55)
        )
        stp = title_box.text_frame.paragraphs[0]
        stp.text = slide_data.title
        stp.font.size = PptxPt(26)
        stp.font.bold = True
        stp.font.color.rgb = _PPTX_WHITE

        # Headline callout bar
        _add_rect(slide, 0.75, 1.48, 11.8, 0.72, _PPTX_LIGHT_BG)
        h_box = slide.shapes.add_textbox(
            PptxInches(0.95), PptxInches(1.58), PptxInches(11.4), PptxInches(0.55)
        )
        ht = h_box.text_frame
        ht.word_wrap = True
        h_p = ht.paragraphs[0]
        h_p.text = slide_data.headline
        h_p.font.size = PptxPt(16)
        h_p.font.bold = True
        h_p.font.color.rgb = _PPTX_NAVY

        if is_financial:
            # Left column: concise bullets; Right column: deterministic financial snapshot table or notice
            _add_bullets_textbox(slide, 0.75, 2.5, 5.5, 4.1, slide_data.bullet_points, font_size=14)
            if report.financial_snapshot is None:
                _add_rect(slide, 6.65, 2.55, 5.9, 1.25, _PPTX_WARN_BG)
                wbox = slide.shapes.add_textbox(
                    PptxInches(6.9), PptxInches(2.85), PptxInches(5.4), PptxInches(0.75)
                )
                wtf = wbox.text_frame
                wtf.word_wrap = True
                wp = wtf.paragraphs[0]
                wp.text = _FINANCIAL_MISSING_NOTICE
                wp.font.size = PptxPt(15)
                wp.font.bold = True
                wp.font.color.rgb = _PPTX_WARN_TEXT
            else:
                fin = report.financial_snapshot
                key_rows = [
                    ("Total Setup Costs", _format_money(fin.calculations.total_setup_costs, fin.currency)),
                    ("Monthly Fixed Exp.", _format_money(fin.calculations.total_monthly_fixed_expenses, fin.currency)),
                    ("Monthly Revenue", _format_money(fin.calculations.monthly_revenue, fin.currency)),
                    ("Monthly Profit / Loss", _format_money(fin.calculations.monthly_profit_or_loss, fin.currency)),
                    (
                        "Break-Even Units",
                        str(fin.calculations.break_even_units)
                        if fin.calculations.break_even_achievable
                        and fin.calculations.break_even_units is not None
                        else "Not achievable",
                    ),
                    ("Available Capital", _format_money(fin.calculations.total_available_capital, fin.currency)),
                    ("Budget After Setup", _format_money(fin.calculations.budget_remaining_after_setup, fin.currency)),
                ]
                tbl_shape = slide.shapes.add_table(
                    len(key_rows) + 1,
                    2,
                    PptxInches(6.65),
                    PptxInches(2.5),
                    PptxInches(5.9),
                    PptxInches(3.6),
                )
                tbl = tbl_shape.table
                tbl.columns[0].width = PptxInches(3.0)
                tbl.columns[1].width = PptxInches(2.9)
                tbl.cell(0, 0).text = "Metric"
                tbl.cell(0, 1).text = "Saved Value"
                for col in (0, 1):
                    tbl.cell(0, col).text_frame.paragraphs[0].font.bold = True
                    tbl.cell(0, col).text_frame.paragraphs[0].font.size = PptxPt(12)
                for idx, (label, val) in enumerate(key_rows, start=1):
                    tbl.cell(idx, 0).text = label
                    tbl.cell(idx, 1).text = val
                    for col in (0, 1):
                        tbl.cell(idx, col).text_frame.paragraphs[0].font.size = PptxPt(12)
        else:
            _add_bullets_textbox(slide, 0.85, 2.55, 11.6, 4.1, slide_data.bullet_points, font_size=17)

        # Footer
        fbox = slide.shapes.add_textbox(
            PptxInches(0.75), PptxInches(6.95), PptxInches(11.8), PptxInches(0.35)
        )
        fp = fbox.text_frame.paragraphs[0]
        fp.text = f"{project_title}  |  StartupGen AI  |  Model: {report.model_id or 'N/A'}"
        fp.font.size = PptxPt(9)
        fp.font.color.rgb = _PPTX_MUTED

        _set_notes(slide, slide_data.speaker_notes)

    # Slide 11: Appendix — Sources, Assumptions & Limitations
    app_slide = prs.slides.add_slide(blank)
    _set_slide_bg(app_slide, _PPTX_WHITE)
    _add_rect(app_slide, 0, 0, 13.333, 1.15, _PPTX_NAVY)
    _add_rect(app_slide, 0, 1.15, 13.333, 0.06, _PPTX_ACCENT)

    an = app_slide.shapes.add_textbox(
        PptxInches(0.75), PptxInches(0.22), PptxInches(4.0), PptxInches(0.3)
    )
    anp = an.text_frame.paragraphs[0]
    anp.text = "APPENDIX"
    anp.font.size = PptxPt(10)
    anp.font.bold = True
    anp.font.color.rgb = _PPTX_ACCENT

    at = app_slide.shapes.add_textbox(
        PptxInches(0.75), PptxInches(0.48), PptxInches(11.8), PptxInches(0.55)
    )
    atp = at.text_frame.paragraphs[0]
    atp.text = "Sources, Assumptions & Limitations"
    atp.font.size = PptxPt(26)
    atp.font.bold = True
    atp.font.color.rgb = _PPTX_WHITE

    left_items = [
        "Research Findings:",
        *(deck.research_findings[:3] or ["No retrieved research findings attached."]),
        "Assumptions & Limitations:",
        *(deck.assumptions_and_limitations[:4] or ["None specified."]),
    ]
    _add_bullets_textbox(app_slide, 0.75, 1.5, 5.8, 4.9, left_items, font_size=12)

    source_lines = [
        "Missing Upstream Reports: "
        + (", ".join(report.missing_source_reports) if report.missing_source_reports else "None"),
        "AI Suggestions:",
        *(deck.ai_suggestions[:2] or ["None specified."]),
        "Source References:",
        *(
            [f"{s.title} — {s.url}" for s in report.research_sources[:5]]
            if report.research_sources
            else ["No external research sources attached."]
        ),
    ]
    _add_bullets_textbox(app_slide, 6.85, 1.5, 5.75, 4.9, source_lines, font_size=11)

    dbox = app_slide.shapes.add_textbox(
        PptxInches(0.75), PptxInches(6.55), PptxInches(11.8), PptxInches(0.65)
    )
    dtf = dbox.text_frame
    dtf.word_wrap = True
    dp = dtf.paragraphs[0]
    dp.text = f"Disclaimer: {report.disclaimer}"
    dp.font.size = PptxPt(9)
    dp.font.color.rgb = _PPTX_MUTED

    _set_notes(
        app_slide,
        "Appendix summarizing retrieved source references, assumptions, missing upstream reports, and disclaimer.",
    )

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()
