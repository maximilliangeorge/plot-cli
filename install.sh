#!/bin/sh
# Installs or updates plot: the command-line tool and its Claude Code plugin.
#
#   curl -fsSL https://raw.githubusercontent.com/maximilliangeorge/plot-cli/main/install.sh | sh
#
# Keeps a source clone in ~/.local/share/plot/src (PLOT_SRC), builds it
# with Bun, puts the binary in ~/.local/bin (PLOT_BIN_DIR) and installs or
# refreshes the plugin from the clone. Running it again updates everything;
# `plot update` does the same.
set -eu

REPO=${PLOT_REPO:-https://github.com/maximilliangeorge/plot-cli.git}
DATA=${XDG_DATA_HOME:-$HOME/.local/share}/plot
SRC=${PLOT_SRC:-$DATA/src}
BIN_DIR=${PLOT_BIN_DIR:-$HOME/.local/bin}

# The tool was called gaggle until 2026-12-26.
OLD_DATA=${XDG_DATA_HOME:-$HOME/.local/share}/gaggle

say() { printf 'plot install: %s\n' "$*"; }
die() { printf 'plot install: %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null 2>&1 || die "git is required"
command -v bun >/dev/null 2>&1 || die "Bun is required: https://bun.sh"

# Take over the source clone an install under the old name left.
if [ -z "${PLOT_SRC:-}" ] && [ -d "$OLD_DATA/src/.git" ] && [ ! -e "$DATA" ]; then
  mv "$OLD_DATA" "$DATA"
  git -C "$SRC" remote set-url origin "$REPO"
  say "moved the source from $OLD_DATA to $DATA"
fi

if [ -d "$SRC/.git" ]; then
  say "updating the source in $SRC"
  git -C "$SRC" pull --ff-only -q || die "could not fast-forward $SRC; it may have local changes (git -C $SRC status)"
else
  say "cloning the source into $SRC"
  mkdir -p "$(dirname "$SRC")"
  git clone -q "$REPO" "$SRC" || die "could not clone $REPO"
fi

cd "$SRC"
commit=$(git rev-parse HEAD)
say "building $(printf '%s' "$commit" | cut -c1-7)"
bun install --frozen-lockfile --silent || die "bun install failed"
bun build src/main.ts --compile --define "PLOT_BUILD_COMMIT=\"$commit\"" --outfile dist/plot >/dev/null || die "the build failed"

mkdir -p "$BIN_DIR"
cp dist/plot "$BIN_DIR/plot.tmp"
mv "$BIN_DIR/plot.tmp" "$BIN_DIR/plot"
say "installed $BIN_DIR/plot"
if [ -f "$BIN_DIR/gaggle" ]; then
  rm -f "$BIN_DIR/gaggle"
  say "removed $BIN_DIR/gaggle: the command is now plot"
fi
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) say "warning: $BIN_DIR is not on your PATH; add export PATH=\"$BIN_DIR:\$PATH\" to your shell profile" ;;
esac

if command -v claude >/dev/null 2>&1; then
  # The plugin under the old name would run its hooks beside the new one.
  markets=$(claude plugin marketplace list 2>/dev/null || true)
  if printf '%s\n' "$markets" | grep -q gaggle; then
    claude plugin uninstall gaggle@gaggle >/dev/null 2>&1 || true
    claude plugin marketplace remove gaggle >/dev/null 2>&1 || true
    say "removed the Claude Code plugin under its old name, gaggle"
  fi
  if printf '%s\n' "$markets" | grep -q plot; then
    claude plugin marketplace update plot >/dev/null || die "could not refresh the plugin source"
    claude plugin update plot@plot >/dev/null || die "could not update the plugin"
    say "refreshed the Claude Code plugin; restart Claude Code sessions to load it"
  else
    claude plugin marketplace add "$SRC" >/dev/null || die "could not add the plugin source"
    claude plugin install plot@plot >/dev/null || die "could not install the plugin"
    say "installed the Claude Code plugin; restart Claude Code sessions to load it"
  fi
else
  say "Claude Code (claude) not found; to add the plugin later, run:"
  say "  claude plugin marketplace add $SRC"
  say "  claude plugin install plot@plot"
fi
