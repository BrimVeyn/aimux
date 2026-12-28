Git mode shows what it used to call a "binary file", the old version beside the new one.

- **Videos** (MP4, MOV, WebM, MKV, AVI…): both versions at the same moment. `↑` and `↓` go through up to 24 of them.
- **Sounds** (MP3, WAV, FLAC, OGG…): how loud they are from beginning to end, and their length.
- **More pictures**: HEIC, AVIF, TIFF, JPEG XL, JPEG 2000, PSD, ICO, ICNS, TGA, OpenEXR and others, and the picture inside
  camera files such as CR2, NEF, ARW and DNG. Photos are shown the way they were held.
- **Documents** (Word, Excel, PowerPoint, OpenDocument, RTF, EPUB): their text, compared line by line.
- **Archives** (ZIP, JAR, APK, TAR, TGZ…): what is inside. **SQLite**: the schema and the rows.
- **Fonts**, WOFF2 too: a sheet of their letters.
- **Git LFS**: files are found where it keeps them, and one that was not downloaded says so.

A video shows in about 50 ms and its next moment in 1 ms. The images next to the one shown are made ahead.

Videos, sounds and OpenEXR take `ffmpeg` (`brew install ffmpeg`, `apt install ffmpeg`). On Linux, HEIC, AVIF, TIFF and a
few others take `ffmpeg` or ImageMagick. Pictures need a Kitty-compatible terminal, as before. All kinds are listed in the
[guide](https://github.com/BrimVeyn/aimux/blob/main/docs/guide/git-mode.md).

Camera files and JPEG XL have not been tried with files from real cameras and encoders: tell us of one that does not show.

## Update

```bash
aimux update
aimux restart-daemon
```

Your tabs stay. Close and open the interface afterwards, so that it is 2.1.0 too.
