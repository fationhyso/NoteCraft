"""Pages, databases and database rows.

Every item in a workspace is a ``Page``. A page with ``kind == "database"`` carries
a ``database`` definition (properties and views); its child pages are its rows and
keep their property values in ``props``. Blocks inside a page live in ``content``.

A page is private to the person who made it, or lives in a teamspace, where every
member can open and edit it (see ``access``).
"""
import html
import re
from datetime import datetime, timezone
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.orm import Session

from ..access import can_open, favorites, membership, scope, team_ids, visible
from ..database import get_db
from ..deps import get_current_user
from ..models import Favorite, Page, User
from ..schemas import PageCreate, PageOut, PageSummary, PageUpdate, SearchHit

router = APIRouter(prefix="/api/pages", tags=["pages"])

TAG = re.compile(r"<[^>]+>")


def block_text(block: dict) -> str:
    return html.unescape(TAG.sub("", str(block.get("text") or "")))


def plain_text(blocks: list[dict]) -> str:
    return "\n".join(text for text in (block_text(block) for block in blocks) if text)[:200_000]


def summary(page: Page, favs: set[int]) -> PageSummary:
    return PageSummary.model_validate(page).model_copy(update={"is_favorite": page.id in favs})


def full(page: Page, favs: set[int]) -> PageOut:
    return PageOut.model_validate(page).model_copy(update={"is_favorite": page.id in favs})


def subtree(pages: list[Page], root: Page) -> list[Page]:
    """The page and everything under it, parents before children."""
    children: dict[int, list[Page]] = {}
    for page in pages:
        if page.parent_id is not None:
            children.setdefault(page.parent_id, []).append(page)
    ordered, queue = [], [root]
    while queue:
        page = queue.pop(0)
        ordered.append(page)
        queue.extend(sorted(children.get(page.id, []), key=lambda p: (p.position, p.id)))
    return ordered


def next_position(db: Session, user: User, parent_id: int | None, team_id: int | None) -> int:
    if parent_id is not None:
        condition = Page.parent_id == parent_id
    elif team_id is not None:
        condition = and_(Page.parent_id.is_(None), Page.team_id == team_id)
    else:
        condition = and_(Page.parent_id.is_(None), Page.team_id.is_(None), Page.user_id == user.id)
    current = db.scalar(select(func.max(Page.position)).where(condition))
    return (current if current is not None else -1) + 1


