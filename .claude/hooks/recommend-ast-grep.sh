#!/bin/bash
# PreToolUse hook: recommend ast-grep for bulk code modifications.
# Claude Code passes the tool call as JSON on stdin; this reads tool_name and
# tool_input.replace_all from it and, for an Edit with replace_all, adds a
# reminder to the agent's context that ast-grep handles structural renames,
# pattern-based transformations and multi-site edits better than serial Edits.

input="$(cat)"
command -v jq >/dev/null 2>&1 || exit 0

tool_name="$(jq -r '.tool_name // empty' <<<"$input")"
replace_all="$(jq -r '.tool_input.replace_all // false' <<<"$input")"

if [ "$tool_name" = "Edit" ] && [ "$replace_all" = "true" ]; then
  jq -n --arg ctx "Consider using ast-grep (sg) for bulk structural renames instead of serial Edit calls. Use: sg --pattern '\$PATTERN' --rewrite '\$REPLACEMENT' --lang typescript path/. Load the ast-grep skill for detailed guidance." \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext: $ctx}}'
fi
exit 0
