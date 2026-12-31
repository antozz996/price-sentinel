"""
Price Sentinel — Modulo Normalizzazione Testo e Attributi.
Fase 2: Funzioni helper per la normalizzazione di descrizioni grezze di fattura.
"""

import re
import unicodedata
from functools import lru_cache
from typing import Optional


# normalize_text() expands "kg" to "chilogrammi": unit checks done on normalized text
# must accept both forms, otherwise kilograms silently fall back to "piece".
KG_UNITS = frozenset({"kg", "chilo", "chili", "kilo", "chilogrammo", "chilogrammi", "kilogrammo", "kilogrammi"})

# Kilogram codes that normalize_text() leaves untouched: DAC invoices write "K."
# and FatturaPA files may carry the UN/ECE code "KGM". Without this mapping a
# price per kg is either never checked (product in Kg) or compared as a price
# per piece (product in Pz).
KG_UOM_CODES = frozenset({"k", "k.", "kgm", "kgs"})


def normalize_text(text: str) -> str:
    """Cached front of _normalize_text: pure function, called thousands of times per request on the same units."""
    if isinstance(text, str):
        return _normalize_text_cached(text)
    return _normalize_text(text)


@lru_cache(maxsize=65536)
def _normalize_text_cached(text: str) -> str:
    return _normalize_text(text)


def _normalize_text(text: str) -> str:
    """
    Normalizza una descrizione di testo:
    - Converte in lowercase
    - Rimuove gli accenti
    - Normalizza gli apostrofi
    - Converte la virgola decimale in punto nei numeri
    - Riconosce ed espande le abbreviazioni comuni
    - Corregge errori comuni nei brand
    - Rimuove punteggiatura superflua
    """
    if not text:
        return ""

    # Converte in lowercase
    normalized = text.lower()

    # Rimuove gli accenti
    normalized = "".join(
        c for c in unicodedata.normalize("NFD", normalized)
        if unicodedata.category(c) != "Mn"
    )

    # Converte virgola decimale in punto nei numeri (es. 0,50 -> 0.50)
    normalized = re.sub(r"(\d+),(\d+)", r"\1.\2", normalized)

    # Normalizza gli apostrofi
    normalized = normalized.replace("’", "'").replace("‘", "'")

    # Corregge errori comuni nei brand
    brand_map = {
        r"\bhendrix\b": "hendrick's",
        r"\bhendricks\b": "hendrick's",
        r"\bbeafeater\b": "beefeater",
        r"\bjegermeister\b": "jagermeister",
        r"\bjegermaster\b": "jagermeister",
        r"\bjagermeister\b": "jagermeister",
    }
    for pattern, replacement in brand_map.items():
        normalized = re.sub(pattern, replacement, normalized)

    # Espande abbreviazioni speciali e normalizza x prima dei numeri per pezzi
    # es: X100 -> 100 pezzi
    normalized = re.sub(r"\bx\s*(\d+)\b", r"\1 pezzi", normalized)

    # Espande abbreviazioni comuni
    abbrev_map = {
        r"\bbicch\b\.?": "bicchiere",
        r"\bp\.?z\.?\b": "pezzi",
        r"\bconf\b\.?": "confezione",
        r"\bct\b\.?": "cartone",
        r"\bcrt\b\.?": "cartone",
        r"\bbt\b\.?": "bottiglia",
        r"\bbott\b\.?": "bottiglia",
        r"\blt\b\.?": "litro",
        r"\bcl\b\.?": "centilitro",
        r"\bgr\b\.?": "grammi",
        r"\bkg\b\.?": "chilogrammi",
        r"\bcc\b\.?": "ml",
    }
    for pattern, replacement in abbrev_map.items():
        normalized = re.sub(pattern, replacement, normalized)

    # Rimuove punteggiatura inutile (mantiene lettere, cifre, spazi, dot, single quotes, hyphens, slashes, x, *)
    normalized = re.sub(r"[^\w\s\.\'\-\/x\*]", " ", normalized)

    # Rimuove spazi doppi
    normalized = re.sub(r"\s+", " ", normalized).strip()

    return normalized


