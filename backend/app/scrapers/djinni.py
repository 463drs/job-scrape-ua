import json
import re
from collections.abc import AsyncIterator
from datetime import datetime
from zoneinfo import ZoneInfo

import pycountry
from bs4 import BeautifulSoup, Tag

from app.models import Hit, PostingIn, Query, Source, WorkFormat
from app.scrapers import categories
from app.scrapers.common import (
    Http,
    ScrapeError,
    normalize_city,
    parse_salary,
    text_of,
    to_markdown,
)

SITE = "https://djinni.co"
KYIV = ZoneInfo("Europe/Kyiv")


class DjinniScraper:
    source = Source.DJINNI
    categories = categories.DJINNI

    def __init__(self) -> None:
        self.http = Http()

    async def search(self, query: Query) -> AsyncIterator[Hit]:
        params = {"primary_keyword": query.category, "all_keywords": query.keywords}
        params = {name: value for name, value in params.items() if value}
        page = 1
        while True:
            response = await self.http.request(
                "GET", f"{SITE}/jobs/", params={**params, "page": page}
            )
            soup = BeautifulSoup(response.text, "lxml")
            for posting in parse_search(soup):
                yield Hit(external_id=posting.external_id, url=posting.url, posting=posting)
            # Never ask for a page that is not linked: past the last one
            # Djinni redirects to the list of all vacancies, without the query.
            page += 1
            links = [str(a["href"]) for a in soup.select(".pagination a[href]")]
            if not any(re.search(rf"[?&]page={page}(&|$)", link) for link in links):
                return

    async def fetch(self, external_id: str, url: str) -> PostingIn | None:
        response = await self.http.request("GET", url)
        if not response.is_success:
            return None
        return parse_vacancy(BeautifulSoup(response.text, "lxml"))


def parse_search(soup: BeautifulSoup) -> list[PostingIn]:
    main = soup.select_one("#jobs_main")
    if not main:
        raise ScrapeError("Djinni: no results block on the search page")
    # Djinni ignores filters it does not know and shows all vacancies instead.
    if text_of(soup.select_one("h1")) == "Вакансії":
        raise ScrapeError("Djinni ignored the query, its category may no longer exist")
    cards = main.select('[id^="job-item-"]')
    if not cards and "Немає вакансій" not in main.text:
        raise ScrapeError("Djinni: no vacancies recognized on the search page")
    if not cards:
        return []
    data = {str(item["identifier"]): item for item in json_ld(soup)}
    postings = []
    for card in cards:
        external_id = card["id"].removeprefix("job-item-")
        description = card.select_one(".js-original-text") or card.select_one(
            f"#job-description-{external_id}"
        )
        details = card.select_one(".column-gap-075")
        if external_id not in data or not description or not details:
            raise ScrapeError(f"Djinni: incomplete data for vacancy {external_id}")
        header = card.select_one(".job_item__header-link") or card
        postings.append(build_posting(data[external_id], details, header, description))
    return postings


def parse_vacancy(soup: BeautifulSoup) -> PostingIn | None:
    description = soup.select_one(".job-post__description")
    title = soup.select_one("h1")
    if not description or not title:
        raise ScrapeError("Djinni: vacancy page not recognized")
    data = json_ld(soup)
    if not data:
        if "Неактивна" in title.text:
            return None
        raise ScrapeError("Djinni: no structured data on the vacancy page")
    page = description.find_parent(class_="page-content") or soup
    header = title.find_parent("header") or page
    # Similar vacancies are loaded separately, so the sidebar is only about this one.
    details = page.select_one("aside") or page
    return build_posting(data[0], details, header, description)


def json_ld(soup: BeautifulSoup) -> list[dict]:
    items = []
    for script in soup.select('script[type="application/ld+json"]'):
        data = json.loads(script.string or "[]", strict=False)
        items += data if isinstance(data, list) else [data]
    return [item for item in items if item.get("@type") == "JobPosting"]


def build_posting(data: dict, details: Tag, header: Tag, description: Tag) -> PostingIn:
    work_format = parse_work_format(text_of(details))
    if not work_format and data.get("jobLocation"):
        # Result cards show no format at all if several are allowed.
        work_format = WorkFormat.FLEXIBLE
    salary = header.select_one(".text-success.text-nowrap")
    experience = data.get("experienceRequirements")
    company = data.get("hiringOrganization")  # the string "confidential" if hidden
    return PostingIn(
        source=Source.DJINNI,
        external_id=str(data["identifier"]),
        url=data["url"],
        title=data["title"].strip(),
        company_name=company.get("name") if isinstance(company, dict) else None,
        description=to_markdown(description),
        published_at=datetime.fromisoformat(data["datePosted"]).replace(tzinfo=KYIV),
        work_format=work_format,
        countries=parse_countries(data),
        cities=parse_cities(data),
        salary=parse_salary(text_of(salary)),
        # Djinni leaves this field out for "Без досвіду" (no experience needed).
        experience_years=experience["monthsOfExperience"] / 12 if experience else 0,
        raw={"json_ld": data, "header": str(header), "details": str(details)},
    )


def parse_work_format(text: str) -> WorkFormat | None:
    if "Тільки віддалено" in text:
        return WorkFormat.REMOTE
    if "Тільки офіс" in text:
        return WorkFormat.OFFICE
    if re.search(r"Офіс, |Віддалена робота|На вибір", text):
        return WorkFormat.FLEXIBLE
    if "Гібридн" in text:
        return WorkFormat.HYBRID
    return None


def as_list(value) -> list:
    """Djinni writes one item as is, several as a list, and none as null."""
    return value if isinstance(value, list) else [value] if value else []


def parse_countries(data: dict) -> list[str]:
    """Regions such as "Europe" have no country code; they stay only in `raw`."""
    codes = []
    for area in as_list(data.get("applicantLocationRequirements")):
        code = (area.get("address") or {}).get("addressCountry")
        country = code and pycountry.countries.get(**{f"alpha_{len(code)}": code})
        if country:
            codes.append(country.alpha_3)
    return codes


def parse_cities(data: dict) -> list[str]:
    cities = []
    for location in as_list(data.get("jobLocation")):
        for name in as_list((location.get("address") or {}).get("addressLocality")):
            cities.append(normalize_city(name))
    return list(dict.fromkeys(cities))
