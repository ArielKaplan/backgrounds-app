# CI smoke test: starts the built app on a real Windows desktop and checks that the wallpaper window is attached
# behind the desktop icons, that WebView2 is rendering in it, and that it survives an Explorer restart.
param([string]$AppDir = "$PSScriptRoot\..\windows\build\Backgrounds", [string]$Shots = "$PSScriptRoot\..\..\smoke")
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Shots | Out-Null
$fail = 0
function Check($cond, $msg) { if ($cond) { Write-Host "  ok   $msg" } else { Write-Host "  FAIL $msg"; $script:fail++ } }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class W {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, P p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  public static IntPtr GetParent(IntPtr h) { return GetAncestor(h, 1); }  // real parent (GetParent gives the owner of popups)
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, IntPtr t);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtr")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public static string Text(IntPtr h) { var s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
  public static string Cls(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  public static List<IntPtr> Hosts() {
    var res = new List<IntPtr>();
    // our wallpaper windows are children of Progman / a WorkerW, so search all descendants of top-level windows
    EnumWindows((t, l) => { if (Text(t) == "Backgrounds wallpaper") res.Add(t);
      EnumChildWindows(t, (c, l2) => { if (Text(c) == "Backgrounds wallpaper") res.Add(c); return true; }, IntPtr.Zero); return true; }, IntPtr.Zero);
    return res;
  }
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  public static int VisibleKids(IntPtr h) {   // direct children that are visible (the WebView2 host windows)
    int n = 0; for (IntPtr c = GetWindow(h, 5); c != IntPtr.Zero; c = GetWindow(c, 2)) if (IsWindowVisible(c)) n++; return n;
  }
  public static List<string> Children(IntPtr h) {
    var res = new List<string>();
    EnumChildWindows(h, (c, l) => { res.Add(Cls(c)); return true; }, IntPtr.Zero);
    return res;
  }
}
"@

function Shot($name) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try { $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size) } catch { Write-Host "  (screenshot failed: $_)" }
  $bmp.Save("$Shots\$name.png"); $g.Dispose(); $bmp.Dispose()
}

function Describe-Hosts {
  $hosts = [W]::Hosts()
  foreach ($h in $hosts) {
    $p = [W]::GetParent($h); $r = New-Object W+RECT; [void][W]::GetWindowRect($h, [ref]$r)
    $ex = [W]::GetWindowLongPtr($h, -20).ToInt64()
    Write-Host ("  host {0}: parent={1} visible={2} rect={3},{4},{5},{6} layered={7} children={8}" -f $h, [W]::Cls($p), [W]::IsWindowVisible($h), $r.L, $r.T, $r.R, $r.B, (($ex -band 0x80000) -ne 0), (([W]::Children($h) | Select-Object -Unique) -join ','))
  }
  return ,$hosts
}

$os = [Environment]::OSVersion.Version
$progman = [W]::FindWindow("Progman", [IntPtr]::Zero)
$raised = (([W]::GetWindowLongPtr($progman, -20).ToInt64()) -band 0x00200000) -ne 0
Write-Host "Windows $os, explorer running: $([bool](Get-Process explorer -ErrorAction SilentlyContinue)), progman=$progman raised=$raised"
Write-Host "WebView2: $((Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue).pv)"

$exe = Join-Path (Resolve-Path $AppDir) 'Backgrounds.exe'
$proc = Start-Process $exe -PassThru
Start-Sleep 20
Check (!$proc.HasExited) 'app is running'
Check (Test-Path "$env:USERPROFILE\Pictures\Backgrounds\Aquarium\index.html") 'built-in wallpapers copied to Pictures\Backgrounds'
Check (Test-Path "$env:APPDATA\Backgrounds\config.json") 'config.json written'

$hosts = Describe-Hosts
Check ($hosts.Count -ge 1) "wallpaper window(s) exist ($($hosts.Count))"
if ($hosts.Count -ge 1) {
  $h = $hosts[0]; $pcls = [W]::Cls([W]::GetParent($h))
  Check ($pcls -eq 'WorkerW' -or $pcls -eq 'Progman') "attached behind the icons (parent $pcls)"
  if ($raised) { Check ($pcls -eq 'Progman') 'raised desktop: child of Progman' }
  $kids = [W]::Children($h)
  Check (($kids | Where-Object { $_ -like 'Chrome_*' }).Count -ge 1) 'WebView2 is rendering inside it'
  $r = New-Object W+RECT; [void][W]::GetWindowRect($h, [ref]$r)
  $s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  Check ($r.L -eq $s.Left -and $r.T -eq $s.Top -and ($r.R - $r.L) -eq $s.Width -and ($r.B - $r.T) -eq $s.Height) "covers the screen ($($s.Width)x$($s.Height))"
}
$settings = Get-Process -Id $proc.Id | Select-Object -ExpandProperty MainWindowTitle
Check ($settings -eq 'Backgrounds') "settings window opened on first launch (title '$settings')"
Shot 'windows-1-first-launch'

