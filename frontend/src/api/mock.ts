// In-memory mock data. Everything resets on page reload.
// Companies and vacancies are made up; dates are relative to today.
import type {
  ApplicationEvent,
  Job,
  JobApplication,
  SearchProfile,
  Source,
  Tag,
} from './types'

const daysAgo = (days: number) => {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - days)
  return date.toISOString()
}

const SITE_URLS: Record<Source, string> = {
  djinni: 'https://djinni.co/',
  robota: 'https://robota.ua/',
  workua: 'https://www.work.ua/',
  dou: 'https://jobs.dou.ua/',
}

export const tags: Tag[] = [
  { id: 'exp-0', name: 'No experience', group: 'Experience' },
  { id: 'exp-1', name: '1 year', group: 'Experience' },
  { id: 'exp-2', name: '2 years', group: 'Experience' },
  { id: 'exp-3', name: '3 years', group: 'Experience' },
  { id: 'exp-5', name: '5+ years', group: 'Experience' },
  { id: 'military', name: 'Military', group: 'Other' },
  { id: 'reservation', name: 'Reservation', group: 'Other' },
]

export const searches: SearchProfile[] = [
  {
    id: 's1',
    title: 'Python backend junior',
    sources: ['djinni', 'dou', 'workua', 'robota'],
    lastRun: { status: 'done', startedAt: daysAgo(0), found: 34, added: 6 },
  },
  {
    id: 's2',
    title: 'ML python',
    sources: ['djinni', 'dou'],
    lastRun: { status: 'done', startedAt: daysAgo(1), found: 18, added: 2 },
  },
  {
    id: 's3',
    title: 'Data engineer',
    sources: ['djinni', 'workua'],
    lastRun: { status: 'failed', startedAt: daysAgo(2), found: 0, added: 0 },
  },
]

type Row = [
  title: string,
  company: string,
  location: string,
  salary: string | null,
  daysAgo: number,
  sources: Source[],
  searchIds: string[],
  tagIds: string[],
  intro: string,
]

const rows: Row[] = [
  ['Junior Python Developer', 'Ledgerly', 'Remote', '$800–1,200', 0, ['djinni', 'dou'], ['s1'], ['exp-1'], 'Шукаємо Junior Python Developer у команду, що розробляє сервіс обліку для малого бізнесу. Бекенд на FastAPI та PostgreSQL.'],
  ['Python Backend Engineer', 'Вантаж Онлайн', 'Kyiv, hybrid', '60 000–80 000 ₴', 0, ['workua', 'robota', 'djinni'], ['s1'], ['exp-2', 'reservation'], 'Логістична платформа шукає бекенд-розробника. Працюватимете з Django, Celery та інтеграціями з перевізниками. Компанія критично важлива, надаємо бронювання.'],
  ['ML Engineer (Computer Vision)', 'Fieldsight', 'Remote', '$2,500–3,500', 1, ['djinni'], ['s2'], ['exp-3'], 'We are building crop monitoring from satellite and drone imagery. You will train and ship segmentation models with PyTorch.'],
  ['Python-розробник (військова служба за контрактом)', 'Підрозділ цифрових рішень', 'Kyiv, office', '50 000–120 000 ₴', 1, ['workua', 'robota'], ['s1'], ['exp-1', 'military'], 'Запрошуємо на службу за контрактом фахівця з Python для розробки внутрішніх систем обліку та аналітики.'],
  ['Trainee Python Developer', 'Codebrewers', 'Lviv, office', null, 1, ['dou'], ['s1'], ['exp-0'], 'Тримісячна оплачувана програма з ментором. Після завершення найкращі учасники переходять у комерційні проєкти.'],
  ['Data Engineer', 'Tarmac Data', 'Remote', '$3,000–4,000', 2, ['djinni', 'workua'], ['s3', 's2'], ['exp-3', 'reservation'], 'Our data platform runs on Airflow, dbt and ClickHouse. You will own ingestion pipelines and data quality checks.'],
  ['Backend Developer (Python/Django)', 'Аптека Поруч', 'Dnipro, hybrid', '55 000 ₴', 2, ['robota'], ['s1'], ['exp-1', 'reservation'], 'Розвиваємо сервіс пошуку та бронювання ліків. Потрібен розробник для підтримки API та інтеграції з аптечними мережами.'],
  ['Senior Python Engineer', 'Northgate Pay', 'Remote', '$5,000–6,500', 2, ['djinni', 'dou'], ['s1'], ['exp-5'], 'Payments platform processing card transactions across Europe. Strong Python, asyncio and PostgreSQL knowledge is required.'],
  ['NLP Engineer', 'Словник AI', 'Remote', '$2,000–3,000', 3, ['dou', 'djinni'], ['s2'], ['exp-2'], 'Працюємо над мовними моделями для української. Завдання: підготовка даних, донавчання та оцінювання моделей.'],
  ['Junior Backend Developer', 'Квиток', 'Kharkiv, remote', '30 000–45 000 ₴', 3, ['workua'], ['s1'], ['exp-1'], 'Сервіс продажу квитків шукає бекенд-розробника-початківця. Python, Flask, базові знання SQL.'],
  ['Python Developer (Web Scraping)', 'Pricelens', 'Remote', '$1,000–1,800', 4, ['djinni'], ['s1'], ['exp-1'], 'You will build and maintain scrapers that collect retail prices. Experience with Playwright or Scrapy is a plus.'],
  ['MLOps Engineer', 'Fieldsight', 'Remote', '$3,500–4,500', 4, ['djinni', 'dou'], ['s2'], ['exp-3'], 'Own model deployment, monitoring and the training infrastructure. Kubernetes, Docker and Python.'],
  ['Розробник БПЛА-систем (Python/C++)', 'Небосхил Тех', 'Kyiv, office', '90 000 ₴', 5, ['robota', 'workua'], ['s1'], ['exp-2', 'reservation'], 'Розробка наземного програмного забезпечення для безпілотних систем. Офіційне працевлаштування та бронювання.'],
  ['Data Analyst / Python', 'Кошик Маркет', 'Odesa, hybrid', '40 000–55 000 ₴', 6, ['workua'], ['s3'], ['exp-1'], 'Аналіз продажів, побудова звітів та автоматизація на Python і SQL.'],
  ['Machine Learning Intern', 'Codebrewers', 'Lviv, hybrid', null, 7, ['dou'], ['s2'], ['exp-0'], 'Стажування для студентів старших курсів. Класичні ML-задачі, scikit-learn, робота з реальними даними.'],
  ['Python Automation QA', 'Testhouse', 'Remote', '$1,500–2,200', 8, ['djinni', 'dou', 'workua'], ['s1'], ['exp-2'], 'Write and maintain API and UI tests with pytest and Playwright for a healthcare product.'],
  ['Фахівець з аналізу даних (ЗСУ)', 'Аналітичний центр', 'Kyiv, office', '25 000–100 000 ₴', 9, ['robota'], ['s3'], ['military'], 'Служба за контрактом на посаді аналітика. Обробка даних, Python, геоінформаційні системи.'],
  ['Middle Python Developer', 'Ledgerly', 'Remote', '$2,000–2,800', 11, ['djinni'], ['s1'], ['exp-3'], 'Join the billing team. FastAPI, SQLAlchemy, PostgreSQL and event-driven services.'],
  ['LLM Application Developer', 'Askwise', 'Remote', '$2,500–4,000', 13, ['djinni'], ['s2'], ['exp-2'], 'Build retrieval and agent features for a customer support product. Python, vector search, evaluation pipelines.'],
  ['Python Developer (part-time)', 'Освітній Хаб', 'Remote', '20 000 ₴', 18, ['workua', 'dou'], ['s1'], [], 'Підтримка навчальної платформи на Django, часткова зайнятість, гнучкий графік.'],
  ['ETL Developer', 'Tarmac Data', 'Remote', null, 24, ['workua'], ['s3'], ['exp-2'], 'Develop batch pipelines and help migrate legacy jobs to Airflow.'],
]