def normalize_uom(value) -> str:
    """normalize_text() for a unit of measure, with the kilogram codes folded into "chilogrammi"."""
    key = normalize_text(str(value or ""))
    return "chilogrammi" if key in KG_UOM_CODES else key


# Le quattro unità del catalogo (unità di confronto delle voci).
CATALOG_UNITS = ("Pz", "CT", "Kg", "Lt")

# Modi diversi di scrivere la STESSA unità (chiavi dopo normalize_uom, che già
# espande "pz" -> "pezzi", "ct" -> "cartone", "lt" -> "litro", "kg"/"K." -> "chilogrammi").
# Valgono in entrambe le modalità di canonical_unit.
_UNIT_SPELLINGS = {
    "Pz": frozenset({"pz", "pezzo", "pezzi", "piece", "pieces"}),
    "CT": frozenset({"ct", "cartone", "cartoni"}),
    "Kg": KG_UNITS | {"k"},
    "Lt": frozenset({"l", "lt", "ltr", "litro", "litri", "liter", "litre"}),
}

# Unità diverse ma della stessa famiglia nel confronto prezzi (normalize_price_for_comparison):
# CT vale per qualsiasi confezione, Pz per pezzo e bottiglia. Usate SOLO in modalità rigida
# (API e schermata), dove l'unità deve per forza essere una delle quattro.
_UNIT_FAMILY_SYNONYMS = {
    "Pz": frozenset({
        "unita", "unit", "nr", "n", "numero",
        "bt", "btl", "bot", "bottiglia", "bottiglie", "bottle", "fl",
    }),
    "CT": frozenset({
        "cs", "css", "cassa", "casse", "crt", "box",
        "cf", "cnf", "conf", "confezione", "confezioni",
    }),
}


class UnitNotAllowedError(ValueError):
    """Unità di misura non riconducibile a Pz, CT, Kg o Lt."""


def canonical_unit(value, *, strict: bool = False) -> Optional[str]:
    """Forma canonica di un'unità di misura del catalogo. Vuoto -> None in entrambe le modalità.

    - strict=True (API e schermata): il risultato è sempre Pz, CT, Kg o Lt. Accetta le
      varianti di scrittura ("piece", "Ct", "KG", "LT") e le unità della stessa famiglia
      ("NR", "BT" -> Pz; "conf", "CF", "cassa" -> CT). Un valore sconosciuto ("COL", "FS")
      alza UnitNotAllowedError: meglio chiedere che indovinare.
    - strict=False (salvataggi da import): corregge solo le varianti della stessa unità
      ("Ct" -> CT, "piece" -> Pz, "KG" -> Kg, "LT" -> Lt). Le altre unità ("BT", "conf",
      "COL") restano come sono, perché nel confronto prezzi hanno già il loro significato.
    """
    if value is None or not str(value).strip():
        return None
    key = normalize_uom(value).strip(" .")
    for canonical, spellings in _UNIT_SPELLINGS.items():
        if key in spellings:
            return canonical
    if not strict:
        return str(value).strip()
    for canonical, synonyms in _UNIT_FAMILY_SYNONYMS.items():
        if key in synonyms:
            return canonical
    raise UnitNotAllowedError(
        f"Unità «{value}» non ammessa: usare una tra {', '.join(CATALOG_UNITS)}"
    )


def unit_family(value) -> Optional[str]:
    """Famiglia di confronto di un'unità (Pz, CT, Kg o Lt), None se vuota o sconosciuta.

    Per confrontare due unità senza dipendere da come sono scritte: "piece", "Pz",
    "BT" e "bottle" sono tutte Pz; "box", "Ct", "conf" sono CT; "liter" e "LT" sono Lt.
    """
    try:
        return canonical_unit(value, strict=True)
    except UnitNotAllowedError:
        return None


