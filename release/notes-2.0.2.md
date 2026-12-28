aimux waits for much less.

| | 2.0.1 | 2.0.2 |
|---|---:|---:|
| First screen | 76 ms | 6 ms |
| `aimux project list`, `aimux tab list` | 80 ms | 6 ms |
| A key typed, until shown | 16 ms | 1.4 ms |
| Back to a project: its changes | 17 ms | 1 ms |
| 10,000 changed files: the list | 2.3 s | 0.15 s |
| An untracked folder of 40,000 files: one reading | 2 s | 0.05 s |
| A photo of 12 megapixels, before and after | 390 ms | 70 ms |
| A PDF | 420 ms | 63 ms |

Measured on one Mac. Git's own views gain less where git itself is most of the wait: a small diff takes 9 ms rather than
33, a first git log 22 ms rather than 45.

## Fixed

- Diffs were empty in a project that is a folder of a repository.
- Lines were counted wrong for names with quotes, tabs, line breaks, braces or arrows.
- An untracked link was followed out of the repository.
- A file that cannot be read looked empty. It says so now.
- "Stage all" and "unstage all" work in each repository of a project.
- A long Markdown document with a few changes was shown as changed all over, and a rendered one did not follow its file.
- A picture that cannot be drawn says why.

## Different

- An untracked folder with more than 1000 files is one row, and `d` refuses to delete it.
- A file over 1 MB shows 50 lines around each change rather than all of it, and a diff stops at 2 MB.
- Text files and pictures between 5 and 32 MB are now compared.

## Update

```bash
aimux update
aimux restart-daemon
```

Your tabs stay. Close and open the interface afterwards, so that it is 2.0.2 too. Faster typing in tabs also needs
`aimux restart-terminal-manager`, which ends every program in every tab: keep that for a quiet moment.
