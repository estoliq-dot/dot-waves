#!/bin/bash
# Собирает две папки для хостинга (подробности — tools/build_web.py):
#   web/       — полная версия (твоя секретная ссылка)
#   web-demo/  — публичное демо (без афиши, экспорт 720p / 10 с с водяным знаком)
# Заодно пересобирает mobile.html из beta.html.
cd "$(dirname "$0")" || exit 1
python3 tools/build_web.py
