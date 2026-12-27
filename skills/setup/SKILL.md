---
name: setup
description: Get a project ready to keep a context history with Plot, whatever state it is in (none yet, a fresh clone, a second worktree, already set up). Use only when a person asks to set up Plot in a project; safe to run again.
---

# setup

Gets the project to the point where `plot status` works and agents are pointed at the graph. Run it only when a person asks. Running it again changes nothing that is already in place.

## Steps

1. **Plot runs.** `plot --version`. If the command is not found, stop and give the person the install line:

   ```
   curl -fsSL https://raw.githubusercontent.com/maximilliangeorge/plot-cli/main/install.sh | sh
   ```

2. **A git repository.** `git rev-parse --show-toplevel`. If this is not a git repository, stop and say: "This folder is not a git repository. Plot needs one for now; run `git init` if you want this folder to be one." Do not run `git init` yourself.

3. **The graph.** `plot status`.
   - **Refused with "no context history yet":** run `plot init`. In a fresh clone it pulls the graph from the remote's `plot` branch; otherwise it starts an empty one. If the person wants a new, empty graph although the remote has one, explain `plot init --empty`, which refuses once a graph has been pulled until `.git/plot/` is deleted. Never delete `.git/plot/` yourself.
   - **Works:** the graph is already there. In a new worktree this first command has put the worktree on `main` with its documents; nothing more is needed.

   Done when `plot status` succeeds. Note the branch, the head and how many nodes it reports.

4. **The conventions.** What a project records and how its statements are worded, read and grouped is kept in a file of its own, `.plot/files/conventions.md`.
   - **The file is there:** change nothing, whatever it holds.
   - **It is missing:** look at `plot status` first. With unsaved working documents or a merge in progress, leave this step out and tell the person why: the commit would save the other edits too. Otherwise copy Plot's defaults, `conventions.md` in the Plot skill's folder (`../plot/` from this one), as they are, and commit them:

     ```
     cp "<the Plot skill's folder>/conventions.md" .plot/files/conventions.md
     plot commit --chore -m "Add Plot's default conventions"
     ```

   Done when the file is there and `plot status` shows no unsaved working documents.

5. **The pointer.** Make sure the project's instructions for agents hold this section, exactly, between the markers:

   ```
   <!-- plot:start -->
   ## Context history

   This project records its reasoning in a context history, kept by Plot. Start each session with the Plot skill (`plot status`, then the context).

   When you mention it to the person, say "the context history", not "the graph", and "a Plot branch" where a git branch could be meant.
   <!-- plot:end -->
   ```

   - Markers present: replace what lies between them with the text above; touch nothing else in the file.
   - Markers `<!-- gaggle:start -->` and `<!-- gaggle:end -->` present: the section is from before the tool was renamed from gaggle. Replace it, markers included, with the text above.
   - Markers missing: add the section at the end of the file.
   - A `Readable docs:` paragraph between the markers (step 6 writes it) is the project's own: keep it as it is, after the text above.

   Which file, at the repository root:

   - **Only `CLAUDE.md`** (or `.claude/CLAUDE.md`): that one. Do not create an `AGENTS.md`.
   - **Only `AGENTS.md`:** that one. Do not create a `CLAUDE.md`: Claude Code reads `AGENTS.md` only while there is no `CLAUDE.md`, so a new one would hide the project's instructions.
   - **Both:** each of them. When one is a link to the other, or `CLAUDE.md` takes the other in with a line `@AGENTS.md`, only `AGENTS.md`. A `CLAUDE.md` that holds nothing but this section comes from an earlier setup and hides `AGENTS.md` from Claude Code: tell the person, and offer to delete it once `AGENTS.md` has the section.
   - **Neither:** create `CLAUDE.md` with only this section.
   - **Another tool's file is there too** (`GEMINI.md`, `.cursor/rules/`, `.github/copilot-instructions.md`): leave it alone, and offer to add the section to it.

6. **A readable copy in git (optional).** Working documents and digests live in the graph, so a person browsing the repository without Plot sees none of them. A project can keep a generated copy in git for those readers. Skip this step when the section already holds a `Readable docs:` paragraph, or when the graph has no digests yet and no working documents besides `conventions.md`. Otherwise ask once: "Do you want a readable copy of the Plot documents kept in git, for people who browse the repository?" If no, go on.

   Plot has no command for this, because how the copy is made differs from project to project. It has three parts, and the project owns the last two:

   - **The material** is already readable: the working documents in `.plot/files/`, and `plot status --json`, `plot corpus --json`, `plot corpus <name> --json`, `plot show <digest> --json` and `plot context --brief --json`.
   - **The recipe** is one command, kept in git, that writes the copy. Write it to fit the project: in the language the project already uses, into the folder its docs live in, run the way its other tasks are run (a package script, a make target, a plain shell script). It can copy the working documents, write a page per digest, feed a site generator, or include a report (a prose summary for readers, the **report** skill). [scripts/docs.ts](https://github.com/maximilliangeorge/plot-cli/blob/main/scripts/docs.ts) in Plot's own repository is one to start from.
   - **The trigger** is what runs the recipe: a person, an agent following the paragraph below, a git hook, or a CI job. Ask the person when it should run (before each git commit, before each push, in CI) and set up only that.

   Every recipe follows these:

   - Each generated text file starts with a line saying it is generated and which file to edit instead, so no agent edits the copy.
   - It refuses while `plot status --json` lists unsaved working documents, so the copy always matches a node.
   - Run twice, it changes nothing the second time.
   - It removes only files it generated, and never overwrites a file it did not.

   Then add the paragraph to the section from step 5, between the markers, in each file that holds it, worded for this project:

   ```
   Readable docs: `<command>` writes `<folder>` from the context history. Run it <when>. Edit the working documents in `.plot/files/`, never the generated files.
   ```

   Done when the recipe has run once, a second run changes nothing, and the paragraph is in place. Do not commit the result.

7. **Tell the person**, in a few lines: what was done (graph created, graph pulled, or already in place), the branch and head, whether the conventions were added or already there, whether the pointer was added, updated or already current, and the recipe and its trigger if a readable copy was set up. When you added the conventions, say what that means for them: "This project now has its own rules for what is recorded and how, in `.plot/files/conventions.md`. Updates of Plot leave them alone, so tell me if you want something different." End with these suggestions, as they apply:
   - "Run `plot push` to push the context history onto origin's `plot` git branch": only when `plot status` reports the graph was never pushed and `git remote` lists a remote.
   - "Ask for a retrofit to seed the context history from the existing docs": when the graph has no statements (`plot log --all --no-chores` lists nothing) and the repository has docs (a `docs/` folder, decision records, or a README beyond a few lines).

## Left out on purpose

Setup does not write a report, set an author (the Plot skill covers authors per session), push, or commit the change to `CLAUDE.md` or `AGENTS.md` or the readable copy. The person decides on those.
