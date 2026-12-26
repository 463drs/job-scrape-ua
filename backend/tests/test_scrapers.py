import json

import pytest
from bs4 import BeautifulSoup

from app.models import Salary, WorkFormat
from app.scrapers import djinni, dou
from app.scrapers.common import ScrapeError, normalize_city, parse_salary


def soup(html: str) -> BeautifulSoup:
    return BeautifulSoup(html, "lxml")


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("$580–2820", Salary(min=580, max=2820, currency="USD")),
        ("від\xa0$600", Salary(min=600, currency="USD")),
        ("до $8000", Salary(max=8000, currency="USD")),
        ("40 000–55 000 грн", Salary(min=40000, max=55000, currency="UAH")),
        ("€1,500", Salary(min=1500, max=1500, currency="EUR")),
        ("до $25/год", None),
        ("$$$$", None),
        ("", None),
    ],
)
def test_salary(text, expected):
    assert parse_salary(text) == expected


def test_city_names_match_across_languages():
    assert normalize_city("Kyiv") == normalize_city(" Киев ") == "Київ"
    assert normalize_city("Бровари") == "Бровари"


# --- Djinni: made-up vacancies in the site's real markup ---


def djinni_data(id=1, **changes):
    return {
        "@type": "JobPosting",
        "identifier": id,
        "title": "Python Developer",
        "url": f"https://djinni.co/jobs/{id}-python-developer/",
        "datePosted": "2026-12-24T10:17:49.793440",
        "hiringOrganization": {"name": "Acme"},
        "applicantLocationRequirements": {"address": {"addressCountry": "UA"}},
        "experienceRequirements": {"monthsOfExperience": 18.0},
        "jobLocation": {"address": {"addressLocality": ["Kyiv", "Львів"]}},
        **changes,
    }


def djinni_page(items, cards):
    data = f'<script type="application/ld+json">{json.dumps(items)}</script>' if items else ""
    return soup(f'{data}<h1>Вакансії python</h1><main id="jobs_main">{cards}</main>')


CARD = """<div id="job-item-1"><a class="job_item__header-link">
<strong class="text-success text-nowrap"><span class="text-success text-nowrap">до $3000</span></strong></a>
<div class="column-gap-075"><span>Гібридний формат роботи</span><span>Україна</span></div>
<div id="job-description-1"><span class="js-truncated-text">We...</span>
<span class="js-original-text"><p><b>We</b> build</p><ul><li>one</li></ul></span></div></div>"""


def test_djinni_search_page():
    [posting] = djinni.parse_search(djinni_page([djinni_data()], CARD))
    assert posting.external_id == "1"
    assert posting.company_name == "Acme"
    assert posting.description == "**We** build\n\n- one"
    assert posting.published_at.isoformat() == "2026-12-24T10:17:49.793440+02:00"
    assert posting.work_format == WorkFormat.HYBRID
    assert posting.countries == ["UKR"]
    assert posting.cities == ["Київ", "Львів"]
    assert posting.salary == Salary(max=3000, currency="USD")
    assert posting.experience_years == 1.5


def test_djinni_missing_experience_means_none_required():
    data = djinni_data()
    del data["experienceRequirements"]
    [posting] = djinni.parse_search(djinni_page([data], CARD))
    assert posting.experience_years == 0


def test_djinni_card_without_format():
    card = CARD.replace("Гібридний формат роботи", "")
    [with_office] = djinni.parse_search(djinni_page([djinni_data()], card))
    [without_office] = djinni.parse_search(djinni_page([djinni_data(jobLocation=None)], card))
    assert with_office.work_format == WorkFormat.FLEXIBLE
    assert without_office.work_format is None


def test_djinni_hidden_company():
    [posting] = djinni.parse_search(djinni_page([djinni_data(hiringOrganization="confidential")], CARD))
    assert posting.company_name is None


def test_djinni_countries():
    def countries(*codes):
        areas = [{"address": {"addressCountry": code}} for code in codes]
        return djinni.parse_countries({"applicantLocationRequirements": areas})

    assert countries("POL", "UKR") == ["POL", "UKR"]
    assert countries(None) == []


def test_djinni_offices_in_several_countries():
    offices = [
        {"address": {"addressLocality": ["Kyiv", "Львів"]}},
        {"address": {"addressLocality": "Warsaw"}},
        {"address": {"addressLocality": None}},
    ]
    assert djinni.parse_cities({"jobLocation": offices}) == ["Київ", "Львів", "Варшава"]
    assert djinni.parse_cities({"jobLocation": None}) == []


def test_djinni_no_results():
    assert djinni.parse_search(djinni_page([], "Немає вакансій за обраними фільтрами")) == []


def test_djinni_changed_markup_is_an_error():
    with pytest.raises(ScrapeError):
        djinni.parse_search(djinni_page([], "<div>something new</div>"))


def test_djinni_ignored_filter_is_an_error():
    page = djinni_page([djinni_data()], CARD)
    page.h1.string = "Вакансії"
    with pytest.raises(ScrapeError, match="ignored the query"):
        djinni.parse_search(page)


def test_djinni_closed_vacancy():
    page = '<h1>Dev <span>Неактивна</span></h1><div class="job-post__description">Text</div>'
    assert djinni.parse_vacancy(soup(page)) is None


# --- DOU ---

DOU_URL = "https://jobs.dou.ua/companies/acme/vacancies/42/"


def dou_page(place, css_class="l-vacancy"):
    return soup(f"""<div class="b-compinfo"><div class="l-n"><a>Acme</a><a>Всі вакансії</a></div></div>
    <div class="{css_class}"><div class="date"> 23 грудня 2026 <a>бронювання</a></div>
    <h1 class="g-h2">Python Dev</h1><div class="sh-info"><span class="place">{place}</span>
    <span class="salary">$1200–2800</span></div><div class="vacancy-section"><p>Text</p></div></div>""")


def test_dou_vacancy():
    posting = dou.parse_vacancy(dou_page("Київ, Львів, віддалено"), "42", DOU_URL)
    assert posting.title == "Python Dev"
    assert posting.company_name == "Acme"
    assert posting.description == "Text"
    assert posting.published_at.isoformat() == "2026-12-23T00:00:00+02:00"
    assert posting.cities == ["Київ", "Львів"]
    assert posting.countries == ["UKR"]
    assert posting.work_format == WorkFormat.FLEXIBLE
    assert posting.salary == Salary(min=1200, max=2800, currency="USD")


@pytest.mark.parametrize(
    ("place", "work_format", "cities", "countries"),
    [
        ("за кордоном, віддалено", WorkFormat.REMOTE, [], []),
        ("Київ", None, ["Київ"], ["UKR"]),
        ("Варшава (Польща)", None, ["Варшава"], []),
    ],
)
def test_dou_places(place, work_format, cities, countries):
    posting = dou.parse_vacancy(dou_page(place), "42", DOU_URL)
    assert (posting.work_format, posting.cities, posting.countries) == (
        work_format,
        cities,
        countries,
    )


def test_dou_closed_vacancy():
    assert dou.parse_vacancy(dou_page("Київ", "l-vacancy __inactive"), "42", DOU_URL) is None


def test_dou_hits():
    html = f'<li class="l-vacancy"><a class="vt" href="{DOU_URL}?from=list">Dev</a></li>'
    [hit] = dou.parse_hits(soup(html))
    assert (hit.external_id, hit.url, hit.posting) == ("42", DOU_URL, None)
