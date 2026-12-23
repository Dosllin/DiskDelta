FROM python:3.14-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /srv/diskdelta
COPY requirements-runtime.txt ./
RUN pip install --no-cache-dir -r requirements-runtime.txt \
    && useradd --create-home --uid 10001 diskdelta

FROM base AS test
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ app/
COPY tests/ tests/
USER diskdelta
CMD ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider"]

FROM base AS web
COPY app/ app/
USER diskdelta
EXPOSE 8000
CMD ["sh", "-c", "python -m app.db.create_tables && exec python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"]
