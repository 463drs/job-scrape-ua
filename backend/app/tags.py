"""Labels our platform gives to jobs. LLM tags (military, reservation) will be added here."""

from pydantic import BaseModel

from app.tables import JobPosting


class Tag(BaseModel):
    id: str
    name: str
    group: str


# (minimum years, tag), from the highest
EXPERIENCE = [
    (5, Tag(id="exp-5", name="5+ years", group="Experience")),
    (3, Tag(id="exp-3", name="3–4 years", group="Experience")),
    (2, Tag(id="exp-2", name="2 years", group="Experience")),
    (1, Tag(id="exp-1", name="1 year", group="Experience")),
    (0.1, Tag(id="exp-under-1", name="Under 1 year", group="Experience")),
    (0, Tag(id="exp-0", name="No experience", group="Experience")),
]

TAGS = [tag for _, tag in reversed(EXPERIENCE)]


def tag_ids(posting: JobPosting) -> list[str]:
    years = posting.experience_years
    if years is None:
        return []
    return [next(tag.id for minimum, tag in EXPERIENCE if years >= minimum)]
