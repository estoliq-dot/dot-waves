#!/bin/bash
# Подготовить этот Мак к работе с Dot Waves. Запускать:
#   • один раз на новом Маке после git clone;
#   • после git pull, если macOS пишет «Приложение повреждено»
#     или если в коммите правили Contents/MacOS/DotWaves внутри .app.
# Пароль не нужен. Ничего не удаляет.
cd "$(dirname "$0")/.." || exit 1
echo "Dot Waves · подготовка Мака ($(uname -m))"

# 1. Приложения: снять метку «скачано» и подписать локально (подпись в git не хранится)
for app in "Dot Waves Студия.app" "Dot Waves Сетап.app"; do
  [ -d "$app" ] || continue
  chmod +x "$app/Contents/MacOS/DotWaves"
  xattr -cr "$app"
  if codesign --force --deep --sign - "$app" 2>/dev/null && codesign --verify "$app" 2>/dev/null; then
    echo "✓ $app — подписано"
  else
    echo "✗ $app — не удалось подписать"
  fi
done

# 2. Chrome — окно Dot Waves открывается в нём
if [ -d "/Applications/Google Chrome.app" ]; then
  echo "✓ Google Chrome"
else
  echo "✗ Нет Google Chrome — поставь его (без него не будет Web MIDI, а окно откроется в браузере по умолчанию)"
fi

# 3. Kinect: библиотека libfreenect (Homebrew: /opt/homebrew на Apple Silicon, /usr/local на Intel)
if [ -f /opt/homebrew/lib/libfreenect_sync.dylib ] || [ -f /usr/local/lib/libfreenect_sync.dylib ]; then
  echo "✓ libfreenect (Kinect)"
else
  BREW=""
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && BREW="$b"; done
  if [ -n "$BREW" ]; then
    echo "… ставлю libfreenect для Kinect"
    "$BREW" install libfreenect && echo "✓ libfreenect (Kinect)"
  else
    echo "✗ Для Kinect нужен Homebrew (спросит пароль Мака):"
    echo '    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
    echo "  потом снова запусти tools/setup_mac.sh"
  fi
fi

# 4. Выкладка сайтов (необязательно): Cloudflare Pages через wrangler (нужен Node.js)
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if command -v npx >/dev/null 2>&1; then
  echo "✓ Node.js — сайты: один раз npx wrangler login, потом ./deploy_web.sh"
else
  echo "· Node.js нет — сайты выкладывай с другого Мака (или: brew install node && npx wrangler login)"
fi
echo "Готово."