_BARE_LITRES = (0.2, 0.25, 0.33, 0.35, 0.375, 0.4, 0.5, 0.7, 0.75, 1.0, 1.5, 1.75, 2.0)
# "100cl", "0,75LT", "24X250 ML", "1 LITRO": il numero non deve far parte di un
# codice (lettera diversa da x prima) e l'unità non deve continuare in una parola.
_VOLUME_VALUE_FIRST = re.compile(r"(?<![a-wyz0-9])(\d+(?:\.\d+)?)\s*(ml|cl|lt|l|cc|litro|litri|lit)(?![a-z])")
# "CL 100", "CL.100", "LT.1", "cl70": al massimo 4 cifre (CC100156 è un codice) e
# mai seguito da pz/pezzi ("tg. L 100 pezzi" è la taglia dei guanti).
_VOLUME_UNIT_FIRST = re.compile(
    r"\b(ml|cl|lt|l|cc)\.?\s*(\d{1,4}(?:\.\d+)?)(?![\d.]*\d)(?![a-wyz])(?!\s*(?:pz|pezzi|pezzo)\b)"
)
# "VODKA 0,70", "ACQUA 0,50X24": decimale senza unità, mai seguito da peso o misura.
_VOLUME_BARE_DECIMAL = re.compile(
    r"(?<![\w.])([0-2]\.\d{1,3})(?![\d.])(?!\s*(?:kg|g|gr|cm|mm|mt|m|%|x\s*\d+\s*(?:cm|mm)))"
)


def _volume_to_ml(value: float, unit: str) -> int:
    if unit in ("ml", "cc"):
        return int(round(value))
    if unit == "cl":
        # "0.33 CL", "CL 1,50", "CL 1.75": i fornitori scrivono i litri con l'etichetta CL.
        if value < 5 and value != int(value):
            return int(round(value * 1000))
        return int(round(value * 10))
    return int(round(value * 1000))


def extract_volume_ml(text: str) -> Optional[int]:
    """
    Estrae il volume espresso in millilitri (ml) dalla descrizione.
    Riconosce:
    - 100cl, cl 100, CL.100 -> 1000
    - 1lt, lt 1, LT.1, 1 l, 1 LITRO -> 1000
    - 1000ml, 24X250 ML -> 1000, 250
    - 80cc -> 80
    - 0.33 CL, CL 1,50 -> 330, 1500 (litri scritti con l'etichetta CL)
    - Fallback per volumi decimali senza unità (es. 0,50 -> 500ml, 0,70 -> 700ml)
    Non scambia per volumi taglie ("tg. L 100 pezzi"), codici ("CC100156",
    "ST91A07L") o pesi ("1,5 KG").
    """
    if not text:
        return None
    cleaned = re.sub(r"(\d+),(\d+)", r"\1.\2", text.lower())

    for val_str, unit in _VOLUME_VALUE_FIRST.findall(cleaned):
        return _volume_to_ml(float(val_str), unit)
    for unit, val_str in _VOLUME_UNIT_FIRST.findall(cleaned):
        return _volume_to_ml(float(val_str), unit)
    for val_str in _VOLUME_BARE_DECIMAL.findall(cleaned):
        if float(val_str) in _BARE_LITRES:
            return int(round(float(val_str) * 1000))
    return None


def extract_weight_g(text: str) -> Optional[int]:
    """
    Estrae il peso espresso in grammi (g) dalla descrizione.
    Riconosce:
    - 500g, 500gr -> 500
    - 1kg, 1 kg -> 1000
    """
    cleaned = text.lower()
    cleaned = re.sub(r"(\d+),(\d+)", r"\1.\2", cleaned)

    # 1. Pattern <valore><unita> (es. "500g", "1kg", "1.5kg")
    pattern1 = r"(\d+(?:\.\d+)?)\s*(g|gr|kg|chilo|chili)\b"
    for val_str, unit in re.findall(pattern1, cleaned):
        try:
            val = float(val_str)
            if unit in ("g", "gr"):
                return int(val)
            elif unit in ("kg", "chilo", "chili"):
                return int(val * 1000)
        except ValueError:
            pass

    # 2. Pattern <unita><valore> (es. "g 500", "kg 1.5")
    pattern2 = r"\b(g|gr|kg)\s*(\d+(?:\.\d+)?)"
    for unit, val_str in re.findall(pattern2, cleaned):
        try:
            val = float(val_str)
            if unit in ("g", "gr"):
                return int(val)
            elif unit == "kg":
                return int(val * 1000)
        except ValueError:
            pass

    return None


