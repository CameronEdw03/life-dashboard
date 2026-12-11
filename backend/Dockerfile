FROM python:3.14-slim

# Show print/log output right away, and don't write .pyc files
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Install dependencies first, so Docker can reuse this layer when only your code changes
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Don't run as root; give the app its own folder for uploads
RUN useradd --create-home appuser \
    && mkdir -p /data/uploads \
    && chown appuser /data/uploads
USER appuser
ENV UPLOAD_DIR=/data/uploads

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]