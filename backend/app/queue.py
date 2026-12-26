from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.tables import SearchProfile, SearchRun


async def queue_runs(session: AsyncSession, profile: SearchProfile, only_due: bool) -> None:
    """Queue a run per query, skipping the ones already queued or running."""
    for source, queries in profile.queries.items():
        for query in queries:
            if only_due:
                recent = select(SearchRun.id).where(
                    SearchRun.profile_id == profile.id,
                    SearchRun.source == source,
                    SearchRun.query == query,
                    SearchRun.created_at > func.now() - timedelta(hours=profile.interval_hours),
                )
                if await session.scalar(recent.limit(1)):
                    continue
            await session.execute(
                insert(SearchRun)
                .values(profile_id=profile.id, source=source, query=query)
                .on_conflict_do_nothing()
            )
