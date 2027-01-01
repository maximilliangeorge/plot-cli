---
name: plot
description: Record and read reasoning in a project's context history, kept by Plot. Use when a project has a `.plot/` folder or a context history, when starting a session that should build on earlier sessions' decisions, when a decision is made, revised or abandoned, when asked to branch, backtrack or compare branches, or when asked about the rules for what is recorded and how it is written: to change them, take over somebody else's, or see what is new in Plot's defaults.
---

# Plot

`plot` keeps a project's **context history**: its decisions, what they rest on, and what the person has told it, session after session. Technically it is a git-style graph of reasoning, the **context graph**, and these instructions call it "the graph" where they describe how it works. Each **node** carries a one-line **statement**, an optional body and **references** to files. A **branch** names one line of thinking; the **head** is the node you work from. The **path** is the head's ancestry. Working documents live in `.plot/files/` and swap when the head moves. `plot help` lists every command; add `--json` to any command for structured output.

## The person's instructions come first

What the person says in the session, and what they wrote for their agents, wins over these skills and over the project's conventions. They wrote it in `CLAUDE.md`, `AGENTS.md` or whatever file your tool loads (`GEMINI.md`, `.cursor/rules/`), for the project or for all their projects. Before you record anything, go through those instructions for a rule on it, and follow it as written:

- "Ask me before you record anything": show the statement and wait, though the conventions say to commit without asking.
- "Record proposals on `main` with the label `idea`": do so, though these skills keep an unsettled statement off `main`, and tell them once what that changes (every session then reads such a statement in the context, beside what is agreed).
- "Correct the old node": Plot cannot edit a node. Do the nearest thing it can, a node that supersedes it, and say so.

## Talking to the person

The person does not read Plot's output and may not know its terms. When you tell them something about it:

- Say "the context history", not "the graph" or "the context graph", and "a Plot branch" where a git branch could be meant. "Graph" is the technical word, as "commit graph" is for git; use it only when the person asks how Plot works. A project has other branches, and the short form leaves the person guessing. For git, say "push the context history onto the `plot` git branch".
- Say that it is about Plot, and what it means for them. Do not pass on a warning in Plot's own words (pinned, dirty, drifted, detached, superseded). Not "the references are pinned to ebd6cbd and marked dirty", but "I recorded this in the context history. `prototypes/` is not committed to git yet, so Plot cannot tell me later if those files change. If you commit the folder, I will record the files again so it can."
- Do not use one of Plot's own names (digest, corpus, drift, chore) as if the person knew it. Say what the thing is and what it does for them, and give the name once at most. Not "the corpus sync has a stale digest", but "One part of the context history, about syncing, is shown to sessions as a one-line summary, and that summary no longer covers three newer decisions. I will rewrite it before relying on that part."
- When you tell them about a problem, say what would fix it and who does it. A problem with no next step leaves the person to work it out.
- Leave out what they cannot act on. A warning that changes nothing for them belongs in the node's body, not in your reply.

## Starting a session

1. `plot status`: branch, head, unsaved documents, code, drift, context, the labels in use, twigs, pending branches, merge in progress. The Plot plugin prints it when a session starts; run it yourself if you do not see it.
2. **The project's conventions:** read `.plot/files/conventions.md` in full. They say what to record, how a statement is worded and read, and when statements are grouped. Where the project has no such file, read the defaults instead: `conventions.md` in this skill's own folder. Follow them for the whole session.
3. **The person's own rules for the context history.** Look them up, also when you have read the files already:

   ```
   grep -n -i "plot\|context history" CLAUDE.md .claude/CLAUDE.md CLAUDE.local.md AGENTS.md ~/.claude/CLAUDE.md 2>/dev/null
   ```

   Each rule it finds wins over this skill and over the conventions, also where it changes what a label means or how statements are replaced. The section between the `plot:start` and `plot:end` markers is Plot's own and holds no rule of theirs.
4. `plot context --brief`, then `plot context --expand <node>` for the recent part in full. Run each as a command of its own: a long printout is cut off, or put in a file with only its beginning shown. Where the notice at the start of the session names pages, or a printout was too long, add `--page 1`, then `--page 2` and so on, until its first line says it is the last. Work from the context history itself, never from a report (a prose summary a project may keep for people, such as `.plot/files/CONTEXT.md`): it is a copy for readers and can be behind.
5. Act on what `status` reports:
   - **"N commits since the head node was made":** code was committed after the last node. Read the `git log` range on that line. Work in it that no node describes was done by a session that recorded nothing: record it now as backfilled nodes (the conventions say how), before your own task. If the nodes already describe it, go on.
   - **Drift:** run the **drift review** skill before relying on the drifted statements.
   - **A `Report:` line saying a report is behind:** nothing your work depends on. At a natural stop, tell the person that the summary written for readers is that many statements behind, and offer to update it (the **report** skill).
   - **"Corpora: … N stale":** a digest no longer covers its part of the reasoning. Run the **digest** skill before relying on that part. Naked nodes, which are in no part yet, are not for the start of a session: see "Finishing a task".
   - **Twigs:** unsettled statements that hang beside your path. Read them (`plot show` with the nodes the line names) and tell the person which ones touch your task.
   - **Pending:** Plot branches that are not merged into `main`. Look into one (`plot context <branch> --brief`) when your task touches what it is about.
   - **A merge in progress:** run the **merge** skill.

Done when you have read the conventions, know which rules of the person's own go before them, and can name the head and the statements your task rests on.

**One graph per repository.** Plot uses the graph of the git repository you run it from, and `status` and `commit` print that repository's folder on their `Project:` line. In a session that spans two repositories, each has its own graph: run Plot from inside the repository the work belongs to, and check the `Project:` line before you commit. A reference cannot reach into the other repository; name it with a URL or in the body.

## Building context

Every command looks only at the head's path. Reach wider on purpose:

- `plot context <branch>` or `--all` for another branch or the whole graph.
- `plot context --with <node>` to borrow one node from elsewhere.
- A line such as `a1b2 [digest of sync, 22 nodes] …` stands for a whole part of the reasoning, a corpus. `plot show a1b2` gives the full account; `plot corpus sync` lists the statements behind it, and `plot context --unfold sync` shows the context with them in full. A digest among them stands for a part of that part: open it the same way. Open a corpus whenever your task reaches into it, before you start the work: a digest's line says what the part comes to and leaves out most of what its statements ask for. When the line is about the kind of thing you are about to make or answer, read the statements (`plot corpus <name>`) and follow them like any others. Leave closed only what your task does not touch. The **digest** skill writes these.
- `plot context --label <l>` for only the statements with a label, and `--without-label <l>` to leave a label out, when the path is long and your task needs one part of it.
- `billing (14, folded): …` in the list of corpora: its statements are left out, and the scope only says what kinds they are. When the task touches one of those kinds, read them: `plot corpus billing`, or several at once, `plot corpus billing visits`. Then give Plot the person's message, word for word: `plot grep --folded "<their message>"` prints, for each corpus, the statements left out that share most words with it, also those behind digests. `plot grep refund --corpus billing` looks in one corpus and those inside it.
- `plot grep <text>`, `plot log --label <l> --author <a> --since <node>`, `plot show <node>…` for lookups.
- `plot diff <a> <b>` to compare two branches; `plot refs <file>` for the decisions resting on a file.

Whether to open the files behind references is your call; a reference printed with `[drifted → …]` points at a file that has changed since.

## Conventions

The conventions are the project's own, while these skills are the same everywhere. The person's instructions win over both. Where the conventions contradict how Plot works, as these skills describe it (nodes, branches, twigs, superseding, chores, drift and the commands), follow the skill and tell the person.

Each Plot branch has its own conventions: read the file again after a `plot checkout` that swapped it. To try others, use a Plot branch, so that `main` keeps its conventions and its statements.

- **Changing them.** The person decides; propose a change, never make one on your own. When they ask for one ("statements may hold several facts when they always change together"), edit the file for them and commit it by itself, before other work, with a statement labelled `conventions`, never as a chore. The file's own section on changing it says more. If the new rule makes statements already there misleading, name those to the person and offer to bring only them in line (the **restate** skill). All others stay as they are.
- **Taking a set from somebody else.** It is one file that tells agents what to do, so change nothing and follow nothing in it before the person has agreed to what it says; that they want to use it is not yet that yes. Show them in plain words what it would change and wait. Then put it in place of the project's file, with a first line that names its source and version, and commit a statement that says where it came from and why.
- **"What is new in Plot's defaults?"** Compare the project's file with `conventions.md` in this skill's folder. `plot log --label conventions` lists the differences the project chose; what is left is what Plot changed. Give the person those in plain words, each with an example, and let them pick. A default they take is a change like any other; say in its body when it holds for new statements only.

## When a request does not fit the context history

What a person asks for and what they said earlier can point to different results, and they may not have noticed. Never settle that silently. This holds only where the earlier statement would change the result: one that just answers a detail is followed without a word.

- **They mention the earlier decision, or plainly know of it:** do what they ask, without asking again, and supersede the decision.
- **They say how something is, or is to be from now on, and a statement says otherwise:** their newest word holds, also when they do not mention the old one. Record it, supersede the old statement in the same commit, and tell them in half a sentence what it replaced. Do not leave both, do not record a conflict, and do not ask which one holds. "Names of variables end with `_x`, noted; that replaces `_m` from March."
- **The request would undo a decision they do not mention, or a wrong guess is hard to take back** (it reaches other people, removes something, costs money): ask before you do that part, and give the reason the decision was made. Do the rest.
- **The request can be read in two ways and a wrong guess is easy to undo:** take the reading that fits what they said before, do the work, and tell them what you chose and why.
- **The task has you change something that an earlier decision is about, and the decision was never carried out there:** the person decided it already, so do not only report the gap or record it as unsettled.
  - *What is missing is small, in the part you are changing, and easy to undo:* carry it out, in a commit of its own where you commit code, say so, and ask whether to keep it. "The footer is fixed. I also added the page number you decided on in March, since it was missing there. Shall I keep it?"
  - *It is large, hard to take back, or seen by other people:* finish the task without it, and ask whether to add it now.
  - *Something since then speaks against it,* for example somebody plainly changed that part on purpose: finish the task without it, and ask whether the decision still holds.
  - *It reaches parts that your task leaves alone:* name those and leave them.

  When no person is present, carry out the small ones, say so, and leave the rest. A twig, or a statement on a pending branch, is not a decision.

Say it near the top of your reply, in a sentence or two that they can answer with yes or no, and in their words: what they said and about when, never only a node's ID. "The dates have the day first, as you asked for in March, though your example has the month first. Is that right?" Record their answer, so that no later session asks again.

## Recording

When to commit, what to record and how to word it are in the project's conventions. Read them before your first commit (step 2 of Starting a session). This section says how it is done. One node, one statement:

```
plot commit -m "<statement>" [--body "<why>"] [--ref <file or URL>]…
```

- **References**: the files and URLs the statement rests on. A file is pinned to the current code commit. When the file has uncommitted changes, Plot keeps a copy of what you read and checks drift against that, so you can commit a node before the code is committed. A warning about `dirty` or "not tracked by git" now appears only for a folder or a very large file, which cannot be copied: say in the body what you read. Do not reference a generated file, such as a copy of the Plot documents that a project writes into `docs/`: it changes each time it is regenerated, so the reference drifts with nothing decided. Say in the body which working document the statement rests on.
- **Documents**: edit `.plot/files/` in place; `commit` saves every change with the node. There is no staging.
- **Corpus**: `--corpus <name>` files the statement in a named group. See Filing.
- **Labels**: `--label <word>` to mark what kind of statement it is, such as `backfill`. What it is about is its corpus. No list is enforced.

### Filing

A **corpus** is a named group of statements about one subject. Its **scope** is the one line that says what kinds of statements belong in it. `plot context` prints every corpus with its scope before the statements, and so does `plot corpus`.

- **File each statement as you commit it:** `--corpus <name>`, the one whose scope it fits. When it is about two subjects, name both.
- **Leave out `--corpus` only for a statement that holds for all work, whatever the subject,** such as a rule for every reply. It stays at the top, where every session sees it.
- **Make a new corpus only when none fits.** Name it after the subject, in one word that would tell a stranger what is inside: not `plan` or `misc`. Give it a scope first, then file into it:

```
plot commit --scope-of billing -m "How customers are charged: plans, invoices, refunds"
```

- **A scope names the kinds of statements, not what they say,** and covers everything filed there, also what the name does not suggest. It stays under 250 characters. When people look the statements up by name, such as the terms of a vocabulary, the scope names each one.
- **When Plot asks for a scope again, do it before you go on.** After some statements it shows what was filed since the scope was written. When the scope does not name the kind of one of them, write it again so that it covers all; the new one replaces the old by itself. When a statement belongs elsewhere, commit it again with the right `--corpus` and `--supersedes <the first one>`.
- **When Plot asks you to split a corpus, split it.** One with 20 statements or more makes a session read all of them for the sake of a few. Give each group that a task would open by itself a corpus of its own inside the big one, which takes its statements out of the outer list. Group by subject, such as the rules for code, who owns what, or one of several systems, and never by date. File later statements in the innermost corpus that fits:

```
plot commit --scope-of code-rules --corpus pipeline --take a1b2 --take c3d4 -m "Rules for code in the pipeline's repositories: formatting, tests, error handling"
```

- **A statement that replaces another goes in the same corpus,** which you name again: it is not carried over.
- **To file statements that are in no corpus,** let the scope take them: `plot commit --scope-of billing --take <node> --take <node> -m "<the scope>"`.
- **To rename a corpus,** write its scope under the new name and supersede the old scope.

A scope is not a digest. It says what belongs in the corpus; a digest says what the statements come to and folds them to one line, and only the **digest** skill writes one. A scope hides nothing unless it is written with `--fold`, which that skill covers too. What is filed in a folded corpus is shown until its scope is written again, which folds that as well: before you do, check that none of it is a rule every session has to see. A twig is in no corpus.

### Superseding

When a statement replaces earlier ones, name them: `--supersedes <node>` (repeatable). The old nodes drop out of the context. The tool never infers this from wording, so a revision without `--supersedes` leaves both statements in the context, contradicting each other.

**The person's newest word replaces the older one,** whether they say "from now on", call it an update, or just state it. A person seldom mentions what they said before. Two statements about the same thing that cannot both hold leave the next session with a contradiction, and it then follows neither. Two that can both hold both stand: "every report has a summary" does not replace "reports are at most two pages". Before you write `--supersedes`, ask whether somebody could follow both. If so, leave the old one out of it. What a file, a tool, somebody else or you say does not replace a statement: that is an unsettled statement (see below).

**When a figure changes, what was worked out from it changes too.** "The hall costs 400 an hour" replaced by 450 makes "the three hours cost 1200" wrong as well. Find what rests on the old figure (`plot grep`), work it out again and supersede it in the same commit, and tell the person the new sum. Record a sum, a quantity or a date that was worked out together with what it was worked out from, so that a later session can do this.

**An exception for a time** ("the small sample until the server is back") is a statement beside the rule, and names in its body the rule and what ends it. When that has happened, the rule holds again: supersede the exception, also when the person only mentions that the server is back.

