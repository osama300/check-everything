# What this tool cannot tell you

**In general**
- "Can" means able to. It comes from permissions and from code that reads the data. It is not evidence of collection. A name alone is not counted.
- "Not found" does not mean safe. Code can be encrypted, downloaded later, or run on a server.
- A name can come from a library that the program ships and never uses.
- Browser engines inside apps are skipped, because they contain nearly every name.
- Compressed files are counted, not opened.
- Reading files or the clipboard usually leaves no record, so such use is missing.
- Traffic is encrypted. A watch shows how much was sent and to how many servers, never what.

**Hidden checks**
- Only code written in JavaScript is searched for gathered details. An app in another language can do the same without being found.
- The limit of 9 kinds of detail comes from one computer, where ordinary crash reports gathered 4 to 6. An app can have a good reason to gather more.
- The signs show what the code is able to do. They do not show that it ran, or what was sent.
- Names of known stories can be changed by the company in a later version.

**A test of an app**
- It covers 45 seconds of a clean copy without an account. The app you use every day has extensions, an account and your work, and sends other things too.
- The number changes from one run to the next. Repeat a test before you publish a number.
- The kind of an event is guessed from its name. A session recording is known by the address of the service, and its content is not read.
- An event is a record with a name and a time. Data in another form, such as protobuf, is counted as a request and not as events.
- Only what goes through the test is counted. Parts of an app that use the system's own network functions can go around it. Connections of that kind are counted and shown, on Windows only for the main program.
- Zero events does not mean zero traffic. Updates and other services go on, and the page lists them.
- Planted files show only what the app opens within 45 seconds. Some disks do not note when a file was opened, and the result then says "not known".
- System commands are seen only when the app calls them by name. A command called with its full path, or a direct question to the system, is missed. Not watched on Windows.
- A recording of a window is not sent in every run. In three runs of HyperFrames it was seen once. A finding therefore stays for 30 days while the version is the same.
- The levels are our own scale. "Dangerous" says what was seen, not that a company has bad intentions or broke a law.
- A field named like an ID is reported by its name. The tool does not know what the company does with it.
- Some apps, Claude Desktop among them, refuse to start while they are watched.
- A clean copy still runs on your computer. Things that an app does outside its own folders, such as an update, can happen as when you open it yourself.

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
- macOS: used for real, and app tests with Visual Studio Code, Antigravity, Antigravity IDE, HyperFrames, HTTP Toolkit and Google Chrome.
- Windows and Linux: all tests pass on GitHub's own machines, where programs and connections were read for real. No permission or use of a camera existed there, and Windows gave no amounts of traffic, so those parts are tested with samples only. Opening and watching an app has not been tried on these two systems yet, so please report what you see.
