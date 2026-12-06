from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()
connect_args = {"check_same_thread": False} if settings.db_url.startswith("sqlite") else {}
engine = create_engine(settings.db_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


if settings.db_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def upgrade_schema() -> None:
    """Brings a database made by an older version up to date. Safe to run on every start.

    ``create_all`` makes missing tables but never changes existing ones, so the columns
    added since then are added here.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("pages")}
    with engine.begin() as connection:
        if "team_id" not in columns:
            connection.execute(text("ALTER TABLE pages ADD COLUMN team_id INTEGER REFERENCES teams(id) ON DELETE CASCADE"))
            connection.execute(text("CREATE INDEX IF NOT EXISTS ix_pages_team_id ON pages (team_id)"))
        if "edited_by_id" not in columns:
            connection.execute(text("ALTER TABLE pages ADD COLUMN edited_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL"))
        # Favourites used to be a flag on the page; they are per person now.
        connection.execute(text(
            "INSERT INTO favorites (user_id, page_id, created_at) "
            "SELECT p.user_id, p.id, CURRENT_TIMESTAMP FROM pages p WHERE p.is_favorite = :yes "
            "AND NOT EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = p.user_id AND f.page_id = p.id)"
        ), {"yes": True})
        connection.execute(text("UPDATE pages SET is_favorite = :no WHERE is_favorite = :yes"), {"yes": True, "no": False})
