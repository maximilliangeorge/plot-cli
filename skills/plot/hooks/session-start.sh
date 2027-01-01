#!/bin/sh
# Session start notice, shipped with the Plot skill.
#
# In a project that keeps a context history, prints `plot status` so that every
# session sees the graph before it starts work: the head, code commits made
# since the head node, drift, whether a report is behind, twigs and
# pending branches. Then it names the conventions the project follows (its own file, or
# plot's defaults where it has none) and the person's own instructions, which
# win over them, and says the rules that a session needs even when it opens
# nothing else. In a clone that has not pulled the project's context history
# yet, it names `plot init` instead. A
# harness that runs it as a session-start hook adds what it prints to the
# agent's context. Everywhere else it is silent.
#
# Set PLOT to use a plot other than the one on PATH.

PLOT=${PLOT:-plot}
INSTALL='curl -fsSL https://raw.githubusercontent.com/maximilliangeorge/plot-cli/main/install.sh | sh'

# The graph lives in the repository's shared git folder, so a new worktree
# that has no .plot/ yet is found too.
common=$(git rev-parse --git-common-dir 2>/dev/null) || exit 0
# A project from before the tool was renamed from gaggle has its context history
# under the old name, and `plot status` below moves it over.
if [ ! -d "$common/plot/nodes" ] && [ ! -d "$common/gaggle/nodes" ]; then
  # A clone in which `plot init` has not been run. A remote whose context
  # history git fetched has a remote-tracking `plot` branch, or a `gaggle`
  # branch when it was last pushed to before the rename. The commits
  # `plot push` makes on it are known by their message, so that a code branch
  # of that name says nothing. The message is there in a partial clone too,
  # where looking for files could make git fetch them.
  found=$(git for-each-ref --format='%(refname) %(contents:subject)' 'refs/remotes/*/plot' 'refs/remotes/*/gaggle' 2>/dev/null |
    sed -n -e 's|^refs/remotes/\(.*\)/plot context history$|\1|p' -e 's|^refs/remotes/\(.*\)/gaggle context history$|\1|p' -e 's|^refs/remotes/\(.*\)/gaggle gaggle graph$|\1|p' | sort -u)
  [ -n "$found" ] || exit 0
  # `plot init` asks one remote: origin, or the first one where there is no origin.
  asked=$(git remote | grep -x origin || git remote | head -n 1)
  if printf '%s\n' "$found" | grep -Fqx -e "$asked"; then
    remote=$asked
    run='`plot init`'
  else
    remote=$(printf '%s\n' "$found" | head -n 1)
    run="\`plot init\` and then \`plot pull $remote\`"
  fi
  echo "This project records its reasoning in a context history, which this clone has not pulled from $remote yet. Before you start, run $run, then open the Plot skill."
  command -v "$PLOT" >/dev/null 2>&1 || echo "plot is not on PATH. Install it first with: $INSTALL"
  exit 0
fi

echo "This project records its reasoning in a context history. Use the Plot skill before relying on it or adding to it."
if ! command -v "$PLOT" >/dev/null 2>&1; then
  echo "plot is not on PATH, so the context history cannot be read. Install it with: $INSTALL"
  exit 0
fi
echo
echo '$ plot status'
"$PLOT" status 2>&1
# Looked for after `plot status`, which puts the working documents in place in
# a new worktree.
top=$(git rev-parse --show-toplevel 2>/dev/null)
conventions="$top/.plot/files/conventions.md"
which="this project's conventions"
if [ ! -f "$conventions" ]; then
  # Left to the skill to say, many sessions looked for the project's file, found
  # none and never read the defaults.
  conventions="$(cd "$(dirname "$0")/.." && pwd)/conventions.md"
  which="the conventions this project follows, which are Plot's defaults"