export const jobs: Job[] = rows.map(
  ([title, company, location, salary, age, sources, searchIds, tagIds, intro], i) => ({
    id: `j${i + 1}`,
    title,
    company,
    location,
    salary,
    postedAt: daysAgo(age),
    hidden: false,
    tagIds,
    description: /[а-яі]/i.test(intro)
      ? `${intro}\n\nЩо потрібно:\n• впевнене знання Python\n• досвід роботи з SQL та Git\n• уміння читати чужий код і ставити запитання\n\nМи пропонуємо:\n• гнучкий початок робочого дня\n• 24 дні оплачуваної відпустки\n• компенсацію навчання`
      : `${intro}\n\nRequirements:\n• confident Python\n• working knowledge of SQL and Git\n• English at Intermediate level or higher\n\nWhat we offer:\n• flexible working hours\n• 24 days of paid vacation\n• a learning budget`,
    postings: sources.map((source, n) => ({
      id: `p${i + 1}-${n + 1}`,
      source,
      url: SITE_URLS[source],
      postedAt: daysAgo(age + n),
      searchIds,
    })),
  }),
)

export const statusOf = (events: Pick<ApplicationEvent, 'type'>[]) =>
  events.reduce<JobApplication['status']>(
    (status, event) => (event.type === 'note' ? status : event.type),
    'applied',
  )

const application = (
  n: number,
  jobIndex: number,
  resume: string,
  events: [ApplicationEvent['type'], number, string][],
  notes = '',
): JobApplication => ({
  id: `a${n}`,
  jobId: jobs[jobIndex].id,
  jobTitle: jobs[jobIndex].title,
  company: jobs[jobIndex].company,
  status: statusOf(events.map(([type]) => ({ type }))),
  resume,
  message: 'Вітаю! Мене зацікавила ваша вакансія. Маю досвід із Python, FastAPI та PostgreSQL, із задоволенням поспілкуюся.',
  notes,
  events: events.map(([type, age, text], i) => ({
    id: `a${n}-e${i + 1}`,
    type,
    date: daysAgo(age),
    text,
  })),
})

export const applications: JobApplication[] = [
  application(1, 10, 'backend-v3.pdf', [['applied', 3, ''], ['replied', 2, 'Recruiter asked about availability'], ['interview', -3, 'Technical call, 60 min']], 'Ask about team size and on-call.'),
  application(2, 9, 'backend-v3.pdf', [['applied', 2, '']]),
  application(3, 11, 'ml-v1.pdf', [['applied', 4, ''], ['rejected', 1, 'Looking for more Kubernetes experience']]),
  application(4, 15, 'backend-v3.pdf', [['applied', 7, ''], ['replied', 5, 'Sent a test task'], ['note', 4, 'Test task submitted']]),
  application(5, 17, 'backend-v2.pdf', [['applied', 10, ''], ['interview', 6, 'Intro call with HR'], ['interview', -5, 'Interview with the team lead']]),
  application(6, 18, 'ml-v1.pdf', [['applied', 13, '']]),
  application(7, 19, 'backend-v2.pdf', [['applied', 17, ''], ['replied', 14, ''], ['interview', 12, 'Video call'], ['offer', 8, '20 000 ₴, part-time']], 'Good backup option.'),
  application(8, 20, 'backend-v2.pdf', [['applied', 22, ''], ['rejected', 16, 'Position closed']]),
]
