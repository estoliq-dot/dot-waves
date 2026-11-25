#!/bin/bash
# Собрать и выложить обе версии на Cloudflare Pages (проекты указаны явно, чтобы не перепутать):
#   демо   → https://dot-waves-nl.pages.dev           (публичная ссылка)
#   полная → https://dw-2c04c623e6dec7d8.pages.dev    (только для себя, никому не давать)
# Один раз на каждом Маке: войти в Cloudflare — `npx wrangler login` (откроется браузер, нажать Allow).
# Выкладывать пачкой, когда версия готова, а не после каждой мелочи.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"   # node: свой или из Homebrew
if command -v wrangler >/dev/null; then WR=(wrangler)
elif command -v npx >/dev/null; then WR=(npx --yes wrangler@4)
else echo "Нет Node.js: brew install node, потом npx wrangler login"; exit 1; fi

DEMO_PROJECT=dot-waves-nl
FULL_PROJECT=dw-2c04c623e6dec7d8

# токен входа живёт недолго и обновляется сам при первом обращении — поэтому проверяем дважды
"${WR[@]}" whoami >/dev/null 2>&1 || "${WR[@]}" whoami >/dev/null 2>&1 || { echo "Сначала войди в Cloudflare: ${WR[*]} login"; exit 1; }
./build_web.sh || exit 1
"${WR[@]}" pages deploy web-demo --project-name "$DEMO_PROJECT" --branch main --commit-dirty=true 2>&1 | grep -E "Deployment complete|ERROR|✘"
"${WR[@]}" pages deploy web      --project-name "$FULL_PROJECT" --branch main --commit-dirty=true 2>&1 | grep -E "Deployment complete|ERROR|✘"
echo "Демо:   https://$DEMO_PROJECT.pages.dev"
echo "Полная: https://$FULL_PROJECT.pages.dev"
