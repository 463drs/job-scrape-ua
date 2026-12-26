"""Database tables. After changing them, generate a migration (see README)."""

from datetime import datetime
from typing import Annotated, Any

from sqlalchemy import (
    ARRAY,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    MetaData,
    Numeric,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


BigInt = Annotated[int, "bigint"]


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )
    type_annotation_map = {
        BigInt: BigInteger,
        str: Text,
        datetime: DateTime(timezone=True),
        list[str]: ARRAY(Text),
        dict[str, Any]: JSONB,
        dict[str, list[dict[str, str]]]: JSONB,
        dict[str, str]: JSONB,
    }


def primary_key() -> Mapped[BigInt]:
    return mapped_column(Identity(always=True), primary_key=True)


def created_now() -> Mapped[datetime]:
    return mapped_column(server_default=func.now())


def text_list() -> Mapped[list[str]]:
    return mapped_column(server_default="{}")


class Job(Base):
    """One real vacancy, regardless of how many sites list it."""

    __tablename__ = "job"
    __table_args__ = (CheckConstraint("state IN ('new', 'saved', 'hidden')", name="state"),)

    id: Mapped[BigInt] = primary_key()
    state: Mapped[str] = mapped_column(server_default="new")
    seen_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = created_now()

    postings: Mapped[list["JobPosting"]] = relationship(
        back_populates="job", order_by="JobPosting.id"
    )


class JobPosting(Base):
    """One listing on one site."""

    __tablename__ = "job_posting"
    __table_args__ = (
        UniqueConstraint("source", "external_id"),
        CheckConstraint(
            "work_format IN ('office', 'hybrid', 'remote', 'flexible')", name="work_format"
        ),
    )

    id: Mapped[BigInt] = primary_key()
    job_id: Mapped[BigInt] = mapped_column(ForeignKey("job.id"), index=True)
    source: Mapped[str]
    external_id: Mapped[str]
    url: Mapped[str]
    title: Mapped[str]
    company_name: Mapped[str | None]
    description: Mapped[str]
    published_at: Mapped[datetime | None]
    work_format: Mapped[str | None]
    countries: Mapped[list[str]] = text_list()
    cities: Mapped[list[str]] = text_list()
    salary_min: Mapped[int | None]
    salary_max: Mapped[int | None]
    salary_currency: Mapped[str | None]
    salary_is_net: Mapped[bool | None]
    experience_years: Mapped[float | None] = mapped_column(Numeric(3, 1, asdecimal=False))
    skills: Mapped[list[str]] = text_list()
    raw: Mapped[dict[str, Any]]
    # sha256 of title + description
    content_hash: Mapped[str]
    first_seen_at: Mapped[datetime] = created_now()
    # Last time it was in search results.
    last_seen_at: Mapped[datetime] = created_now()
    # Last time we tried to read its data from the site.
    fetched_at: Mapped[datetime] = created_now()
    closed_at: Mapped[datetime | None]

    job: Mapped[Job] = relationship(back_populates="postings")


class SearchProfile(Base):
    __tablename__ = "search_profile"

    id: Mapped[BigInt] = primary_key()
    name: Mapped[str] = mapped_column(unique=True)
    # {"djinni": [{"category": "...", "keywords": "..."}], "dou": [...]}; see models.Query
    queries: Mapped[dict[str, list[dict[str, str]]]]
    interval_hours: Mapped[int] = mapped_column(server_default="12")
    is_active: Mapped[bool] = mapped_column(server_default="true")
    created_at: Mapped[datetime] = created_now()


class SearchRun(Base):
    """One query on one site. Also serves as the worker queue."""

    __tablename__ = "search_run"
    __table_args__ = (
        CheckConstraint("status IN ('queued', 'running', 'done', 'failed')", name="status"),
        Index(
            "uq_search_run_pending",
            "profile_id",
            "source",
            "query",
            unique=True,
            postgresql_where=text("status IN ('queued', 'running')"),
        ),
    )

    id: Mapped[BigInt] = primary_key()
    profile_id: Mapped[BigInt] = mapped_column(
        ForeignKey("search_profile.id", ondelete="CASCADE"), index=True
    )
    source: Mapped[str]
    query: Mapped[dict[str, str]]
    status: Mapped[str] = mapped_column(server_default="queued")
    # Set on failure, and on success if some vacancies could not be read.
    error: Mapped[str | None]
    created_at: Mapped[datetime] = created_now()
    started_at: Mapped[datetime | None]
    finished_at: Mapped[datetime | None]


class SearchHit(Base):
    """Which run found which posting."""

    __tablename__ = "search_hit"

    run_id: Mapped[BigInt] = mapped_column(
        ForeignKey("search_run.id", ondelete="CASCADE"), primary_key=True
    )
    posting_id: Mapped[BigInt] = mapped_column(
        ForeignKey("job_posting.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    rank: Mapped[int]


class Resume(Base):
    __tablename__ = "resume"

    id: Mapped[BigInt] = primary_key()
    name: Mapped[str]
    file_path: Mapped[str]
    created_at: Mapped[datetime] = created_now()


class JobApplication(Base):
    __tablename__ = "job_application"

    id: Mapped[BigInt] = primary_key()
    posting_id: Mapped[BigInt] = mapped_column(ForeignKey("job_posting.id"), index=True)
    resume_id: Mapped[BigInt | None] = mapped_column(ForeignKey("resume.id"))
    message: Mapped[str | None]
    # Posting text at the time of applying.
    description_snapshot: Mapped[str]
    applied_at: Mapped[datetime] = created_now()

    posting: Mapped[JobPosting] = relationship()
    events: Mapped[list["ApplicationEvent"]] = relationship(
        order_by="ApplicationEvent.id", cascade="all, delete-orphan", passive_deletes=True
    )

    @property
    def status(self) -> str:
        """The most recently added event that is not a note."""
        return next((e.kind for e in reversed(self.events) if e.kind != "note"), "applied")


class ApplicationEvent(Base):
    __tablename__ = "application_event"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('applied', 'replied', 'test_task', 'interview',"
            " 'offer', 'rejected', 'withdrawn', 'note')",
            name="kind",
        ),
    )

    id: Mapped[BigInt] = primary_key()
    application_id: Mapped[BigInt] = mapped_column(
        ForeignKey("job_application.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str]
    note: Mapped[str | None]
    # May be in the future.
    happens_at: Mapped[datetime] = created_now()
    created_at: Mapped[datetime] = created_now()
