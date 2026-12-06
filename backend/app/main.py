from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .config import get_settings
from .database import Base, engine, upgrade_schema
from .routers import auth, pages, teams, uploads

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_directories()
    Base.metadata.create_all(bind=engine)
    upgrade_schema()
    yield


app = FastAPI(
    title="Notecraft API",
    description="Private, self-hosted pages, notes and databases.",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


app.include_router(auth.router)
app.include_router(pages.router)
app.include_router(teams.router)
app.include_router(uploads.router)


@app.get("/api/health", tags=["system"])
def health() -> dict:
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "ok", "app": settings.app_name, "version": "1.0.0"}


static_dir = settings.static_dir.resolve()
if (static_dir / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_workspace(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")
    if static_dir.is_dir():
        candidate = (static_dir / full_path).resolve()
        if candidate.is_relative_to(static_dir) and candidate.is_file() and candidate.name != "index.html":
            return FileResponse(candidate)
        index = static_dir / "index.html"
        if index.is_file():
            # Always check for a new page: after an update it names new script files,
            # and a stale copy would ask for files that no longer exist.
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
    return {"name": "Notecraft API", "docs": "/docs", "health": "/api/health"}
