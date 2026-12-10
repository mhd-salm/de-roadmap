id: bash
title: Shell scripting (Bash)
level: beginner
summary: Write small, safe automation scripts: arguments, exit codes, quoting and `set -euo pipefail`.
keywords: bash shell script set -e pipefail quoting exit code arguments shlex

## explain
Bash glues tools together: run a job, move a file, call an API with `curl`. Keep scripts short; once logic grows, move it to Python.

### Safe defaults
```bash
#!/usr/bin/env bash
set -euo pipefail      # stop on error, on unset variables, and on failed pipe stages
```
- `-e`: exit when a command fails. `-u`: using an undefined variable is an error. `-o pipefail`: a pipeline fails if *any* stage fails (otherwise only the last one counts).

### Essentials
- Arguments: `$1`, `$2`, all: `"$@"`. Exit status of the last command: `$?`.
- **Always quote variables**: `"$file"`, otherwise a name with spaces splits into several words.
- Conditions: `if [[ -f "$f" ]]; then ... fi`. Loops: `for f in *.csv; do ...; done`.
- `cmd1 && cmd2` runs cmd2 only if cmd1 succeeded; `cmd1 || cmd2` only if it failed.

The Lab cannot run Bash, so here you practise the tricky part, **word splitting and quoting**, using Python's `shlex`, which follows shell parsing rules.

## analogy
Quoting is putting a name in a box. Without the box, "my file.csv" is handed over as two separate items.

## realWorld
Entry-point scripts in Docker images, CI steps and cron jobs are mostly Bash. A missing `set -e` is how a failed download silently turns into an empty table.

## takeaways
- Start scripts with `set -euo pipefail`.
- Quote every variable expansion.
- Check exit codes; non-zero means failure.
- Move logic to Python when scripts need data structures.

## example: Quoting changes the number of arguments
```python
import shlex
print(shlex.split("cp my file.csv backup/"))
print(shlex.split('cp "my file.csv" backup/'))
```
The first command gets 4 arguments and would fail; the quoted form passes one filename.

## example: Building a safe command line
```python
import shlex
filename = "report; rm -rf data.csv"
print("unsafe:", "cat " + filename)
print("safe:  ", "cat " + shlex.quote(filename))
```
`shlex.quote` neutralises shell metacharacters. The same idea protects you from injection whenever you build commands from external input.

## example: pipefail semantics
```python
def run_pipeline(codes, pipefail):
    # codes = exit status of each stage in `a | b | c`
    if pipefail:
        bad = [c for c in codes if c != 0]
        return bad[-1] if bad else 0
    return codes[-1]

print(run_pipeline([1, 0, 0], pipefail=False))
print(run_pipeline([1, 0, 0], pipefail=True))
```
Without `pipefail` a failing first stage is hidden by the last stage succeeding.

## challenge: easy
Use `shlex` to split the command `grep -i "disk full" app.log` into a list called `parts`.

### hint
`shlex.split(command)` respects the double quotes.

### solution
```python
import shlex
parts = shlex.split('grep -i "disk full" app.log')
```

### check
```python
print(parts, len(parts))
```

### explain
The quoted phrase stays one argument, so `grep` receives the pattern `disk full`.

## challenge: medium
Write `safe_cmd(args)` that joins a list of arguments into a shell command string, quoting each argument. Set `cmd = safe_cmd(["ls", "-l", "my data", "a;b"])`.

### hint
`" ".join(shlex.quote(a) for a in args)`

### solution
```python
import shlex
def safe_cmd(args):
    return " ".join(shlex.quote(a) for a in args)
cmd = safe_cmd(["ls", "-l", "my data", "a;b"])
```

### check
```python
print(cmd)
import shlex
print(shlex.split(cmd))
```

### explain
Splitting the result gives back exactly the original list, proving nothing was reinterpreted.

## quiz
### What does `set -o pipefail` change?
- [ ] Pipes become faster
- [x] A pipeline fails if any stage fails, not only the last
- [ ] Output goes to a file
- [ ] stderr is hidden
> Without it, `false | true` has exit status 0.

### Why quote `"$file"`?
- [ ] It makes the script faster
- [x] To stop spaces and special characters splitting it into several words
- [ ] Quotes are required for numbers
- [ ] It is only style
> Unquoted expansions undergo word splitting and globbing.

## mistake: `rm -rf $DIR/` with an empty variable
If `$DIR` is empty this becomes `rm -rf /`. `set -u` and quoting protect you.

## study
- Write a script that downloads a file, checks its size and exits non-zero on failure.
- Run `shellcheck` (a free linter) on every script you write.

## resources
- [ShellCheck](https://www.shellcheck.net/) — catches common Bash bugs
- [Bash reference manual](https://www.gnu.org/software/bash/manual/bash.html) — official
