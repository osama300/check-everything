# Check Everything

**See what your apps send about you. Then turn it off, and check that it worked.**

[العربية](README.ar.md)

```
npx check-everything
```

One command opens a page on your own computer. It lists every program you have and shows live which ones are sending. For macOS, Windows and Linux. Nothing is uploaded, no account, no administrator rights.

## Test an app

Press **Test**. A clean copy of the app opens, with no account and an empty home folder. You touch nothing, and watch what it sends. Then turn off its official switch and test again.

One example, measured on macOS on 29 December 2026 with Visual Studio Code 1.148.0, 45 seconds each:

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| As installed | 803 events | 1,329 events | 1,331 events |
| With `telemetry.telemetryLevel` set to `off` | 0 | 0 | 0 |

Every event had a field for a device or installation ID. Do not take our word for it:

```
npx check-everything test "Visual Studio Code" --times 3
npx check-everything test "Visual Studio Code" --times 3 --off
```

The result also says who received the events, what kind they are, why the company says it collects them, and whether the app sent a recording of its window. To turn it off in your own app and keep using it:

```
npx check-everything off "Visual Studio Code"
```

It shows the change, asks you, and keeps a copy of the old settings.

You do not need HTTP Toolkit, mitmproxy or any other program. Everything for a test is built in.

Apps built on the Chromium engine can be tested, which includes most editors, chat apps and AI apps. Some refuse to start while they are watched, and the page then says so. For all other programs you see how much they send, not what. The tool can turn the switch off by itself in Visual Studio Code, Antigravity IDE and HyperFrames. For other apps it shows the official steps.

## The report

```
npx check-everything report
```

It takes about a minute, and starts with a picture you can share. The picture counts the programs where something was found, at three levels, and names them:

| Level | What was found |
|---|---|
| **Very dangerous** | A hidden device check, or the app sent a made-up secret that was planted for it |
| **Dangerous** | It sent a recording of its window, opened planted private files, sent your device ID or a sealed answer about your device, or asked the system for many kinds of details |
| **Collects data** | It sends usage events with a device or installation ID, or its code gathers many details in one place |

The levels are this tool's own scale. Being able to use the camera or your files is ordinary. It is one line of statistics, and never a danger.

Further down, the statistics have a row for each kind of your data: camera, microphone, screen, keyboard, location, contacts, calendar, photos, files, passwords and keys, device identity, and your chats with agents. In each row, a mark for each program, at one of three levels:

| Level | Meaning | Where it comes from |
|---|---|---|
| **Can** | The program is able to reach this data | Its files, the permissions it asks for, and the permissions you gave it |
| **Used** | Your computer has a record of the program using it | The system's own record, the agent's own transcripts, or a watch |
| **Sent** | The data was in what the program sent out | A recording of a terminal program with `record` |

"Can" is never shown as proof that something was collected. When only the name of the data is in the files, it is shown in the details and not counted.

## Hidden checks

In December 2026, [LiteLoaderCC](https://github.com/LiteLoaderCC/claude-risk-control-report) and [WildVariable](https://x.com/WildVariable01) found a hidden device check in Claude Desktop. This tool does the first steps of their work on all your apps, without knowing a name in advance:

1. It opens the app's files, also inside `app.asar`.
2. It looks for code that gathers many details about your computer in one place.
3. It looks for an encrypted file that the app opens by itself.
4. It searches the installed version for the code and the traces of known stories.

A test goes on with the next steps, in a clean copy:

5. It plants a made-up SSH key, cloud key, password file and browser logins, and sees whether the app opens or sends them.
6. It lists the system commands the app runs to learn about your computer.
7. It looks for fields with a sealed answer about the device. That is how the one in Claude Desktop, `device_check_token`, was noticed.
8. It looks for recordings of the window.

When something is found, the picture turns red and names the app. An app without a finding is never on the picture. It cannot open the encrypted file. The researchers needed a key from the company's server for that.

## More questions

**What do they do all day?** Runs in the background for 24 hours, then tells you which programs were active, how much each one sent, how much of that while you were away, and which used the camera, microphone or location.
```
npx check-everything watch
npx check-everything watch report
```

**How do I stop it?** Shows the official switches of the programs you have, with steps and a link to the page of each company. It changes a setting only with `off "<app>"`, after you agree.
```
npx check-everything off
```

**Did the story in the news affect me?** Looks for the traces of known stories, names the files, and shows what the company says about it. The first one is the device check in Claude Desktop in December 2026.
```
npx check-everything affected
```

To go deeper into one terminal program, record it. It looks for your own serial number, machine ID, user name, email and folder paths in the program's traffic, as plain text or as a hash.
```
npx check-everything record -- codex
```

## Use it inside your agent

```
npx check-everything setup
```

It finds the agents on your computer, shows what it would change, asks, keeps a copy of each file, and then adds an MCP server and a skill. `setup --remove` takes both out again.

Claude Code, Claude Desktop, Codex, Antigravity, Gemini CLI, Cursor, Windsurf, GitHub Copilot, VS Code, OpenCode and Grok Build. Any other agent that supports MCP can start `npx -y check-everything mcp`.

Then ask: *"Which apps used my microphone today?"*, *"Test what VS Code sends"* or *"What do people report about this app?"*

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

You should not have to. The code is short, has no dependencies, and connects to nothing by itself. Only `test` and `record` pass on the requests of the program you chose, to the servers it chose. The live page can be opened from your computer only. Read `src/`, or have your agent read it, before you run it. The pages it makes cannot load anything from the internet.

This tool was built with the help of Claude, which is made by Anthropic, one of the companies whose apps it checks. All companies go through the same rules in [`rules/data.json`](rules/data.json).

## Help

The most useful contributions are a new story in [`checks/`](checks) (a data file, no code), an official switch in [`rules/stop.json`](rules/stop.json), a new name in [`rules/data.json`](rules/data.json) with a planted test, and test results from Windows and Linux.

MIT licence.
