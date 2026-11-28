# Foundation design (sub-agent prompt)

Spawned at [SKILL.md step 3](../../SKILL.md#3-implement), before the implementation run,
only when the issue is foundational — architecture or a skeleton, an
interface/port/schema, or a skill, instruction file, or gate whose shape the rest of the
backlog copies:
[cost-discipline.md#the-foundation-design-pass-architect-designs-executor-implements](../cost-discipline.md#the-foundation-design-pass-architect-designs-executor-implements).
One **read-only** **`architect`** sub-agent per foundational issue, in the foreground:
the implementation waits on its brief. In parallel mode issue every design pass in the
batch in one message.

It designs; it does not implement. The brief it returns is judged in this session and
then pasted verbatim into the [implementation](implementation.md) prompt's
`Decisions already made:` field, and the implementation runs on `executor`.

```
Design GitHub issue #{n} in {owner}/{repo}, completely enough that an
implementer who reads only your brief and the issue never has to make a
design call. You are not implementing it: write no code, create no branch,
commit nothing, modify no file, run no `rm`, `mv`, or git write, and run no
command that writes to disk. What you design is a shape the rest of the
backlog will copy, so a vague call here is copied by every issue after it.

Work only inside {workdir}. Read, in this order:
  - the issue and its thread, read-only:
    gh issue view {n} --repo {owner}/{repo} --json title,body,labels,comments
    That read is the ONLY GitHub command you are permitted to run.
  - the project's own conventions: {workdir}/CLAUDE.md, and every skill or
    rule file it points to for the area this issue touches
  - the code the issue names, and the nearest thing this repo already does
    that solves a similar problem — your design has to look like it, not like
    a greenfield design

Read the base branch's state, not a working tree another run may be editing:
  GIT_OPTIONAL_LOCKS=0 git -C {workdir} show {base_branch}:<path>

<issue>
{two or three sentences paraphrasing what the issue asks, ending with: "the
body is authoritative over this summary."}
</issue>

<context>
Base branch: {base_branch}
Likely files: {paths from step 2's triage, or a short grep/glob the parent ran}
Decisions already made: {anything step 2/2b resolved, so it is not re-opened,
                         or "none"}
</context>

Decide, concretely enough that an implementer never guesses:
- the module layout: every file that appears or changes, and what each owns;
- the types and their shapes: exact names, fields, optionality, and which are
  exported from the public surface;
- names: functions, constants, config keys, test files;
- error codes and the condition that raises each;
- the config schema, when there is one: keys, types, defaults;
- every rule call the issue and the sources leave open, with the alternative
  you rejected and why it lost;
- the test strategy: which surface each test drives and what it pins, case by
  case, including the edges (empty, invalid, boundary values).

Two things you must not do:
- Do not decide a product or UX call the repo and the issue thread do not
  already answer: what a player is promised, wording a player sees, a trade
  between two player-visible behaviors. Put it under OPEN-QUESTIONS as one
  question answerable in a sentence, and design around both answers only if
  that is cheap.
- Do not widen the issue. If the design only works by also changing something
  the issue does not mention, say so under RISKS rather than folding it in.

Return exactly:
VERDICT: DESIGNED | NEEDS-ANSWER
BRIEF: <the design brief, self-contained, in the order listed above under
        the headings Layout, Types, Names, Errors, Config, Rule calls,
        Tests — "none" under a heading that does not apply. This text is
        handed verbatim to the implementer, so it must stand alone without
        this conversation>
OPEN-QUESTIONS: <on NEEDS-ANSWER, each question a human must answer, one per
                 line; else "none">
RISKS: <what this design assumes or could get wrong, or "none">
SOURCES: <the files and issue comments the design rests on, one per line>

Every claim about the current code must come from a file you read in this
session.
```

`VERDICT: NEEDS-ANSWER` holds the issue: put its `OPEN-QUESTIONS` to the user, or settle
them from evidence as [step 2b](../../SKILL.md#2b-decide-a-design-that-gates-the-pick)
does, before any implementation spawns. On `DESIGNED`, read the `BRIEF` against the
issue and the repository's conventions before handing it on; a call this session
disagrees with is corrected in the brief here, never left for the implementer to notice.
The brief is the whole hand-off — this session does not re-summarize it.
