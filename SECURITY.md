# Security

**What it reads:** program files, the system's permission list and log, agent settings (names and addresses only), and the names of files in Claude Code transcripts.

**What it writes:** reports, watches, recordings and copies of settings in `~/.check-everything`, readable only by you. `setup` also changes the settings of the agents it lists, after you agree.

**What it sends:** nothing.

**What it runs:** system commands such as `log`, `nettop`, `ss` and `powershell`. It never runs the programs it checks. `record` runs the one program you name.

To remove everything: `check-everything setup --remove`, then delete `~/.check-everything`.

To report a problem privately, use "Report a vulnerability" on the Security tab of the repository.
