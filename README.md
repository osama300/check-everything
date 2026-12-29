<div align="center">

# Check Everything

**Find the dangerous apps and AI agents on your computer. See what they send about you, and turn it off.**

macOS, Windows and Linux. Free and open source. Nothing is uploaded.

English | [العربية](README.ar.md)

<img src="docs/example-en.png" width="760" alt="Example of the result: 1 very dangerous, 1 dangerous, 1 collects data, with the name of each app and the reason">

<sub>An example with made-up apps. Yours shows only the apps where something was found.</sub>

</div>

## Start

You need [Node.js](https://nodejs.org) 18.17 or newer, and git.

```
npx github:osama300/check-everything
```

A page opens on your own computer, with every program you have and which ones are sending right now. No account and no administrator rights.

| You want to | Add this to the command |
|---|---|
| Get the report and the picture | `report` |
| See what one app sends | `test "Visual Studio Code"` |
| Turn that off in your app | `off "Visual Studio Code"` |
| Watch all programs for a day | `watch` |
| Check a story from the news | `affected` |
| Use it inside your AI agent | `setup` |

For example: `npx github:osama300/check-everything report`

## What counts as dangerous

| Level | What was found |
|---|---|
| **Very dangerous** | A hidden device check, or the app sent a made-up secret that was planted for it |
| **Dangerous** | It sent a recording of its window, opened planted private files, sent your device ID or a sealed answer about your device, or asked the system for many kinds of details |
| **Collects data** | It sends usage events with a device or installation ID, or its code gathers many details in one place |

This is the tool's own scale. It describes what was seen, not what a company intended. Being able to use the camera or your files is ordinary, so it is one line of statistics and never a danger.

## How it finds them

In December 2026, [LiteLoaderCC](https://github.com/LiteLoaderCC/claude-risk-control-report) and [WildVariable](https://x.com/WildVariable01) found a hidden device check in Claude Desktop. This tool does the first steps of their work on all your apps, without knowing a name in advance.

**In the files of every program,** it looks for:

- code that gathers many details about your computer in one place
- an encrypted file that the app opens by itself
- the code and the traces of known stories

**In a clean copy that it opens and watches for 45 seconds,** with no account and an empty home folder:

- how many events it sends, to whom, and which of your identifiers are in them
- whether it opens or sends a made-up SSH key, cloud key, password file or browser logins
- which system commands it runs to learn about your computer
- fields with a sealed answer about the device, such as the `device_check_token` in the Claude Desktop story
- recordings of its window

You do not need HTTP Toolkit, mitmproxy or any other program. Apps built on the Chromium engine can be opened this way, which includes most editors, chat apps and AI apps. Some refuse to start while they are watched, and the page then says so.

## An example you can repeat

Visual Studio Code 1.148.0 on macOS, 29 December 2026. A clean copy, 45 seconds, nobody touched it:

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| As installed | 803 events | 1,329 events | 1,331 events |
| With `telemetry.telemetryLevel` set to `off` | 0 | 0 | 0 |

```
npx github:osama300/check-everything test "Visual Studio Code" --times 3
npx github:osama300/check-everything test "Visual Studio Code" --times 3 --off
```

Microsoft [documents this collection](https://code.visualstudio.com/docs/configure/telemetry) and the switch that stops it.

## Turn it off and keep the app

`off "<app>"` uses the maker's own switch. It shows the change, asks you, and keeps a copy of the old settings. This works for Visual Studio Code, Antigravity IDE and HyperFrames. For other programs, `off` alone shows the official steps with a link to the page of each company.

## Inside your AI agent

`setup` finds the agents on your computer, shows what it would change, asks, and then adds an MCP server and a skill. `setup --remove` takes both out again.

It knows Claude Code, Claude Desktop, Codex, Antigravity, Gemini CLI, Cursor, Windsurf, GitHub Copilot, VS Code, OpenCode and Grok Build. Any other agent that supports MCP can start `npx -y github:osama300/check-everything mcp`.

Then ask: *"Which of my apps are dangerous?"* or *"Test what VS Code sends."*

What your agent reads reaches the company behind its model. To keep the result to yourself, run the command in a terminal.

<details>
<summary><b>What works on each system</b></summary>

| | macOS | Windows | Linux |
|---|---|---|---|
| What a program can reach | Yes | Yes | Yes |
| Permissions you gave | Yes, if your terminal has Full Disk Access | Camera, microphone, location and others | Sandboxed programs only |
| Use in the last 24 hours | Camera, microphone, location | Latest use of each | No record exists, use `watch` |
| Bytes sent by each program | Yes | Windows' own estimate, where available | Yes, TCP only |

</details>

<details>
<summary><b>What the statistics mean</b></summary>

The end of the report counts, for each kind of your data, the programs at one of three levels:

| Level | Meaning | Where it comes from |
|---|---|---|
| **Can** | The program is able to reach this data | Its files, the permissions it asks for, and the permissions you gave it |
| **Used** | Your computer has a record of the program using it | The system's own record, the agent's own transcripts, or a watch |
| **Sent** | The data was in what the program sent out | A recording of a terminal program with `record -- <command>` |

"Can" is never shown as proof that something was collected.

</details>

## Before you judge a company

"Not found" does not mean safe, and a finding is not proof of bad intentions. [LIMITS.md](LIMITS.md) lists what this tool cannot see.

## Why trust it

You should not have to. The code has no dependencies and connects to nothing by itself. Only `test` and `record` pass on the requests of the program you chose, to the servers it chose. Read `src/`, or have your agent read it, before you run it. [SECURITY.md](SECURITY.md) says what it reads, writes and runs.

This tool was built with the help of Claude, which is made by Anthropic, one of the companies whose apps it checks. All companies go through the same rules in [`rules/`](rules).

## Help

Most useful: a new story in [`checks/`](checks), an official switch in [`rules/stop.json`](rules/stop.json), and results from Windows and Linux. The first two are data files, so no code is needed.

[MIT licence](LICENSE)
