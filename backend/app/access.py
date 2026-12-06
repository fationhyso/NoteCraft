"""Who can see which pages.

A page is either private (``team_id`` is null), and then only its owner sees it, or it
belongs to a teamspace, and then every member of that teamspace can read and edit it.
"""
from fastapi import HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from .models import Favorite, Page, TeamMember, User


def team_ids(db: Session, user: User) -> list[int]:
    return list(db.scalars(select(TeamMember.team_id).where(TeamMember.user_id == user.id)).all())


def membership(db: Session, user: User, team_id: int) -> TeamMember:
    member = db.get(TeamMember, (team_id, user.id))
    if member is None:
        raise HTTPException(status_code=404, detail="Teamspace not found")
    return member


def visible(user: User, teams: list[int]):
    """The SQL condition for the pages this user can open."""
    private = and_(Page.team_id.is_(None), Page.user_id == user.id)
    return or_(private, Page.team_id.in_(teams)) if teams else private


def can_open(db: Session, user: User, page_id: int) -> Page:
    page = db.scalar(select(Page).where(Page.id == page_id, visible(user, team_ids(db, user))))
    if page is None:
        raise HTTPException(status_code=404, detail="Page not found")
    return page


def scope(db: Session, user: User, page: Page) -> list[Page]:
    """Every page in the same space as this one: its teamspace, or the owner's private pages."""
    if page.team_id is not None:
        condition = Page.team_id == page.team_id
    else:
        condition = and_(Page.team_id.is_(None), Page.user_id == page.user_id)
    return list(db.scalars(select(Page).where(condition)).all())


def favorites(db: Session, user: User) -> set[int]:
    return set(db.scalars(select(Favorite.page_id).where(Favorite.user_id == user.id)).all())
