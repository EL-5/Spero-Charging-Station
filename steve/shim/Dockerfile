# The shim: a WebSocket relay in front of SteVe plus the four REST routes.
# Small on purpose — it holds TLS, a credential and a queue, and nothing else.
FROM python:3.13-slim

# curl is here only so the healthcheck below has something to call.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py selftest.py relaytest.py ./

# Not root. A process that terminates the estate's TLS has no business being it.
RUN useradd --system --uid 10001 shim && chown -R shim /app
USER shim

#   8081  the chargers, speaking OCPP 1.6J
#   8181  the four routes the Edge Functions call
EXPOSE 8081 8181

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8181/health || exit 1

CMD ["python3", "-u", "app.py"]