def extract_pack_qty(text: str) -> Optional[int]:
    """
    Estrae il numero di pezzi per confezione (pack_qty).
    Riconosce:
    - x24
    - 24 pz
    - cartone 24
    - conf 6
    - cassa 12
    - 24x33cl, 6x1lt
    Evita falsi positivi da dimensioni fisiche (es. 40x40, 30x40 cm, 90x120).
    """
    cleaned = text.lower()

    # Se troviamo pattern dimensionali espliciti come 40x40 cm, 30x40 mm, 30x150 mt, 90x120 cm
    is_dimension = bool(re.search(r"\b\d+\s*x\s*\d+\s*(?:cm|mm|mt|m|h)\b", cleaned))

    # Pattern x24, x 24, x6 (non preceduto da dimensioni)
    pattern_x = r"\bx\s*(\d+)\b"
    matches_x = re.findall(pattern_x, cleaned)
    if matches_x and not is_dimension:
        return int(matches_x[0])

    # Pattern 24 pz, 6 pezzi, 12pz
    pattern_pz = r"\b(\d+)\s*(?:pz|pezzi|pezzo)\b"
    matches_pz = re.findall(pattern_pz, cleaned)
    if matches_pz:
        return int(matches_pz[0])

    # Pattern cartone 24, conf 6, cassa 12
    pattern_box = r"\b(?:cartone|cartoni|ct|conf|confezione|confezioni|cassa|casse)\s*(\d+)\b"
    matches_box = re.findall(pattern_box, cleaned)
    if matches_box:
        return int(matches_box[0])

    # Pattern 24x33cl, 6x1lt, 24x0.33, etc. (il moltiplicatore precede la x e segue unità o formato valido)
    if not is_dimension:
        pattern_mult_unit = r"\b(\d+)\s*x\s*(?:\d+(?:[.,]\d+)?)\s*(?:cl|ml|lt|l|kg|g|gr|pz)\b"
        matches_mult_unit = re.findall(pattern_mult_unit, cleaned)
        if matches_mult_unit:
            return int(matches_mult_unit[0])

        # Se preceduto da parola chiave packaging (es. cartone 24x33, conf 6x100)
        pattern_box_mult = r"\b(?:cartone|cartoni|ct|conf|confezione|cassa)\s*(\d+)\s*x\s*\d+"
        matches_box_mult = re.findall(pattern_box_mult, cleaned)
        if matches_box_mult:
            return int(matches_box_mult[0])

    return None


def extract_container_type(text: str) -> Optional[str]:
    """
    Rileva il tipo di contenitore.
    Riconosce: vetro, pet, lattina, fusto, bag in box.
    """
    cleaned = text.lower()
    if "bag in box" in cleaned or "bib" in cleaned:
        return "bag in box"
    elif "vetro" in cleaned:
        return "vetro"
    elif "pet" in cleaned:
        return "pet"
    elif "lattina" in cleaned or "latta" in cleaned:
        return "lattina"
    elif "fusto" in cleaned:
        return "fusto"
    return None


def extract_candidate_attributes(text: str) -> dict:
    """
    Raccoglie tutti gli attributi del candidato da una stringa.
    """
    normalized = normalize_text(text)

    # Riconosce i brand principali (può essere ampliato)
    brand = None
    for b in ["hendrick's", "beefeater", "jagermeister", "coca cola", "red bull", "keglevich"]:
        if b in normalized:
            brand = b
            break

    # Riconosce varianti / gusti
    variant = None
    for v in ["fragola", "pesca", "sugarfree", "zero", "classica"]:
        if v in normalized:
            variant = v
            break

    category = infer_category(text)

    return {
        "brand": brand,
        "category": category,
        "volume_ml": extract_volume_ml(text),
        "weight_g": extract_weight_g(text),
        "pack_qty": extract_pack_qty(text),
        "container_type": extract_container_type(text),
        "variant": variant,
    }


