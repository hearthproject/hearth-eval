# Incident timeline

- 09:00:00 api first elevated latency alert
- 09:02:30 worker queue depth above 200
- 09:05:30 api db pool wait 800ms
- 09:08:30 api database connection pool exhausted
- 09:10:00 worker retry storm begins
- 09:11:30 billing request timeouts rise
- 09:13:00 billing timeout after 30s (critical)
- 09:15:00 api 5xx rate 18%
- 09:18:00 worker backlog drains after restart
- 09:20:00 api latency back under 100ms
