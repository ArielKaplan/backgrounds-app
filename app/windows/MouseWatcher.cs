using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using static Backgrounds.Native;

namespace Backgrounds
{
    /// "React to the mouse" (off by default): tells the wallpaper under the pointer where it is and when it is clicked.
    /// It only looks at the pointer (no hooks), so icons and windows get every click as before.
    /// Pages that react define `wallpaperMouse(type, x, y)` ('move' / 'down' / 'leave', x and y from 0 to 1) and have
    /// a "mouse" entry in their settings block.
    sealed class MouseWatcher
    {
        const int Fast = 33, Slow = 120;         // ms between looks: while moving / after resting for a few seconds
        readonly Timer timer = new Timer { Interval = Fast };
        readonly Func<IEnumerable<WallpaperHost>> hosts;
        WallpaperHost current;                   // the one that was told last
        POINT last = new POINT { X = int.MinValue };
        int resting;
        bool wasDown;

        public MouseWatcher(Func<IEnumerable<WallpaperHost>> hosts)
        {
            this.hosts = hosts;
            timer.Tick += (s, e) => Look();
        }

        public void Set(bool on)
        {
            if (on == timer.Enabled) return;
            if (on) { GetAsyncKeyState(Button); wasDown = true; resting = 0; timer.Interval = Fast; timer.Start(); }
            else { timer.Stop(); Leave(); }
            Log.Write("mouse reactions " + (on ? "on" : "off"));
        }

        static int Button => GetSystemMetrics(23 /* SM_SWAPBUTTON */) != 0 ? 2 : 1;      // the physical "main" button

        void Look()
        {
            if (!GetCursorPos(out var p)) return;            // e.g. on the lock screen
            short key = GetAsyncKeyState(Button);            // high bit: down now; low bit: pressed since the last look
            bool down = (key & 0x8000) != 0, clicked = !wasDown && (down || (key & 1) != 0);
            wasDown = down;
            bool moved = p.X != last.X || p.Y != last.Y;
            last = p;
            if (!moved && !clicked)
            {
                if (++resting == 90) timer.Interval = Slow;
                return;
            }
            resting = 0;
            if (timer.Interval != Fast) timer.Interval = Fast;

            var host = hosts().FirstOrDefault(h => h.Bounds.Contains(p.X, p.Y));
            if (host == null || !host.ReactsToMouse || !OverDesktop(p)) { Leave(); return; }
            if (host != current) { Leave(); current = host; }
            host.Mouse(clicked ? "down" : "move", (p.X - host.Bounds.Left) / (double)host.Bounds.Width, (p.Y - host.Bounds.Top) / (double)host.Bounds.Height);
        }

        void Leave()
        {
            current?.Mouse("leave", 0, 0);
            current = null;
        }

        /// Is the desktop itself (or one of its icons) under the pointer, rather than a window or the taskbar?
        static bool OverDesktop(POINT p)
        {
            string cls = ClassName(GetAncestor(WindowFromPoint(p), 2 /* GA_ROOT */));
            return cls == "Progman" || cls == "WorkerW";
        }

        [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
        [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
        [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    }
}
