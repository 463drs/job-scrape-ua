import os
import shutil
import uuid
from collections import defaultdict
from collections.abc import AsyncIterator
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, joinedload, selectinload

from app.db import Session
from app.models import Query, Salary, Source, WorkFormat
from app.queue import queue_runs
from app.scrapers import SCRAPERS
from app.tables import (
    ApplicationEvent,
    Job,
    JobApplication,
    JobPosting,
    Resume,
    SearchHit,
    SearchProfile,
    SearchRun,
)
from app.tags import TAGS, Tag, tag_ids

RESUMES = Path(os.environ.get("RESUMES_DIR", "/data/resumes"))

app = FastAPI(title="Job search", docs_url="/api/docs", openapi_url="/api/openapi.json")
router = APIRouter(prefix="/api")


async def get_session() -> AsyncIterator[AsyncSession]:
    async with Session() as session:
        yield session


Db = Annotated[AsyncSession, Depends(get_session)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


async def get_or_404[T](db: AsyncSession, table: type[T], id: int) -> T:
    row = await db.get(table, id)
    if row is None:
        raise HTTPException(404, f"{table.__name__} {id} not found")
    return row


# --- Jobs ---


class PostingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source: Source
    url: str
    published_at: datetime | None
    closed_at: datetime | None


class JobOut(BaseModel):
    id: int
    state: str
    is_seen: bool
    is_closed: bool
    title: str
    company_name: str | None
    published_at: datetime
    work_format: WorkFormat | None
    countries: list[str]
    cities: list[str]
    salary: Salary | None
    tag_ids: list[str]
    search_ids: list[int]
    postings: list[PostingOut]


class JobDetails(JobOut):
    description: str


def main_posting(job: Job) -> JobPosting:
    """The oldest posting that is still open represents the job."""
    return min(job.postings, key=lambda p: (p.closed_at is not None, p.first_seen_at, p.id))


def job_fields(job: Job, search_ids: list[int]) -> dict:
    main = main_posting(job)
    has_salary = main.salary_currency and (main.salary_min or main.salary_max)
    return {
        "id": job.id,
        "state": job.state,
        "is_seen": job.seen_at is not None,
        "is_closed": main.closed_at is not None,
        "title": main.title,
        "company_name": main.company_name,
        "published_at": main.published_at or main.first_seen_at,
        "work_format": main.work_format,
        "countries": main.countries,
        "cities": main.cities,
        "salary": Salary(
            min=main.salary_min,
            max=main.salary_max,
            currency=main.salary_currency,
            is_net=main.salary_is_net,
        )
        if has_salary
        else None,
        "tag_ids": tag_ids(main),
        "search_ids": search_ids,
        "postings": [PostingOut.model_validate(p) for p in job.postings],
    }


async def searches_by_job(db: AsyncSession, job_id: int | None = None) -> dict[int, list[int]]:
    query = (
        select(JobPosting.job_id, SearchRun.profile_id)
        .join(SearchHit, SearchHit.posting_id == JobPosting.id)
        .join(SearchRun, SearchRun.id == SearchHit.run_id)
        .distinct()
    )
    if job_id is not None:
        query = query.where(JobPosting.job_id == job_id)
    result = defaultdict(list)
    for found_job_id, profile_id in await db.execute(query):
        result[found_job_id].append(profile_id)
    return result


@router.get("/tags")
async def list_tags() -> list[Tag]:
    return TAGS


@router.get("/jobs")
async def list_jobs(db: Db) -> list[JobOut]:
    jobs = await db.scalars(
        select(Job)
        .where(Job.postings.any())
        .options(
            selectinload(Job.postings).options(
                defer(JobPosting.description), defer(JobPosting.raw)
            )
        )
    )
    searches = await searches_by_job(db)
    result = [JobOut(**job_fields(job, searches[job.id])) for job in jobs]
    return sorted(result, key=lambda job: job.published_at, reverse=True)


@router.get("/jobs/{id}")
async def get_job(id: int, db: Db) -> JobDetails:
    job = await db.scalar(
        select(Job)
        .where(Job.id == id, Job.postings.any())
        .options(selectinload(Job.postings).defer(JobPosting.raw))
    )
    if not job:
        raise HTTPException(404, f"Job {id} not found")
    searches = await searches_by_job(db, id)
    return JobDetails(**job_fields(job, searches[id]), description=main_posting(job).description)


class JobPatch(BaseModel):
    state: Literal["new", "saved", "hidden"] | None = None
    is_seen: Literal[True] | None = None


@router.patch("/jobs/{id}", status_code=204)
async def update_job(id: int, patch: JobPatch, db: Db) -> None:
    job = await get_or_404(db, Job, id)
    if patch.state:
        job.state = patch.state
    if patch.is_seen and not job.seen_at:
        job.seen_at = func.now()
    await db.commit()


# --- Searches ---


class RunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    source: Source
    query: Query
    status: str
    error: str | None
    created_at: datetime
    found: int = 0
    added: int = 0


class SearchOut(BaseModel):
    id: int
    name: str
    queries: dict[Source, list[Query]]
    interval_hours: int
    is_active: bool
    runs: list[RunOut]  # the latest one for each query


class SearchIn(BaseModel):
    name: Name
    queries: dict[Source, Annotated[list[Query], Field(min_length=1)]] = Field(min_length=1)

    @field_validator("queries")
    @classmethod
    def check_queries(cls, queries: dict[Source, list[Query]]) -> dict[Source, list[Query]]:
        for source, site_queries in queries.items():
            if source not in SCRAPERS:
                raise ValueError(f"{source} is not supported yet")
            for i, query in enumerate(site_queries):
                if query.category and query.category not in SCRAPERS[source].categories:
                    raise ValueError(f"{source} has no category {query.category!r}")
                if query in site_queries[:i]:
                    raise ValueError(f"{source} has the same query twice")
        return queries

    def columns(self) -> dict:
        return self.model_dump(mode="json", exclude_none=True)


class SiteOut(BaseModel):
    source: Source
    categories: dict[str, str]


class SearchPatch(BaseModel):
    is_active: bool


@router.get("/sites")
async def list_sites() -> list[SiteOut]:
    """Sites that can be searched, with their category filters."""
    return [
        SiteOut(source=source, categories=scraper.categories)
        for source, scraper in SCRAPERS.items()
    ]


@router.get("/searches")
async def list_searches(db: Db) -> list[SearchOut]:
    latest = (
        select(SearchRun)
        .ext(distinct_on(SearchRun.profile_id, SearchRun.source, SearchRun.query))
        .order_by(
            SearchRun.profile_id, SearchRun.source, SearchRun.query, SearchRun.id.desc()
        )
    )
    runs = list(await db.scalars(latest))
    # "Added" are the postings nobody had seen before the run started.
    counts = {
        run_id: (found, added)
        for run_id, found, added in await db.execute(
            select(
                SearchHit.run_id,
                func.count(),
                func.count().filter(JobPosting.first_seen_at >= SearchRun.started_at),
            )
            .join(SearchRun, SearchRun.id == SearchHit.run_id)
            .join(JobPosting, JobPosting.id == SearchHit.posting_id)
            .where(SearchHit.run_id.in_([run.id for run in runs]))
            .group_by(SearchHit.run_id)
        )
    }
    result = []
    for profile in await db.scalars(select(SearchProfile).order_by(SearchProfile.id)):
        profile_runs = []
        for run in runs:
            if run.profile_id == profile.id and run.query in profile.queries.get(run.source, []):
                found, added = counts.get(run.id, (0, 0))
                profile_runs.append(
                    RunOut.model_validate(run).model_copy(update={"found": found, "added": added})
                )
        result.append(
            SearchOut(
                id=profile.id,
                name=profile.name,
                queries=profile.queries,
                interval_hours=profile.interval_hours,
                is_active=profile.is_active,
                runs=profile_runs,
            )
        )
    return result


@router.post("/searches", status_code=201)
async def create_search(data: SearchIn, db: Db) -> None:
    profile = SearchProfile(**data.columns())
    db.add(profile)
    await save_search(db, profile)


@router.put("/searches/{id}", status_code=204)
async def replace_search(id: int, data: SearchIn, db: Db) -> None:
    profile = await get_or_404(db, SearchProfile, id)
    new = data.columns()
    # Forget what the removed queries found, so the search shows only its own jobs.
    runs = await db.execute(
        select(SearchRun.source, SearchRun.query).where(SearchRun.profile_id == id).distinct()
    )
    for source, query in runs.all():
        if query not in new["queries"].get(source, []):
            await db.execute(
                delete(SearchRun).where(
                    SearchRun.profile_id == id,
                    SearchRun.source == source,
                    SearchRun.query == query,
                )
            )
    profile.name = new["name"]
    profile.queries = new["queries"]
    await save_search(db, profile)


async def save_search(db: AsyncSession, profile: SearchProfile) -> None:
    """Commit and queue the queries that have not run yet."""
    try:
        await db.flush()
        await db.refresh(profile)
        if profile.is_active:
            await queue_runs(db, profile, only_due=True)
        await db.commit()
    except IntegrityError:
        raise HTTPException(409, "A search with this name already exists") from None


@router.patch("/searches/{id}", status_code=204)
async def update_search(id: int, patch: SearchPatch, db: Db) -> None:
    (await get_or_404(db, SearchProfile, id)).is_active = patch.is_active
    await db.commit()


@router.post("/searches/{id}/run", status_code=204)
async def run_search(id: int, db: Db) -> None:
    await queue_runs(db, await get_or_404(db, SearchProfile, id), only_due=False)
    await db.commit()


@router.delete("/searches/{id}", status_code=204)
async def delete_search(id: int, db: Db) -> None:
    """The jobs it found stay."""
    await db.delete(await get_or_404(db, SearchProfile, id))
    await db.commit()


# --- Resumes ---


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


@router.get("/resumes")
async def list_resumes(db: Db) -> list[ResumeOut]:
    resumes = await db.scalars(select(Resume).order_by(Resume.id.desc()))
    return [ResumeOut.model_validate(resume) for resume in resumes]


@router.post("/resumes", status_code=201)
async def upload_resume(file: UploadFile, db: Db) -> ResumeOut:
    name = Path(file.filename or "resume").name
    path = RESUMES / f"{uuid.uuid4()}{Path(name).suffix}"
    with path.open("wb") as target:
        shutil.copyfileobj(file.file, target)
    resume = Resume(name=name, file_path=path.name)
    db.add(resume)
    await db.commit()
    return ResumeOut.model_validate(resume)


@router.get("/resumes/{id}/file")
async def download_resume(id: int, db: Db) -> FileResponse:
    resume = await get_or_404(db, Resume, id)
    return FileResponse(RESUMES / resume.file_path, filename=resume.name)


# --- Applications ---

EventKind = Literal["replied", "test_task", "interview", "offer", "rejected", "withdrawn", "note"]


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    note: str | None
    happens_at: datetime


class ApplicationOut(BaseModel):
    id: int
    job_id: int
    job_title: str
    company_name: str | None
    source: Source
    status: str
    resume_id: int | None
    message: str | None
    description_snapshot: str
    applied_at: datetime
    events: list[EventOut]


class ApplicationPatch(BaseModel):
    resume_id: int | None
    message: str | None


class ApplicationIn(ApplicationPatch):
    posting_id: int


class EventIn(BaseModel):
    kind: EventKind
    note: str | None = None
    happens_at: datetime


@router.get("/applications")
async def list_applications(db: Db) -> list[ApplicationOut]:
    applications = await db.scalars(
        select(JobApplication)
        .options(
            selectinload(JobApplication.events),
            joinedload(JobApplication.posting).options(
                defer(JobPosting.description), defer(JobPosting.raw)
            ),
        )
        .order_by(JobApplication.applied_at.desc())
    )
    return [
        ApplicationOut(
            id=a.id,
            job_id=a.posting.job_id,
            job_title=a.posting.title,
            company_name=a.posting.company_name,
            source=a.posting.source,
            status=a.status,
            resume_id=a.resume_id,
            message=a.message,
            description_snapshot=a.description_snapshot,
            applied_at=a.applied_at,
            events=[EventOut.model_validate(event) for event in a.events],
        )
        for a in applications
    ]


@router.post("/applications", status_code=201)
async def create_application(data: ApplicationIn, db: Db) -> None:
    posting = await get_or_404(db, JobPosting, data.posting_id)
    if data.resume_id:
        await get_or_404(db, Resume, data.resume_id)
    db.add(
        JobApplication(
            **data.model_dump(),
            description_snapshot=posting.description,
            events=[ApplicationEvent(kind="applied")],
        )
    )
    await db.commit()


@router.patch("/applications/{id}", status_code=204)
async def update_application(id: int, patch: ApplicationPatch, db: Db) -> None:
    application = await get_or_404(db, JobApplication, id)
    if patch.resume_id:
        await get_or_404(db, Resume, patch.resume_id)
    application.resume_id = patch.resume_id
    application.message = patch.message
    await db.commit()


@router.delete("/applications/{id}", status_code=204)
async def delete_application(id: int, db: Db) -> None:
    await db.delete(await get_or_404(db, JobApplication, id))
    await db.commit()


@router.post("/applications/{id}/events", status_code=201)
async def add_event(id: int, data: EventIn, db: Db) -> None:
    await get_or_404(db, JobApplication, id)
    db.add(ApplicationEvent(application_id=id, **data.model_dump()))
    await db.commit()


@router.delete("/events/{id}", status_code=204)
async def delete_event(id: int, db: Db) -> None:
    event = await get_or_404(db, ApplicationEvent, id)
    if event.kind == "applied":
        raise HTTPException(409, "Delete the application instead")
    await db.delete(event)
    await db.commit()


app.include_router(router)
