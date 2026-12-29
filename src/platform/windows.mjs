import path from 'node:path';
import { exists, powershell } from '../lib/system.mjs';

const parse = text => { try { return JSON.parse(text); } catch { return null; } };
const array = x => [x].flat().filter(Boolean);

// ---------- installed programs ----------

const LIST_APPS = String.raw`
$k='HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
$a=@(Get-ItemProperty $k | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } | ForEach-Object { [pscustomobject]@{name=$_.DisplayName;version=$_.DisplayVersion;by=$_.Publisher;dir=$_.InstallLocation;icon=$_.DisplayIcon} })
$a+=@(Get-AppxPackage | Where-Object { $_.SignatureKind -eq 'Store' -and -not $_.IsFramework } | ForEach-Object { [pscustomobject]@{name=$_.Name;version=[string]$_.Version;by='Microsoft Store';dir=$_.InstallLocation;family=$_.PackageFamilyName} })
ConvertTo-Json -InputObject $a -Depth 3 -Compress`;

export function parseApps(json, isThere = exists) {
  const found = new Map();
  for (const a of array(parse(json))) {
    const icon = (a.icon || '').replace(/^"|"?(,-?\d+)?$/g, '');
    const dir = ((a.dir || '').replace(/^"|"$/g, '') || (/\.exe$/i.test(icon) ? path.win32.dirname(icon) : '')).replace(/\\+$/, '');
    // Folders such as C:\, C:\Program Files or C:\Windows hold many programs, so they are not one program.
    const shared = dir.split('\\').length < 3 || /^[a-z]:\\windows(\\|$)/i.test(dir) || /^[a-z]:\\users\\[^\\]+$/i.test(dir);
    if (!dir || shared || found.has(dir.toLowerCase()) || !isThere(dir)) continue;
    found.set(dir.toLowerCase(), { name: a.name, version: a.version || null, by: a.by || null, bundle: a.family || null, paths: [dir] });
  }
  return [...found.values()];
}
const apps = () => parseApps(powershell(LIST_APPS, { timeout: 90000 }));
const facts = app => ({ version: app.version, by: app.by, bundle: app.bundle, declares: [] });

// ---------- access and use that Windows recorded ----------

const CAPABILITIES = {
  webcam: 'camera', microphone: 'microphone', location: 'location', contacts: 'contacts', appointments: 'calendar', picturesLibrary: 'photos',
  graphicsCaptureProgrammatic: 'screen', graphicsCaptureWithoutBorder: 'screen', documentsLibrary: 'files', broadFileSystemAccess: 'files', downloadsFolder: 'files', bluetoothSync: 'nearby',
};
const READ_STORE = String.raw`
$o=@(); $r='HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore'
foreach($c in Get-ChildItem $r){ foreach($p in @(Get-ChildItem $c.PSPath)+@(Get-ChildItem (Join-Path $c.PSPath 'NonPackaged'))){ if($p.PSChildName -eq 'NonPackaged'){continue}
$n={param($v) $x=$p.GetValue($v); if($x -is [byte[]] -and $x.Length -ge 8){[string][BitConverter]::ToInt64($x,0)}elseif($null -ne $x){[string]$x}else{'0'}}
$o+=[pscustomobject]@{c=$c.PSChildName;p=$p.PSChildName;v=[string]$p.GetValue('Value');a=(& $n 'LastUsedTimeStart');z=(& $n 'LastUsedTimeStop')} } }
ConvertTo-Json -InputObject $o -Compress`;

/** Windows counts time in units of 100 nanoseconds since the year 1601. */
export const fromFileTime = value => (value === '0' ? 0 : Number((BigInt(value) - 116444736000000000n) / 10000n));

export function parseStore(json) {
  return array(parse(json)).filter(e => CAPABILITIES[e.c]).map(e => {
    const id = e.p.includes('#') ? e.p.replaceAll('#', '\\') : e.p; // desktop programs are stored as C:#Folder#program.exe
    return { id, name: path.win32.basename(id, '.exe'), data: CAPABILITIES[e.c], allowed: e.v === 'Allow', start: fromFileTime(e.a), stop: fromFileTime(e.z) };
  });
}
const store = () => parseStore(powershell(READ_STORE, { timeout: 60000 }));
const allowed = () => store().filter(e => e.allowed);

