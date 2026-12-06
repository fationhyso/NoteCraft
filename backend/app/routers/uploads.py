"""Image uploads, for page covers and image blocks.

Files are kept in ``DATA_DIR/uploads`` under a long random name. Images are fetched by
``<img>`` tags, which cannot send the login token, so the random name is what keeps an
image private: anyone who has its link can see it, and nobody can guess one.
"""
import re
import secrets

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Upload, User
from ..schemas import UploadOut

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

# Recognised by their first bytes, never by the name or the type the browser claims.
# SVG is left out on purpose: it can carry scripts.
TYPES = {"png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "avif": "image/avif"}
KEY = re.compile(r"^[A-Za-z0-9_-]{32}\.(png|jpg|gif|webp|avif)$")


def sniff(head: bytes) -> str | None:
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    if head[4:8] == b"ftyp" and head[8:12] in (b"avif", b"avis"):
        return "avif"
    return None


@router.post("", response_model=UploadOut, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadOut:
    settings = get_settings()
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"Images can be at most {settings.max_upload_mb} MB")
    if not data:
        raise HTTPException(status_code=400, detail="The file is empty")
    kind = sniff(data[:32])
    if kind is None:
        raise HTTPException(status_code=415, detail="Upload a PNG, JPEG, GIF, WebP or AVIF image")
    key = f"{secrets.token_urlsafe(24)}.{kind}"
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)
    (settings.uploads_dir / key).write_bytes(data)
    name = (file.filename or "image")[:255]
    db.add(Upload(key=key, user_id=user.id, filename=name, content_type=TYPES[kind], size=len(data)))
    db.commit()
    return UploadOut(url=f"/api/uploads/{key}", name=name, size=len(data), content_type=TYPES[kind])


@router.get("/{key}", include_in_schema=False)
def get_image(key: str) -> FileResponse:
    path = get_settings().uploads_dir / key
    if not KEY.match(key) or not path.is_file():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(
        path,
        media_type=TYPES[key.rsplit(".", 1)[1]],
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )
