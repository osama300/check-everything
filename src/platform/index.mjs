// Each system is described by one object with the same shape:
//
//   apps()            programs installed on this computer: [{ name, paths, ... }]
//   facts(app)        { version, by, declares }: who made it, and the data it says it may ask for
//   allowed()         access the person has granted: [{ id, data }]
//   history(since, o) use that the system itself recorded: { uses: [{ id, name, data, first, last, times }], traffic: [{ id, name, sent, received }] | null }
//   sample()          what is happening now, for the 24-hour watch: { idle, traffic, peers, live }
//   every             seconds between two samples
//   rootOf(path)      the program that an executable belongs to
//   isSystem(path)    true for parts of the operating system
import { mac } from './mac.mjs';
import { windows } from './windows.mjs';
import { linux } from './linux.mjs';

export const platform = { darwin: mac, win32: windows }[process.platform] || linux;
