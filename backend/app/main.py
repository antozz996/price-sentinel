"""
Price Sentinel — FastAPI Application Factory.
Sistema di Audit Automatizzato degli Acquisti.
"""

import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from datetime import date

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text

from app.api.v1.router import api_router
from app.config import settings
from app.database import async_session_factory, engine, Base
from app.schema_guards import ensure_unique_invoice_per_xml
from app.services import matrix_cache
from app.services.automation import run_operational_monitor
from app.services.open_price_list_activation import apply_due_price_changes


logger = logging.getLogger("price_sentinel.automation")

# PostgreSQL advisory lock keys. The server runs several uvicorn workers: schema setup
# is serialized, and only the worker holding the automation lock runs the loop.
_SCHEMA_LOCK_KEY = 72_310_001
_AUTOMATION_LOCK_KEY = 72_310_002


async def _automation_leader() -> None:
    """Run _automation_loop in exactly one worker: the one holding the advisory lock.

    The lock lives on a dedicated AUTOCOMMIT connection kept open for the whole loop,
    so it is released automatically if the worker dies; the other workers retry.
    """
    while True:
        try:
            async with engine.connect() as conn:
                conn = await conn.execution_options(isolation_level="AUTOCOMMIT")
                if await conn.scalar(text("SELECT pg_try_advisory_lock(:k)"), {"k": _AUTOMATION_LOCK_KEY}):
                    logger.info("automation_leader_acquired")
                    # The cached views registered themselves in matrix_cache.COMPUTERS when api_router was imported.
                    await asyncio.gather(_automation_loop(), matrix_cache.warm_loop())
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("automation_leader_failed")
        await asyncio.sleep(settings.AUTOMATION_INTERVAL_SECONDS)


