# Raw agent session logs

`claude-code-sessions.zip` contains every Claude Code session for this project. The files are unchanged copies of what Claude Code saved on my machine: one `.jsonl` file per session, plus the subagent transcripts and saved tool output in folders named after their session.

- 13 sessions, all on 2026-12-13.
- Each line of a `.jsonl` file is one event: my message, the agent's reply, a tool call or a tool result.
- The largest session, `a9e16875-…`, is the main build. Its `subagents/` folder shows the work handed to a subagent.
- `153ffff4-…` is the session that packaged these logs, so it ends partway through.
- The files are large mostly because of embedded screenshots.

To read one:

```sh
unzip claude-code-sessions.zip
# messages only, one per line
jq -r 'select(.type=="user" or .type=="assistant") | .type + ": " + ((.message.content | if type=="string" then . else (map(.text // empty) | join(" ")) end) // "")' <session>.jsonl | less
```