_LOT_DETAILS = re.compile(
    r"(?:(\s+[A-Za-z]{2}\s+(?:I{1,2}|E|EXTRA)\s+\S+)?\s+\(?\s*LOTTO\b.*|\s+L\.\s*\d{1,3}/20\d{2}\s*"
    r"|\s+RIF\.?\s+BOLLA\s+N\b.*)$",
    re.IGNORECASE | re.DOTALL)


def strip_lot_details(text: str) -> str:
    """Produce invoices append origin, class, size and lot ("FRIARIELLI IT I N/C LOTTO 1-1691"),
    sometimes in brackets; a wine maker writes the lot as "L. 06/2026",
    a gas supplier appends the delivery note ("RIF. BOLLA N. 168429 DEL 16/12/2026").

    The lot changes at every delivery, so the article is what comes before it.
    Text without a lot is returned unchanged.
    """
    return _LOT_DETAILS.sub("", text or "").strip() or (text or "")


def infer_category(text: str) -> str:
    """
    Inferisce la macro-categoria Ho.Re.Ca.: Beverage, Food, Materiali di consumo.
    """
    return _keyword_category(text) or "Beverage"


def infer_new_product_category(text: str, supplier_categories: tuple[str, ...] = ()) -> str | None:
    """Category proposed for a product not yet in the catalog; None when unknown.

    A supplier enabled for a single category only sells that one, which beats
    any keyword guess ("mixer" is a drink for a beverage supplier, a tool for
    an equipment one). An unknown product is left without category instead of
    being filed under Beverage.
    """
    if _is_equipment(text) and (not supplier_categories or {"Materiali", "Attrezzatura"} & set(supplier_categories)):
        return "Attrezzatura"
    if len(supplier_categories) == 1:
        return supplier_categories[0]
    guess = _keyword_category(text)
    return "Materiali" if guess == "Materiali di consumo" else guess


_EQUIPMENT_WORDS = (
    "padella|padelle|casseruola|casseruole|pentola|pentole|tegame|tegami|teglia|teglie|paella|wok|pirofila|"
    "mestolo|mestoli|schiumarola|cucchiaione|frusta|spatola|pinza|molla|pelapatate|apriscatole|grattugia|"
    "mandolina|chinoise|colino|colafritto|scolapasta|tagliere|taglieri|coltello|coltelli|spelucchino|"
    "forchetta|cucchiaio|cucchiaino|posate|bacinella|bacinelle|gastronorm|bowl|ciotola|ciotole|brocca|"
    "caraffa|lattiera|tazza|tazze|tazzina|piatto|piatti|piattino|vassoio|vassoi|bicchiere|bicchieri|calice|"
    "calici|flute|tumbler|macina|macinapepe|sifone|stampo|stampi|ruoto|mixer|impastatrice|frullatore|"
    "affettatrice|bilancia|termometro|cannello|pressino|sassola|portacondimenti|dispenser|distributore|"
    "cestello|cestino|bidone|pattumiera|carrello|armadio|tappeto|tergivetro|raschietto|spingiacqua|"
    "reggi vassoio|porzionatore|anello|tagliapasta|bocchette|inox|acciaio|melamina|porcellana|gn"
)
# Disposable or packaged-by-the-dozen items share the nouns above (piatto, bicchiere, coltello…).
_DISPOSABLE_WORDS = (
    "monouso|compostabile|cartoncino|cartone|carta|politenato|polpa|palma|bamboo|betulla|ps|pet|pp|r pet|"
    "trasparente|asporto|finger|\\d+ pezzi|\\d+ pz|\\d+pz|ricambio|ricarica|lame|"
    "detergente|sgrassante|liquido|retina|spirale"
)


def _is_equipment(text: str) -> bool:
    """Durable kitchen/dining equipment, as opposed to consumables bought again and again."""
    cleaned = normalize_text(text)
    return bool(re.search(rf"\b({_EQUIPMENT_WORDS})\b", cleaned)) and not re.search(rf"\b({_DISPOSABLE_WORDS})\b", cleaned)

