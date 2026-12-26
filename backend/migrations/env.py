from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine

from app.db import DATABASE_URL
from app.tables import Base

fileConfig(context.config.config_file_name, disable_existing_loggers=False)

# psycopg works both sync and async, so migrations can use a plain engine.
with create_engine(DATABASE_URL).connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
