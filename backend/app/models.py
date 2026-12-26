"""The contract between scrapers and the rest of the app."""

from collections.abc import AsyncIterator
from datetime import datetime
from enum import StrEnum
from typing import Any, Protocol

from pydantic import BaseModel, Field, model_validator


class Source(StrEnum):
    DJINNI = "djinni"
    ROBOTA_UA = "robota_ua"
    WORK_UA = "work_ua"
    DOU = "dou"


class WorkFormat(StrEnum):
    OFFICE = "office"
    HYBRID = "hybrid"
    REMOTE = "remote"
    FLEXIBLE = "flexible"  # candidate's choice


class Currency(StrEnum):
    UAH = "UAH"
    USD = "USD"
    EUR = "EUR"


class Salary(BaseModel):
    """Monthly salary. Leave other periods in `raw`."""

    min: int | None = None
    max: int | None = None
    currency: Currency
    is_net: bool | None = None


class PostingIn(BaseModel):
    """None or an empty list means the site did not specify the value."""

    source: Source
    external_id: str
    url: str
    title: str
    company_name: str | None = None
    description: str  # Markdown
    published_at: datetime | None = None
    work_format: WorkFormat | None = None
    countries: list[str] = Field(default_factory=list)  # ISO 3166 alpha-3
    cities: list[str] = Field(default_factory=list)
    salary: Salary | None = None
    experience_years: float | None = None
    skills: list[str] = Field(default_factory=list)
    raw: dict[str, Any]  # original, unmodified payload


class Query(BaseModel):
    """What to search for on one site. With both fields set, both must match."""

    category: str | None = None  # a key of Scraper.categories
    keywords: str | None = None  # in the syntax of the site

    @model_validator(mode="after")
    def not_empty(self) -> "Query":
        if not self.category and not self.keywords:
            raise ValueError("A query needs a category or keywords")
        return self


class Hit(BaseModel):
    """One search result. `posting` is set if the results page had all the data."""

    external_id: str
    url: str
    posting: PostingIn | None = None


class Scraper(Protocol):
    source: Source
    categories: dict[str, str]  # value -> name

    # Yield hits in the site's order; it becomes search_hit.rank.
    def search(self, query: Query) -> AsyncIterator[Hit]: ...

    # None means the posting is closed. Raise if the page cannot be understood.
    async def fetch(self, external_id: str, url: str) -> PostingIn | None: ...