# Second launch: must not start another copy.
$second = Start-Process $exe -PassThru
Start-Sleep 5
Check ($second.HasExited) 'second launch exits (single instance)'

# Show the bare desktop
(New-Object -ComObject Shell.Application).MinimizeAll()
Start-Sleep 5
Shot 'windows-2-desktop'

# Explorer restart: wallpaper must come back by itself.
Write-Host 'restarting Explorer...'
Stop-Process -Name explorer -Force
Start-Sleep 4
if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe }
Start-Sleep 20
$hosts = Describe-Hosts
Check ($hosts.Count -ge 1) 'wallpaper re-attached after Explorer restart'
if ($hosts.Count -ge 1) {
  $pcls = [W]::Cls([W]::GetParent($hosts[0]))
  Check ($pcls -eq 'WorkerW' -or $pcls -eq 'Progman') "re-attached behind the icons (parent $pcls)"
  Check ((([W]::Children($hosts[0])) | Where-Object { $_ -like 'Chrome_*' }).Count -ge 1) 'WebView2 rendering again'
}
(New-Object -ComObject Shell.Application).MinimizeAll()
Start-Sleep 3
Shot 'windows-3-after-explorer-restart'
Check (!$proc.HasExited) 'app still running'

# Pause when covered: a maximized window hides the wallpaper, so the WebView should stop rendering.
$hosts = [W]::Hosts()
if ($hosts.Count -ge 1) {
  $h = $hosts[0]
  Check ([W]::VisibleKids($h) -ge 1) 'web view visible before covering'
  $np = Start-Process notepad.exe -WindowStyle Maximized -PassThru
  Start-Sleep 5
  Shot 'windows-4-covered'
  Check ([W]::VisibleKids($h) -eq 0) 'web view paused while a maximized window covers it'
  Stop-Process -Id $np.Id -Force -ErrorAction SilentlyContinue
  Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep 4
  Check ([W]::VisibleKids($h) -ge 1) 'web view resumes when uncovered'
}

# Settings written the way the settings page writes them reach the wallpaper: Old Terminal in green.
Stop-Process -Id $proc.Id -Force; Start-Sleep 2
$cfgPath = "$env:APPDATA\Backgrounds\config.json"
$cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
$cfg.settings.wallpaper = 'Old Terminal'
$params = [pscustomobject]@{ 'Old Terminal' = [pscustomobject]@{ values = [pscustomobject]@{ color = 'green' }; hash = 'color=green' } }
$cfg.settings | Add-Member -NotePropertyName params -NotePropertyValue $params -Force
$cfg | ConvertTo-Json -Depth 20 | Set-Content $cfgPath -Encoding UTF8
$proc = Start-Process $exe -PassThru
Start-Sleep 20
Check (!$proc.HasExited) 'app restarts with edited settings'
Check ((Get-Content $cfgPath -Raw) -match 'color=green') 'settings kept after restart'
(New-Object -ComObject Shell.Application).MinimizeAll()
Start-Sleep 3
Shot 'windows-5-terminal-green'

