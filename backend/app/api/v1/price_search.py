"""Price Sentinel — Cerca prezzi (sola lettura)."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.database import get_db
from app.models.utenti import Utente
from app.services.price_search import MIN_QUERY_LENGTH, search_prices

router = APIRouter()


@router.get("", summary="Prezzo pagato per qualsiasi articolo in fattura, anche fuori catalogo")
async def price_search(
    q: str = Query(..., max_length=120),
    location_id: int | None = Query(None),
    current_user: Utente = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if len(q.strip()) < MIN_QUERY_LENGTH:
        raise HTTPException(status_code=422, detail="Scrivi almeno 2 lettere")
    # Come nel Registro fatture: un manager vede solo la propria sede.
    if getattr(current_user.ruolo, "value", str(current_user.ruolo)) == "manager":
        if current_user.location_id is None:
            raise HTTPException(status_code=403, detail="Account manager non associato a una sede")
        location_id = current_user.location_id
    return await search_prices(db, current_user, q, location_id=location_id)
