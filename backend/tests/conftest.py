"""Tests use a separate database on the same server, recreated for every test."""

import os

import psycopg
import pytest

SERVER = os.environ.get("DATABASE_URL", "postgresql+psycopg://app:app@db/app").rsplit("/", 1)[0]
os.environ["DATABASE_URL"] = f"{SERVER}/app_test"

from sqlalchemy.ext.asyncio import create_async_engine  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

from app.db import DATABASE_URL, Session  # noqa: E402
from app.tables import Base  # noqa: E402


@pytest.fixture(scope="session")
def test_database():
    url = f"{SERVER}/postgres".replace("+psycopg", "")
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("DROP DATABASE IF EXISTS app_test")
        conn.execute("CREATE DATABASE app_test")


@pytest.fixture
async def db(test_database):
    engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    Session.configure(bind=engine)
    yield Session