# React to the mouse: a test page turns green when the pointer moves over the desktop, blue on a click and red when
# it leaves. The pointer really moves; the colour is read from the screen.
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class M {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X, Y; }
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  public static string Under() {      // the window under the pointer and its parents
    PT p; GetCursorPos(out p); string res = p.X + "," + p.Y + ":"; IntPtr root = GetAncestor(WindowFromPoint(p), 2);
    for (IntPtr h = WindowFromPoint(p); h != IntPtr.Zero; h = h == root ? IntPtr.Zero : GetAncestor(h, 1)) {
      var c = new System.Text.StringBuilder(200); GetClassName(h, c, 200); var t = new System.Text.StringBuilder(200); GetWindowText(h, t, 200);
      uint pid; GetWindowThreadProcessId(h, out pid); string n = "?"; try { n = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { }
      res += " < " + c + " '" + t + "' (" + n + ")";
    }
    return res;
  }
}
"@
$mt = "$env:USERPROFILE\Pictures\Backgrounds\MouseTest"
New-Item -ItemType Directory -Force $mt | Out-Null
@'
<!DOCTYPE html><html><head><script type="application/json" id="wallpaper-settings">
{"name": "MouseTest", "mouse": "Changes colour.", "params": []}
</script></head><body style="background:#000"><script>
window.wallpaperMouse = (type, x, y) => { document.body.style.background = type === 'down' ? '#00f' : type === 'leave' ? '#f00' : Math.abs(x - 0.6) < 0.02 && Math.abs(y - 0.6) < 0.02 ? '#0f0' : '#ff0'; };
</script></body></html>
'@ | Set-Content "$mt\index.html" -Encoding UTF8
$scr = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
function Move-Mouse($fx, $fy) {
  for ($i = 5; $i -ge 0; $i--) { [void][M]::SetCursorPos([int]($scr.Width * $fx) - 6 * $i, [int]($scr.Height * $fy)); Start-Sleep -Milliseconds 60 }
}
function Page-Colour($name) {
  Start-Sleep 1; Shot "windows-mouse-$name"
  $bmp = New-Object System.Drawing.Bitmap "$((Resolve-Path $Shots).Path)\windows-mouse-$name.png"
  $v = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $c = $bmp.GetPixel([int]($scr.Width * 0.75) - $v.Left, [int]($scr.Height * 0.75) - $v.Top); $bmp.Dispose()
  $r = $c.R -gt 150; $g = $c.G -gt 150; $b = $c.B -gt 150
  if ($r -and $g) { 'yellow' } elseif ($r) { 'red' } elseif ($g) { 'green' } elseif ($b) { 'blue' } else { 'black' }
}
# GitHub's newer Windows machines come with this dialog open (it can't be minimized): the app is rightly silent over it.
Get-Process SystemPropertiesPerformance -ErrorAction SilentlyContinue | Stop-Process -Force
foreach ($on in $false, $true) {
  Stop-Process -Id $proc.Id -Force; Start-Sleep 2
  $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
  $cfg.settings.wallpaper = 'MouseTest'
  $cfg.settings | Add-Member -NotePropertyName mouseReactions -NotePropertyValue $on -Force
  $cfg | ConvertTo-Json -Depth 20 | Set-Content $cfgPath -Encoding UTF8
  $proc = Start-Process $exe -PassThru
  Start-Sleep 15
  (New-Object -ComObject Shell.Application).MinimizeAll()
  Start-Sleep 2
  Move-Mouse 0.6 0.6
  $under = [M]::Under(); Check ($under -match '(Progman|WorkerW) .*\(explorer\)$') "the pointer is over the desktop ($under)"
  if (-not $on) { $c = Page-Colour 'off'; Check ($c -eq 'black') "mouse reactions off: the page hears nothing ($c)"; continue }
  $c = Page-Colour 'move'; Check ($c -eq 'green') "mouse reactions on: the page follows the pointer ($c)"
  if ($c -ne 'green') {      # what is in the way? (the picture can be read back from the log)
    Write-Host "  pointer over $([M]::Under())"
    foreach ($h in (Describe-Hosts)) { Write-Host "  web view visible: $([W]::VisibleKids($h))" }
    Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { Write-Host "  window '$($_.MainWindowTitle)' ($($_.ProcessName))" }
    $big = New-Object System.Drawing.Bitmap "$((Resolve-Path $Shots).Path)\windows-mouse-move.png"
    $small = New-Object System.Drawing.Bitmap $big, 640, ([int](640 * $big.Height / $big.Width)); $ms = New-Object System.IO.MemoryStream
    $small.Save($ms, [System.Drawing.Imaging.ImageFormat]::Jpeg); Write-Host "  SHOT $([Convert]::ToBase64String($ms.ToArray()))"
    $big.Dispose(); $small.Dispose()
  }
  [M]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [M]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
  $c = Page-Colour 'click'; Check ($c -eq 'blue') "a click on the desktop reaches the page ($c)"
  Move-Mouse 0.6 0.6
  [void][M]::SetCursorPos([int]($scr.Width * 0.6), $scr.Height - 10)
  $c = Page-Colour 'taskbar'; Check ($c -eq 'red') "over the taskbar the pointer has left ($c)"
}
Remove-Item $mt -Recurse -Force

Write-Host '--- log.txt'
Get-Content "$env:LOCALAPPDATA\Backgrounds\log.txt" -ErrorAction SilentlyContinue | Write-Host
Copy-Item "$env:LOCALAPPDATA\Backgrounds\log.txt" $Shots -ErrorAction SilentlyContinue
Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
if ($fail) { Write-Host "$fail FAILED"; exit 1 } else { Write-Host 'all passed' }