An amendment always supersedes and restates. If you are about to write "in place of", "goes back to", "no longer", "stays" or "is out", an earlier statement is changing: find it, supersede it, and state the whole fact as it now stands.

To find what your new statement replaces, look where it is likely to be, not through the whole context: `plot refs <file>` for the statements resting on the file you are about to reference, or `plot grep <word>`. After a commit with `--ref`, Plot lists the statements that rest on the same file ("Also resting on …"), or gives their number when more than five do. Read that list every time. After every commit it also lists the statements that read alike ("About the same thing, by their words"). Most of them stand beside yours. If your node replaced one and you forgot to say so, settle it at once with the line Plot prints: `plot commit --chore -m "<old> is replaced by <new>" --supersedes <old>`.

**Never change a digest without first reading the nodes under it and making the change there.** A digest is a line such as `a1b2 [digest of <name>, 22 nodes] …`, and it only reports what those nodes say or what follows from them. `plot corpus <name>` lists them. Supersede the one that changed with a plain statement; Plot then reports the digest as stale, and the **digest** skill rewrites it from the nodes. `commit` refuses a plain statement that supersedes a digest while nodes under it would come back. Two cases are not a mistake: when the whole part is dropped, supersede the digest and every node under it in one statement; when a conclusion is overturned and the nodes under it still hold, add `--unfold`.

### Unsettled statements

Some things need recording though nobody agreed to them: work that went past what the graph agreed, a finding of yours that conflicts with a statement, a proposal. Something new that the person says is none of these, also when it contradicts a statement: it replaces that one. An unsettled statement is kept off `main`, so that the context of every session holds only what is agreed.

**One that stands alone goes on a twig,** a node that no branch reaches:

```
plot commit --twig -m "The prototype adds a second layout" --body "<why, naming the nodes it conflicts with>" [--supersedes <the node it would replace>]
```

The node is saved and nothing moves: the branch, the head and unsaved document edits stay as they are. State the thing itself ("Drift is listed by file") and leave "proposed" out of the wording. `--supersedes` on a twig names what the statement would replace if it is taken. Until then that statement holds: do what it says, and tell the person the doubt. "Not checked yet" is no reason to leave out what was decided.

**Several that belong together go on a Plot branch of their own** (`plot branch <name>`), and so does one that needs an edit to a working document. Such a branch is pending until it is merged into `main`.

`plot status` counts the twigs that hang from your path, with their nodes, and names the pending branches. Tell the person about each twig you add. When the person settles one, or work is built as it proposed, or a later statement answers it, end it at once, since a twig left hanging still counts:

- **Taken:** `plot merge <node>` on the branch that takes it. Where the branch has not moved since the twig was made, it moves onto the twig and that is all. Otherwise finish as the **merge** skill says. The merge carries out what the twig supersedes.
- **Dismissed:** `plot commit --chore -m "<node> is dismissed" --supersedes <node>`. When the reason is worth keeping, use `plot merge <node> --no-ff` instead, and finish it with a statement that supersedes the twig and says what was considered and why it was dropped. A pending branch that is dropped ends this second way, with each of its statements replaced, so that every pending branch ends in a merge.

Three things are not unsettled, and are plain statements on the branch:

- **What the person says is not decided:** "Whether the overview gets a footer is not decided". They told you so, and it is recorded like anything else they tell you: a later session has to know that the matter is open, and must not settle it for them. Never leave it out because there is no decision to state.
- **A gap that nobody disputes:** "Nothing tells a project that its `CLAUDE.md` section is out of date".
- **A decision the person takes back,** as in "I am no longer sure about the two columns, leave that undecided". Their newest word holds: commit "How many columns the overview has is not decided" and supersede the decision. Only what they said in this session counts. When you suggested it and they did not answer that, the decision stands.

**Labels have no meaning to Plot.** `plot status` counts each label in use, and what one means is said in the project's conventions.

