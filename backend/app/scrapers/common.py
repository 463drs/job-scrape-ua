"""Helpers shared by scrapers: HTTP, HTML to Markdown, and value parsing."""

import asyncio
import re
import time

import httpx
from bs4 import Tag
from markdownify import markdownify

from app.models import Currency, Salary

REQUEST_INTERVAL = 1.5  # seconds between requests to one site
RETRIES = 3


class ScrapeError(Exception):
    """The site refused the request or returned a page we do not understand."""


class Http:
    """A polite client for one site: spaces requests out and retries temporary errors."""

    def __init__(self) -> None:
        self.client = httpx.AsyncClient(
            follow_redirects=True,
            timeout=30,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; personal-job-search/1.0)",
                "Accept-Language": "uk",
            },
        )
        self.next_request_at = 0.0

    async def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        """Return the response. 404 and 410 are returned too; other errors raise."""
        for attempt in range(1, RETRIES + 1):
            await asyncio.sleep(max(0, self.next_request_at - time.monotonic()))
            self.next_request_at = time.monotonic() + REQUEST_INTERVAL
            try:
                response = await self.client.request(method, url, **kwargs)
            except httpx.TransportError as e:
                error = f"{type(e).__name__}: {e}"
            else:
                if response.is_success or response.status_code in (404, 410):
                    return response
                error = f"HTTP {response.status_code}"
                if response.status_code != 429 and response.status_code < 500:
                    break  # retrying will not help
            if attempt < RETRIES:
                await asyncio.sleep(5 * attempt)
        raise ScrapeError(f"{url}: {error}")


def text_of(tag: Tag | None) -> str:
    return " ".join(tag.get_text(" ").split()) if tag else ""


def to_markdown(tag: Tag) -> str:
    text = markdownify(str(tag), heading_style="ATX", bullets="-", strip=["img"])
    text = re.sub(r"[ \t\xa0]+$", "", text.replace("\xa0", " "), flags=re.M)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


CURRENCIES = {
    "$": Currency.USD,
    "€": Currency.EUR,
    "₴": Currency.UAH,
    "грн": Currency.UAH,
}


def parse_salary(text: str) -> Salary | None:
    """Parse "$580–2820", "від $600", "до 40 000 грн". Hourly rates give None."""
    text = text.lower()
    currency = next((c for sign, c in CURRENCIES.items() if sign in text), None)
    numbers = [int(re.sub(r"\D", "", n)) for n in re.findall(r"\d[\d\s,]*", text)]
    if not currency or not numbers or re.search(r"/\s*(год|h)|годин|hour", text):
        return None
    if len(numbers) > 1:
        return Salary(min=numbers[0], max=numbers[1], currency=currency)
    if re.search(r"\bдо\b", text):
        return Salary(max=numbers[0], currency=currency)
    if re.search(r"\bвід\b", text):
        return Salary(min=numbers[0], currency=currency)
    return Salary(min=numbers[0], max=numbers[0], currency=currency)


CITIES = {
    "Київ": ["kyiv", "kiev", "киев"],
    "Львів": ["lviv", "львов"],
    "Харків": ["kharkiv", "kharkov", "харьков"],
    "Одеса": ["odesa", "odessa", "одесса"],
    "Дніпро": ["dnipro", "днепр"],
    "Запоріжжя": ["zaporizhzhia", "запорожье"],
    "Вінниця": ["vinnytsia", "винница"],
    "Івано-Франківськ": ["ivano-frankivsk", "ивано-франковск"],
    "Тернопіль": ["ternopil", "тернополь"],
    "Чернівці": ["chernivtsi", "черновцы"],
    "Чернігів": ["chernihiv", "чернигов"],
    "Черкаси": ["cherkasy", "черкассы"],
    "Полтава": ["poltava"],
    "Суми": ["sumy", "сумы"],
    "Житомир": ["zhytomyr"],
    "Рівне": ["rivne", "ровно"],
    "Луцьк": ["lutsk", "луцк"],
    "Ужгород": ["uzhhorod"],
    "Хмельницький": ["khmelnytskyi", "хмельницкий"],
    "Кропивницький": ["kropyvnytskyi", "кропивницкий"],
    "Миколаїв": ["mykolaiv", "николаев"],
    "Херсон": ["kherson"],
    "Кривий Ріг": ["kryvyi rih", "кривой рог"],
    "Варшава": ["warsaw", "warszawa"],
    "Краків": ["krakow", "kraków"],
    "Вроцлав": ["wroclaw", "wrocław"],
    "Берлін": ["berlin"],
    "Лісабон": ["lisbon"],
}
CITY_NAMES = {alias: name for name, aliases in CITIES.items() for alias in [name.lower(), *aliases]}


def normalize_city(name: str) -> str:
    """One Ukrainian name per city; unknown cities stay as the site wrote them."""
    name = " ".join(name.split())
    return CITY_NAMES.get(name.lower(), name)
