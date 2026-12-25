# The pictures of docs/. Run by record.sh, from its throwaway home.
Output out/shots.gif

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

Type "exec ./clean /usr/bin/python3 start"
Enter
Wait+Screen@30s /NORMAL/
Sleep 2s
# What the other project does shows once it has been opened.
Type "kk"
Sleep 1500ms
Type "jj"
Sleep 1500ms
Type "j"
Sleep 1s
Ctrl+P
Sleep 900ms
Type "Let customers save items for later"
Sleep 600ms
Screenshot out/new-workspace.png
Sleep 300ms
Enter
Sleep 1500ms
Enter
Sleep 12s
Ctrl+Z
Sleep 1500ms
Screenshot out/overview.png
Sleep 300ms
Type "t"
Sleep 1500ms
Screenshot out/ready-to-test.png
Sleep 300ms
Escape
Sleep 300ms
Ctrl+D
Sleep 1500ms
Ctrl+N
Sleep 1500ms
Screenshot out/git-mode.png
Sleep 300ms
Escape
Sleep 500ms
Ctrl+W
Type "o"
Sleep 1500ms
Screenshot out/git-log.png
Sleep 300ms
Escape
Sleep 500ms
Ctrl+W
Type ","
Sleep 1500ms
Screenshot out/settings.png
Sleep 300ms
