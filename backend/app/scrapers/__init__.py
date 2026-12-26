from app.models import Scraper, Source
from app.scrapers.djinni import DjinniScraper
from app.scrapers.dou import DouScraper

# robota.ua and Work.ua are missing: both answer scripts with a Cloudflare challenge.
SCRAPERS: dict[Source, type[Scraper]] = {
    Source.DJINNI: DjinniScraper,
    Source.DOU: DouScraper,
}