@router.get("", response_model=list[PageSummary])
def list_pages(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[PageSummary]:
    favs = favorites(db, user)
    pages = db.scalars(select(Page).where(visible(user, team_ids(db, user))).order_by(Page.position, Page.id)).all()
    return [summary(page, favs) for page in pages]


@router.get("/search", response_model=list[SearchHit])
def search_pages(
    q: str = "",
    title_only: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SearchHit]:
    term = q.strip()
    if not term:
        return []
    like = f"%{term}%"
    condition = Page.title.ilike(like) if title_only else or_(Page.title.ilike(like), Page.plain_text.ilike(like))
    pages = db.scalars(
        select(Page).where(visible(user, team_ids(db, user)), Page.trashed_at.is_(None), condition)
        .order_by(Page.updated_at.desc()).limit(60)
    ).all()
    hits = []
    for page in pages:
        snippet = ""
        index = page.plain_text.lower().find(term.lower())
        if index >= 0:
            start = max(0, index - 40)
            snippet = ("…" if start else "") + page.plain_text[start:index + len(term) + 80].replace("\n", " ")
        hits.append(SearchHit(id=page.id, snippet=snippet))
    return hits


@router.get("/{page_id}", response_model=PageOut)
def get_page(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> PageOut:
    return full(can_open(db, user, page_id), favorites(db, user))


@router.post("", response_model=PageOut, status_code=status.HTTP_201_CREATED)
def create_page(payload: PageCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> PageOut:
    if payload.parent_id is not None:
        team_id = can_open(db, user, payload.parent_id).team_id
    else:
        team_id = payload.team_id
        if team_id is not None:
            membership(db, user, team_id)
    if payload.kind == "database" and not payload.database:
        raise HTTPException(status_code=422, detail="A database needs a definition")
    page = Page(
        user_id=user.id,
        team_id=team_id,
        edited_by_id=user.id,
        parent_id=payload.parent_id,
        kind=payload.kind,
        title=payload.title.strip(),
        icon=payload.icon,
        cover=payload.cover,
        content=payload.content,
        plain_text=plain_text(payload.content),
        props=payload.props,
        database=payload.database if payload.kind == "database" else None,
        position=payload.position if payload.position is not None else next_position(db, user, payload.parent_id, team_id),
    )
    db.add(page)
    db.commit()
    db.refresh(page)
    return full(page, set())


def set_favorite(db: Session, user: User, page: Page, on: bool) -> None:
    existing = db.get(Favorite, (user.id, page.id))
    if on and existing is None:
        db.add(Favorite(user_id=user.id, page_id=page.id))
    elif not on and existing is not None:
        db.delete(existing)


@router.patch("/{page_id}", response_model=PageOut)
def update_page(
    page_id: int,
    payload: PageUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PageOut:
    page = can_open(db, user, page_id)
    changes = payload.model_dump(exclude_unset=True)
    if "is_favorite" in changes:
        set_favorite(db, user, page, changes.pop("is_favorite"))
    requested_team = changes.pop("team_id", page.team_id)

    if "parent_id" in changes and (changes["parent_id"] != page.parent_id or requested_team != page.team_id):
        parent_id = changes["parent_id"]
        if parent_id is not None:
            ancestor = can_open(db, user, parent_id)
            target_team = ancestor.team_id
            while ancestor is not None:
                if ancestor.id == page.id:
                    raise HTTPException(status_code=400, detail="A page cannot be moved inside itself")
                ancestor = db.get(Page, ancestor.parent_id) if ancestor.parent_id else None
        else:
            target_team = requested_team
            if target_team is not None:
                membership(db, user, target_team)
        if target_team != page.team_id:
            # The page and everything under it change space together. A page taken
            # out of a teamspace into Private becomes the mover's own.
            for item in subtree(scope(db, user, page), page):
                item.team_id = target_team
                if target_team is None:
                    item.user_id = user.id
        if "position" not in changes:
            changes["position"] = next_position(db, user, parent_id, target_team)
    if "database" in changes and page.kind != "database":
        changes.pop("database")
    if "content" in changes:
        page.plain_text = plain_text(changes["content"])
    for field, value in changes.items():
        setattr(page, field, value)
    if changes:
        page.updated_at = datetime.now(timezone.utc)
        page.edited_by_id = user.id
    db.commit()
    db.refresh(page)
    return full(page, favorites(db, user))


@router.post("/{page_id}/duplicate", response_model=list[PageSummary], status_code=status.HTTP_201_CREATED)
def duplicate_page(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[PageSummary]:
    root = can_open(db, user, page_id)
    originals = [page for page in subtree(scope(db, user, root), root) if page.trashed_at is None or page is root]
    mapping: dict[int, Page] = {}
    for original in originals:
        copy = Page(
            user_id=user.id,
            team_id=original.team_id,
            edited_by_id=user.id,
            parent_id=mapping[original.parent_id].id if original.parent_id in mapping else original.parent_id,
            kind=original.kind,
            title=(original.title or "Untitled") + " (copy)" if original is root else original.title,
            icon=original.icon,
            cover=original.cover,
            content=original.content,
            plain_text=original.plain_text,
            props=dict(original.props or {}),
            database=original.database,
            full_width=original.full_width,
            position=original.position + 1 if original is root else original.position,
        )
        db.add(copy)
        db.flush()
        mapping[original.id] = copy
    # Blocks that point at a child page now point at that child's copy.
    for copy in mapping.values():
        if any(block.get("pageId") in mapping for block in copy.content or []):
            copy.content = [
                {**block, "pageId": mapping[block["pageId"]].id} if block.get("pageId") in mapping else block
                for block in copy.content
            ]
    db.commit()
    return [summary(mapping[original.id], set()) for original in originals]


@router.post("/{page_id}/trash", response_model=list[PageSummary])
def trash_page(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[PageSummary]:
    root = can_open(db, user, page_id)
    now = datetime.now(timezone.utc)
    changed = [page for page in subtree(scope(db, user, root), root) if page.trashed_at is None]
    for page in changed:
        page.trashed_at = now
    db.commit()
    favs = favorites(db, user)
    return [summary(page, favs) for page in changed]


@router.post("/{page_id}/restore", response_model=list[PageSummary])
def restore_page(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[PageSummary]:
    root = can_open(db, user, page_id)
    favs = favorites(db, user)
    if root.trashed_at is None:
        return [summary(root, favs)]
    stamp = root.trashed_at
    changed = [page for page in subtree(scope(db, user, root), root) if page.trashed_at == stamp]
    for page in changed:
        page.trashed_at = None
    # A page whose parent is still in the trash comes back at the top level.
    if root.parent_id is not None:
        parent = db.get(Page, root.parent_id)
        if parent is None or parent.trashed_at is not None:
            root.parent_id = None
    db.commit()
    return [summary(page, favs) for page in changed]


@router.delete("/trash", status_code=status.HTTP_204_NO_CONTENT)
def empty_trash(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Deletes everything in the Trash this person can see: their private pages and their teamspaces'."""
    pages = list(db.scalars(select(Page).where(visible(user, team_ids(db, user)))).all())
    by_id = {page.id: page for page in pages}
    roots = [page for page in pages if page.trashed_at is not None
             and (page.parent_id is None or page.parent_id not in by_id or by_id[page.parent_id].trashed_at is None)]
    doomed = {item.id for root in roots for item in subtree(pages, root)}
    if doomed:
        db.execute(delete(Page).where(Page.id.in_(doomed)))
    db.commit()
    return Response(status_code=204)


@router.delete("/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_page(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    root = can_open(db, user, page_id)
    if root.trashed_at is None:
        raise HTTPException(status_code=400, detail="Move the page to the trash before deleting it for good")
    doomed = [page.id for page in subtree(scope(db, user, root), root)]
    db.execute(delete(Page).where(Page.id.in_(doomed)))
    db.commit()
    return Response(status_code=204)


MARKDOWN_PREFIX = {"h1": "# ", "h2": "## ", "h3": "### ", "bullet": "- ", "quote": "> ", "callout": "> "}


@router.get("/{page_id}/markdown")
def export_markdown(page_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    page = can_open(db, user, page_id)
    teams = team_ids(db, user)
    lines = [f"# {page.title or 'Untitled'}", ""]
    number = 0
    for block in page.content or []:
        kind = block.get("type", "p")
        text = block_text(block)
        indent = "  " * int(block.get("indent") or 0)
        number = number + 1 if kind == "number" else 0
        if kind == "divider":
            lines.append("---")
        elif kind == "code":
            lines += ["```", text, "```"]
        elif kind == "todo":
            lines.append(f"{indent}- [{'x' if block.get('checked') else ' '}] {text}")
        elif kind == "number":
            lines.append(f"{indent}{number}. {text}")
        elif kind == "image":
            if block.get("src"):
                lines.append(f"{indent}![{text}]({block['src']})")
        elif kind in ("page", "database"):
            child = db.scalar(select(Page).where(Page.id == block.get("pageId"), visible(user, teams)))
            lines.append(f"{indent}[{(child.title if child else '') or 'Untitled'}]")
        else:
            lines.append(indent + MARKDOWN_PREFIX.get(kind, "") + text)
    name = re.sub(r'[\\/\r\n\x00-\x1f]', "_", page.title or "Untitled").strip()[:100] + ".md"
    return Response(
        content="\n".join(lines) + "\n",
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(name, safe=""), "Cache-Control": "no-store"},
    )
