from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app import worker
from app.models import Hit, PostingIn, Source
from app.scrapers.common import ScrapeError
from app.tables import Job, JobPosting, SearchHit, SearchProfile, SearchRun


def posting(id="1", **changes):
    fields = {"title": "Dev", "description": "Text", "url": "https://x/", "raw": {}}
    return PostingIn(source=Source.DOU, external_id=id, **{**fields, **changes})


class FakeScraper:
    """Search returns bare hits, like DOU; `pages` maps an id to its posting or error."""

    source = Source.DOU

    def __init__(self, hits, pages):
        self.hits, self.pages, self.fetched = hits, pages, []

    async def search(self, query):
        for id in self.hits:
            yield Hit(external_id=id, url="https://x/")

    async def fetch(self, external_id, url):
        self.fetched.append(external_id)
        page = self.pages[external_id]
        if isinstance(page, Exception):
            raise page
        return page


@pytest.fixture
async def run(db):
    """Queue the only profile, run it with the given scraper, return the finished run."""
    async with db.begin() as s:
        s.add(SearchProfile(name="Python", queries={"dou": [{"keywords": "python"}]}))

    async def run(scraper):
        async with db.begin() as s:
            await worker.queue_runs(s, await s.scalar(select(SearchProfile)), only_due=False)
        claimed = await worker.claim_run(scraper.source)
        await worker.execute_run(claimed, scraper)
        async with db() as s:
            return await s.get(SearchRun, claimed.id)

    return run


async def test_new_postings_are_saved_in_order(db, run):
    result = await run(FakeScraper(["2", "1", "2"], {"1": posting("1"), "2": posting("2")}))
    assert (result.status, result.error) == ("done", None)
    async with db() as s:
        rows = await s.execute(
            select(JobPosting.external_id, SearchHit.rank).join(SearchHit).order_by(SearchHit.rank)
        )
        assert rows.all() == [("2", 1), ("1", 2)]
        assert await s.scalar(select(func.count(Job.id))) == 2


async def test_known_posting_is_not_fetched_again_until_old(db, run):
    scraper = FakeScraper(["1"], {"1": posting()})
    await run(scraper)
    await run(scraper)
    assert scraper.fetched == ["1"]

    async with db.begin() as s:
        await s.execute(update(JobPosting).values(fetched_at=worker.now() - timedelta(days=8)))
    scraper.pages["1"] = posting(title="New title")
    await run(scraper)
    async with db() as s:
        assert (await s.scalars(select(JobPosting.title))).all() == ["New title"]


async def test_one_bad_page_is_reported_but_does_not_stop_the_run(db, run):
    result = await run(FakeScraper(["1", "2"], {"1": ScrapeError("bad page"), "2": posting("2")}))
    assert (result.status, result.error) == ("done", "1 skipped, first: bad page")


async def test_repeated_errors_fail_the_run(db, run):
    result = await run(FakeScraper(list("12345"), {id: ScrapeError("blocked") for id in "12345"}))
    assert (result.status, result.error) == ("failed", "blocked")


async def test_unexpected_exception_fails_only_the_run(db, run):
    result = await run(FakeScraper(["1"], {}))
    assert (result.status, result.error) == ("failed", "KeyError: '1'")


async def test_queue_skips_pending_and_recent_runs(db, run):
    async def count():
        async with db() as s:
            return await s.scalar(select(func.count(SearchRun.id)))

    await worker.queue_due_runs()
    await worker.queue_due_runs()
    assert await count() == 1
    async with db.begin() as s:
        await s.execute(update(SearchRun).values(status="done"))
    await worker.queue_due_runs()
    assert await count() == 1  # not due yet
    async with db.begin() as s:
        await s.execute(update(SearchRun).values(created_at=worker.now() - timedelta(hours=13)))
    await worker.queue_due_runs()
    assert await count() == 2


async def test_posting_gone_from_search_is_checked_and_closed(db, run):
    scraper = FakeScraper(["1"], {"1": posting()})
    await run(scraper)
    assert not await worker.check_one_posting(scraper)  # seen recently

    old = worker.now() - timedelta(days=3)
    async with db.begin() as s:
        await s.execute(update(JobPosting).values(last_seen_at=old, fetched_at=old))
    scraper.pages["1"] = None
    assert await worker.check_one_posting(scraper)
    async with db() as s:
        assert await s.scalar(select(JobPosting.closed_at)) is not None

    scraper.pages["1"] = posting()  # reopened and found again
    await run(scraper)
    async with db() as s:
        assert await s.scalar(select(JobPosting.closed_at)) is None
