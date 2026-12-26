"""Runs queued searches, one at a time per site, and checks whether old postings are still open."""

import asyncio
import hashlib
import logging
from contextlib import aclosing
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import Session
from app.models import Hit, PostingIn, Query, Scraper, Source
from app.queue import queue_runs
from app.scrapers import SCRAPERS
from app.scrapers.common import ScrapeError
from app.tables import Job, JobPosting, SearchHit, SearchProfile, SearchRun

IDLE_SECONDS = 5
MAX_HITS = 500  # per run
MAX_FAILURES_IN_ROW = 3
REFRESH_AFTER = timedelta(days=7)
CHECK_OPEN_AFTER = timedelta(days=2)

log = logging.getLogger("worker")


def now() -> datetime:
    return datetime.now(UTC)


async def main() -> None:
    await fail_interrupted_runs()
    log.info("Worker started")
    await asyncio.gather(*(serve_site(scraper()) for scraper in SCRAPERS.values()))


async def serve_site(scraper: Scraper) -> None:
    while True:
        await queue_due_runs()
        run = await claim_run(scraper.source)
        if run:
            await execute_run(run, scraper)
        elif not await check_one_posting(scraper):
            await asyncio.sleep(IDLE_SECONDS)


async def fail_interrupted_runs() -> None:
    async with Session.begin() as session:
        await session.execute(
            update(SearchRun)
            .where(SearchRun.status == "running")
            .values(status="failed", error="Interrupted: the worker stopped", finished_at=now())
        )


async def queue_due_runs() -> None:
    async with Session.begin() as session:
        for profile in await session.scalars(select(SearchProfile).where(SearchProfile.is_active)):
            await queue_runs(session, profile, only_due=True)


async def claim_run(source: Source) -> SearchRun | None:
    async with Session.begin() as session:
        run = await session.scalar(
            select(SearchRun)
            .where(SearchRun.status == "queued", SearchRun.source == source)
            .order_by(SearchRun.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if run:
            run.status = "running"
            run.started_at = now()
        return run


async def execute_run(run: SearchRun, scraper: Scraper) -> None:
    log.info("Run %s: %s, %s", run.id, run.source, run.query)
    try:
        status, error = "done", await collect(run, scraper)
    except ScrapeError as e:
        status, error = "failed", str(e)
    except Exception as e:  # a bug in one scraper must not stop the worker
        log.exception("Run %s crashed", run.id)
        status, error = "failed", f"{type(e).__name__}: {e}"
    log.info("Run %s: %s %s", run.id, status, error or "")
    async with Session.begin() as session:
        await session.execute(
            update(SearchRun)
            .where(SearchRun.id == run.id)
            .values(status=status, error=error, finished_at=now())
        )


async def collect(run: SearchRun, scraper: Scraper) -> str | None:
    """Save everything the search finds. Return a warning if something was skipped."""
    failures: list[str] = []
    failures_in_row = 0
    seen: set[str] = set()
    async with aclosing(scraper.search(Query(**run.query))) as hits:
        async for hit in hits:
            if hit.external_id in seen:
                continue  # promoted vacancies can repeat on several pages
            if len(seen) == MAX_HITS:
                break
            seen.add(hit.external_id)
            try:
                await save_hit(run, len(seen), hit, scraper)
                failures_in_row = 0
            except ScrapeError as e:
                failures.append(str(e))
                failures_in_row += 1
                if failures_in_row == MAX_FAILURES_IN_ROW:
                    raise
    return f"{len(failures)} skipped, first: {failures[0]}" if failures else None


async def save_hit(run: SearchRun, rank: int, hit: Hit, scraper: Scraper) -> None:
    async with Session() as session:
        known = await find_posting(session, scraper.source, hit.external_id)
    data = hit.posting
    is_fresh = known is not None and known.fetched_at > now() - REFRESH_AFTER and not known.closed_at
    if data is None and not is_fresh:
        data = await scraper.fetch(hit.external_id, hit.url)
        if data is None:  # closed, but still in the results
            if known:
                await mark_closed(known.id)
            return

    async with Session.begin() as session:
        posting = await find_posting(session, scraper.source, hit.external_id)
        if data:
            posting = await save_posting(session, posting, data)
        assert posting
        posting.last_seen_at = now()
        session.add(SearchHit(run_id=run.id, posting_id=posting.id, rank=rank))


async def find_posting(
    session: AsyncSession, source: Source, external_id: str
) -> JobPosting | None:
    return await session.scalar(
        select(JobPosting).where(
            JobPosting.source == source, JobPosting.external_id == external_id
        )
    )


async def save_posting(
    session: AsyncSession, posting: JobPosting | None, data: PostingIn
) -> JobPosting:
    """Update the posting, or create it together with its job."""
    if posting is None:
        posting = JobPosting(job=Job())
        session.add(posting)
    for name, value in data.model_dump(exclude={"salary"}).items():
        setattr(posting, name, value)
    salary = data.salary
    posting.salary_min = salary.min if salary else None
    posting.salary_max = salary.max if salary else None
    posting.salary_currency = salary.currency if salary else None
    posting.salary_is_net = salary.is_net if salary else None
    posting.content_hash = hashlib.sha256(
        f"{data.title}\n{data.description}".encode()
    ).hexdigest()
    posting.fetched_at = now()
    posting.closed_at = None
    await session.flush()
    return posting


async def mark_closed(posting_id: int) -> None:
    async with Session.begin() as session:
        await session.execute(
            update(JobPosting)
            .where(JobPosting.id == posting_id)
            .values(closed_at=now(), fetched_at=now())
        )


async def check_one_posting(scraper: Scraper) -> bool:
    """Re-read one posting that has left the search results. False if there are none."""
    long_ago = now() - CHECK_OPEN_AFTER
    async with Session.begin() as session:
        posting = await session.scalar(
            select(JobPosting)
            .join(Job)
            .where(
                JobPosting.source == scraper.source,
                JobPosting.closed_at.is_(None),
                JobPosting.last_seen_at < long_ago,
                JobPosting.fetched_at < long_ago,
                Job.state != "hidden",
            )
            .order_by(JobPosting.fetched_at)
            .limit(1)
        )
        if not posting:
            return False
        posting.fetched_at = now()  # on an error, try again in CHECK_OPEN_AFTER
    try:
        data = await scraper.fetch(posting.external_id, posting.url)
    except Exception as e:
        log.warning("Could not check %s: %s", posting.url, e)
        return True
    if data is None:
        await mark_closed(posting.id)
    else:
        async with Session.begin() as session:
            await save_posting(session, await session.get(JobPosting, posting.id), data)
    return True


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    asyncio.run(main())
