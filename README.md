# Check Everything

**See what your apps and AI agents collect about you.**

[العربية](README.ar.md)

```
npx check-everything
```

One command, about a minute, one page. It works for every app on your computer, not only AI apps, on macOS, Windows and Linux. Nothing is uploaded, no account, no administrator rights.

## What you get

A row for each kind of your data: camera, microphone, screen, keyboard, location, contacts, calendar, photos, files, passwords and keys, device identity, and your chats with agents. In each row, a mark for each program, at one of three levels:

| Level | Meaning | Where it comes from |
|---|---|---|
| **Can** | The program is able to reach this data | Its files, the permissions it asks for, and the permissions you gave it |
| **Used** | Your computer has a record of the program using it | The system's own record, the agent's own transcripts, or a watch |
| **Sent** | The data was in what the program sent out | A recording of a terminal program |

"Can" is never shown as proof that something was collected. When only the name of the data is in the files, it is shown in the details and not counted.

## Four questions

**What can they collect?**
```
npx check-everything
```

**What do they do all day?** Runs in the background for 24 hours, then tells you which programs were active, how much each one sent, how much of that while you were away, and which used the camera, microphone or location.
```
npx check-everything watch
npx check-everything watch report
```

**How do I stop it?** Shows the official switches of the programs you have, with steps and a link to the page of each company. It never changes a setting for you.
```
npx check-everything off
```

**Did the story in the news affect me?** Looks for the traces of known stories, names the files, and shows what the company says about it. The first one is the device check in Claude Desktop in December 2026.
```
npx check-everything affected
```

To go deeper into one terminal program, record it. This needs [mitmproxy](https://mitmproxy.org). It looks for your own serial number, machine ID, user name, email and folder paths in the program's traffic, as plain text or as a hash.
```
npx check-everything record -- codex
```

## Use it inside your agent

```
npx check-everything setup
```

It finds the agents on your computer, shows what it would change, asks, keeps a copy of each file, and then adds an MCP server and a skill. `setup --remove` takes both out again.

Claude Code, Claude Desktop, Codex, Antigravity, Gemini CLI, Cursor, Windsurf, GitHub Copilot, VS Code, OpenCode and Grok Build. Any other agent that supports MCP can start `npx -y check-everything mcp`.

Then ask: *"Which apps used my microphone today?"* or *"What can ChatGPT reach on my computer?"*

What your agent reads reaches the company behind its model. To keep the result to yourself, run the command in a terminal instead.

## What differs between systems

| | macOS | Windows | Linux |
|---|---|---|---|
| What a program can reach | Yes | Yes | Yes |
| Permissions you gave | Yes, if your terminal has Full Disk Access | Camera, microphone, location and others | Sandboxed programs only |
| Use in the last 24 hours | Camera, microphone, location | Latest use of each | No record exists, use `watch` |
| Bytes sent by each program | Yes | Windows' own estimate, where available | Yes, TCP only |

[LIMITS.md](LIMITS.md) lists what this tool cannot see. Please read it before you draw a conclusion about a company.

## Why trust it

You should not have to. The code is short, has no dependencies, and has no network code outside `record`, where the only connection is to the program's own servers. Read `src/`, or have your agent read it, before you run it. The page it makes cannot load anything from the internet.

This tool was built with the help of Claude, which is made by Anthropic, one of the companies whose apps it checks. All companies go through the same rules in [`rules/data.json`](rules/data.json).

## Help

The most useful contributions are a new story in [`checks/`](checks) (a data file, no code), an official switch in [`rules/stop.json`](rules/stop.json), a new name in [`rules/data.json`](rules/data.json) with a planted test, and test results from Windows and Linux.

MIT licence.