async def _automation_loop() -> None:
    # Il listino aperto gira una volta al giorno (al primo giro dopo mezzanotte);
    # se fallisce riprova al giro successivo.
    last_activation_day: date | None = None
    while True:
        try:
            async with async_session_factory() as session:
                async with session.begin():
                    await run_operational_monitor(session)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("operational_monitor_failed")
        # Transazione separata: un errore del listino aperto non ferma il monitor.
        if last_activation_day != date.today():
            try:
                async with async_session_factory() as session:
                    async with session.begin():
                        await apply_due_price_changes(session)
                last_activation_day = date.today()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("open_price_list_activation_failed")
        await asyncio.sleep(settings.AUTOMATION_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup e shutdown hooks."""
    # Startup: importa i modelli per registrare metadata
    import app.models  # noqa: F401
    
    # Safe table creation for new models (CREATE TABLE IF NOT EXISTS)
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SCHEMA_LOCK_KEY})
            await conn.run_sync(Base.metadata.create_all)
            await matrix_cache.ensure_table(conn)
            # create_all creates the supplier-form table when absent; these
            # idempotent ALTERs also upgrade it safely on existing databases.
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_requests "
                "ADD COLUMN IF NOT EXISTS validita_inviata_da DATE"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_requests "
                "ADD COLUMN IF NOT EXISTS validita_inviata_a DATE"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_requests "
                "ADD COLUMN IF NOT EXISTS request_type VARCHAR(30) NOT NULL DEFAULT 'confirmation'"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_items ALTER COLUMN listino_id DROP NOT NULL"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_items ALTER COLUMN prezzo_corrente DROP NOT NULL"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_items ALTER COLUMN unita_corrente DROP NOT NULL"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_items ALTER COLUMN validita_corrente_da DROP NOT NULL"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_form_items "
                "ADD COLUMN IF NOT EXISTS non_trattato BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_product_aliases "
                "ADD COLUMN IF NOT EXISTS fattore_confezione NUMERIC(10, 4)"
            ))
            await conn.execute(text(
                "ALTER TABLE listino_master ADD COLUMN IF NOT EXISTS origine VARCHAR(30)"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_links "
                "ADD COLUMN IF NOT EXISTS mostra_convenienza BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            await conn.execute(text(
                "ALTER TABLE supplier_price_links "
                "ADD COLUMN IF NOT EXISTS mostra_miglior_prezzo BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            await conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_listino_fornitore_sku_inizio "
                "ON listino_master (fornitore_id, sku_interno, data_inizio_validita)"
            ))
    except Exception as e:
        logger.warning("Schema create_all notice: %s", e)

    # Sconto riga fino al 100% (omaggi): NUMERIC(6,4) arrivava a 99,9999 e scartava l'intera fattura.
    # Solo se la colonna è ancora stretta; più precisione con la stessa scala non riscrive la tabella.
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SCHEMA_LOCK_KEY})
            narrow = await conn.scalar(text(
                "SELECT numeric_precision < 7 FROM information_schema.columns "
                "WHERE table_name = 'righe_fattura' AND column_name = 'sconto_percentuale'"
            ))
            if narrow:
                await conn.execute(text("ALTER TABLE righe_fattura ALTER COLUMN sconto_percentuale TYPE NUMERIC(7, 4)"))
    except Exception as e:
        logger.warning("Schema sconto_percentuale notice: %s", e)

    # One invoice per XML: created only when no duplicates remain, so a
    # database that still has them starts anyway (with a warning).
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SCHEMA_LOCK_KEY})
            await ensure_unique_invoice_per_xml(conn)
    except Exception as e:
        logger.warning("Unique invoice-per-XML index notice: %s", e)

    automation_task = (
        asyncio.create_task(_automation_leader())
        if settings.AUTOMATION_ENABLED
        else None
    )
    yield
    if automation_task:
        automation_task.cancel()
        with suppress(asyncio.CancelledError):
            await automation_task


def create_app() -> FastAPI:
    """Factory pattern per creare l'istanza FastAPI."""

    application = FastAPI(
        title="Price Sentinel",
        description=(
            "Sistema di Audit Automatizzato degli Acquisti — "
            "Holding Multi-Location Ho.Re.Ca."
        ),
        version="1.0.0",
        docs_url="/docs" if settings.DEBUG else None,
        redoc_url="/redoc" if settings.DEBUG else None,
        lifespan=lifespan,
        redirect_slashes=False,
    )

    # ── Trailing Slash Middleware ─────────────
    class TrailingSlashMiddleware:
        def __init__(self, app):
            self.app = app

        async def __call__(self, scope, receive, send):
            if scope["type"] == "http":
                path = scope["path"]
                base_routes = {
                    "/api/v1/location",
                    "/api/v1/fornitori",
                    "/api/v1/listino",
                    "/api/v1/fatture",
                    "/api/v1/anomalie",
                    "/api/v1/alias",
                    "/api/v1/utenti",
                    "/api/v1/webhook",
                    "/api/v1/ingestion",
                    "/api/v1/intelligence",
                    "/api/v1/accordi",
                    "/api/v1/ordini",
                    "/api/v1/sku",
                    "/api/v1/ai",
                }
                if path in base_routes:
                    scope["path"] = path + "/"
            await self.app(scope, receive, send)

    application.add_middleware(TrailingSlashMiddleware)

    # ── CORS ─────────────────────────────────
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if settings.DEBUG else settings.cors_allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # The Vercel frontend is cross-origin: without this the browser hides
        # the list totals from JavaScript.
        expose_headers=["X-Total-Count", "X-Total-Amount", "X-Total-Anomalies"],
    )

    # The order catalog is over 2 MB of JSON: on slow connections most of the
    # wait was transfer, not computation.
    application.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)

    # ── Routers ──────────────────────────────
    application.include_router(api_router, prefix="/api/v1")

    # ── Health Check ─────────────────────────
    @application.get(
        "/api/v1/health",
        tags=["System"],
        summary="Health check",
    )
    async def health():
        return {
            "status": "healthy",
            "service": "Price Sentinel",
            "version": "1.0.0",
            "environment": settings.ENVIRONMENT,
        }

    return application


# ── App instance per Uvicorn ─────────────────
app = create_app()