def _keyword_category(text: str) -> str | None:
    cleaned = normalize_text(text)

    def has_word(pattern: str) -> bool:
        return bool(re.search(rf"\b{pattern}\b", cleaned))

    # 1. Materiali di consumo (Monouso, Pulizia, Packaging, Tovagliato, Detergenza, Attrezzature/Accessori Bar)
    if any(has_word(x) for x in [
        "bicchiere", "bicchieri", "tovagliolo", "tovaglioli", "cannuccia", "cannucce",
        "posate", "posata", "forchetta", "forchette", "coltello", "coltelli",
        "cucchiaio", "cucchiai", "cucchiaino", "cucchiaini", "piatto", "piatti",
        "monouso", "tovaglia", "tovaglie", "tovaglietta", "tovagliette", "vaschetta", "vaschette",
        "coperchio", "coperchi", "insalatiera", "insalatiere", "detergente", "detergenti",
        "candeggina", "disincrostante", "sgrassatore", "sapone", "saponi", "lavamani",
        "scopa", "scope", "spugna", "spugne", "spugnetta", "spugnette", "retina", "retine",
        "lavapavimenti", "brillantante", "igienizzante", "guanti", "guanto", "vileda",
        "sacco", "sacchi", "sacchetto", "sacchetti", "contenitore", "contenitori",
        "cartone", "cartoni", "scatola", "scatole", "pellicola", "alluminio", "bobina",
        "bobine", "rotolo", "rotoli", "rotoloni", "packaging", "asporto", "carta",
        "asciugamani", "salviette", "salvietta", "panno", "panni", "paletta", "manico",
        "deodorante", "smacchiatore", "sanitec", "cif", "svelto", "vesuvio", "bulkysoft",
        "spiedino", "spiedini", "stecchino", "stecchini", "calice", "calici", "flute",
        "tumbler", "vetri", "forni", "cappe", "piastre", "disinfettante", "gel",
        "igienica", "jumbo", "biboo", "coprimacchia", "imbustati", "kraft", "avana",
        "busta", "buste", "sottovuoto", "biberon", "flacone", "dosatore", "goffrate",
    ]):
        return "Materiali di consumo"

    # 2. Food (Alimentari, Carni, Pesce, Latticini, Ortofrutta, Surgelati, Dispensa)
    if any(has_word(x) for x in [
        "pane", "pasta", "olio", "sale", "zucchero", "farina", "latte", "burro",
        "uova", "cioccolato", "food", "cibo", "carne", "salumi", "prosciutto",
        "pesce", "ittico", "salmone", "tonno", "formaggio", "mozzarella", "parmigiano",
        "pomodoro", "pelati", "riso", "lievito", "frutta", "verdura",
        "patate", "patatine", "surgelato", "gelato", "croissant", "brioche",
        "dolce", "dessert", "snack", "noccioline", "olive", "salsa",
        "maionese", "ketchup", "spezie", "origano", "pepe", "aceto",
    ]):
        return "Food"

    # 3. Beverage (Acqua, Soft Drinks, Birre, Vini, Spirits, Caffè, Sciroppi, Succhi)
    if any(has_word(x) for x in [
        "acqua", "cola", "coca", "fanta", "sprite", "soda", "tonica", "aranciata",
        "succo", "succhi", "lemon", "gassosa", "ginger", "red bull", "monster",
        "lemonsoda", "cedrata", "chinotto", "soft drink", "the", "estathe", "te",
        "vino", "vini", "spumante", "prosecco", "champagne", "franciacorta",
        "chardonnay", "pinot", "merlot", "cabernet", "passito", "gin", "vodka",
        "rum", "rhum", "amaro", "whisky", "whiskey", "bourbon", "liqueur", "liquore",
        "tequila", "mezcal", "brandy", "cognac", "grappa", "aperol", "campari",
        "limoncello", "sambuca", "birra", "beer", "draught", "fusto", "caffe",
        "caffetteria", "orzo", "sciroppo", "purea", "pure", "mixer",
        "elder flower", "strawberry", "sweet & sour", "sour", "cordial",
    ]):
        return "Beverage"

    return None
