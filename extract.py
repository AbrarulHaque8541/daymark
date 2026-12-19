import re, pathlib

text = pathlib.Path("full-tap.txt").read_text(encoding="utf-8", errors="replace")
out = ["## debug capture v5", ""]

for line in text.splitlines():
    if line.startswith("NPMTEST_EXIT=") or line.startswith("# fail ") or line.startswith("# tests "):
        out.append(line)

blocks = []
lines = text.splitlines()
for i, line in enumerate(lines):
    if line.startswith("not ok"):
        blocks.append("\n".join(lines[i:i + 12]))

out.append("")
out.append("failing blocks: %d" % len(blocks))
for b in blocks[:12]:
    out.append("")
    out.append("```")
    out.append(b)
    out.append("```")

pathlib.Path("comment.md").write_text("\n".join(out), encoding="utf-8")