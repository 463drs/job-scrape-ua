import re
from collections.abc import AsyncIterator
from datetime import datetime
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

from app.models import Hit, PostingIn, Query, Source, WorkFormat
from app.scrapers import categories
from app.scrapers.common import (
    CITIES,
    Http,
    ScrapeError,
    normalize_city,
    parse_salary,
    text_of,
    to_markdown,
)

LIST_URL = "https://jobs.dou.ua/vacancies/"
KYIV = ZoneInfo("Europe/Kyiv")
MONTHS = (
    "січня лютого березня квітня травня червня "
    "липня серпня вересня жовтня листопада грудня"
).split()
ABROAD = "за кордоном"
REMOTE = "віддалено"
FOREIGN_CITIES = {"Варшава", "Краків", "Вроцлав", "Берлін", "Лісабон"}


class DouScraper:
    source = Source.DOU
    categories = categories.DOU

    def __init__(self) -> None:
        self.http = Http()

    async def search(self, query: Query) -> AsyncIterator[Hit]:
        params = {"category": query.category, "search": query.keywords}
        params = {name: value for name, value in params.items() if value}
        if query.keywords:
            params["descr"] = "1"  # search in descriptions too, not only in titles
        response = await self.http.request("GET", LIST_URL, params=params)
        soup = BeautifulSoup(response.text, "lxml")
        if not soup.select_one("#vacancyListId"):
            raise ScrapeError("DOU: no results block on the search page")
        hits = parse_hits(soup)
        for hit in hits:
            yield hit

        count = len(hits)
        is_last = not soup.select_one("#vacancyListId .more-btn a")
        while not is_last and hits:
            # The "more vacancies" button of the site.
            response = await self.http.request(
                "POST",
                f"{LIST_URL}xhr-load/",
                params=params,
                data={
                    "csrfmiddlewaretoken": self.http.client.cookies.get("csrftoken", ""),
                    "count": count,
                },
                headers={"Referer": LIST_URL, "X-Requested-With": "XMLHttpRequest"},
            )
            page = response.json()
            hits = parse_hits(BeautifulSoup(page["html"], "lxml"))
            for hit in hits:
                yield hit
            count += len(hits)
            is_last = page["last"]

    async def fetch(self, external_id: str, url: str) -> PostingIn | None:
        response = await self.http.request("GET", url)
        if not response.is_success:
            return None
        return parse_vacancy(BeautifulSoup(response.text, "lxml"), external_id, url)


def parse_hits(soup: BeautifulSoup) -> list[Hit]:
    hits = []
    for link in soup.select(".l-vacancy a.vt"):
        url = link["href"].split("?")[0]
        match = re.search(r"/vacancies/(\d+)/", url)
        if not match:
            raise ScrapeError(f"DOU: unexpected vacancy link {url}")
        hits.append(Hit(external_id=match[1], url=url))
    return hits


def parse_vacancy(soup: BeautifulSoup, external_id: str, url: str) -> PostingIn | None:
    vacancy = soup.select_one("div.l-vacancy")
    title = vacancy and vacancy.select_one("h1")
    description = vacancy and vacancy.select_one(".vacancy-section")
    if not vacancy or not title or not description:
        raise ScrapeError(f"DOU: vacancy page not recognized: {url}")
    if "__inactive" in vacancy["class"]:
        return None

    places = [p.strip() for p in text_of(vacancy.select_one(".place")).split(",") if p.strip()]
    is_remote = REMOTE in places
    # Foreign cities look like "Варшава (Польща)".
    cities = [
        normalize_city(re.sub(r"\(.*?\)", "", place))
        for place in places
        if place not in (REMOTE, ABROAD)
    ]
    header = vacancy.select_one(".sh-info")
    return PostingIn(
        source=Source.DOU,
        external_id=external_id,
        url=url,
        title=text_of(title),
        company_name=text_of(soup.select_one(".b-compinfo .l-n a")) or None,
        description=to_markdown(description),
        published_at=parse_date(text_of(vacancy.select_one(".date"))),
        # A city alone does not say whether the job is office or hybrid.
        work_format=(WorkFormat.FLEXIBLE if cities else WorkFormat.REMOTE) if is_remote else None,
        countries=["UKR"] if any(c in CITIES and c not in FOREIGN_CITIES for c in cities) else [],
        cities=cities,
        salary=parse_salary(text_of(header and header.select_one(".salary"))),
        raw={"html": str(vacancy)},
    )


def parse_date(text: str) -> datetime | None:
    match = re.search(r"(\d{1,2}) (\w+) (\d{4})", text)
    if not match or match[2] not in MONTHS:
        return None
    return datetime(int(match[3]), MONTHS.index(match[2]) + 1, int(match[1]), tzinfo=KYIV)
