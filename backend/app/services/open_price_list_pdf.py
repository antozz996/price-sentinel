"""PDF del listino del fornitore, scaricabile dal suo link fisso (listino sempre aperto).

Sola lettura: i suoi prezzi validi oggi, le variazioni già inviate e non ancora valide,
e quello che aspetta il via libera dell'ufficio. Mai i prezzi degli altri fornitori.
"""

from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from html import escape
from io import BytesIO
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

_UNITA = {"KG": "al kg", "PZ": "al pezzo", "L": "al litro", "CT": "a cartone", "CASSA": "a cassa"}


@dataclass
class PdfPrice:
    description: str            # il nostro nome del prodotto
    wording: str | None         # il nome del fornitore, se diverso
    brand: str | None
    format: str                 # come lo vende: «KG», «6 PZ»…
    price: Decimal
    pending: str | None = None  # variazione già inviata e non ancora valida


@dataclass
class PdfProposal:
    description: str
    sale_unit: str              # «al kg», «a cartone da 6 pezzi»…
    price: Decimal


@dataclass
class OpenListPdf:
    company_name: str
    supplier_name: str
    today: date
    prices: list[PdfPrice]
    proposals: list[PdfProposal] = field(default_factory=list)


def money(value: Decimal) -> str:
    """Sotto 1 € fino a 4 decimali, come nella pagina del fornitore (0,045 non diventa 0,05)."""
    value = Decimal(str(value))
    if abs(value) < 1:
        text = format(value.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP).normalize(), "f")
        whole, _, decimals = text.partition(".")
        return f"€ {whole},{decimals.ljust(2, '0')}"
    amount = f"{value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP):,.2f}"
    return "€ " + amount.replace(",", "X").replace(".", ",").replace("X", ".")


def day(value: date | str) -> str:
    value = date.fromisoformat(value) if isinstance(value, str) else value
    return f"{value:%d/%m/%Y}"


def sale_unit_label(unit: str | None, quantity=None, content_unit: str | None = None) -> str:
    label = _UNITA.get((unit or "").upper(), unit or "")
    if quantity:
        amount = format(Decimal(str(quantity)).normalize(), "f").replace(".", ",")
        label += f" da {amount} {'kg' if content_unit == 'KG' else 'pezzi'}"
    return label


def pending_text(change: dict | None, unit_change: dict | None = None) -> str | None:
    """Testo della colonna «In arrivo» a partire da quello che la pagina mostra al fornitore."""
    parts = []
    if change:
        if change.get("tipo") == "non_trattato":
            parts.append(f"non più trattato dal {day(change['decorrenza'])}")
        elif change.get("prezzo") is not None:
            parts.append(f"{money(Decimal(change['prezzo']))} dal {day(change['decorrenza'])}")
        if parts and change.get("sospesa"):
            parts[-1] += " (in verifica)"
    if unit_change:
        unit = sale_unit_label(unit_change.get("unita_vendita"), unit_change.get("contenuto_quantita"),
                               unit_change.get("contenuto_unita"))
        parts.append(f"cambio unità in verifica: {money(Decimal(unit_change['prezzo']))} {unit}")
    return "; ".join(parts) or None


def generate_open_price_list_pdf(data: OpenListPdf) -> bytes:
    buffer = BytesIO()
    generated = datetime.now(ZoneInfo("Europe/Rome"))
    document = SimpleDocTemplate(
        buffer, pagesize=A4, rightMargin=14 * mm, leftMargin=14 * mm, topMargin=14 * mm, bottomMargin=16 * mm,
        title=f"Listino {data.supplier_name}", author=data.company_name,
    )
    styles = getSampleStyleSheet()
    title = ParagraphStyle("T", parent=styles["Heading1"], textColor=colors.HexColor("#1d4ed8"),
                           fontSize=17, leading=21, spaceAfter=4)
    heading = ParagraphStyle("H", parent=styles["Heading2"], fontSize=11.5, leading=15, spaceBefore=4, spaceAfter=4)
    body = ParagraphStyle("B", parent=styles["Normal"], fontSize=9.5, leading=13)
    small = ParagraphStyle("S", parent=styles["Normal"], fontSize=8, leading=10.5, textColor=colors.HexColor("#475569"))
    cell = ParagraphStyle("C", parent=styles["Normal"], fontSize=8.5, leading=10.5)

    def table(rows: list[list], widths: list[int], money_column: int) -> Table:
        result = Table(rows, colWidths=[w * mm for w in widths], repeatRows=1)
        result.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1d4ed8")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("ALIGN", (money_column, 1), (money_column, -1), "RIGHT"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]))
        return result

    story = [
        Paragraph(f"Listino prezzi — {escape(data.supplier_name)}", title),
        Paragraph(f"<b>{escape(data.company_name)}</b> · prezzi validi al {day(data.today)} · {len(data.prices)} prodotti", body),
        Spacer(1, 4 * mm),
    ]
    rows: list[list] = [["Prodotto", "Formato", "Prezzo", "In arrivo"]]
    for item in sorted(data.prices, key=lambda i: i.description.casefold()):
        details = " · ".join(escape(part) for part in (
            f"vostro nome: {item.wording}" if item.wording and item.wording.casefold() != item.description.casefold() else None,
            item.brand) if part)
        name = f"<b>{escape(item.description)}</b>" + (f'<br/><font size="7.5" color="#475569">{details}</font>' if details else "")
        rows.append([Paragraph(name, cell), Paragraph(escape(item.format), cell), money(item.price),
                     Paragraph(escape(item.pending or ""), cell)])
    story.append(table(rows, [84, 28, 24, 46], 2) if len(rows) > 1
                 else Paragraph("Nessun prezzo in listino al momento.", body))
    story += [Spacer(1, 3 * mm), Paragraph(escape(
        "Ogni prezzo si riferisce al formato indicato accanto (KG = al kg, PZ = al pezzo, 6 PZ = confezione da 6 pezzi). "
        "I ribassi valgono subito; "
        "gli aumenti e i prodotti non più trattati valgono dalla data scritta in «In arrivo»."), small)]

    if data.proposals:
        story += [Spacer(1, 5 * mm),
                  Paragraph(f"In attesa del via libera del nostro ufficio acquisti ({len(data.proposals)})", heading),
                  Paragraph("Prezzi che avete inviato e che non sono ancora nel listino.", small), Spacer(1, 2 * mm)]
        pending_rows: list[list] = [["Prodotto", "Come lo vendete", "Prezzo"]]
        for proposal in sorted(data.proposals, key=lambda p: p.description.casefold()):
            pending_rows.append([Paragraph(escape(proposal.description), cell), Paragraph(escape(proposal.sale_unit), cell),
                                 money(proposal.price)])
        story.append(table(pending_rows, [108, 46, 28], 2))

    def footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.HexColor("#64748b"))
        canvas.drawString(14 * mm, 9 * mm, f"{data.company_name} · {data.supplier_name} · "
                                            f"generato il {generated:%d/%m/%Y %H:%M}")
        canvas.drawRightString(A4[0] - 14 * mm, 9 * mm, f"pagina {doc.page}")
        canvas.restoreState()

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
