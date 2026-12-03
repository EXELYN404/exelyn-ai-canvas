FROM python:3.12-slim

WORKDIR /app/e2b-backend

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV PYTHONUNBUFFERED=1 \
    E2B_STATE_PATH=/tmp/e2b-sandbox.json

EXPOSE 8787

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8787}"]