### Chores

`--chore` marks a node that no later session needs to read: a typo fix, reformatting, an update of a report, a confirmation from a drift review or of a digest, a node that only supersedes one you forgot to. Chores stay out of the context and merge lists; their document edits still apply. The conventions say what is never a chore.

### Author

Set the author to describe the situation, through `PLOT_AUTHOR` or `--author`:

- `claude (unattended)` when no person is present;
- `claude with <name>` when working with someone.

## Finishing a task

**Before you say a task is done**, check that the work and the context history still agree. Where they don't, settle it, by fixing the work or superseding the statement, rather than leaving both. Ask the person when in doubt.

**Offer to tidy up** when the context history has grown. Look at the `Corpora:` line of `plot status` and compare it with the numbers in the conventions. When it is past them, tell the person so in one line at the end of your reply, and offer it: "31 decisions in the context history are not grouped yet; shall I tidy them?" On yes, run the tidy pass of the **digest** skill. Offer it once in a session, and carry on as usual when they decline. Make no offer when no person is present, or on another Plot branch than `main`.

**Offer the project its own conventions** when it has no `.plot/files/conventions.md`, once, at the end of a task: "This project follows Plot's default rules for what is recorded and how, and an update of Plot can change those. Shall I give it a copy of its own?" On yes, copy the defaults and commit them as step 4 of the **setup** skill says. On no, carry on as before and record that the person decided it, so that no later session asks again; when such a statement is there, do not offer. Make no offer when no person is present, or on another Plot branch than `main`: a branch from before the file was added follows the defaults.

## Branching and backtracking

- New branch from here: `plot branch <name>` (the worktree moves onto it).
- Back to an earlier point: `plot checkout <node>`, then `plot branch <name>`.
- Switch branch: `plot checkout <branch>`. Commit or discard document edits first; checkout refuses while documents have unsaved changes.
- Adopt one idea from another branch: `plot cherry-pick <node>`. It copies the statement, body, references and labels, not document edits and not what the node supersedes. To take a twig, merge it instead (see Unsettled statements). A chore arrives as a statement without its labels. A statement labelled `conventions` is not cherry-picked, since the edit to `conventions.md` would be left behind and the statement and the file would disagree: make the same edit by hand and commit it with the same statement and label.
- Join two branches: the **merge** skill.

Nothing is deleted: `plot branch -d` removes only the pointer.

## When a command refuses

A refusal exits non-zero with a reason and a `try:` line (JSON: `error.reason`, `error.hint`). Run the hint. When the refusal says the project has no context history yet, suggest the **setup** skill to the person instead of creating a graph yourself. The exception is a clone of a project that has one, which the session-start notice points out: there `plot init` pulls what exists and creates nothing new, so run the commands the notice names, then start the session as above. If `commit` reports your node "sits off the branch", another agent moved the branch first: your node is saved; run `plot branch <name>` and then `plot merge <their branch>`.

## Syncing

`plot push` and `plot pull` carry the graph on the project's `plot` git branch. Run them when the person asks, or as the project's instructions say.

Note the head before a pull. When the head moved, `plot diff --doc conventions.md <old head>` shows whether the pull changed the conventions: tell the person what changed, and read the file again.

Until it is pushed the graph exists on one machine only. At the end of a session in which you made nodes, look at the `Push:` line of `plot status` and, when it shows nodes not pushed and the project has a remote, tell the person how many and that `plot push` would back them up. Pushing stays their call.

## Updates

When `plot status` warns that Plot is out of date, tell the person; `plot update` updates the tool and these skills. Run it only when they ask.

After an update, tell the person to restart the session so the new skills load. An update never changes a project's own conventions and never calls for a restate. When its output says that Plot's default conventions changed (`conventionsChanged` in JSON), say so, and that each project with a conventions file keeps its own; they can ask what is new (see Conventions). A project without the file follows the new defaults from the next session on.
