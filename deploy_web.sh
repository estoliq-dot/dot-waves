#!/bin/bash
# Собрать и выложить обе версии на Netlify (сайты указаны явно, чтобы не перепутать):
#   демо   → https://dot-waves-nl.netlify.app          (публичная ссылка)
#   полная → https://dw-b40387931f728e6b.netlify.app   (только для себя, никому не давать)
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"   # netlify: свой node или Homebrew
command -v netlify >/dev/null || { echo "Нет Netlify CLI: brew install netlify-cli && netlify login"; exit 1; }
DEMO_SITE=8d7ec228-b327-47a9-b5ce-ab8094a62667
FULL_SITE=8b21c101-ea4f-4f35-92b0-a9f2d0f79751
./build_web.sh || exit 1
netlify deploy --prod --no-build --dir web-demo --site "$DEMO_SITE" | grep -E "Production URL|rror"
netlify deploy --prod --no-build --dir web      --site "$FULL_SITE" | grep -E "Production URL|rror"
