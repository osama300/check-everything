# Security

**What it reads:** program files, the system's permission list and log, agent settings (names and addresses only), and the names of files in Claude Code transcripts.

**What it writes:** reports, watches, tests, recordings and copies of settings in `~/.check-everything`, readable only by you. `setup` changes the settings of the agents it lists, and `off "<app>"` changes the switch of that app, both after you agree and with a copy of the old file. The live page can do the same, after a second press.

**What it sends:** nothing of its own. During `test` and `record`, the requests of the program you chose pass through this tool to the servers that the program chose.

**What it runs:** system commands such as `log`, `nettop`, `ss` and `powershell`. A report never runs the programs it checks. `test` opens a clean copy of the one app you choose, and `record` runs the one program you name.

**The live page:** served on `127.0.0.1` only. Every request needs a secret that is new each time, and other websites are refused.

**The proxy:** listens on `127.0.0.1`, only during a test or a recording. Its certificate is made for that run and trusted by that program only. It is never added to your system, its key is never written to disk, and the certificates of real servers are checked as usual.

To remove everything: `check-everything setup --remove`, then delete `~/.check-everything`.

To report a problem privately, use "Report a vulnerability" on the Security tab of the repository.
