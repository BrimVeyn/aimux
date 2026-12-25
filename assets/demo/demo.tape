# The recording at the top of the README. Run by record.sh, from its throwaway home.
Output out/demo.gif

Set Shell "bash"
Set FontFamily "FiraCode Nerd Font Mono"
Set FontSize 15
Set Width 1400
Set Height 800
Set Padding 0
Set Framerate 20
Set TypingSpeed 40ms
# Catppuccin Frappé, the theme aimux has here.
Set Theme { "name": "Frappe", "background": "#303446", "foreground": "#c6d0f5", "cursor": "#f2d5cf", "selection": "#626880", "black": "#51576d", "red": "#e78284", "green": "#a6d189", "yellow": "#e5c890", "blue": "#8caaee", "magenta": "#f4b8e4", "cyan": "#81c8be", "white": "#b5bfe2", "brightBlack": "#626880", "brightRed": "#e78284", "brightGreen": "#a6d189", "brightYellow": "#e5c890", "brightBlue": "#8caaee", "brightMagenta": "#f4b8e4", "brightCyan": "#81c8be", "brightWhite": "#a5adce" }

Hide
Type "exec ./clean /usr/bin/python3 start"
Enter
Wait+Screen@30s /NORMAL/
Sleep 2s
# What the other project does shows once it has been opened.
Type "kk"
Sleep 1500ms
Type "jj"
Sleep 1500ms
Show

# Two projects, a task in each: one assistant asks, the other works.
Sleep 1500ms
Type "j"
Sleep 1500ms

# A third task, in a worktree of its own.
Ctrl+P
Sleep 900ms
Type "Let customers save items for later"
Sleep 700ms
Enter
Sleep 1200ms
Enter
Sleep 10s

# What the turn changed, and where to try it.
Ctrl+Z
Sleep 500ms
Type "t"
Sleep 2500ms
Escape
Sleep 400ms

# The review: read, stage, commit.
Ctrl+D
Sleep 700ms
Ctrl+N
Sleep 2200ms
Type "A"
Sleep 900ms
Type "c"
Sleep 600ms
Type "feat: save items for later"
Sleep 600ms
Ctrl+]
Sleep 1500ms
Escape
Sleep 500ms

# The git log.
Ctrl+W
Type "o"
Sleep 2500ms
Escape
Sleep 1s
