FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    SEED_ON_STARTUP=true \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project --no-dev

COPY app ./app

EXPOSE 8000

CMD ["sh", "-c", "if [ \"$(printf '%s' \"${SEED_ON_STARTUP:-true}\" | tr '[:upper:]' '[:lower:]')\" = \"true\" ]; then python -m app.db.seed; fi && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
