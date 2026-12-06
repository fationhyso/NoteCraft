"""Teamspaces and their members.

Every member can read and edit a teamspace's pages. Owners can also rename the
teamspace, add and remove people, change roles, and delete it. People are added by
the email of their existing account on this server.
"""
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..access import membership
from ..database import get_db
from ..deps import get_current_user
from ..models import Page, Team, TeamMember, User
from ..schemas import MemberAdd, MemberOut, MemberUpdate, TeamCreate, TeamOut, TeamUpdate

router = APIRouter(prefix="/api/teams", tags=["teams"])


def team_out(db: Session, team: Team, user: User) -> TeamOut:
    rows = db.execute(
        select(TeamMember, User).join(User, User.id == TeamMember.user_id)
        .where(TeamMember.team_id == team.id).order_by(TeamMember.joined_at, User.id)
    ).all()
    members = [MemberOut(id=u.id, name=u.name, email=u.email, role=m.role) for m, u in rows]
    role = next((m.role for m in members if m.id == user.id), "member")
    return TeamOut(id=team.id, name=team.name, icon=team.icon, role=role, created_at=team.created_at, members=members)


def owned_team(db: Session, user: User, team_id: int) -> Team:
    if membership(db, user, team_id).role != "owner":
        raise HTTPException(status_code=403, detail="Only an owner of this teamspace can do that")
    return db.get(Team, team_id)


def owner_count(db: Session, team_id: int) -> int:
    return db.scalar(select(func.count()).select_from(TeamMember).where(TeamMember.team_id == team_id, TeamMember.role == "owner")) or 0


@router.get("", response_model=list[TeamOut])
def list_teams(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[TeamOut]:
    teams = db.scalars(
        select(Team).join(TeamMember, TeamMember.team_id == Team.id).where(TeamMember.user_id == user.id).order_by(Team.name, Team.id)
    ).all()
    return [team_out(db, team, user) for team in teams]


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def create_team(payload: TeamCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TeamOut:
    team = Team(name=payload.name, icon=payload.icon)
    db.add(team)
    db.flush()
    db.add(TeamMember(team_id=team.id, user_id=user.id, role="owner"))
    db.commit()
    return team_out(db, team, user)


@router.patch("/{team_id}", response_model=TeamOut)
def update_team(team_id: int, payload: TeamUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TeamOut:
    team = owned_team(db, user, team_id)
    if payload.name is not None:
        if not payload.name.strip():
            raise HTTPException(status_code=422, detail="Name cannot be empty")
        team.name = payload.name.strip()
    if payload.icon is not None:
        team.icon = payload.icon
    db.commit()
    return team_out(db, team, user)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team(team_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Deletes the teamspace and every page in it, for everyone."""
    team = owned_team(db, user, team_id)
    db.execute(delete(Page).where(Page.team_id == team_id))
    db.delete(team)
    db.commit()
    return Response(status_code=204)


@router.post("/{team_id}/members", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def add_member(team_id: int, payload: MemberAdd, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TeamOut:
    team = owned_team(db, user, team_id)
    person = db.scalar(select(User).where(User.email == str(payload.email).lower()))
    if person is None:
        raise HTTPException(status_code=404, detail="No account uses that email. Ask them to sign up on this server first.")
    if db.get(TeamMember, (team_id, person.id)) is not None:
        raise HTTPException(status_code=409, detail=f"{person.name} is already in this teamspace")
    db.add(TeamMember(team_id=team_id, user_id=person.id, role=payload.role))
    db.commit()
    return team_out(db, team, user)


@router.patch("/{team_id}/members/{user_id}", response_model=TeamOut)
def update_member(
    team_id: int, user_id: int, payload: MemberUpdate,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
) -> TeamOut:
    team = owned_team(db, user, team_id)
    member = db.get(TeamMember, (team_id, user_id))
    if member is None:
        raise HTTPException(status_code=404, detail="Member not found")
    if member.role == "owner" and payload.role != "owner" and owner_count(db, team_id) <= 1:
        raise HTTPException(status_code=400, detail="A teamspace needs at least one owner")
    member.role = payload.role
    db.commit()
    return team_out(db, team, user)


@router.delete("/{team_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(team_id: int, user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Owners can remove anyone; anyone can leave."""
    mine = membership(db, user, team_id)
    if user_id != user.id and mine.role != "owner":
        raise HTTPException(status_code=403, detail="Only an owner of this teamspace can do that")
    member = db.get(TeamMember, (team_id, user_id))
    if member is None:
        raise HTTPException(status_code=404, detail="Member not found")
    if member.role == "owner" and owner_count(db, team_id) <= 1:
        raise HTTPException(status_code=400, detail="Make someone else an owner first, or delete the teamspace")
    db.delete(member)
    db.commit()
    return Response(status_code=204)
