using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

namespace MaterialBoardHelper
{
    class Program
    {
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out POINT lpPoint);

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        private static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref uint lpdwSize);

        [DllImport("kernel32.dll")]
        private static extern bool CloseHandle(IntPtr hObject);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        private struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        private const int VK_LBUTTON = 0x01;
        private const uint MONITOR_DEFAULTTONEAREST = 2;

        private const int GWL_STYLE = -16;
        private const int GWL_EXSTYLE = -20;
        private const int WS_CAPTION = 0x00C00000;
        private const int WS_THICKFRAME = 0x00040000;
        private const int WS_BORDER = 0x00800000;
        private const int WS_DLGFRAME = 0x00400000;
        private const int WS_SYSMENU = 0x00080000;
        private const int WS_MINIMIZEBOX = 0x00020000;
        private const int WS_MAXIMIZEBOX = 0x00010000;
        private const int WS_POPUP = unchecked((int)0x80000000);
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        private const uint KEYEVENTF_KEYUP = 0x0002;
        private const byte VK_SHIFT = 0x10;
        private const byte VK_CONTROL = 0x11;
        private const byte VK_MENU = 0x12; // Alt
        private const byte VK_C = 0x43;

        private static readonly HashSet<string> AllBrowsers = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "msedge", "chrome", "brave", "vivaldi", "arc", "opera", "chromium", "firefox"
        };

        private static readonly Regex UrlLikeRegex = new Regex(
            @"^(https?://|file://|edge://|chrome://|[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/:?#].*)?$|localhost(:\d+)?([/?#].*)?$|127\.0\.0\.1(:\d+)?([/?#].*)?$)",
            RegexOptions.IgnoreCase | RegexOptions.Compiled
        );

        [STAThread]
        public static void Main(string[] args)
        {
            Console.InputEncoding = new UTF8Encoding(false);
            Console.OutputEncoding = new UTF8Encoding(false);

            string line;
            while ((line = Console.ReadLine()) != null)
            {
                line = line.Trim('\uFEFF', ' ', '\t', '\r', '\n');
                if (line.Length == 0) continue;

                try
                {
                    if (line == "EXIT")
                    {
                        break;
                    }
                    else if (line == "PING")
                    {
                        Console.WriteLine("{\"ok\":true,\"pong\":true}");
                        Console.Out.Flush();
                    }
                    else if (line.StartsWith("GET_ACTIVE_BROWSER"))
                    {
                        uint ownPid = 0;
                        string[] parts = line.Split('|');
                        if (parts.Length > 1)
                        {
                            uint.TryParse(parts[1], out ownPid);
                        }
                        HandleGetActiveBrowser(ownPid);
                    }
                    else if (line == "SEND_CTRL_C")
                    {
                        HandleSendCtrlC();
                    }
                    else if (line.StartsWith("MAKE_BORDERLESS"))
                    {
                        string[] parts = line.Split('|');
                        long hwndVal = 0;
                        if (parts.Length > 1 && long.TryParse(parts[1], out hwndVal) && hwndVal != 0)
                        {
                            HandleMakeBorderless(new IntPtr(hwndVal));
                        }
                        else
                        {
                            Console.WriteLine("{\"ok\":false,\"error\":\"invalid_hwnd\"}");
                            Console.Out.Flush();
                        }
                    }
                    else if (line.StartsWith("START_NATIVE_DRAG"))
                    {
                        string[] parts = line.Split('|');
                        long hwndVal = 0;
                        if (parts.Length > 1 && long.TryParse(parts[1], out hwndVal) && hwndVal != 0)
                        {
                            HandleStartNativeDrag(new IntPtr(hwndVal));
                        }
                        else
                        {
                            Console.WriteLine("{\"ok\":false,\"moved\":false,\"error\":\"invalid_hwnd\"}");
                            Console.Out.Flush();
                        }
                    }
                    else
                    {
                        Console.WriteLine("{\"ok\":false,\"error\":\"unknown_command\"}");
                        Console.Out.Flush();
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine("{\"ok\":false,\"error\":\"" + EscapeJson(ex.Message) + "\"}");
                    Console.Out.Flush();
                }
            }
        }

        private static void HandleStartNativeDrag(IntPtr hwnd)
        {
            POINT startPt;
            if (!GetCursorPos(out startPt))
            {
                Console.WriteLine("{\"ok\":false,\"moved\":false}");
                Console.Out.Flush();
                return;
            }

            RECT startRect;
            if (!GetWindowRect(hwnd, out startRect))
            {
                Console.WriteLine("{\"ok\":false,\"moved\":false}");
                Console.Out.Flush();
                return;
            }

            int winW = startRect.Right - startRect.Left;
            int winH = startRect.Bottom - startRect.Top;
            int topClipPx = Math.Max(0, winH - winW); // Matches BALL_TOP_CLIP * dpi automatically
            int insetX = Math.Max(0, winW / 4);       // ORB_INSET = 28 = 112 / 4, scales with any DPI
            int insetTop = topClipPx + insetX;
            int insetBottom = insetX;
            int offsetX = startPt.X - startRect.Left;
            int offsetY = startPt.Y - startRect.Top;

            bool moved = false;
            int lastX = startRect.Left;
            int lastY = startRect.Top;
            RECT lastWork = new RECT();
            bool hasWork = false;

            // Keep dragging while physical left mouse button is held down
            while ((GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0)
            {
                POINT curPt;
                if (!GetCursorPos(out curPt)) break;

                if (!moved && (Math.Abs(curPt.X - startPt.X) > 3 || Math.Abs(curPt.Y - startPt.Y) > 3))
                {
                    moved = true;
                }

                if (moved)
                {
                    int nx = curPt.X - offsetX;
                    int ny = curPt.Y - offsetY;

                    IntPtr hMon = MonitorFromPoint(curPt, MONITOR_DEFAULTTONEAREST);
                    MONITORINFO mi = new MONITORINFO();
                    mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                    if (GetMonitorInfo(hMon, ref mi))
                    {
                        lastWork = mi.rcWork;
                        hasWork = true;
                        int minX = mi.rcWork.Left - insetX + 4;
                        int maxX = mi.rcWork.Right - winW + insetX - 4;
                        int minY = mi.rcWork.Top - insetTop + 4;
                        int maxY = mi.rcWork.Bottom - winH + insetBottom - 4;
                        if (nx < minX) nx = minX;
                        if (nx > maxX) nx = maxX;
                        if (ny < minY) ny = minY;
                        if (ny > maxY) ny = maxY;
                    }

                    if (nx != lastX || ny != lastY)
                    {
                        // SWP_NOSIZE guarantees the transparent window can NEVER resize on DPI scaling
                        SetWindowPos(hwnd, IntPtr.Zero, nx, ny, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
                        lastX = nx;
                        lastY = ny;
                    }
                }

                Thread.Sleep(8);
            }

            // Subtle left/right edge snap on release
            if (moved && hasWork)
            {
                int orbLeft = lastX + insetX;
                int orbRight = lastX + winW - insetX;
                int snapX = lastX;
                if (orbLeft - lastWork.Left < 28)
                {
                    snapX = lastWork.Left + 12 - insetX;
                }
                else if (lastWork.Right - orbRight < 28)
                {
                    snapX = lastWork.Right - winW + insetX - 12;
                }
                if (snapX != lastX)
                {
                    SetWindowPos(hwnd, IntPtr.Zero, snapX, lastY, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
                }
            }

            Console.WriteLine("{\"ok\":true,\"moved\":" + (moved ? "true" : "false") + "}");
            Console.Out.Flush();
        }

        private static void HandleMakeBorderless(IntPtr hwnd)
        {
            int style = GetWindowLong(hwnd, GWL_STYLE);
            int removeMask = WS_CAPTION | WS_THICKFRAME | WS_BORDER | WS_DLGFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
            int newStyle = (style & ~removeMask) | WS_POPUP;
            SetWindowLong(hwnd, GWL_STYLE, newStyle);
            SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
            Console.WriteLine("{\"ok\":true}");
            Console.Out.Flush();
        }

        private static void HandleSendCtrlC()
        {
            keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            keybd_event(VK_SHIFT, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            Thread.Sleep(25);

            keybd_event(VK_CONTROL, 0, 0, UIntPtr.Zero);
            Thread.Sleep(15);
            keybd_event(VK_C, 0, 0, UIntPtr.Zero);
            Thread.Sleep(20);
            keybd_event(VK_C, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            Thread.Sleep(15);
            keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);

            Thread.Sleep(90);

            Console.WriteLine("{\"ok\":true}");
            Console.Out.Flush();
        }

        private static void HandleGetActiveBrowser(uint ownPid)
        {
            IntPtr targetHwnd = IntPtr.Zero;
            string targetApp = "";
            string targetTitle = "";

            IntPtr fg = GetForegroundWindow();
            if (IsCandidateWindow(fg, ownPid))
            {
                string fgApp = GetProcessName(fg);
                string fgTitle = GetTitle(fg);
                if (AllBrowsers.Contains(fgApp))
                {
                    targetHwnd = fg;
                    targetApp = fgApp;
                    targetTitle = fgTitle;
                }
            }

            if (targetHwnd == IntPtr.Zero)
            {
                IntPtr fallbackHwnd = IntPtr.Zero;
                string fallbackApp = "";
                string fallbackTitle = "";

                EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
                {
                    if (!IsCandidateWindow(hWnd, ownPid)) return true;
                    string app = GetProcessName(hWnd);
                    string title = GetTitle(hWnd);
                    if (title.Length == 0) return true;

                    if (fallbackHwnd == IntPtr.Zero && app != "explorer" && app != "textinputhost")
                    {
                        fallbackHwnd = hWnd;
                        fallbackApp = app;
                        fallbackTitle = title;
                    }

                    if (AllBrowsers.Contains(app))
                    {
                        targetHwnd = hWnd;
                        targetApp = app;
                        targetTitle = title;
                        return false; // Stop at topmost visible browser
                    }
                    return true;
                }, IntPtr.Zero);

                if (targetHwnd == IntPtr.Zero && fallbackHwnd != IntPtr.Zero)
                {
                    targetHwnd = fallbackHwnd;
                    targetApp = fallbackApp;
                    targetTitle = fallbackTitle;
                }
            }

            string url = "";
            if (targetHwnd != IntPtr.Zero && AllBrowsers.Contains(targetApp))
            {
                url = TryReadAddressBarUrl(targetHwnd);
            }

            string cleanTitle = CleanBrowserTitle(targetTitle);

            string json = "{"
                + "\"ok\":true,"
                + "\"app\":\"" + EscapeJson(targetApp) + "\","
                + "\"title\":\"" + EscapeJson(cleanTitle) + "\","
                + "\"url\":\"" + EscapeJson(url) + "\""
                + "}";
            Console.WriteLine(json);
            Console.Out.Flush();
        }

        private static bool IsCandidateWindow(IntPtr hwnd, uint ownPid)
        {
            if (hwnd == IntPtr.Zero) return false;
            if (!IsWindowVisible(hwnd)) return false;
            if (IsIconic(hwnd)) return false;

            int exStyle = GetWindowLong(hwnd, GWL_EXSTYLE);
            if ((exStyle & WS_EX_TOOLWINDOW) != 0) return false;

            RECT rect;
            if (!GetWindowRect(hwnd, out rect)) return false;
            if (rect.Right - rect.Left < 200 || rect.Bottom - rect.Top < 120) return false;

            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == 0 || (ownPid != 0 && pid == ownPid)) return false;

            string title = GetTitle(hwnd);
            if (title.Length == 0) return false;

            return true;
        }

        private static string GetTitle(IntPtr hwnd)
        {
            int len = GetWindowTextLength(hwnd);
            if (len <= 0) return "";
            StringBuilder sb = new StringBuilder(len + 1);
            GetWindowText(hwnd, sb, sb.Capacity);
            return sb.ToString().Trim();
        }

        private static string GetProcessName(IntPtr hwnd)
        {
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == 0) return "";

            IntPtr hProc = IntPtr.Zero;
            try
            {
                hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
                if (hProc != IntPtr.Zero)
                {
                    StringBuilder sb = new StringBuilder(1024);
                    uint size = (uint)sb.Capacity;
                    if (QueryFullProcessImageName(hProc, 0, sb, ref size))
                    {
                        string name = Path.GetFileNameWithoutExtension(sb.ToString());
                        if (!string.IsNullOrEmpty(name)) return name.ToLowerInvariant();
                    }
                }
            }
            catch { }
            finally
            {
                if (hProc != IntPtr.Zero) CloseHandle(hProc);
            }

            try
            {
                Process p = Process.GetProcessById((int)pid);
                return p.ProcessName.ToLowerInvariant();
            }
            catch
            {
                return "";
            }
        }

        private struct NodeDepth
        {
            public AutomationElement Element;
            public int Depth;
            public NodeDepth(AutomationElement el, int d) { Element = el; Depth = d; }
        }

        private static string TryReadAddressBarUrl(IntPtr hwnd)
        {
            try
            {
                AutomationElement root = AutomationElement.FromHandle(hwnd);
                if (root == null) return "";

                // Fast direct lookup for known Edge / Chrome / Firefox address bars
                // Note: check ControlType.Edit + Name/AutomationId so we don't hit unrelated elements
                string[] ids = new string[] { "view_1017", "view_1022", "addressEditBox", "urlbar-input" };
                for (int i = 0; i < ids.Length; i++)
                {
                    try
                    {
                        Condition c = new AndCondition(
                            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit),
                            new PropertyCondition(AutomationElement.AutomationIdProperty, ids[i])
                        );
                        AutomationElement el = root.FindFirst(TreeScope.Descendants, c);
                        if (el != null)
                        {
                            string u = ExtractUrlFromElement(el);
                            if (u.Length > 0) return u;
                        }
                    }
                    catch { }
                }

                string[] names = new string[] { "地址和搜索栏", "Address and search bar" };
                for (int i = 0; i < names.Length; i++)
                {
                    try
                    {
                        Condition c = new AndCondition(
                            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit),
                            new PropertyCondition(AutomationElement.NameProperty, names[i])
                        );
                        AutomationElement el = root.FindFirst(TreeScope.Descendants, c);
                        if (el != null)
                        {
                            string u = ExtractUrlFromElement(el);
                            if (u.Length > 0) return u;
                        }
                    }
                    catch { }
                }

                // Fallback: FindAll Edit controls matching URL pattern
                try
                {
                    Condition editCond = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit);
                    AutomationElementCollection edits = root.FindAll(TreeScope.Descendants, editCond);
                    for (int i = 0; i < edits.Count; i++)
                    {
                        string u = ExtractUrlFromElement(edits[i]);
                        if (u.Length > 0) return u;
                    }
                }
                catch { }

                return "";
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("UIA_ERR: " + ex.Message);
                return "";
            }
        }

        private static string ExtractUrlFromElement(AutomationElement el)
        {
            try
            {
                object vpObj;
                if (el.TryGetCurrentPattern(ValuePattern.Pattern, out vpObj))
                {
                    ValuePattern vp = vpObj as ValuePattern;
                    if (vp != null)
                    {
                        string val = (vp.Current.Value ?? "").Trim();
                        return NormalizeUrl(val);
                    }
                }
            }
            catch { }
            return "";
        }

        private static string NormalizeUrl(string raw)
        {
            string s = raw.Trim();
            if (s.Length == 0 || s.Contains(" ") || s.Contains("\n")) return "";

            if (s.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                s.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                s.StartsWith("file://", StringComparison.OrdinalIgnoreCase) ||
                s.StartsWith("edge://", StringComparison.OrdinalIgnoreCase) ||
                s.StartsWith("chrome://", StringComparison.OrdinalIgnoreCase))
            {
                return s;
            }

            if (s.StartsWith("localhost", StringComparison.OrdinalIgnoreCase) ||
                s.StartsWith("127.0.0.1", StringComparison.OrdinalIgnoreCase))
            {
                return "http://" + s;
            }

            if (UrlLikeRegex.IsMatch(s))
            {
                return "https://" + s;
            }

            return "";
        }

        private static string CleanBrowserTitle(string title)
        {
            if (string.IsNullOrEmpty(title)) return "";
            string cleaned = title.Replace("\u200b", "").Replace("\u200c", "").Replace("\u200d", "").Trim();

            string[] suffixes = new string[]
            {
                " - 个人 - Microsoft Edge",
                " - Personal - Microsoft Edge",
                " - 工作 - Microsoft Edge",
                " - Work - Microsoft Edge",
                " - Microsoft Edge",
                " - Google Chrome",
                " - Mozilla Firefox",
                " - Brave",
                " - Vivaldi",
                " - Opera",
                " - 个人",
                " - Personal",
                " - 工作",
                " - Work"
            };

            for (int pass = 0; pass < 2; pass++)
            {
                foreach (string suffix in suffixes)
                {
                    int idx = cleaned.LastIndexOf(suffix, StringComparison.OrdinalIgnoreCase);
                    if (idx > 0 && idx + suffix.Length >= cleaned.Length - 2)
                    {
                        cleaned = cleaned.Substring(0, idx).Trim();
                    }
                }
                cleaned = Regex.Replace(cleaned, @"\s*(以及另外\s*\d+\s*个页面|和另外\s*\d+\s*个页面|and\s+\d+\s+more\s+pages?)$", "", RegexOptions.IgnoreCase).Trim();
            }

            return cleaned;
        }

        private static string EscapeJson(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            StringBuilder sb = new StringBuilder(s.Length + 8);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                switch (c)
                {
                    case '\\': sb.Append("\\\\"); break;
                    case '"': sb.Append("\\\""); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < ' ')
                        {
                            sb.Append("\\u");
                            sb.Append(((int)c).ToString("x4"));
                        }
                        else
                        {
                            sb.Append(c);
                        }
                        break;
                }
            }
            return sb.ToString();
        }
    }
}
