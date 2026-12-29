# What this tool cannot tell you

**In general**
- "Can" means able to. It comes from names in the program's files and from permissions. It is not evidence of collection.
- "Not found" does not mean safe. Code can be encrypted, downloaded later, or run on a server.
- A name can come from a library that the program ships and never uses.
- Browser engines inside apps are skipped, because they contain nearly every name.
- Compressed files are counted, not opened.
- Reading files or the clipboard usually leaves no record, so such use is missing.
- Traffic is encrypted. A watch shows how much was sent and to how many servers, never what.

**A watch**
- It looks every few seconds. A connection that opens and closes between two looks can be missed, so amounts are a lower bound.
- "Away" means five minutes without keyboard or mouse.

**macOS**
- The list of permissions needs Full Disk Access for the terminal. Without it, that part is empty.
- Camera, microphone and location come from the list behind the coloured dots in the menu bar. Apple can change it.

**Windows**
- Windows keeps only the latest use of each sensor. Desktop programs that use their own driver do not appear.
- Bytes sent are an estimate made by Windows. If Windows refuses to give them, the report says so.

**Linux**
- There is no record of past use of the camera or microphone. Only a watch can show it.
- Only TCP is counted, so QUIC (HTTP/3) is missing. Programs of other users have no name.

**A recording**
- It covers one run of one terminal program, and only traffic that uses the proxy.
- A salted hash or an encrypted report cannot be matched.
- A program that refuses the certificate is listed under "Could not see inside".

**Tested so far**
- macOS: used for real. Windows and Linux: only the reading of their output is tested, with samples. Neither has been run on a real computer yet.