// Windows keeps the network use of each program. The figures are estimates made by Windows itself.
const READ_TRAFFIC = String.raw`
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Networking.Connectivity.NetworkInformation,Windows.Networking.Connectivity,ContentType=WindowsRuntime]
$null=[Windows.Networking.Connectivity.AttributedNetworkUsage,Windows.Networking.Connectivity,ContentType=WindowsRuntime]
$as=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1'})[0].MakeGenericMethod([System.Collections.Generic.IReadOnlyList[Windows.Networking.Connectivity.AttributedNetworkUsage]])
$s=New-Object Windows.Networking.Connectivity.NetworkUsageStates; $s.Roaming='DoNotCare'; $s.Shared='DoNotCare'; $o=@()
foreach($p in [Windows.Networking.Connectivity.NetworkInformation]::GetConnectionProfiles()){ $t=$as.Invoke($null,@($p.GetAttributedNetworkUsageAsync([DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:CE_SINCE),[DateTimeOffset]::Now,$s))); if($t.Wait(20000)){ foreach($u in $t.Result){ $o+=[pscustomobject]@{id=$u.AttributionId;name=$u.AttributionName;sent=[string]$u.BytesSent;received=[string]$u.BytesReceived} } } }
ConvertTo-Json -InputObject $o -Compress`;

export function parseTraffic(json) {
  const rows = parse(json);
  if (!rows) return null; // not available on this computer
  const total = new Map();
  for (const r of array(rows)) {
    const id = r.id || 'Windows';
    const sum = total.get(id) || { id, name: r.name || path.win32.basename(id, '.exe'), sent: 0, received: 0 };
    sum.sent += Number(r.sent) || 0;
    sum.received += Number(r.received) || 0;
    total.set(id, sum);
  }
  return [...total.values()];
}
function history(since) {
  const uses = store().filter(e => e.start >= since).map(e => ({ id: e.id, name: e.name, data: e.data, first: e.start, last: e.stop || Date.now(), times: 1 }));
  return { uses, traffic: parseTraffic(powershell(READ_TRAFFIC, { timeout: 120000, env: { CE_SINCE: String(since) } })) };
}

// ---------- what is happening now ----------

const READ_NOW = String.raw`
Add-Type 'using System;using System.Runtime.InteropServices;public static class CeIdle{[StructLayout(LayoutKind.Sequential)]struct I{public uint s;public uint t;}[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref I i);public static uint Ms(){I i=new I();i.s=8;return GetLastInputInfo(ref i)?unchecked((uint)Environment.TickCount-i.t):0;}}'
$q=@{};Get-Process|ForEach-Object{$q[[int]$_.Id]=$_}
$c=@(Get-NetTCPConnection -State Established|ForEach-Object{$z=$q[[int]$_.OwningProcess];[pscustomobject]@{pid=[int]$_.OwningProcess;name=$z.ProcessName;path=$z.Path;address=$_.RemoteAddress}})
@{idle=[CeIdle]::Ms()/1000;peers=$c}|ConvertTo-Json -Depth 3 -Compress`;
function sample() {
  const now = parse(powershell(READ_NOW)) || {};
  // Windows remembers only the latest use of each sensor, so the watch looks again and again and keeps every new start time.
  const live = store().filter(e => e.start && !e.stop).map(e => ({ path: e.id, name: e.name, data: e.data, start: e.start }));
  return { idle: now.idle ?? null, traffic: null, peers: array(now.peers).filter(p => !/^(127\.|::1$|fe80:)/i.test(p.address)), live };
}

const isSystem = file => /^[a-z]:\\windows\\/i.test(file || '');
const rootOf = file => file;

export const windows = { name: 'Windows', every: 60, apps, facts, allowed, history, sample, rootOf, isSystem };