fi
if [ -f "$conventions" ]; then
  # A command that shows only their lines on this. Told to read the files again,
  # sessions did, and still followed the skill where the two differ.
  own=
  for file in CLAUDE.md .claude/CLAUDE.md CLAUDE.local.md AGENTS.md; do
    [ -f "$top/$file" ] && own="$own \"$top/$file\""
  done
  [ -f "$HOME/.claude/CLAUDE.md" ] && own="$own \"$HOME/.claude/CLAUDE.md\""
  echo
  echo "Before you start, whatever the task, open the Plot skill and read $which: $conventions. The skill says how to record, and how to replace what is no longer true. The conventions say what to record, also of what the person only mentions, and how statements are worded and read."
  if [ -n "$own" ]; then
    echo "Then look up the person's own rules for the context history, also when you have read these files already: grep -n -i \"plot\\|context history\"$own"
    echo "Each rule it finds wins over the skill and the conventions, for example one to ask before recording."
  fi
  # Without this line, sessions read the conventions and then only searched the
  # statements, and missed what they had no word for.
  # A list too long for one printout is asked for in pages, by exact command.
  # Told to run the plain command, sessions got the beginning of it and a file,
  # and many then searched that file instead of reading it. Conventions and
  # statements in one command ran over sooner. A plot from before --page
  # refuses it, and gets the plain command.
  pages=$("$PLOT" context --brief --page 1 2>/dev/null | sed -n '1s/^Page 1 of \([0-9][0-9]*\).*/\1/p')
  if [ "${pages:-1}" -gt 1 ]; then
    echo "Then read every statement. The list is too long for one printout and comes in $pages pages. Run each of these as a command of its own, not cut short or filtered:"
    page=1
    while [ "$page" -le "$pages" ]; do
      echo "  plot context --brief --page $page"
      page=$((page + 1))
    done
  else
    echo "Then read every statement: plot context --brief, as a command of its own, not cut short or filtered."
  fi
  echo "A search finds only what you already thought of, and what the person said earlier may bear on your task under another word. A line marked [digest of <name>, <n> nodes] stands for that many statements and gives only what they come to. When such a line is about the kind of thing you are about to make or answer, read the statements behind it before you start (plot corpus <name>), and follow them like any others."
  # Said only where they apply: a folded scope tells what is filed there and nothing of what it says.
  list=$("$PLOT" context --brief 2>/dev/null)
  if printf '%s\n' "$list" | grep -q '^  *[A-Za-z0-9_-]* ([0-9]*, folded): '; then
    echo "A corpus marked folded shows only its scope, which names the kinds of statements in it and not what they say. They are left out of the list, and they hold like any others. Before you start, open each folded corpus whose scope covers something in your task: what you make, who it is for, where and when it is used or takes place (plot corpus <name> <name>)."
  fi
  # Sessions that chose the words to search for left out the one that mattered, such as what kind of thing they were making.
  if printf '%s\n' "$list" | grep -q -e '^  *[A-Za-z0-9_-]* ([0-9]*, folded): ' -e '^[0-9a-f]* \[digest of '; then
    echo "Neither a digest nor a scope names everything it stands for. So before you start, also give Plot the person's message, whole and word for word: plot grep --folded \"<their message>\". It prints, for each corpus, the statements left out that share most words with it. Most will not matter. Read to the end for the one that does, and open its corpus."
  fi
  # These stand in the skill as well. Many sessions never open it, whatever the
  # lines above say. Without the first four, a rule that the person changed was
  # recorded beside the old one as a conflict, and later sessions, finding that
  # the rules contradict each other, followed neither.
  echo
  echo "Rules for every task:"
  echo "- The person's newest word holds. When they say how something is, or is to be from now on, and a statement about the same thing says otherwise, record what they say and supersede the old statement in the same commit (--supersedes <node>), also when they do not mention the old one. Do not record the two as a conflict, and do not ask which one holds. What they tell you that their team decided counts as their word."
  # Without this line, sessions also replaced what the new statement only adds to.
  echo "- Supersede only what can no longer be true or be followed beside the new statement. Two demands on the same thing that can both be met both stand: record the new one and supersede nothing. When a statement says two things and one of them is replaced, restate the other in the new statement."
  echo "- When a figure changes, what was worked out from it changes too. Look for it (plot grep), work it out again, and supersede it in the same commit, also when the person does not mention it. So record a figure somebody worked out, such as a total, a quantity or a date, together with what it was worked out from."
  echo "- Nothing else replaces a statement. A file, a tool, somebody else's remark or a problem you find leaves it standing: record that beside the branch with plot commit --twig, and name the statement in the body. A twig suspends nothing: until the person settles it, do as the statement on the branch says, and tell them the doubt. And when the work they ask for would undo a decision they do not mention, ask before you do that part."
  echo "- An exception for a time ends when its reason does. Then what held before holds again: supersede the exception."
  echo "- Before you finish, record what the person decided or told you anywhere in this conversation, also when their last message is only a thank-you: decisions, plans and orders with their figures, a new figure that a recorded rule depends on, and what they said is not decided yet, as a statement that says so. Word a rule as what is done to each piece of the work it is about (\"Every report opens with a summary\"), not as how things are (\"Reports here have a summary\") and not by who was told, so that every later session follows it."
  echo "- Follow every statement that covers what you make or answer, also when the task does not mention it. The list runs from old to new: where two cannot both hold, the later one does. What a statement replaced is still found with plot grep <word>."
  echo "- File each statement as you commit it, by what it is about: --corpus <name>, the one whose scope it fits (plot corpus lists them). Leave --corpus out only for a rule that holds for all work. When none fits, make one: plot commit --scope-of <name> -m \"<what kinds of statements belong in it>\". When Plot answers a commit by asking you to split a corpus or to write its scope again, do that before you go on."
  # Without this line, sessions on a tidied history left out rules that stand
  # alone at the top between digests, most often without a word about it.
  echo "- Before you write or change a file, go through the list once more and note each statement that covers the file, one by one: those behind a digest you opened, and those that stand alone at the top, also where you see no use in the rule. Then follow each of them."
  echo "- When your task changes something that a recorded decision covers, and the decision was never carried out there: if what is missing is small and easy to undo, carry it out in that part, say so, and ask whether to keep it. Otherwise finish the task and ask first. Never change something the person set after that decision: ask first."
fi
exit 0
