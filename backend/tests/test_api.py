import httpx
import pytest
from sqlalchemy import select, update

from app import api, worker
from app.models import PostingIn, Source
from app.tables import JobPosting, SearchHit, SearchRun


@pytest.fixture
async def client(db, tmp_path, monkeypatch):
    monkeypatch.setattr(api, "RESUMES", tmp_path)
    async with db.begin() as s:
        data = PostingIn(
            source=Source.DJINNI,
            external_id="1",
            url="https://x/",
            title="Dev",
            description="Original text",
            experience_years=1.5,
            raw={},
        )
        await worker.save_posting(s, None, data)
    transport = httpx.ASGITransport(app=api.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test/api") as client:
        yield client


async def test_jobs(client):
    [job] = (await client.get("/jobs")).json()
    assert (job["title"], job["tag_ids"], job["state"], job["is_seen"]) == (
        "Dev",
        ["exp-1"],
        "new",
        False,
    )
    assert "description" not in job
    await client.patch(f"/jobs/{job['id']}", json={"state": "saved", "is_seen": True})
    details = (await client.get(f"/jobs/{job['id']}")).json()
    assert (details["state"], details["is_seen"]) == ("saved", True)
    assert details["description"] == "Original text"


async def test_searches(client):
    search = {"name": "Python", "queries": {"dou": [{"category": "Python"}, {"keywords": "llm"}]}}
    assert (await client.post("/searches", json=search)).status_code == 201
    assert (await client.post("/searches", json=search)).status_code == 409
    for source, query in [
        ("work_ua", {"keywords": "python"}),  # no scraper
        ("djinni", {"category": "nonsense"}),
        ("djinni", {}),
    ]:
        bad = {"name": "Other", "queries": {source: [query]}}
        assert (await client.post("/searches", json=bad)).status_code == 422

    [saved] = (await client.get("/searches")).json()
    await client.post(f"/searches/{saved['id']}/run")
    await client.post(f"/searches/{saved['id']}/run")  # already queued
    [saved] = (await client.get("/searches")).json()
    assert [run["status"] for run in saved["runs"]] == ["queued", "queued"]
    assert (await client.delete(f"/searches/{saved['id']}")).status_code == 204
    assert (await client.get("/searches")).json() == []


async def test_editing_a_search_forgets_removed_queries(client, db):
    queries = {"dou": [{"category": "Python"}, {"keywords": "llm"}]}
    await client.post("/searches", json={"name": "Python", "queries": queries})
    [search] = (await client.get("/searches")).json()
    await client.post(f"/searches/{search['id']}/run")
    async with db.begin() as s:
        await s.execute(update(SearchRun).values(status="done"))
        posting_id = await s.scalar(select(JobPosting.id))
        run_id = await s.scalar(select(SearchRun.id).where(SearchRun.query == {"keywords": "llm"}))
        s.add(SearchHit(run_id=run_id, posting_id=posting_id, rank=1))
    [job] = (await client.get("/jobs")).json()
    assert job["search_ids"] == [search["id"]]

    other = {"name": "Other", "queries": {"dou": [{"keywords": "go"}]}}
    await client.post("/searches", json=other)
    taken = await client.put(f"/searches/{search['id']}", json={**other, "queries": queries})
    assert (taken.status_code, taken.json()["detail"]) == (
        409,
        "A search with this name already exists",
    )

    changed = {"name": "Backend", "queries": {"dou": [{"category": "Python"}]}}
    assert (await client.put(f"/searches/{search['id']}", json=changed)).status_code == 204
    [search, _] = (await client.get("/searches")).json()
    assert search["name"] == "Backend"
    assert [run["query"]["category"] for run in search["runs"]] == ["Python"]
    [job] = (await client.get("/jobs")).json()
    assert job["search_ids"] == []


async def test_application(client, db):
    upload = await client.post("/resumes", files={"file": ("cv.pdf", b"data")})
    resume = upload.json()
    assert resume["name"] == "cv.pdf"
    assert (await client.get(f"/resumes/{resume['id']}/file")).content == b"data"

    async with db.begin() as s:
        posting = await s.scalar(select(JobPosting))
    body = {"posting_id": posting.id, "resume_id": resume["id"], "message": "Hi"}
    assert (await client.post("/applications", json=body)).status_code == 201
    async with db.begin() as s:
        (await s.get(JobPosting, posting.id)).description = "Edited later"

    async def application():
        [result] = (await client.get("/applications")).json()
        return result

    created = await application()
    assert (created["status"], created["description_snapshot"]) == ("applied", "Original text")

    # An interview planned for later, then a rejection today: the rejection is newer.
    events = f"/applications/{created['id']}/events"
    for kind, date in [("interview", "2099-01-05"), ("rejected", "2026-12-26"), ("note", "2026-12-27")]:
        event = {"kind": kind, "happens_at": f"{date}T12:00:00Z"}
        assert (await client.post(events, json=event)).status_code == 201
    assert (await application())["status"] == "rejected"

    applied, _, rejected, _ = (await application())["events"]
    assert (await client.delete(f"/events/{applied['id']}")).status_code == 409
    assert (await client.delete(f"/events/{rejected['id']}")).status_code == 204
    assert (await application())["status"] == "interview"

    assert (await client.delete(f"/applications/{created['id']}")).status_code == 204
    assert (await client.get("/applications")).json() == []
