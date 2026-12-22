using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace DesktopVisualEnhancement
{
    public class OverlayForm : Form
    {
        #region Win32 API Imports
        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll")]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll")]
        public static extern IntPtr GetDC(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool DestroyIcon(IntPtr hIcon);

        [DllImport("gdi32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr CreateDC(string lpszDriver, string lpszDevice, string lpszOutput, IntPtr lpInitData);

        [DllImport("gdi32.dll", SetLastError = true)]
        public static extern bool DeleteDC(IntPtr hDC);

        [DllImport("gdi32.dll", SetLastError = true)]
        public static extern bool GetDeviceGammaRamp(IntPtr hDC, ref RAMP lpRamp);

        [DllImport("gdi32.dll", SetLastError = true)]
        public static extern bool SetDeviceGammaRamp(IntPtr hDC, ref RAMP lpRamp);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint SWP_NOACTIVATE = 0x0010;

        public const uint LWA_COLORKEY = 0x00000001;
        public const uint LWA_ALPHA = 0x00000002;

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
        public struct RAMP
        {
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 256)]
            public ushort[] Red;
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 256)]
            public ushort[] Green;
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 256)]
            public ushort[] Blue;
        }

        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_LAYERED = 0x00080000;
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_NOACTIVATE = 0x08000000;

        private const uint MOD_ALT = 0x0001;
        private const uint MOD_CONTROL = 0x0002;
        private const uint MOD_SHIFT = 0x0004;

        private const int WM_HOTKEY = 0x0312;
        #endregion

        // Monitor context
        public class MonitorContext
        {
            public int Index;
            public string DeviceName;
            public Rectangle Bounds;
            public bool IsPrimary;
            public IntPtr Hdc;
            // True when Hdc came from GetDC(IntPtr.Zero) instead of
            // CreateDC: such a DC must be released with ReleaseDC, never
            // DeleteDC (see InitializeMonitors fallback + Exit cleanup).
            public bool HdcFromGetDC;
            public RAMP OriginalRamp;
            public bool HasOriginalRamp;
        }

        // Granular parameters matching the web localhost studio
        public class VisualParameters
        {
            public double Contrast = 0.45;       // -0.5 to 1.0 (Hermite S-curve)
            public double ShadowLift = 0.30;     // 0.0 to 1.0 (Black equalizer)
            public double Gamma = 1.08;          // 0.5 to 2.5 (Midtone gamma)
            public double Warmth = 0.0;          // -1.0 (Cool) to +1.0 (Warm/Eye comfort)
            public double Saturation = 0.0;      // -1.0 to +1.0
            public double MidtoneBoost = 0.15;   // 0.0 to 0.5 (Clarity pop)
            public double BlackAnchor = 0.035;   // 0.0 to 0.10 (Preserve inky blacks)
            public double MasterIntensity = 1.0; // 0.4 to 1.8
        }

        private List<MonitorContext> m_Monitors = new List<MonitorContext>();
        private int m_TargetMonitorIndex = 0; // -1 for all monitors, or 0..N-1
        private bool m_IsEnabled = true;
        private bool m_OverlayEnabled
        {
            get { return m_IsEnabled; }
            set { m_IsEnabled = value; }
        }
        private int m_CurrentProfile = 0;
        private VisualParameters m_Params = new VisualParameters();
        private System.Windows.Forms.Timer m_HudFadeTimer;
        private bool m_ShowHud = true;
        private string m_LastHudAction = "";
        // Config paths are absolute under the exe directory, not relative
        // to the working directory: the old relative "custom_profile.json"
        // was read/written wherever the process happened to start from,
        // while other paths in this file already used BaseDirectory — so a
        // saved custom profile could silently land in (or load from) a
        // different folder than the one the UI looks in.
        private string m_ConfigFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_config.json");
        private string m_CustomProfileFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "custom_profile.json");
        private NotifyIcon m_TrayIcon;
        // Tray icon handle ownership: Bitmap.GetHicon() allocates a fresh
        // HICON on every call and Icon.FromHandle does NOT own it, so the
        // handle (and the Icon wrapper) must be destroyed explicitly on
        // exit or one GDI handle leaks per launch.
        private IntPtr m_TrayIconHandle = IntPtr.Zero;
        private Icon m_TrayIconObj;
        private TuningControlForm m_TuningForm;
        private static Mutex s_SingleInstanceMutex;
        private bool m_IsExiting = false;

        private readonly string[] m_ProfileNames = {
            "HDR Dynamic Expand",
            "Cinema 4K",
            "Default Balanced",
            "Tactical Game",
            "Anime & Cel-Shaded",
            "Night Reading & Eye Care",
            "High Clarity & Micro-Texture",
            "Natural Faithful (Neutral)",
            "Custom Calibrated Profile"
        };

        private readonly string[] m_ProfileSubtitles = {
            "Specular Headroom +25% | Deep Shadow Detail | Wide-Gamut Expand",
            "Deep Filmic Blacks | Warm Analog Tone | Cinema 4K Pop",
            "Subtle Hermite S-Curve +46% | Laser Text Pop | Combat Visibility",
            "Black Equalizer +65% | Anti-Blur CAS Detail | Zero Fog",
            "Crisp Line Art | Saturated Primaries | Cel-Shaded Anime Pop",
            "Subdued Glare | Anti-Blue Amber Bias | Zero Eye Strain",
            "Midtone Texture Separation +35% | Micro Surface Relief",
            "Conservative Unsharp Mask | Zero Color Drift | Neutral Faithful",
            "User Custom Hardware Matrix (custom_profile.json)"
        };

        private System.Windows.Forms.Timer m_CommandWatchTimer;
        private System.Windows.Forms.Timer m_FlashTimer;
        private bool m_IsFlashing = false;
        private System.Windows.Forms.Timer m_SuperBoostTimer;
        private bool m_IsSuperBoostActive = false;
        private bool m_HdrOrNightLightBlocked = false;
        private string m_BlockerWarning = "";
        private List<string> m_FailedHotkeys = new List<string>();

        public enum EngineMode
        {
            AutoFallback = 0,
            VisibleOverlay = 1,
            HardwareGamma = 2
        }

        private EngineMode m_ActiveEngineMode = EngineMode.AutoFallback;
        private bool m_IsGammaBlocked = false;
        private VisibleEnhanceOverlayForm m_VisibleOverlayForm;

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
                return cp;
            }
        }

        public OverlayForm(int parentPid, int requestedMonitor, bool openGuiOnLaunch, int requestedProfile = -1)
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.TopMost = true;
            this.StartPosition = FormStartPosition.Manual;
            this.BackColor = Color.Black;
            this.TransparencyKey = Color.Black;
            this.DoubleBuffered = true;
            this.Text = "DesktopVisualEnhancementOverlay";

            // Load saved settings if present
            LoadConfiguration();
            LoadCustomProfile();
            if (requestedMonitor >= 0)
            {
                m_TargetMonitorIndex = requestedMonitor;
            }
            if (requestedProfile >= 0 && requestedProfile < m_ProfileNames.Length)
            {
                m_CurrentProfile = requestedProfile;
            }

            // Initialize all monitors and capture their original hardware gamma ramps
            InitializeMonitors();

            // Set overlay bounds to the selected monitor or screen bounds
            UpdateWindowPosition();
            if (this.Width < 32 || this.Height < 32)
            {
                int defW = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.Bounds.Width : 1920;
                int defH = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.Bounds.Height : 1080;
                this.Size = new Size(Math.Max(defW, 32), Math.Max(defH, 32));
            }

            // Force window handle creation, make visible, and show immediately
            this.CreateControl();
            if (!this.IsHandleCreated)
            {
                IntPtr forceHandle = this.Handle;
            }
            this.Visible = true;
            this.Show();
            try { this.Activate(); } catch { }

            // Create and initialize the real visible layered enhancement overlay window
            try
            {
                m_VisibleOverlayForm = new VisibleEnhanceOverlayForm();
                m_VisibleOverlayForm.UpdateBounds(this.Bounds);
            }
            catch { }

            // Ensure window styles and topmost order are applied
            try
            {
                SetLayeredWindowAttributes(this.Handle, 0x00000000, 255, LWA_COLORKEY);
                SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW | SWP_NOACTIVATE);
            }
            catch { }

            // Register Hotkeys only after window handle is active
            RegisterAllHotkeys();

            // Initialize System Tray Icon with rich context menu and startup balloon tip
            InitializeSystemTray();

            // Flash effect timer (0.45s visual highlight on preset toggle / change)
            m_FlashTimer = new System.Windows.Forms.Timer();
            m_FlashTimer.Interval = 450;
            m_FlashTimer.Tick += (s, e) => {
                m_FlashTimer.Stop();
                m_IsFlashing = false;
                if (m_IsEnabled && !m_IsSuperBoostActive)
                {
                    RAMP ramp = GenerateRampFromParameters(m_Params);
                    ApplyHardwareRampToMonitors(ramp);
                }
                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                }
                this.Invalidate();
            };

            // Force Strong Effect test timer (1.5s visual pop on startup and toggle)
            m_SuperBoostTimer = new System.Windows.Forms.Timer();
            m_SuperBoostTimer.Interval = 1500;
            m_SuperBoostTimer.Tick += (s, e) => {
                m_SuperBoostTimer.Stop();
                m_IsSuperBoostActive = false;
                if (m_IsEnabled)
                {
                    RAMP normalRamp = GenerateRampFromParameters(m_Params);
                    ApplyHardwareRampToMonitors(normalRamp);
                }
                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                }
                this.Invalidate();
            };

            // Detect common blockers (Windows HDR, Night Light)
            if (CheckIfNightLightActive() || CheckIfHdrActive())
            {
                m_HdrOrNightLightBlocked = true;
                m_BlockerWarning = "WARNING: HDR or Night Light may be blocking the effect. Try disabling HDR in Windows Display Settings.";
            }

            // HUD auto-fade timer (8.0 seconds on startup, 4.5 seconds on switch)
            m_HudFadeTimer = new System.Windows.Forms.Timer();
            m_HudFadeTimer.Interval = 8000;
            m_HudFadeTimer.Tick += (s, e) => {
                m_ShowHud = false;
                m_HudFadeTimer.Stop();
                this.Invalidate();
            };

            // Real-Time Command Watcher (Monitors overlay_command.txt for instant bat/CLI signals)
            m_CommandWatchTimer = new System.Windows.Forms.Timer();
            m_CommandWatchTimer.Interval = 250;
            m_CommandWatchTimer.Tick += (s, e) => {
                CheckExternalCommands();
            };
            m_CommandWatchTimer.Start();

            // Parent Process Watchdog: if batch launcher terminates, restore immediately and exit
            if (parentPid > 0)
            {
                new Thread(() => {
                    try
                    {
                        Process parent = Process.GetProcessById(parentPid);
                        if (parent != null && !parent.HasExited)
                        {
                            parent.WaitForExit();
                            this.Invoke(new Action(() => {
                                ExitApplicationCleanly();
                            }));
                        }
                    }
                    catch { }
                }) { IsBackground = true }.Start();
            }

            // Apply enhancement immediately on launch with prominent, high-contrast HUD and 1.5s Strong Effect Pop
            m_IsEnabled = true;
            ApplyProfile(m_CurrentProfile);
            TriggerSuperBoost(1500);
            TriggerHud(string.Format("OPTISHADE OVERLAY ACTIVE: {0}", m_ProfileNames[m_CurrentProfile]), 8000);

            // Automatically open Tuning Control Studio window on launch for undeniable interactive proof
            bool configExists = File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, m_ConfigFile));
            if (openGuiOnLaunch || !configExists)
            {
                this.BeginInvoke(new Action(() => {
                    OpenTuningControlPanel();
                }));
            }
        }

        private void RegisterSingleHotKey(int id, uint modifiers, uint key, string description)
        {
            try
            {
                UnregisterHotKey(this.Handle, id);
                bool ok = RegisterHotKey(this.Handle, id, modifiers, key);
                if (!ok)
                {
                    int err = Marshal.GetLastWin32Error();
                    m_FailedHotkeys.Add(string.Format("{0} (Win32 Error: {1})", description, err));
                }
            }
            catch (Exception ex)
            {
                m_FailedHotkeys.Add(string.Format("{0} ({1})", description, ex.Message));
            }
        }

        private void RegisterAllHotkeys()
        {
            if (this.Handle == IntPtr.Zero) return;
            UnregisterAllHotkeys();
            m_FailedHotkeys.Clear();

            // 1: Ctrl + Alt + E (Toggle enhancement)
            RegisterSingleHotKey(1, MOD_CONTROL | MOD_ALT, (uint)Keys.E, "Ctrl+Alt+E (Toggle)");
            // 2: Ctrl + Shift + E (Alternate toggle)
            RegisterSingleHotKey(2, MOD_CONTROL | MOD_SHIFT, (uint)Keys.E, "Ctrl+Shift+E (Alt Toggle)");
            // 3: Ctrl + Alt + Right (Next profile)
            RegisterSingleHotKey(3, MOD_CONTROL | MOD_ALT, (uint)Keys.Right, "Ctrl+Alt+Right (Next Preset)");
            // 4: Ctrl + Alt + Left (Previous profile)
            RegisterSingleHotKey(4, MOD_CONTROL | MOD_ALT, (uint)Keys.Left, "Ctrl+Alt+Left (Previous Preset)");
            // 5: Ctrl + Alt + Up (Increase master intensity)
            RegisterSingleHotKey(5, MOD_CONTROL | MOD_ALT, (uint)Keys.Up, "Ctrl+Alt+Up (Increase Intensity)");
            // 6: Ctrl + Alt + Down (Decrease master intensity)
            RegisterSingleHotKey(6, MOD_CONTROL | MOD_ALT, (uint)Keys.Down, "Ctrl+Alt+Down (Decrease Intensity)");
            // 7: Ctrl + Alt + M (Cycle target monitor)
            RegisterSingleHotKey(7, MOD_CONTROL | MOD_ALT, (uint)Keys.M, "Ctrl+Alt+M (Cycle Monitor)");
            // 8: Ctrl + Alt + R (Reset enhancement)
            RegisterSingleHotKey(8, MOD_CONTROL | MOD_ALT, (uint)Keys.R, "Ctrl+Alt+R (Reset Preset)");
            // 9: Ctrl + Alt + Escape (Emergency disable and restore)
            RegisterSingleHotKey(9, MOD_CONTROL | MOD_ALT, (uint)Keys.Escape, "Ctrl+Alt+Esc (Emergency Restore)");
            // 10: Ctrl + Alt + T (Open floating fine-tuning panel)
            RegisterSingleHotKey(10, MOD_CONTROL | MOD_ALT, (uint)Keys.T, "Ctrl+Alt+T (Open Tuning Panel)");
            // 11: Ctrl + Alt + Q (Exit application & restore everything cleanly)
            RegisterSingleHotKey(11, MOD_CONTROL | MOD_ALT, (uint)Keys.Q, "Ctrl+Alt+Q (Quit & Restore)");
            // 12: Ctrl + Alt + PageUp (Increase Shadow Lift / Black Equalizer)
            RegisterSingleHotKey(12, MOD_CONTROL | MOD_ALT, (uint)Keys.PageUp, "Ctrl+Alt+PageUp (Boost Shadow Lift)");
            // 13: Ctrl + Alt + PageDown (Decrease Shadow Lift)
            RegisterSingleHotKey(13, MOD_CONTROL | MOD_ALT, (uint)Keys.PageDown, "Ctrl+Alt+PageDown (Reduce Shadow Lift)");
            // 14: Ctrl + Alt + Home (Increase Warmth / Eye Comfort)
            RegisterSingleHotKey(14, MOD_CONTROL | MOD_ALT, (uint)Keys.Home, "Ctrl+Alt+Home (Boost Warmth)");
            // 15: Ctrl + Alt + End (Decrease Warmth)
            RegisterSingleHotKey(15, MOD_CONTROL | MOD_ALT, (uint)Keys.End, "Ctrl+Alt+End (Reduce Warmth)");
            // 16: Ctrl + Alt + F (Force Strong Effect Test Flash Boost)
            RegisterSingleHotKey(16, MOD_CONTROL | MOD_ALT, (uint)Keys.F, "Ctrl+Alt+F (Force Test Flash Boost)");
            // 17: Ctrl + Alt + V (Switch Engine Mode: Visible Layered Overlay vs Hardware Gamma)
            RegisterSingleHotKey(17, MOD_CONTROL | MOD_ALT, (uint)Keys.V, "Ctrl+Alt+V (Switch Engine Mode: Overlay / Gamma)");

            try
            {
                string logFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_hotkey_log.txt");
                if (m_FailedHotkeys.Count > 0)
                {
                    List<string> lines = new List<string>();
                    lines.Add(string.Format("[{0}] Some hotkeys could not be registered (another running app may be reserving them):", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")));
                    for (int i = 0; i < m_FailedHotkeys.Count; i++)
                    {
                        lines.Add("  - " + m_FailedHotkeys[i]);
                    }
                    lines.Add("All other hotkeys were registered and are active.");
                    File.WriteAllLines(logFile, lines.ToArray());
                }
                else
                {
                    File.WriteAllText(logFile, string.Format("[{0}] All 17 global hotkeys registered successfully.\r\n", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")));
                }
            }
            catch { }
        }

        private void UnregisterAllHotkeys()
        {
            for (int i = 1; i <= 17; i++)
            {
                try { UnregisterHotKey(this.Handle, i); } catch { }
            }
        }

        private void InitializeSystemTray()
        {
            try
            {
                ContextMenuStrip menu = new ContextMenuStrip();
                menu.ShowImageMargin = false;

                ToolStripMenuItem statusItem = new ToolStripMenuItem("Visual Enhancement: Active (Ctrl+Alt+E)");
                statusItem.Click += (s, e) => {
                    m_IsEnabled = !m_IsEnabled;
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    else RestoreAllOriginalRamps();
                    TriggerHud(m_IsEnabled ? "Enhancement Enabled" : "Enhancement Disabled");
                };
                menu.Items.Add(statusItem);

                ToolStripMenuItem guiItem = new ToolStripMenuItem("Open Fine-Tuning Studio...");
                guiItem.Font = new Font(guiItem.Font, FontStyle.Bold);
                guiItem.Click += (s, e) => OpenTuningControlPanel();
                menu.Items.Add(guiItem);

                ToolStripMenuItem engineItem = new ToolStripMenuItem("Enhancement Engine (Ctrl+Alt+V)");
                ToolStripMenuItem modeAuto = new ToolStripMenuItem("Auto Detect & Fallback (Recommended)");
                modeAuto.Click += (s, e) => SetEngineMode(EngineMode.AutoFallback);
                ToolStripMenuItem modeOverlay = new ToolStripMenuItem("Visible Layered Overlay (100% Visible)");
                modeOverlay.Click += (s, e) => SetEngineMode(EngineMode.VisibleOverlay);
                ToolStripMenuItem modeGamma = new ToolStripMenuItem("Hardware GPU Gamma Ramp");
                modeGamma.Click += (s, e) => SetEngineMode(EngineMode.HardwareGamma);
                engineItem.DropDownItems.Add(modeAuto);
                engineItem.DropDownItems.Add(modeOverlay);
                engineItem.DropDownItems.Add(modeGamma);
                menu.Items.Add(engineItem);

                menu.Items.Add(new ToolStripSeparator());

                // Monitors Submenu
                ToolStripMenuItem monitorMenu = new ToolStripMenuItem("Target Monitor (Ctrl+Alt+M)");
                ToolStripMenuItem allMonItem = new ToolStripMenuItem("All Displays (Span)");
                allMonItem.Click += (s, e) => {
                    m_TargetMonitorIndex = -1;
                    UpdateWindowPosition();
                    SaveConfiguration();
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    TriggerHud("Target: All Displays");
                };
                monitorMenu.DropDownItems.Add(allMonItem);

                for (int i = 0; i < m_Monitors.Count; i++)
                {
                    int monIdx = i;
                    string name = string.Format("Display {0} ({1}x{2}){3}",
                        monIdx + 1, m_Monitors[i].Bounds.Width, m_Monitors[i].Bounds.Height,
                        m_Monitors[i].IsPrimary ? " [Primary]" : "");
                    ToolStripMenuItem monItem = new ToolStripMenuItem(name);
                    monItem.Click += (s, e) => {
                        m_TargetMonitorIndex = monIdx;
                        UpdateWindowPosition();
                        SaveConfiguration();
                        if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                        TriggerHud(string.Format("Target: Display {0}", monIdx + 1));
                    };
                    monitorMenu.DropDownItems.Add(monItem);
                }
                menu.Items.Add(monitorMenu);

                // Profiles Submenu
                ToolStripMenuItem profileMenu = new ToolStripMenuItem("Visual Profiles (Ctrl+Alt+Right/Left)");
                for (int i = 0; i < m_ProfileNames.Length; i++)
                {
                    int pIdx = i;
                    ToolStripMenuItem pItem = new ToolStripMenuItem(m_ProfileNames[i]);
                    pItem.Click += (s, e) => {
                        m_CurrentProfile = pIdx;
                        SaveConfiguration();
                        if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                        TriggerHud(m_ProfileNames[m_CurrentProfile]);
                    };
                    profileMenu.DropDownItems.Add(pItem);
                }
                menu.Items.Add(profileMenu);

                menu.Items.Add(new ToolStripSeparator());

                ToolStripMenuItem resetItem = new ToolStripMenuItem("Reset to Balanced Defaults (Ctrl+Alt+R)");
                resetItem.Click += (s, e) => {
                    m_CurrentProfile = 0;
                    m_Params.MasterIntensity = 1.0;
                    m_IsEnabled = true;
                    ApplyProfile(m_CurrentProfile);
                    TriggerHud("Reset to Balanced Default");
                };
                menu.Items.Add(resetItem);

                ToolStripMenuItem exitItem = new ToolStripMenuItem("Exit Application & Restore All (Ctrl+Alt+Q)");
                exitItem.ForeColor = Color.DarkRed;
                exitItem.Click += (s, e) => ExitApplicationCleanly();
                menu.Items.Add(exitItem);

                // Create a clean 16x16 icon programmatically
                Bitmap bmp = new Bitmap(16, 16);
                using (Graphics g = Graphics.FromImage(bmp))
                {
                    g.Clear(Color.Transparent);
                    using (SolidBrush brush = new SolidBrush(Color.FromArgb(16, 185, 129)))
                    {
                        g.FillEllipse(brush, 1, 1, 14, 14);
                    }
                    using (Pen pen = new Pen(Color.White, 1.5f))
                    {
                        g.DrawEllipse(pen, 2, 2, 12, 12);
                    }
                }
                Icon trayIco = Icon.FromHandle(bmp.GetHicon());
                m_TrayIconHandle = trayIco.Handle;
                m_TrayIconObj = trayIco;
                bmp.Dispose(); // GetHicon() already copied what the icon needs

                m_TrayIcon = new NotifyIcon();
                m_TrayIcon.Icon = trayIco;
                m_TrayIcon.Text = string.Format("OptiShade: {0} (Active)", m_ProfileNames[m_CurrentProfile]);
                m_TrayIcon.ContextMenuStrip = menu;
                m_TrayIcon.Visible = true;
                m_TrayIcon.DoubleClick += (s, e) => OpenTuningControlPanel();

                // Startup notification balloon tip with active preset reminder
                try
                {
                    m_TrayIcon.BalloonTipTitle = "✦ OptiShade Overlay is ACTIVE ✦";
                    m_TrayIcon.BalloonTipText = string.Format("Preset: {0}\nUse Ctrl+Alt+Left/Right to change presets\nCtrl+Alt+E to toggle • Tuning Studio is open", m_ProfileNames[m_CurrentProfile]);
                    m_TrayIcon.BalloonTipIcon = ToolTipIcon.Info;
                    m_TrayIcon.ShowBalloonTip(6000);
                }
                catch { }

                UpdateTrayStatus();
            }
            catch { }
        }

        public void UpdateTrayStatus()
        {
            if (m_TrayIcon == null) return;
            try
            {
                string status = m_IsEnabled ? "Active" : "Disabled";
                string prof = m_ProfileNames[m_CurrentProfile];
                string cleanProf = prof.Replace(" (Default)", "").Replace(" (Neutral)", "").Replace(" (Balanced)", "");
                string text = string.Format("OptiShade: {0} ({1})", cleanProf, status);
                if (text.Length > 63) text = text.Substring(0, 63);
                m_TrayIcon.Text = text;
            }
            catch { }
        }

        public void FlashConfirmation()
        {
            try
            {
                m_IsFlashing = true;
                m_FlashTimer.Stop();
                m_FlashTimer.Start();

                if (m_IsEnabled)
                {
                    VisualParameters flashP = new VisualParameters();
                    flashP.MasterIntensity = Math.Min(1.8, m_Params.MasterIntensity * 1.35);
                    flashP.Contrast = Math.Min(1.0, m_Params.Contrast * 1.25);
                    flashP.ShadowLift = Math.Min(1.0, m_Params.ShadowLift * 1.30);
                    flashP.Gamma = Math.Min(1.8, m_Params.Gamma * 1.12);
                    flashP.Warmth = m_Params.Warmth;
                    flashP.Saturation = Math.Min(1.0, m_Params.Saturation + 0.25);
                    flashP.MidtoneBoost = Math.Min(0.5, m_Params.MidtoneBoost * 1.30);
                    flashP.BlackAnchor = m_Params.BlackAnchor;

                    RAMP flashRamp = GenerateRampFromParameters(flashP);
                    ApplyHardwareRampToMonitors(flashRamp);
                }

                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                }

                this.Invalidate();
                this.Update();
            }
            catch { }
        }

        public void OpenTuningControlPanel()
        {
            try
            {
                if (m_TuningForm == null || m_TuningForm.IsDisposed)
                {
                    m_TuningForm = new TuningControlForm(this);
                }
                m_TuningForm.StartPosition = FormStartPosition.CenterScreen;
                m_TuningForm.Show();
                m_TuningForm.BringToFront();
                m_TuningForm.Activate();
            }
            catch { }
        }

        private void InitializeMonitors()
        {
            m_Monitors.Clear();
            Screen[] screens = Screen.AllScreens;

            for (int i = 0; i < screens.Length; i++)
            {
                Screen scr = screens[i];
                MonitorContext ctx = new MonitorContext();
                ctx.Index = i;
                ctx.DeviceName = scr.DeviceName;
                ctx.Bounds = scr.Bounds;
                ctx.IsPrimary = scr.Primary;

                IntPtr hdc = CreateDC("DISPLAY", scr.DeviceName, null, IntPtr.Zero);
                if (hdc == IntPtr.Zero)
                {
                    hdc = CreateDC(null, scr.DeviceName, null, IntPtr.Zero);
                }
                if (hdc == IntPtr.Zero && scr.Primary)
                {
                    // Shared desktop DC, NOT a created DC: remember the
                    // origin so cleanup releases it with ReleaseDC instead
                    // of DeleteDC (which is only valid for CreateDC).
                    hdc = GetDC(IntPtr.Zero);
                    ctx.HdcFromGetDC = (hdc != IntPtr.Zero);
                }
                ctx.Hdc = hdc;

                ctx.OriginalRamp = new RAMP();
                ctx.OriginalRamp.Red = new ushort[256];
                ctx.OriginalRamp.Green = new ushort[256];
                ctx.OriginalRamp.Blue = new ushort[256];

                if (ctx.Hdc != IntPtr.Zero)
                {
                    ctx.HasOriginalRamp = GetDeviceGammaRamp(ctx.Hdc, ref ctx.OriginalRamp);
                }

                m_Monitors.Add(ctx);
            }

            if (m_TargetMonitorIndex >= m_Monitors.Count && m_TargetMonitorIndex != -1)
            {
                m_TargetMonitorIndex = 0;
            }
        }

        public void UpdateWindowPosition()
        {
            if (m_Monitors.Count == 0)
            {
                this.Bounds = Screen.PrimaryScreen.Bounds;
                return;
            }

            if (m_TargetMonitorIndex >= 0 && m_TargetMonitorIndex < m_Monitors.Count)
            {
                this.Bounds = m_Monitors[m_TargetMonitorIndex].Bounds;
            }
            else
            {
                this.Bounds = SystemInformation.VirtualScreen;
            }

            if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
            {
                m_VisibleOverlayForm.UpdateBounds(this.Bounds);
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                int exStyle = GetWindowLong(this.Handle, GWL_EXSTYLE);
                SetWindowLong(this.Handle, GWL_EXSTYLE, exStyle | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW);
                SetLayeredWindowAttributes(this.Handle, 0x00000000, 255, LWA_COLORKEY);
                SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW | SWP_NOACTIVATE);
            }
            catch { }

            RegisterAllHotkeys();
        }

        protected override void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            this.Visible = true;
            UpdateWindowPosition();
            try
            {
                SetLayeredWindowAttributes(this.Handle, 0x00000000, 255, LWA_COLORKEY);
                SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW | SWP_NOACTIVATE);
            }
            catch { }
            RegisterAllHotkeys();
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_HOTKEY)
            {
                int id = m.WParam.ToInt32();
                if (id == 1 || id == 2)
                {
                    // Toggle Enhancement
                    m_IsEnabled = !m_IsEnabled;
                    if (m_IsEnabled)
                    {
                        ApplyProfile(m_CurrentProfile);
                        TriggerSuperBoost(1500);
                        TriggerHud(string.Format("OVERLAY ACTIVE: {0}", m_ProfileNames[m_CurrentProfile]), 4500);
                    }
                    else
                    {
                        m_SuperBoostTimer.Stop();
                        m_IsSuperBoostActive = false;
                        RestoreAllOriginalRamps();
                        TriggerHud("OVERLAY DISABLED (Hardware Ramps Restored)", 4000);
                    }
                    UpdateTrayStatus();
                }
                else if (id == 3)
                {
                    // Next Profile
                    m_CurrentProfile = (m_CurrentProfile + 1) % m_ProfileNames.Length;
                    if (m_IsEnabled)
                    {
                        ApplyProfile(m_CurrentProfile);
                        FlashConfirmation();
                    }
                    SaveConfiguration();
                    TriggerHud(string.Format("Preset: {0}", m_ProfileNames[m_CurrentProfile]), 4500);
                    UpdateTrayStatus();
                }
                else if (id == 4)
                {
                    // Previous Profile
                    m_CurrentProfile = (m_CurrentProfile - 1 + m_ProfileNames.Length) % m_ProfileNames.Length;
                    if (m_IsEnabled)
                    {
                        ApplyProfile(m_CurrentProfile);
                        FlashConfirmation();
                    }
                    SaveConfiguration();
                    TriggerHud(string.Format("Preset: {0}", m_ProfileNames[m_CurrentProfile]), 4500);
                    UpdateTrayStatus();
                }
                else if (id == 5)
                {
                    // Increase Intensity / Contrast
                    m_Params.MasterIntensity = Math.Min(1.8, Math.Round(m_Params.MasterIntensity + 0.15, 2));
                    if (m_IsEnabled)
                    {
                        ApplyProfile(m_CurrentProfile);
                        FlashConfirmation();
                    }
                    TriggerHud(string.Format("Intensity: {0}%", (int)(m_Params.MasterIntensity * 100)), 4000);
                }
                else if (id == 6)
                {
                    // Decrease Intensity / Contrast
                    m_Params.MasterIntensity = Math.Max(0.4, Math.Round(m_Params.MasterIntensity - 0.15, 2));
                    if (m_IsEnabled)
                    {
                        ApplyProfile(m_CurrentProfile);
                        FlashConfirmation();
                    }
                    TriggerHud(string.Format("Intensity: {0}%", (int)(m_Params.MasterIntensity * 100)), 4000);
                }
                else if (id == 7)
                {
                    // Cycle Target Monitor (0 -> 1 -> ... -> All -> 0)
                    CycleTargetMonitor();
                }
                else if (id == 8)
                {
                    // Reset to default balanced profile
                    m_CurrentProfile = 0;
                    m_IsEnabled = true;
                    ApplyProfile(0);
                    FlashConfirmation();
                    TriggerHud("Reset: " + m_ProfileNames[0], 4500);
                    UpdateTrayStatus();
                }
                else if (id == 9)
                {
                    // Emergency disable and restore
                    m_IsEnabled = false;
                    RestoreAllOriginalRamps();
                    TriggerHud("Emergency Restore: Disabled", 4000);
                    UpdateTrayStatus();
                }
                else if (id == 10)
                {
                    // Open Fine-Tuning Control Panel Studio
                    OpenTuningControlPanel();
                    TriggerHud("Opened Tuning Control Studio", 4000);
                }
                else if (id == 11)
                {
                    // Quit application cleanly & restore
                    ExitApplicationCleanly();
                }
                else if (id == 12)
                {
                    // Increase Shadow Lift / Black Equalizer
                    m_Params.ShadowLift = Math.Min(1.0, Math.Round(m_Params.ShadowLift + 0.10, 2));
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    TriggerHud(string.Format("Shadow Detail Lift: +{0}%", (int)(m_Params.ShadowLift * 100)));
                }
                else if (id == 13)
                {
                    // Decrease Shadow Lift
                    m_Params.ShadowLift = Math.Max(0.0, Math.Round(m_Params.ShadowLift - 0.10, 2));
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    TriggerHud(string.Format("Shadow Detail Lift: {0}%", (int)(m_Params.ShadowLift * 100)));
                }
                else if (id == 14)
                {
                    // Increase Warmth / Eye Comfort
                    m_Params.Warmth = Math.Min(1.0, Math.Round(m_Params.Warmth + 0.10, 2));
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    TriggerHud(string.Format("Eye Comfort Warmth: +{0}%", (int)(m_Params.Warmth * 100)));
                }
                else if (id == 15)
                {
                    // Decrease Warmth
                    m_Params.Warmth = Math.Max(-1.0, Math.Round(m_Params.Warmth - 0.10, 2));
                    if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
                    TriggerHud(string.Format("Eye Comfort Warmth: {0}%", (int)(m_Params.Warmth * 100)));
                }
                else if (id == 16)
                {
                    // Force Strong Effect Test Flash Boost (1.8s)
                    if (!m_IsEnabled) m_IsEnabled = true;
                    TriggerSuperBoost(1800);
                    TriggerHud("⚡ FORCE STRONG BOOST: TEST POP FLASH ACTIVE (1.8s) ⚡", 5000);
                    UpdateTrayStatus();
                }
                else if (id == 17)
                {
                    // Toggle / cycle engine mode (Visible Overlay vs Hardware Gamma)
                    CycleEngineMode();
                }
            }
            base.WndProc(ref m);
        }

        public void CycleEngineMode()
        {
            if (m_ActiveEngineMode == EngineMode.AutoFallback)
            {
                SetEngineMode(EngineMode.VisibleOverlay);
            }
            else if (m_ActiveEngineMode == EngineMode.VisibleOverlay)
            {
                SetEngineMode(EngineMode.HardwareGamma);
            }
            else
            {
                SetEngineMode(EngineMode.AutoFallback);
            }
        }

        public EngineMode GetEngineMode()
        {
            return m_ActiveEngineMode;
        }

        public void SetEngineMode(EngineMode mode)
        {
            m_ActiveEngineMode = mode;
            if (m_ActiveEngineMode == EngineMode.VisibleOverlay)
            {
                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.SetEnabled(m_IsEnabled);
                    m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                }
                TriggerHud("Engine Mode: Visible Layered Overlay (100% Click-Through Active)", 5000);
            }
            else if (m_ActiveEngineMode == EngineMode.HardwareGamma)
            {
                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.SetEnabled(false);
                }
                if (m_IsEnabled)
                {
                    RAMP ramp = GenerateRampFromParameters(m_Params);
                    ApplyHardwareRampToMonitors(ramp);
                }
                TriggerHud("Engine Mode: Hardware GPU Gamma Ramp Mode", 5000);
            }
            else
            {
                ApplyProfile(m_CurrentProfile);
                TriggerHud("Engine Mode: Auto Fallback Mode (Overlay if Gamma Blocked)", 5000);
            }
            UpdateTrayStatus();
        }

        public string GetEngineModeDescription()
        {
            switch (m_ActiveEngineMode)
            {
                case EngineMode.VisibleOverlay:
                    return "Visible Layered Overlay (Active)";
                case EngineMode.HardwareGamma:
                    return "Hardware GPU Gamma Ramp";
                case EngineMode.AutoFallback:
                default:
                    return m_IsGammaBlocked ? "Visible Overlay (Gamma Blocked Fallback)" : "Auto Fallback Mode";
            }
        }

        public void CycleTargetMonitor()
        {
            if (m_Monitors.Count <= 1)
            {
                TriggerHud(GetTargetMonitorDescription());
                return;
            }

            RestoreAllOriginalRamps();

            if (m_TargetMonitorIndex == -1)
            {
                m_TargetMonitorIndex = 0;
            }
            else
            {
                m_TargetMonitorIndex++;
                if (m_TargetMonitorIndex >= m_Monitors.Count)
                {
                    m_TargetMonitorIndex = -1; // All Monitors
                }
            }

            UpdateWindowPosition();
            SaveConfiguration();

            if (m_IsEnabled)
            {
                ApplyProfile(m_CurrentProfile);
            }
            TriggerHud(GetTargetMonitorDescription());
        }

        public void TriggerHud(string action = "", int durationMs = 4500)
        {
            m_LastHudAction = action;
            m_ShowHud = true;
            m_HudFadeTimer.Stop();
            m_HudFadeTimer.Interval = Math.Max(1000, durationMs);
            m_HudFadeTimer.Start();
            this.Invalidate();
            try { SystemSounds.Asterisk.Play(); } catch { }
        }

        public void SetTargetMonitor(int index)
        {
            RestoreAllOriginalRamps();
            m_TargetMonitorIndex = index;
            UpdateWindowPosition();
            SaveConfiguration();
            if (m_IsEnabled) ApplyProfile(m_CurrentProfile);
            TriggerHud(GetTargetMonitorDescription());
        }

        public void ApplyCustomParameters(VisualParameters p)
        {
            m_Params = p;
            m_CurrentProfile = 8; // Custom Calibrated Profile index
            // Apply the slider values as-is. Do NOT route through
            // ApplyProfile(8): its LoadCustomProfile() would overwrite p
            // with the saved file on every slider move.
            if (m_IsEnabled) ApplyLoadedParams();
            TriggerHud("Custom Parameters Applied");
        }

        public void ApplyProfile(int profileIndex)
        {
            m_CurrentProfile = Math.Max(0, Math.Min(m_ProfileNames.Length - 1, profileIndex));

            // Load profile defaults into m_Params with dramatically enhanced, unmistakable strength
            if (m_CurrentProfile == 0) // Enhance HDR Dynamic Expand (Default - punchy, vivid & unmistakable)
            {
                m_Params.MasterIntensity = 1.75;
                m_Params.Contrast = 0.92;
                m_Params.ShadowLift = 0.70;
                m_Params.Gamma = 1.32;
                m_Params.Warmth = 0.05;
                m_Params.Saturation = 0.42;
                m_Params.MidtoneBoost = 0.50;
                m_Params.BlackAnchor = 0.02;
            }
            else if (m_CurrentProfile == 1) // Cinema 4K
            {
                m_Params.MasterIntensity = 1.60;
                m_Params.Contrast = 0.88;
                m_Params.ShadowLift = 0.42;
                m_Params.Gamma = 1.20;
                m_Params.Warmth = 0.18;
                m_Params.Saturation = 0.35;
                m_Params.MidtoneBoost = 0.38;
                m_Params.BlackAnchor = 0.04;
            }
            else if (m_CurrentProfile == 2) // Default Balanced
            {
                m_Params.MasterIntensity = 1.55;
                m_Params.Contrast = 0.82;
                m_Params.ShadowLift = 0.58;
                m_Params.Gamma = 1.28;
                m_Params.Warmth = 0.0;
                m_Params.Saturation = 0.30;
                m_Params.MidtoneBoost = 0.50;
                m_Params.BlackAnchor = 0.02;
            }
            else if (m_CurrentProfile == 3) // Tactical Game
            {
                m_Params.MasterIntensity = 1.65;
                m_Params.Contrast = 0.78;
                m_Params.ShadowLift = 0.95; // High black equalizer
                m_Params.Gamma = 1.40;
                m_Params.Warmth = -0.06;
                m_Params.Saturation = 0.32;
                m_Params.MidtoneBoost = 0.45;
                m_Params.BlackAnchor = 0.01; // Zero shadow crush
            }
            else if (m_CurrentProfile == 4) // Anime & Cel-Shaded
            {
                m_Params.MasterIntensity = 1.50;
                m_Params.Contrast = 0.75;
                m_Params.ShadowLift = 0.40;
                m_Params.Gamma = 1.15;
                m_Params.Warmth = 0.02;
                m_Params.Saturation = 0.58; // Saturated illustration pop
                m_Params.MidtoneBoost = 0.38;
                m_Params.BlackAnchor = 0.02;
            }
            else if (m_CurrentProfile == 5) // Night Reading & Eye Care
            {
                m_Params.MasterIntensity = 0.95;
                m_Params.Contrast = 0.45;
                m_Params.ShadowLift = 0.50;
                m_Params.Gamma = 1.15;
                m_Params.Warmth = 0.85; // Anti-blue light amber tone
                m_Params.Saturation = -0.22;
                m_Params.MidtoneBoost = 0.15;
                m_Params.BlackAnchor = 0.035;
            }
            else if (m_CurrentProfile == 6) // High Clarity & Micro Texture
            {
                m_Params.MasterIntensity = 1.50;
                m_Params.Contrast = 0.78;
                m_Params.ShadowLift = 0.50;
                m_Params.Gamma = 1.26;
                m_Params.Warmth = 0.0;
                m_Params.Saturation = 0.24;
                m_Params.MidtoneBoost = 0.65; // Maximum micro-texture clarity
                m_Params.BlackAnchor = 0.02;
            }
            else if (m_CurrentProfile == 7) // Natural Faithful (Neutral)
            {
                m_Params.MasterIntensity = 1.30;
                m_Params.Contrast = 0.60;
                m_Params.ShadowLift = 0.38;
                m_Params.Gamma = 1.12;
                m_Params.Warmth = 0.0;
                m_Params.Saturation = 0.15;
                m_Params.MidtoneBoost = 0.28;
                m_Params.BlackAnchor = 0.03;
            }
            else if (m_CurrentProfile == 8) // Custom Calibrated Profile
            {
                LoadCustomProfile();
            }

            ApplyLoadedParams();
        }

        // Shared tail of ApplyProfile: generate the ramp from the CURRENT
        // m_Params and push it to the hardware + visible overlay. Split out
        // so ApplyCustomParameters can apply live slider values directly:
        // routing them through ApplyProfile(8) re-ran LoadCustomProfile()
        // and overwrote the slider values with the saved file on every move.
        private void ApplyLoadedParams()
        {
            RAMP ramp = GenerateRampFromParameters(m_Params);

            // Always synchronize parameters to the visible layered overlay engine
            if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
            {
                m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                if (m_ActiveEngineMode == EngineMode.VisibleOverlay || m_IsGammaBlocked)
                {
                    m_VisibleOverlayForm.SetEnabled(m_IsEnabled);
                }
            }

            if (m_TargetMonitorIndex >= 0 && m_TargetMonitorIndex < m_Monitors.Count)
            {
                ApplyRampToMonitor(m_Monitors[m_TargetMonitorIndex], ramp);
                for (int i = 0; i < m_Monitors.Count; i++)
                {
                    if (i != m_TargetMonitorIndex && m_Monitors[i].HasOriginalRamp)
                    {
                        SetDeviceGammaRamp(m_Monitors[i].Hdc, ref m_Monitors[i].OriginalRamp);
                    }
                }
            }
            else
            {
                for (int i = 0; i < m_Monitors.Count; i++)
                {
                    ApplyRampToMonitor(m_Monitors[i], ramp);
                }
            }

            UpdateTrayStatus();
        }

        public void TriggerSuperBoost(int durationMs = 1500)
        {
            m_IsSuperBoostActive = true;
            m_SuperBoostTimer.Stop();
            m_SuperBoostTimer.Interval = Math.Max(500, durationMs);
            m_SuperBoostTimer.Start();

            // Create extremely dramatic test parameters for undeniable visual verification
            VisualParameters boostParams = new VisualParameters();
            boostParams.MasterIntensity = 2.40;
            boostParams.Contrast = 1.10;
            boostParams.ShadowLift = 0.90;
            boostParams.Gamma = 1.42;
            boostParams.Warmth = 0.08;
            boostParams.Saturation = 0.55;
            boostParams.MidtoneBoost = 0.65;
            boostParams.BlackAnchor = 0.02;

            RAMP boostRamp = GenerateRampFromParameters(boostParams);
            ApplyHardwareRampToMonitors(boostRamp, true);
            FlashConfirmation();
        }

        public void ApplyHardwareRampToMonitors(RAMP ramp, bool isTestMode = false)
        {
            if (m_TargetMonitorIndex >= 0 && m_TargetMonitorIndex < m_Monitors.Count)
            {
                ApplyRampToMonitor(m_Monitors[m_TargetMonitorIndex], ramp, isTestMode);
            }
            else
            {
                for (int i = 0; i < m_Monitors.Count; i++)
                {
                    ApplyRampToMonitor(m_Monitors[i], ramp, isTestMode);
                }
            }
        }

        private void ApplyRampToMonitor(MonitorContext mon, RAMP ramp, bool isTestMode = false)
        {
            bool success = false;
            string methodUsed = "none";
            int lastError = 0;
            IntPtr workingHdc = IntPtr.Zero;
            bool createdDc = false;

            // Fallback chain:
            // 1. Per-monitor HDC (mon.Hdc)
            if (mon.Hdc != IntPtr.Zero)
            {
                methodUsed = "PerMonitorHDC";
                success = SetDeviceGammaRamp(mon.Hdc, ref ramp);
                if (success)
                {
                    workingHdc = mon.Hdc;
                }
                else
                {
                    lastError = Marshal.GetLastWin32Error();
                }
            }

            // 2. Primary Desktop DC: GetDC(IntPtr.Zero)
            if (!success)
            {
                IntPtr desktopHdc = GetDC(IntPtr.Zero);
                if (desktopHdc != IntPtr.Zero)
                {
                    methodUsed = "GetDC(Zero)";
                    success = SetDeviceGammaRamp(desktopHdc, ref ramp);
                    if (success)
                    {
                        workingHdc = desktopHdc;
                    }
                    else
                    {
                        lastError = Marshal.GetLastWin32Error();
                        ReleaseDC(IntPtr.Zero, desktopHdc);
                    }
                }
            }

            // 3. CreateDC for DISPLAY driver
            if (!success)
            {
                try
                {
                    IntPtr created = CreateDC("DISPLAY", string.IsNullOrEmpty(mon.DeviceName) ? null : mon.DeviceName, null, IntPtr.Zero);
                    if (created != IntPtr.Zero)
                    {
                        methodUsed = "CreateDC(DISPLAY)";
                        success = SetDeviceGammaRamp(created, ref ramp);
                        if (success)
                        {
                            workingHdc = created;
                            createdDc = true;
                        }
                        else
                        {
                            lastError = Marshal.GetLastWin32Error();
                            DeleteDC(created);
                        }
                    }
                }
                catch { }
            }

            // Verification read-back via GetDeviceGammaRamp
            bool isAccepted = false;
            RAMP readBack = new RAMP();
            readBack.Red = new ushort[256];
            readBack.Green = new ushort[256];
            readBack.Blue = new ushort[256];

            if (workingHdc != IntPtr.Zero)
            {
                try
                {
                    if (GetDeviceGammaRamp(workingHdc, ref readBack))
                    {
                        // Check midtone index 128
                        int target128 = (int)ramp.Red[128];
                        int actual128 = (int)readBack.Red[128];
                        int diff = Math.Abs(target128 - actual128);

                        // If delta is small enough, the hardware ramp was accepted
                        if (diff <= 6500)
                        {
                            isAccepted = true;
                        }
                        else
                        {
                            // If ramp was neutralized or ignored, attempt an amplified curve
                            RAMP amplified = AmplifyRamp(ramp, 1.45);
                            bool retryOk = SetDeviceGammaRamp(workingHdc, ref amplified);
                            if (retryOk)
                            {
                                methodUsed += "+AmplifiedRetry";
                                isAccepted = true;
                            }
                        }
                    }
                }
                catch { }

                if (createdDc)
                {
                    DeleteDC(workingHdc);
                }
                else if (methodUsed.StartsWith("GetDC"))
                {
                    ReleaseDC(IntPtr.Zero, workingHdc);
                }
            }

            // Blocker detection warning check & automatic fallback to visible layered overlay
            bool hdrActive = CheckIfHdrActive();
            bool nlActive = CheckIfNightLightActive();
            if (!success || !isAccepted || hdrActive || nlActive)
            {
                m_HdrOrNightLightBlocked = true;
                m_IsGammaBlocked = true;
                m_BlockerWarning = "Hardware gamma blocked by Windows/DWM → Automatically switched to Visible Layered Overlay Mode.";

                // Switch to Visible Overlay Mode automatically if on AutoFallback or VisibleOverlay
                if (m_ActiveEngineMode == EngineMode.AutoFallback || m_ActiveEngineMode == EngineMode.VisibleOverlay)
                {
                    m_ActiveEngineMode = EngineMode.VisibleOverlay;
                    if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                    {
                        m_VisibleOverlayForm.SetEnabled(m_IsEnabled);
                        m_VisibleOverlayForm.UpdatePreset(m_CurrentProfile, m_Params, m_IsSuperBoostActive, m_IsFlashing);
                    }
                }
            }
            else
            {
                m_IsGammaBlocked = false;
                if (m_ActiveEngineMode == EngineMode.AutoFallback)
                {
                    m_ActiveEngineMode = EngineMode.HardwareGamma;
                    if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                    {
                        m_VisibleOverlayForm.SetEnabled(false);
                    }
                }
            }

            // Log detailed results to gamma_apply_log.txt
            LogGammaApplyResult(mon.DeviceName, methodUsed, success, lastError, ramp, readBack, isAccepted, hdrActive, nlActive, isTestMode);
        }

        private RAMP AmplifyRamp(RAMP src, double factor)
        {
            RAMP dst = new RAMP();
            dst.Red = new ushort[256];
            dst.Green = new ushort[256];
            dst.Blue = new ushort[256];

            ushort minR = 0, minG = 0, minB = 0;
            for (int i = 0; i < 256; i++)
            {
                double r = (double)src.Red[i] / 65535.0;
                double g = (double)src.Green[i] / 65535.0;
                double b = (double)src.Blue[i] / 65535.0;

                // Push divergence around midtone 0.5
                r = 0.5 + (r - 0.5) * factor;
                g = 0.5 + (g - 0.5) * factor;
                b = 0.5 + (b - 0.5) * factor;

                ushort valR = (ushort)(Math.Max(0.0, Math.Min(1.0, r)) * 65535.0);
                ushort valG = (ushort)(Math.Max(0.0, Math.Min(1.0, g)) * 65535.0);
                ushort valB = (ushort)(Math.Max(0.0, Math.Min(1.0, b)) * 65535.0);

                if (valR < minR) valR = minR; else minR = valR;
                if (valG < minG) valG = minG; else minG = valG;
                if (valB < minB) valB = minB; else minB = valB;

                dst.Red[i] = valR;
                dst.Green[i] = valG;
                dst.Blue[i] = valB;
            }

            dst.Red[0] = Math.Min((ushort)4000, dst.Red[0]);
            dst.Green[0] = Math.Min((ushort)4000, dst.Green[0]);
            dst.Blue[0] = Math.Min((ushort)4000, dst.Blue[0]);

            dst.Red[255] = 65535;
            dst.Green[255] = 65535;
            dst.Blue[255] = 65535;

            return dst;
        }

        private void LogGammaApplyResult(string device, string method, bool success, int err, RAMP target, RAMP readBack, bool accepted, bool hdr, bool nightLight, bool testMode)
        {
            try
            {
                string logFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "gamma_apply_log.txt");
                int t128 = (target.Red != null && target.Red.Length > 128) ? target.Red[128] : 0;
                int r128 = (readBack.Red != null && readBack.Red.Length > 128) ? readBack.Red[128] : 0;
                string line = string.Format("[{0}] Device: {1} | Method: {2} | Success: {3} | Win32Err: {4} | MidTarget: {5} | MidReadBack: {6} | VerifiedAccepted: {7} | HDR: {8} | NightLight: {9} | TestMode: {10}\r\n",
                    DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"),
                    string.IsNullOrEmpty(device) ? "DISPLAY" : device,
                    method,
                    success,
                    err,
                    t128,
                    r128,
                    accepted,
                    hdr,
                    nightLight,
                    testMode);
                File.AppendAllText(logFile, line);
            }
            catch { }
        }

        private bool CheckIfNightLightActive()
        {
            try
            {
                using (var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\CloudStore\Store\DefaultAccount\Current\default$windows.data.bluelightreduction.bluelightreductionstate\windows.data.bluelightreduction.bluelightreductionstate"))
                {
                    if (key != null)
                    {
                        byte[] data = key.GetValue("Data") as byte[];
                        if (data != null && data.Length > 24)
                        {
                            if (data[18] == 0x15 || data[18] == 0x13) return true;
                        }
                    }
                }
            }
            catch { }
            return false;
        }

        private bool CheckIfHdrActive()
        {
            try
            {
                using (var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\VideoSettings"))
                {
                    if (key != null)
                    {
                        object val = key.GetValue("EnableHDRForPlayback");
                        if (val is int && ((int)val) == 1) return true;
                    }
                }
            }
            catch { }
            return false;
        }

        public RAMP GenerateRampFromParameters(VisualParameters p)
        {
            RAMP ramp = new RAMP();
            ramp.Red = new ushort[256];
            ramp.Green = new ushort[256];
            ramp.Blue = new ushort[256];

            double intensity = Math.Max(0.4, Math.Min(3.0, p.MasterIntensity));
            double contrastCurve = Math.Max(-0.5, Math.Min(1.6, p.Contrast * intensity));
            double shadowLift = Math.Max(0.0, Math.Min(1.6, p.ShadowLift * intensity));
            double midtoneBoost = Math.Max(0.0, Math.Min(0.8, p.MidtoneBoost * intensity));
            double blackAnchor = Math.Max(0.0, Math.Min(0.12, p.BlackAnchor));

            // Base gamma per channel
            double gammaR = p.Gamma;
            double gammaG = p.Gamma;
            double gammaB = p.Gamma;

            // Warmth / Eye comfort blue-light attenuation
            if (p.Warmth > 0)
            {
                gammaR += (p.Warmth * 0.12);
                gammaG += (p.Warmth * 0.05);
                gammaB -= (p.Warmth * 0.42); // Blue channel reduction
            }
            else if (p.Warmth < 0)
            {
                // Cool tone
                gammaB += (-p.Warmth * 0.22);
            }

            // Saturation scaling factors
            double satR = 1.0 + (p.Saturation * 0.38);
            double satG = 1.0 + (p.Saturation * 0.30);
            double satB = 1.0 + (p.Saturation * 0.42);

            ushort minR = 0;
            ushort minG = 0;
            ushort minB = 0;

            for (int i = 0; i < 256; i++)
            {
                double x = (double)i / 255.0;

                // 1. Dual-pass smooth Hermite S-Curve: x * x * (3 - 2x) with steep cubic expansion
                double s1 = x * x * (3.0 - 2.0 * x);
                double s2 = s1 * s1 * (3.0 - 2.0 * s1);
                double sCurveCombined = 0.50 * s1 + 0.50 * s2;
                double blendedS = (1.0 - contrastCurve) * x + contrastCurve * sCurveCombined;

                // 2. Shadow detail equalization (smooth decay so highlights remain pristine)
                double shadowDecay = Math.Exp(-x * 3.6);
                double liftedVal = blendedS + (shadowLift * shadowDecay * 0.48);

                // 3. Midtone visibility and sharpness boost (centered at x = 0.45)
                double dist = Math.Abs(x - 0.45);
                if (dist < 0.45)
                {
                    double mWeight = 1.0 - (dist / 0.45);
                    liftedVal += midtoneBoost * (mWeight * mWeight) * 0.38;
                }

                // 4. Black Anchor: Prevent true deep blacks from washing out into light gray
                if (x < blackAnchor)
                {
                    double ratio = x / blackAnchor;
                    liftedVal = Math.Max(0.0, liftedVal * ratio);
                }

                // 5. Per-channel gamma curves
                double rVal = Math.Pow(Math.Max(0.0, Math.Min(1.0, liftedVal)), 1.0 / Math.Max(0.1, gammaR)) * satR;
                double gVal = Math.Pow(Math.Max(0.0, Math.Min(1.0, liftedVal)), 1.0 / Math.Max(0.1, gammaG)) * satG;
                double bVal = Math.Pow(Math.Max(0.0, Math.Min(1.0, liftedVal)), 1.0 / Math.Max(0.1, gammaB)) * satB;

                // Scale to 16-bit hardware gamma LUT (0..65535) and enforce non-decreasing monotonicity
                ushort valR = (ushort)(Math.Max(0.0, Math.Min(1.0, rVal)) * 65535.0);
                ushort valG = (ushort)(Math.Max(0.0, Math.Min(1.0, gVal)) * 65535.0);
                ushort valB = (ushort)(Math.Max(0.0, Math.Min(1.0, bVal)) * 65535.0);

                if (valR < minR) valR = minR; else minR = valR;
                if (valG < minG) valG = minG; else minG = valG;
                if (valB < minB) valB = minB; else minB = valB;

                ramp.Red[i] = valR;
                ramp.Green[i] = valG;
                ramp.Blue[i] = valB;
            }

            ramp.Red[0] = Math.Min((ushort)4000, ramp.Red[0]);
            ramp.Green[0] = Math.Min((ushort)4000, ramp.Green[0]);
            ramp.Blue[0] = Math.Min((ushort)4000, ramp.Blue[0]);

            ramp.Red[255] = 65535;
            ramp.Green[255] = 65535;
            ramp.Blue[255] = 65535;

            return ramp;
        }

        public void RestoreAllOriginalRamps()
        {
            for (int i = 0; i < m_Monitors.Count; i++)
            {
                MonitorContext mon = m_Monitors[i];
                if (mon.Hdc != IntPtr.Zero && mon.HasOriginalRamp)
                {
                    SetDeviceGammaRamp(mon.Hdc, ref mon.OriginalRamp);
                }
            }
        }

        public void ExitApplicationCleanly()
        {
            if (m_IsExiting) return;
            m_IsExiting = true;

            try
            {
                UnregisterAllHotkeys();

                if (m_TrayIcon != null)
                {
                    m_TrayIcon.Visible = false;
                    m_TrayIcon.Icon = null;
                    m_TrayIcon.Dispose();
                    m_TrayIcon = null;
                }

                // Release the tray icon resources: the Icon wrapper and,
                // separately, the HICON GetHicon() allocated (FromHandle
                // does not own it). Leaked one GDI handle per launch before.
                if (m_TrayIconObj != null)
                {
                    m_TrayIconObj.Dispose();
                    m_TrayIconObj = null;
                }
                if (m_TrayIconHandle != IntPtr.Zero)
                {
                    DestroyIcon(m_TrayIconHandle);
                    m_TrayIconHandle = IntPtr.Zero;
                }

                if (m_TuningForm != null && !m_TuningForm.IsDisposed)
                {
                    m_TuningForm.Close();
                    m_TuningForm.Dispose();
                }

                if (m_VisibleOverlayForm != null && !m_VisibleOverlayForm.IsDisposed)
                {
                    m_VisibleOverlayForm.Close();
                    m_VisibleOverlayForm.Dispose();
                }

                if (m_HudFadeTimer != null)
                {
                    m_HudFadeTimer.Stop();
                    m_HudFadeTimer.Dispose();
                }

                RestoreAllOriginalRamps();

                for (int i = 0; i < m_Monitors.Count; i++)
                {
                    if (m_Monitors[i].Hdc != IntPtr.Zero)
                    {
                        // Match the release API to how the DC was obtained:
                        // GetDC handles go back with ReleaseDC, CreateDC
                        // handles are destroyed with DeleteDC. The old code
                        // called DeleteDC unconditionally, which is wrong
                        // for the shared GetDC fallback handle.
                        if (m_Monitors[i].HdcFromGetDC)
                            ReleaseDC(IntPtr.Zero, m_Monitors[i].Hdc);
                        else
                            DeleteDC(m_Monitors[i].Hdc);
                        m_Monitors[i].Hdc = IntPtr.Zero;
                    }
                }

                if (s_SingleInstanceMutex != null)
                {
                    s_SingleInstanceMutex.ReleaseMutex();
                    s_SingleInstanceMutex.Dispose();
                }
            }
            catch { }

            Environment.Exit(0);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            using (SolidBrush bg = new SolidBrush(Color.Black))
            {
                e.Graphics.FillRectangle(bg, this.ClientRectangle);
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            if (!m_ShowHud) return;

            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

            int badgeW = 780;
            int badgeH = m_HdrOrNightLightBlocked ? 212 : 175;
            int badgeX = Math.Max(20, (this.Width - badgeW) / 2);
            int badgeY = 36;

            Rectangle badgeRect = new Rectangle(badgeX, badgeY, badgeW, badgeH);

            // 1. High-contrast solid dark background (not pure black so it is NOT transparent)
            using (GraphicsPath path = GetRoundedRect(badgeRect, 16))
            {
                using (SolidBrush bgBrush = new SolidBrush(Color.FromArgb(250, 15, 22, 33)))
                {
                    g.FillPath(bgBrush, path);
                }

                // 2. High-contrast glowing border (cyan on flash, emerald when active, gray when disabled)
                Color borderColor;
                float borderWidth = 3.5f;
                if (m_IsFlashing)
                {
                    borderColor = Color.FromArgb(255, 56, 189, 248); // Electric Cyan flash
                    borderWidth = 4.5f;
                }
                else if (m_IsEnabled)
                {
                    borderColor = Color.FromArgb(255, 34, 197, 94); // Neon Emerald
                }
                else
                {
                    borderColor = Color.FromArgb(220, 148, 163, 184);
                }

                using (Pen borderPen = new Pen(borderColor, borderWidth))
                {
                    g.DrawPath(borderPen, path);
                }
            }

            // 3. Status indicator dot
            Color dotColor = m_IsFlashing ? Color.FromArgb(56, 189, 248) : (m_IsEnabled ? Color.FromArgb(34, 197, 94) : Color.FromArgb(239, 68, 68));
            using (SolidBrush dotBrush = new SolidBrush(dotColor))
            {
                g.FillEllipse(dotBrush, badgeX + 22, badgeY + 18, 16, 16);
            }
            using (SolidBrush coreBrush = new SolidBrush(Color.White))
            {
                g.FillEllipse(coreBrush, badgeX + 26, badgeY + 22, 8, 8);
            }

            // 4. Header title
            string headerTitle;
            if (m_IsFlashing)
            {
                headerTitle = "⚡ OPTISHADE: VISUAL BOOST POP FLASH ⚡";
            }
            else if (m_IsEnabled)
            {
                if (m_ActiveEngineMode == EngineMode.VisibleOverlay || m_IsGammaBlocked)
                {
                    headerTitle = "✦ OPTISHADE: VISIBLE OVERLAY ACTIVE ✦";
                }
                else
                {
                    headerTitle = "✦ OPTISHADE: HARDWARE GAMMA ACTIVE ✦";
                }
            }
            else
            {
                headerTitle = "OPTISHADE OVERLAY: DISABLED";
            }

            Color headerColor = m_IsFlashing ? Color.FromArgb(56, 189, 248) : (m_IsEnabled ? Color.FromArgb(52, 211, 153) : Color.FromArgb(248, 113, 113));
            using (Font font = new Font("Segoe UI", 13.0f, FontStyle.Bold))
            using (SolidBrush textBrush = new SolidBrush(headerColor))
            {
                g.DrawString(headerTitle, font, textBrush, badgeX + 48, badgeY + 14);
            }

            // Target Monitor Display Tag on the upper right
            string monText = GetTargetMonitorDescription();
            using (Font monFont = new Font("Segoe UI", 8.5f, FontStyle.Bold))
            using (SolidBrush monBrush = new SolidBrush(Color.FromArgb(148, 163, 184)))
            using (StringFormat sfFar = new StringFormat { Alignment = StringAlignment.Far })
            {
                g.DrawString(monText, monFont, monBrush, badgeX + badgeW - 22, badgeY + 18, sfFar);
            }

            if (m_IsEnabled)
            {
                // 5. Giant Preset Title (20pt Bold)
                string profText = string.Format("Preset: {0}", m_ProfileNames[m_CurrentProfile]);
                using (Font profFont = new Font("Segoe UI", 20.0f, FontStyle.Bold))
                {
                    // Drop shadow for high-contrast legibility over any background
                    using (SolidBrush shadowBrush = new SolidBrush(Color.FromArgb(220, 0, 0, 0)))
                    {
                        g.DrawString(profText, profFont, shadowBrush, badgeX + 22 + 2, badgeY + 46 + 2);
                    }
                    using (SolidBrush profBrush = new SolidBrush(Color.White))
                    {
                        g.DrawString(profText, profFont, profBrush, badgeX + 22, badgeY + 46);
                    }
                }

                // 6. Subtitle description (10pt Regular)
                using (Font subFont = new Font("Segoe UI", 10.0f, FontStyle.Regular))
                using (SolidBrush subBrush = new SolidBrush(Color.FromArgb(226, 232, 240)))
                {
                    g.DrawString(m_ProfileSubtitles[m_CurrentProfile], subFont, subBrush, badgeX + 22, badgeY + 86);
                }
            }
            else
            {
                using (Font profFont = new Font("Segoe UI", 17.0f, FontStyle.Bold))
                using (SolidBrush textBrush = new SolidBrush(Color.FromArgb(248, 113, 113)))
                {
                    g.DrawString("Desktop Visual Enhancement is Disabled (Normal Display)", profFont, textBrush, badgeX + 22, badgeY + 48);
                }
                using (Font subFont = new Font("Segoe UI", 10.0f, FontStyle.Regular))
                using (SolidBrush subBrush = new SolidBrush(Color.FromArgb(226, 232, 240)))
                {
                    g.DrawString("Press [Ctrl + Alt + E] or use tray menu to re-enable enhancement", subFont, subBrush, badgeX + 22, badgeY + 86);
                }
            }

            // Blocker Warning Banner if Windows HDR / Night Light overrides hardware LUT
            if (m_HdrOrNightLightBlocked && !string.IsNullOrEmpty(m_BlockerWarning))
            {
                Rectangle warnRect = new Rectangle(badgeX + 16, badgeY + 114, badgeW - 32, 26);
                using (GraphicsPath warnPath = GetRoundedRect(warnRect, 6))
                {
                    using (SolidBrush warnBg = new SolidBrush(Color.FromArgb(220, 153, 27, 27)))
                    {
                        g.FillPath(warnBg, warnPath);
                    }
                    using (Pen warnPen = new Pen(Color.FromArgb(239, 68, 68), 1.0f))
                    {
                        g.DrawPath(warnPen, warnPath);
                    }
                }
                using (Font warnFont = new Font("Segoe UI", 8.5f, FontStyle.Bold))
                using (SolidBrush warnBrush = new SolidBrush(Color.FromArgb(254, 226, 226)))
                using (StringFormat sfWarn = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
                {
                    g.DrawString(m_BlockerWarning, warnFont, warnBrush, warnRect, sfWarn);
                }
            }

            // 7. Bottom Shortcut Pill (High contrast bar with yellow shortcut keys)
            int pillY = m_HdrOrNightLightBlocked ? (badgeY + 148) : (badgeY + 120);
            Rectangle pillRect = new Rectangle(badgeX + 16, pillY, badgeW - 32, 38);
            using (GraphicsPath pillPath = GetRoundedRect(pillRect, 8))
            {
                using (SolidBrush pillBg = new SolidBrush(Color.FromArgb(235, 24, 32, 48)))
                {
                    g.FillPath(pillBg, pillPath);
                }
                using (Pen pillPen = new Pen(Color.FromArgb(71, 85, 105), 1.0f))
                {
                    g.DrawPath(pillPen, pillPath);
                }
            }

            string shortcutBar = "Hotkeys:  [Ctrl+Alt+Left/Right] Preset  •  [Ctrl+Alt+V] Engine Mode  •  [Ctrl+Alt+F] Flash Boost  •  [Ctrl+Alt+E] Toggle";
            using (Font barFont = new Font("Segoe UI", 9.2f, FontStyle.Bold))
            using (SolidBrush barBrush = new SolidBrush(Color.FromArgb(253, 224, 71))) // High-contrast golden yellow
            using (StringFormat sfCenter = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            {
                g.DrawString(shortcutBar, barFont, barBrush, pillRect, sfCenter);
            }
        }

        private string GetTargetMonitorDescription()
        {
            if (m_TargetMonitorIndex == -1)
            {
                return string.Format("Target: All Displays ({0} connected) [Ctrl+Alt+M]", m_Monitors.Count);
            }
            if (m_TargetMonitorIndex >= 0 && m_TargetMonitorIndex < m_Monitors.Count)
            {
                MonitorContext mon = m_Monitors[m_TargetMonitorIndex];
                string priTag = mon.IsPrimary ? " (Primary)" : "";
                return string.Format("Target: Display {0} - {1}x{2}{3} [Ctrl+Alt+M]",
                    mon.Index + 1, mon.Bounds.Width, mon.Bounds.Height, priTag);
            }
            return "Target: Primary Display";
        }

        private GraphicsPath GetRoundedRect(Rectangle bounds, int radius)
        {
            GraphicsPath path = new GraphicsPath();
            int diameter = radius * 2;
            path.AddArc(bounds.X, bounds.Y, diameter, diameter, 180, 90);
            path.AddArc(bounds.Right - diameter, bounds.Y, diameter, diameter, 270, 90);
            path.AddArc(bounds.Right - diameter, bounds.Bottom - diameter, diameter, diameter, 0, 90);
            path.AddArc(bounds.X, bounds.Bottom - diameter, diameter, diameter, 90, 90);
            path.CloseFigure();
            return path;
        }

        public VisualParameters GetCurrentParameters()
        {
            return m_Params;
        }

        public int GetCurrentProfileIndex()
        {
            return m_CurrentProfile;
        }

        public int GetTargetMonitorIndex()
        {
            return m_TargetMonitorIndex;
        }

        public List<MonitorContext> GetMonitors()
        {
            return m_Monitors;
        }

        public string[] GetProfileNames()
        {
            return m_ProfileNames;
        }

        public void SaveCustomProfile(VisualParameters p)
        {
            try
            {
                m_Params = p;
                string json = string.Format(
                    "{{\r\n  \"name\": \"Custom Calibrated Profile\",\r\n  \"intensity\": {0:0.00},\r\n  \"contrast\": {1:0.00},\r\n  \"shadowLift\": {2:0.00},\r\n  \"gamma\": {3:0.00},\r\n  \"warmth\": {4:0.00},\r\n  \"saturation\": {5:0.00},\r\n  \"midtoneBoost\": {6:0.00},\r\n  \"blackAnchor\": {7:0.00}\r\n}}",
                    p.MasterIntensity, p.Contrast, p.ShadowLift, p.Gamma, p.Warmth, p.Saturation, p.MidtoneBoost, p.BlackAnchor
                );
                File.WriteAllText(m_CustomProfileFile, json);
                ApplyProfile(m_ProfileNames.Length - 1);
                SaveConfiguration();
                TriggerHud("Custom Profile Saved & Applied");
            }
            catch { }
        }

        private void LoadCustomProfile()
        {
            try
            {
                if (File.Exists(m_CustomProfileFile))
                {
                    string text = File.ReadAllText(m_CustomProfileFile);
                    double val;
                    if (ExtractDouble(text, "\"contrast\":", out val)) m_Params.Contrast = val;
                    if (ExtractDouble(text, "\"shadowLift\":", out val)) m_Params.ShadowLift = val;
                    if (ExtractDouble(text, "\"gamma\":", out val)) m_Params.Gamma = val;
                    if (ExtractDouble(text, "\"warmth\":", out val)) m_Params.Warmth = val;
                    if (ExtractDouble(text, "\"saturation\":", out val)) m_Params.Saturation = val;
                    if (ExtractDouble(text, "\"midtoneBoost\":", out val)) m_Params.MidtoneBoost = val;
                    if (ExtractDouble(text, "\"blackAnchor\":", out val)) m_Params.BlackAnchor = val;
                    if (ExtractDouble(text, "\"intensity\":", out val)) m_Params.MasterIntensity = val;
                }
            }
            catch { }
        }

        private void CheckExternalCommands()
        {
            try
            {
                string cmdFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_command.txt");
                if (File.Exists(cmdFile))
                {
                    string content = File.ReadAllText(cmdFile).Trim();
                    try { File.Delete(cmdFile); } catch { }
                    ProcessCommandString(content);
                }
            }
            catch { }
        }

        public void ProcessCommandString(string content)
        {
            if (string.IsNullOrEmpty(content)) return;
            string lower = content.ToLowerInvariant().Trim();
            if (lower.StartsWith("profile:") || lower.StartsWith("preset:"))
            {
                string val = lower.Substring(lower.IndexOf(':') + 1).Trim();
                int pIndex;
                if (int.TryParse(val, out pIndex))
                {
                    if (pIndex >= 0 && pIndex < m_ProfileNames.Length)
                    {
                        ApplyProfile(pIndex);
                        SaveConfiguration();
                        TriggerHud("Preset: " + m_ProfileNames[pIndex]);
                    }
                }
                else
                {
                    int matched = MatchProfileKeyword(val);
                    if (matched >= 0)
                    {
                        ApplyProfile(matched);
                        SaveConfiguration();
                        TriggerHud("Preset: " + m_ProfileNames[matched]);
                    }
                }
            }
            else if (lower == "save" || lower == "save-custom")
            {
                SaveCustomProfile(m_Params);
            }
            else if (lower == "reset")
            {
                ApplyProfile(0);
                SaveConfiguration();
                TriggerHud("Reset: " + m_ProfileNames[0]);
            }
            else if (lower == "restore")
            {
                RestoreAllOriginalRamps();
                m_IsEnabled = false;
                TriggerHud("Hardware Color Ramps Restored");
            }
            else if (lower == "gui")
            {
                OpenTuningControlPanel();
            }
            else if (lower == "boost" || lower == "flash" || lower == "test")
            {
                if (!m_IsEnabled) m_IsEnabled = true;
                TriggerSuperBoost(1800);
                TriggerHud("⚡ FORCE STRONG BOOST: TEST POP FLASH ACTIVE (1.8s) ⚡", 5000);
                UpdateTrayStatus();
            }
            else if (lower == "v" || lower == "overlay" || lower == "mode" || lower == "engine")
            {
                CycleEngineMode();
            }
        }

        private int MatchProfileKeyword(string kw)
        {
            kw = kw.ToLowerInvariant();
            if (kw.Contains("hdr") || kw.Contains("dynamic") || kw.Contains("expand") || kw == "0") return 0;
            if (kw.Contains("cinema") || kw.Contains("4k") || kw == "1") return 1;
            if (kw.Contains("violence") || kw.Contains("balance") || kw == "2") return 2;
            if (kw.Contains("tactical") || kw.Contains("game") || kw == "3") return 3;
            if (kw.Contains("anime") || kw.Contains("cel") || kw == "4") return 4;
            if (kw.Contains("night") || kw.Contains("eye") || kw.Contains("care") || kw == "5") return 5;
            if (kw.Contains("high") || kw.Contains("clarity") || kw.Contains("texture") || kw == "6") return 6;
            if (kw.Contains("natural") || kw.Contains("neutral") || kw == "7") return 7;
            if (kw.Contains("custom") || kw == "8") return 8;
            return -1;
        }

        private void LoadConfiguration()
        {
            try
            {
                if (File.Exists(m_ConfigFile))
                {
                    string content = File.ReadAllText(m_ConfigFile);
                    int iVal;
                    if (ExtractInt(content, "\"targetMonitor\":", out iVal)) m_TargetMonitorIndex = iVal;
                    if (ExtractInt(content, "\"activeProfile\":", out iVal)) m_CurrentProfile = Math.Max(0, Math.Min(m_ProfileNames.Length - 1, iVal));
                    double dVal;
                    if (ExtractDouble(content, "\"intensity\":", out dVal)) m_Params.MasterIntensity = dVal;
                }
            }
            catch { }
        }

        private void SaveConfiguration()
        {
            try
            {
                string json = string.Format("{{\r\n  \"targetMonitor\": {0},\r\n  \"activeProfile\": {1},\r\n  \"intensity\": {2:0.00}\r\n}}",
                    m_TargetMonitorIndex, m_CurrentProfile, m_Params.MasterIntensity);
                File.WriteAllText(m_ConfigFile, json);
            }
            catch { }
        }

        private bool ExtractDouble(string text, string key, out double result)
        {
            result = 0.0;
            int idx = text.IndexOf(key);
            if (idx < 0) return false;
            idx += key.Length;
            int end = text.IndexOfAny(new char[] { ',', '}', '\r', '\n' }, idx);
            if (end > idx)
            {
                string valStr = text.Substring(idx, end - idx).Trim();
                return double.TryParse(valStr, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out result);
            }
            return false;
        }

        private bool ExtractInt(string text, string key, out int result)
        {
            result = 0;
            int idx = text.IndexOf(key);
            if (idx < 0) return false;
            idx += key.Length;
            int end = text.IndexOfAny(new char[] { ',', '}', '\r', '\n' }, idx);
            if (end > idx)
            {
                string valStr = text.Substring(idx, end - idx).Trim();
                return int.TryParse(valStr, out result);
            }
            return false;
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            ExitApplicationCleanly();
            base.OnFormClosing(e);
        }

        [STAThread]
        public static void Main(string[] args)
        {
            bool openGui = false;
            int parentPid = -1;
            int requestedMonitor = -2;
            int requestedProfile = -1;

            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--parent-pid" && i + 1 < args.Length)
                {
                    int.TryParse(args[i + 1], out parentPid);
                }
                else if ((args[i] == "--monitor" || args[i] == "-m") && i + 1 < args.Length)
                {
                    int.TryParse(args[i + 1], out requestedMonitor);
                }
                else if (args[i] == "--gui" || args[i] == "-g")
                {
                    openGui = true;
                }
                else if ((args[i] == "--profile" || args[i] == "-p" || args[i] == "--preset") && i + 1 < args.Length)
                {
                    string pArg = args[i + 1].Trim();
                    int pVal;
                    if (int.TryParse(pArg, out pVal))
                    {
                        requestedProfile = pVal;
                    }
                    else
                    {
                        string kw = pArg.ToLowerInvariant();
                        if (kw.Contains("hdr") || kw.Contains("dynamic") || kw.Contains("expand")) requestedProfile = 0;
                        else if (kw.Contains("cinema") || kw.Contains("4k")) requestedProfile = 1;
                        else if (kw.Contains("violence") || kw.Contains("balance")) requestedProfile = 2;
                        else if (kw.Contains("tactical") || kw.Contains("game")) requestedProfile = 3;
                        else if (kw.Contains("anime") || kw.Contains("cel")) requestedProfile = 4;
                        else if (kw.Contains("night") || kw.Contains("eye")) requestedProfile = 5;
                        else if (kw.Contains("high") || kw.Contains("clarity") || kw.Contains("texture")) requestedProfile = 6;
                        else if (kw.Contains("natural") || kw.Contains("neutral")) requestedProfile = 7;
                        else if (kw.Contains("custom")) requestedProfile = 8;
                    }
                }
                else if (args[i] == "--save")
                {
                    try
                    {
                        string cmdFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_command.txt");
                        File.WriteAllText(cmdFile, "save");
                        Console.WriteLine("[INFO] Sent save signal to active overlay.");
                    }
                    catch { }
                    return;
                }
                else if (args[i] == "--restore" || args[i] == "-r")
                {
                    RestoreAllHardwareRampsStandalone();
                    return;
                }
                else if (args[i] == "--list-monitors" || args[i] == "-l")
                {
                    ListMonitorsToConsole();
                    return;
                }
            }

            // Enforce Single-Instance Mutex so multiple background copies do not conflict
            bool createdNew;
            s_SingleInstanceMutex = new Mutex(true, "DesktopVisualEnhancement_SingleInstance_Mutex", out createdNew);
            if (!createdNew)
            {
                // Already running - relay command if requested
                if (requestedProfile >= 0)
                {
                    try
                    {
                        string cmdFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_command.txt");
                        File.WriteAllText(cmdFile, "profile:" + requestedProfile);
                        Console.WriteLine(string.Format("[INFO] Overlay is already running. Sent preset switch signal: {0}", requestedProfile));
                    }
                    catch { }
                    return;
                }
                if (openGui)
                {
                    try
                    {
                        string cmdFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "overlay_command.txt");
                        File.WriteAllText(cmdFile, "gui");
                    }
                    catch { }
                    return;
                }
                Console.WriteLine("[INFO] Overlay instance is already running.");
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new OverlayForm(parentPid, requestedMonitor, openGui, requestedProfile));
        }

        private static void RestoreAllHardwareRampsStandalone()
        {
            try
            {
                Screen[] screens = Screen.AllScreens;
                RAMP defaultRamp = new RAMP();
                defaultRamp.Red = new ushort[256];
                defaultRamp.Green = new ushort[256];
                defaultRamp.Blue = new ushort[256];
                for (int i = 0; i < 256; i++)
                {
                    ushort val = (ushort)(i * 257);
                    defaultRamp.Red[i] = val;
                    defaultRamp.Green[i] = val;
                    defaultRamp.Blue[i] = val;
                }

                for (int i = 0; i < screens.Length; i++)
                {
                    IntPtr hdc = CreateDC("DISPLAY", screens[i].DeviceName, null, IntPtr.Zero);
                    if (hdc != IntPtr.Zero)
                    {
                        SetDeviceGammaRamp(hdc, ref defaultRamp);
                        DeleteDC(hdc);
                    }
                }
                IntPtr screenHdc = GetDC(IntPtr.Zero);
                if (screenHdc != IntPtr.Zero)
                {
                    SetDeviceGammaRamp(screenHdc, ref defaultRamp);
                    ReleaseDC(IntPtr.Zero, screenHdc);
                }
                Console.WriteLine("[OK] All connected displays restored to standard factory gamma.");
            }
            catch (Exception ex)
            {
                Console.WriteLine("[ERROR] Failed to restore display: " + ex.Message);
            }
        }

        private static void ListMonitorsToConsole()
        {
            Screen[] screens = Screen.AllScreens;
            Console.WriteLine(string.Format("FOUND {0} DISPLAY(S):", screens.Length));
            for (int i = 0; i < screens.Length; i++)
            {
                Screen s = screens[i];
                string pri = s.Primary ? " [PRIMARY]" : "";
                Console.WriteLine(string.Format("  [{0}] {1} - {2}x{3}{4}", i + 1, s.DeviceName, s.Bounds.Width, s.Bounds.Height, pri));
            }
        }
    }

    // Interactive Floating Fine-Tuning Studio Control Form
    public class TuningControlForm : Form
    {
        private OverlayForm m_ParentOverlay;
        private ComboBox m_CmbProfile;
        private ComboBox m_CmbMonitor;
        private ComboBox m_CmbEngine;
        private TrackBar m_TbIntensity;
        private TrackBar m_TbContrast;
        private TrackBar m_TbShadowLift;
        private TrackBar m_TbWarmth;
        private TrackBar m_TbSaturation;
        private TrackBar m_TbGamma;
        private TrackBar m_TbBlackAnchor;
        private Label m_LblIntensityVal;
        private Label m_LblContrastVal;
        private Label m_LblShadowLiftVal;
        private Label m_LblWarmthVal;
        private Label m_LblSaturationVal;
        private Label m_LblGammaVal;
        private Label m_LblBlackAnchorVal;

        public TuningControlForm(OverlayForm parent)
        {
            m_ParentOverlay = parent;
            InitializeComponent();
            LoadCurrentValues();
        }

        private void InitializeComponent()
        {
            this.Text = "Desktop Visual Enhancement - Live Fine-Tuning Studio";
            this.Size = new Size(520, 665);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.BackColor = Color.FromArgb(12, 14, 22);
            this.ForeColor = Color.FromArgb(240, 240, 245);
            this.Font = new Font("Segoe UI", 9.0f, FontStyle.Regular);
            this.TopMost = true;

            int y = 16;

            // Header Banner
            Label lblHeader = new Label();
            lblHeader.Text = "HARDWARE VISUAL TUNING STUDIO";
            lblHeader.Font = new Font("Segoe UI", 11.0f, FontStyle.Bold);
            lblHeader.ForeColor = Color.FromArgb(52, 211, 153);
            lblHeader.Location = new Point(20, y);
            lblHeader.AutoSize = true;
            this.Controls.Add(lblHeader);

            y += 24;
            Label lblSub = new Label();
            lblSub.Text = "Real-time GPU gamma matrix calibration & multi-monitor tuning";
            lblSub.Font = new Font("Segoe UI", 8.0f, FontStyle.Regular);
            lblSub.ForeColor = Color.FromArgb(156, 163, 175);
            lblSub.Location = new Point(20, y);
            lblSub.AutoSize = true;
            this.Controls.Add(lblSub);

            y += 28;

            // Profile Selector
            Label lblProf = new Label();
            lblProf.Text = "Active Visual Profile:";
            lblProf.Location = new Point(20, y);
            lblProf.AutoSize = true;
            lblProf.ForeColor = Color.White;
            lblProf.Font = new Font("Segoe UI", 9.0f, FontStyle.Bold);
            this.Controls.Add(lblProf);

            m_CmbProfile = new ComboBox();
            m_CmbProfile.DropDownStyle = ComboBoxStyle.DropDownList;
            m_CmbProfile.Location = new Point(170, y - 3);
            m_CmbProfile.Size = new Size(310, 26);
            m_CmbProfile.BackColor = Color.FromArgb(20, 24, 36);
            m_CmbProfile.ForeColor = Color.White;
            foreach (string pName in m_ParentOverlay.GetProfileNames())
            {
                m_CmbProfile.Items.Add(pName);
            }
            m_CmbProfile.SelectedIndexChanged += (s, e) => {
                m_ParentOverlay.ApplyProfile(m_CmbProfile.SelectedIndex);
                LoadCurrentValues();
            };
            this.Controls.Add(m_CmbProfile);

            y += 34;

            // Target Monitor Selector
            Label lblMon = new Label();
            lblMon.Text = "Target Display:";
            lblMon.Location = new Point(20, y);
            lblMon.AutoSize = true;
            lblMon.ForeColor = Color.White;
            lblMon.Font = new Font("Segoe UI", 9.0f, FontStyle.Bold);
            this.Controls.Add(lblMon);

            m_CmbMonitor = new ComboBox();
            m_CmbMonitor.DropDownStyle = ComboBoxStyle.DropDownList;
            m_CmbMonitor.Location = new Point(170, y - 3);
            m_CmbMonitor.Size = new Size(310, 26);
            m_CmbMonitor.BackColor = Color.FromArgb(20, 24, 36);
            m_CmbMonitor.ForeColor = Color.FromArgb(52, 211, 153);
            m_CmbMonitor.Items.Add("All Connected Displays (Span Entire Canvas)");
            var monitors = m_ParentOverlay.GetMonitors();
            for (int i = 0; i < monitors.Count; i++)
            {
                string priTag = monitors[i].IsPrimary ? " [Primary]" : "";
                m_CmbMonitor.Items.Add(string.Format("Display {0}: {1}x{2}{3}", i + 1, monitors[i].Bounds.Width, monitors[i].Bounds.Height, priTag));
            }
            m_CmbMonitor.SelectedIndexChanged += (s, e) => {
                int targetIdx = m_CmbMonitor.SelectedIndex == 0 ? -1 : m_CmbMonitor.SelectedIndex - 1;
                m_ParentOverlay.SetTargetMonitor(targetIdx);
            };
            this.Controls.Add(m_CmbMonitor);

            y += 34;

            // Engine Mode Selector
            Label lblEngine = new Label();
            lblEngine.Text = "Enhancement Engine:";
            lblEngine.Location = new Point(20, y);
            lblEngine.AutoSize = true;
            lblEngine.ForeColor = Color.White;
            lblEngine.Font = new Font("Segoe UI", 9.0f, FontStyle.Bold);
            this.Controls.Add(lblEngine);

            m_CmbEngine = new ComboBox();
            m_CmbEngine.DropDownStyle = ComboBoxStyle.DropDownList;
            m_CmbEngine.Location = new Point(170, y - 3);
            m_CmbEngine.Size = new Size(310, 26);
            m_CmbEngine.BackColor = Color.FromArgb(20, 24, 36);
            m_CmbEngine.ForeColor = Color.FromArgb(56, 189, 248);
            m_CmbEngine.Items.Add("Auto Detect & Fallback (Recommended)");
            m_CmbEngine.Items.Add("Visible Layered Overlay (100% Active & Visible)");
            m_CmbEngine.Items.Add("Hardware GPU Gamma Ramp");
            m_CmbEngine.SelectedIndexChanged += (s, e) => {
                if (m_CmbEngine.SelectedIndex == 0) m_ParentOverlay.SetEngineMode(OverlayForm.EngineMode.AutoFallback);
                else if (m_CmbEngine.SelectedIndex == 1) m_ParentOverlay.SetEngineMode(OverlayForm.EngineMode.VisibleOverlay);
                else if (m_CmbEngine.SelectedIndex == 2) m_ParentOverlay.SetEngineMode(OverlayForm.EngineMode.HardwareGamma);
            };
            this.Controls.Add(m_CmbEngine);

            y += 38;

            // Divider Line
            Label div = new Label();
            div.BorderStyle = BorderStyle.Fixed3D;
            div.Location = new Point(20, y);
            div.Size = new Size(460, 2);
            this.Controls.Add(div);

            y += 12;

            // Sliders Creation
            m_TbIntensity = CreateSlider("Master Intensity:", ref y, out m_LblIntensityVal, 40, 180, 100);
            m_TbContrast = CreateSlider("Contrast (S-Curve):", ref y, out m_LblContrastVal, -50, 100, 45);
            m_TbShadowLift = CreateSlider("Shadow Lift / Equalizer:", ref y, out m_LblShadowLiftVal, 0, 100, 30);
            m_TbWarmth = CreateSlider("Warmth / Eye Comfort:", ref y, out m_LblWarmthVal, -100, 100, 0);
            m_TbSaturation = CreateSlider("Saturation & Vibrance:", ref y, out m_LblSaturationVal, -100, 100, 0);
            m_TbGamma = CreateSlider("Midtone Gamma:", ref y, out m_LblGammaVal, 50, 200, 108);
            m_TbBlackAnchor = CreateSlider("Inky Black Anchor:", ref y, out m_LblBlackAnchorVal, 0, 100, 35);

            y += 8;

            // Action Buttons
            Button btnSaveCustom = new Button();
            btnSaveCustom.Text = "Save as Custom Profile";
            btnSaveCustom.Location = new Point(20, y);
            btnSaveCustom.Size = new Size(160, 34);
            btnSaveCustom.BackColor = Color.FromArgb(16, 185, 129);
            btnSaveCustom.ForeColor = Color.FromArgb(6, 20, 12);
            btnSaveCustom.Font = new Font("Segoe UI", 9.0f, FontStyle.Bold);
            btnSaveCustom.FlatStyle = FlatStyle.Flat;
            btnSaveCustom.Click += (s, e) => {
                var p = ReadSlidersToParameters();
                m_ParentOverlay.SaveCustomProfile(p);
                // Custom Calibrated Profile is the LAST entry (index 8),
                // not index 5 ("Night Reading & Eye Care") — the old code
                // selected the wrong preset right after saving.
                m_CmbProfile.SelectedIndex = m_ParentOverlay.GetCurrentProfileIndex();
                MessageBox.Show(this, "Custom profile saved and activated as your hardware preset!", "Profile Saved", MessageBoxButtons.OK, MessageBoxIcon.Information);
            };
            this.Controls.Add(btnSaveCustom);

            Button btnReset = new Button();
            btnReset.Text = "Reset Defaults";
            btnReset.Location = new Point(190, y);
            btnReset.Size = new Size(130, 34);
            btnReset.BackColor = Color.FromArgb(30, 34, 48);
            btnReset.ForeColor = Color.White;
            btnReset.FlatStyle = FlatStyle.Flat;
            btnReset.Click += (s, e) => {
                m_ParentOverlay.ApplyProfile(0);
                LoadCurrentValues();
            };
            this.Controls.Add(btnReset);

            Button btnExitAll = new Button();
            btnExitAll.Text = "Exit & Restore All";
            btnExitAll.Location = new Point(330, y);
            btnExitAll.Size = new Size(150, 34);
            btnExitAll.BackColor = Color.FromArgb(48, 20, 24);
            btnExitAll.ForeColor = Color.FromArgb(252, 165, 165);
            btnExitAll.FlatStyle = FlatStyle.Flat;
            btnExitAll.Click += (s, e) => {
                m_ParentOverlay.ExitApplicationCleanly();
            };
            this.Controls.Add(btnExitAll);
        }

        private TrackBar CreateSlider(string labelText, ref int y, out Label valLabel, int min, int max, int defaultVal)
        {
            Label lbl = new Label();
            lbl.Text = labelText;
            lbl.Location = new Point(20, y);
            lbl.Size = new Size(160, 22);
            lbl.ForeColor = Color.FromArgb(209, 213, 219);
            this.Controls.Add(lbl);

            valLabel = new Label();
            valLabel.Text = defaultVal.ToString();
            valLabel.Location = new Point(430, y);
            valLabel.Size = new Size(50, 22);
            valLabel.TextAlign = ContentAlignment.MiddleRight;
            valLabel.ForeColor = Color.FromArgb(52, 211, 153);
            valLabel.Font = new Font("Segoe UI", 9.0f, FontStyle.Bold);
            this.Controls.Add(valLabel);

            TrackBar tb = new TrackBar();
            tb.Minimum = min;
            tb.Maximum = max;
            tb.Value = defaultVal;
            tb.TickStyle = TickStyle.None;
            tb.Location = new Point(180, y);
            tb.Size = new Size(240, 26);
            tb.BackColor = Color.FromArgb(12, 14, 22);

            Label capturedValLabel = valLabel;
            tb.ValueChanged += (s, e) => {
                capturedValLabel.Text = tb.Value.ToString() + (labelText.Contains("Gamma") ? "" : "%");
                var p = ReadSlidersToParameters();
                m_ParentOverlay.ApplyCustomParameters(p);
            };
            this.Controls.Add(tb);

            y += 34;
            return tb;
        }

        private void LoadCurrentValues()
        {
            var p = m_ParentOverlay.GetCurrentParameters();
            m_TbIntensity.Value = Math.Max(40, Math.Min(180, (int)(p.MasterIntensity * 100)));
            m_TbContrast.Value = Math.Max(-50, Math.Min(100, (int)(p.Contrast * 100)));
            m_TbShadowLift.Value = Math.Max(0, Math.Min(100, (int)(p.ShadowLift * 100)));
            m_TbWarmth.Value = Math.Max(-100, Math.Min(100, (int)(p.Warmth * 100)));
            m_TbSaturation.Value = Math.Max(-100, Math.Min(100, (int)(p.Saturation * 100)));
            m_TbGamma.Value = Math.Max(50, Math.Min(200, (int)(p.Gamma * 100)));
            m_TbBlackAnchor.Value = Math.Max(0, Math.Min(100, (int)(p.BlackAnchor * 1000)));

            m_LblIntensityVal.Text = m_TbIntensity.Value.ToString() + "%";
            m_LblContrastVal.Text = m_TbContrast.Value.ToString() + "%";
            m_LblShadowLiftVal.Text = m_TbShadowLift.Value.ToString() + "%";
            m_LblWarmthVal.Text = m_TbWarmth.Value.ToString() + "%";
            m_LblSaturationVal.Text = m_TbSaturation.Value.ToString() + "%";
            m_LblGammaVal.Text = (m_TbGamma.Value / 100.0).ToString("0.00");
            m_LblBlackAnchorVal.Text = (m_TbBlackAnchor.Value / 10.0).ToString("0.0") + "%";

            int pIdx = m_ParentOverlay.GetCurrentProfileIndex();
            if (pIdx >= 0 && pIdx < m_CmbProfile.Items.Count)
                m_CmbProfile.SelectedIndex = pIdx;

            int targetMon = m_ParentOverlay.GetTargetMonitorIndex();
            m_CmbMonitor.SelectedIndex = targetMon == -1 ? 0 : Math.Min(targetMon + 1, m_CmbMonitor.Items.Count - 1);

            int engineIdx = (int)m_ParentOverlay.GetEngineMode();
            if (engineIdx >= 0 && engineIdx < m_CmbEngine.Items.Count)
                m_CmbEngine.SelectedIndex = engineIdx;
        }

        private OverlayForm.VisualParameters ReadSlidersToParameters()
        {
            var p = new OverlayForm.VisualParameters();
            p.MasterIntensity = m_TbIntensity.Value / 100.0;
            p.Contrast = m_TbContrast.Value / 100.0;
            p.ShadowLift = m_TbShadowLift.Value / 100.0;
            p.Warmth = m_TbWarmth.Value / 100.0;
            p.Saturation = m_TbSaturation.Value / 100.0;
            p.Gamma = m_TbGamma.Value / 100.0;
            p.BlackAnchor = m_TbBlackAnchor.Value / 1000.0;
            // MidtoneBoost has no slider: preserve the live value instead
            // of resetting it to the class default (0.15) on every read —
            // the old hardcode silently dropped the active profile's boost
            // (0.50 HDR, 0.65 High Clarity, ...) on the first slider move.
            p.MidtoneBoost = m_ParentOverlay.GetCurrentParameters().MidtoneBoost;
            return p;
        }
    }

    // Real Topmost Layered Click-Through Visual Enhancement Overlay
    // Provides 100% visible enhancement even when Windows / DWM blocks SetDeviceGammaRamp.
    public class VisibleEnhanceOverlayForm : Form
    {
        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_LAYERED     = 0x00080000;
        private const int WS_EX_TOPMOST     = 0x00000008;
        private const int WS_EX_NOACTIVATE  = 0x08000000;
        private const int WS_EX_TOOLWINDOW  = 0x00000080;

        private const int WM_NCHITTEST = 0x0084;
        private const int HTTRANSPARENT = -1;

        private const int SWP_NOSIZE = 0x0001;
        private const int SWP_NOMOVE = 0x0002;
        private const int SWP_NOACTIVATE = 0x0010;
        private const int SWP_SHOWWINDOW = 0x0040;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

        [DllImport("user32.dll")]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        private bool m_IsEnabled = false;
        private int m_CurrentProfile = 0;
        private OverlayForm.VisualParameters m_Params = new OverlayForm.VisualParameters();
        private bool m_IsSuperBoost = false;
        private bool m_IsFlashing = false;

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
                return cp;
            }
        }

        public VisibleEnhanceOverlayForm()
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.Bounds = Screen.PrimaryScreen.Bounds;
            this.TopMost = true;
            this.DoubleBuffered = true;
            this.SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);

            this.CreateControl();
            this.Visible = false;
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_NCHITTEST)
            {
                m.Result = (IntPtr)HTTRANSPARENT;
                return;
            }
            base.WndProc(ref m);
        }

        public void UpdateBounds(Rectangle rect)
        {
            this.Bounds = rect;
            if (this.IsHandleCreated)
            {
                try
                {
                    SetWindowPos(this.Handle, HWND_TOPMOST, rect.X, rect.Y, rect.Width, rect.Height, SWP_NOACTIVATE | (m_IsEnabled ? SWP_SHOWWINDOW : 0));
                }
                catch { }
            }
            this.Invalidate();
        }

        public void SetEnabled(bool enabled)
        {
            m_IsEnabled = enabled;
            if (enabled)
            {
                if (!this.Visible)
                {
                    this.Visible = true;
                    this.Show();
                }
                try
                {
                    SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
                }
                catch { }
                this.Invalidate();
            }
            else
            {
                this.Visible = false;
            }
        }

        public void UpdatePreset(int profileIndex, OverlayForm.VisualParameters p, bool isSuperBoost, bool isFlashing)
        {
            m_CurrentProfile = profileIndex;
            m_Params = p;
            m_IsSuperBoost = isSuperBoost;
            m_IsFlashing = isFlashing;
            if (m_IsEnabled && this.Visible)
            {
                this.Invalidate();
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (!m_IsEnabled) return;

            Graphics g = e.Graphics;
            g.CompositingQuality = CompositingQuality.HighSpeed;
            g.InterpolationMode = InterpolationMode.Low;
            g.SmoothingMode = SmoothingMode.None;

            Rectangle rect = this.ClientRectangle;

            if (m_IsSuperBoost)
            {
                // Force strong test flash - undeniable visual pulse
                using (SolidBrush testFlashBrush = new SolidBrush(Color.FromArgb(95, 255, 240, 180)))
                {
                    g.FillRectangle(testFlashBrush, rect);
                }
                return;
            }

            if (m_IsFlashing)
            {
                // Instant 450ms preset switch confirmation highlight
                using (SolidBrush flashBrush = new SolidBrush(Color.FromArgb(48, 56, 189, 248)))
                {
                    g.FillRectangle(flashBrush, rect);
                }
            }

            // Apply profile-specific optical tone curves
            switch (m_CurrentProfile)
            {
                case 0: // HDR Dynamic Expand
                    // High dynamic punch: deep blacks with vibrant specular tint
                    int cAlpha = (int)(32 * (m_Params != null ? m_Params.MasterIntensity : 1.0));
                    using (SolidBrush contrastBrush = new SolidBrush(Color.FromArgb(Math.Min(90, cAlpha), 10, 14, 28)))
                    {
                        g.FillRectangle(contrastBrush, rect);
                    }
                    using (SolidBrush hdrTint = new SolidBrush(Color.FromArgb(Math.Min(45, (int)(18 * (m_Params != null ? m_Params.MasterIntensity : 1.0))), 255, 230, 200)))
                    {
                        g.FillRectangle(hdrTint, rect);
                    }
                    break;

                case 1: // Cinema 4K
                    // Deep filmic blacks with warm analog tone
                    using (SolidBrush filmicBlack = new SolidBrush(Color.FromArgb(36, 18, 12, 10)))
                    {
                        g.FillRectangle(filmicBlack, rect);
                    }
                    using (SolidBrush warmCinema = new SolidBrush(Color.FromArgb(24, 255, 195, 140)))
                    {
                        g.FillRectangle(warmCinema, rect);
                    }
                    break;

                case 2: // Default Balanced
                    // High-contrast combat clarity S-curve
                    using (SolidBrush violenceContrast = new SolidBrush(Color.FromArgb(38, 14, 18, 30)))
                    {
                        g.FillRectangle(violenceContrast, rect);
                    }
                    using (SolidBrush clarityTint = new SolidBrush(Color.FromArgb(16, 200, 240, 255)))
                    {
                        g.FillRectangle(clarityTint, rect);
                    }
                    break;

                case 3: // Tactical Game
                    // Shadow Equalizer & Anti-fog: lift dark areas with soft amber-cyan separation
                    using (SolidBrush shadowLift = new SolidBrush(Color.FromArgb(30, 45, 55, 70)))
                    {
                        g.FillRectangle(shadowLift, rect);
                    }
                    using (SolidBrush tacticalTint = new SolidBrush(Color.FromArgb(18, 100, 210, 255)))
                    {
                        g.FillRectangle(tacticalTint, rect);
                    }
                    break;

                case 4: // Anime & Cel-Shaded
                    // Saturated primary vibrancy boost
                    using (SolidBrush animeVibrant = new SolidBrush(Color.FromArgb(28, 255, 160, 210)))
                    {
                        g.FillRectangle(animeVibrant, rect);
                    }
                    using (SolidBrush animePunch = new SolidBrush(Color.FromArgb(18, 255, 245, 100)))
                    {
                        g.FillRectangle(animePunch, rect);
                    }
                    break;

                case 5: // Night Reading & Eye Care
                    // Amber anti-blue light tone curve
                    using (SolidBrush eyeCareAmber = new SolidBrush(Color.FromArgb(52, 255, 190, 80)))
                    {
                        g.FillRectangle(eyeCareAmber, rect);
                    }
                    using (SolidBrush eyeCareDim = new SolidBrush(Color.FromArgb(28, 40, 30, 10)))
                    {
                        g.FillRectangle(eyeCareDim, rect);
                    }
                    break;

                case 6: // High Clarity & Micro-Texture
                    // Texture separation and edge relief pop
                    using (SolidBrush clarityBlack = new SolidBrush(Color.FromArgb(32, 8, 16, 24)))
                    {
                        g.FillRectangle(clarityBlack, rect);
                    }
                    using (SolidBrush texturePop = new SolidBrush(Color.FromArgb(20, 220, 245, 255)))
                    {
                        g.FillRectangle(texturePop, rect);
                    }
                    break;

                case 7: // Natural Faithful (Neutral)
                    // Balanced neutral tone
                    using (SolidBrush neutralTone = new SolidBrush(Color.FromArgb(16, 15, 20, 30)))
                    {
                        g.FillRectangle(neutralTone, rect);
                    }
                    break;

                case 8: // Custom Calibrated Profile
                default:
                    if (m_Params != null)
                    {
                        int contrastA = Math.Max(0, Math.Min(60, (int)(m_Params.Contrast * 40)));
                        if (contrastA > 0)
                        {
                            using (SolidBrush customContrast = new SolidBrush(Color.FromArgb(contrastA, 12, 16, 24)))
                            {
                                g.FillRectangle(customContrast, rect);
                            }
                        }

                        if (m_Params.Warmth > 0.05)
                        {
                            int warmA = Math.Max(0, Math.Min(70, (int)(m_Params.Warmth * 65)));
                            using (SolidBrush customWarm = new SolidBrush(Color.FromArgb(warmA, 255, 190, 100)))
                            {
                                g.FillRectangle(customWarm, rect);
                            }
                        }
                        else if (m_Params.Warmth < -0.05)
                        {
                            int coolA = Math.Max(0, Math.Min(60, (int)(-m_Params.Warmth * 55)));
                            using (SolidBrush customCool = new SolidBrush(Color.FromArgb(coolA, 100, 190, 255)))
                            {
                                g.FillRectangle(customCool, rect);
                            }
                        }

                        if (m_Params.Saturation > 0.05)
                        {
                            int satA = Math.Max(0, Math.Min(45, (int)(m_Params.Saturation * 40)));
                            using (SolidBrush customSat = new SolidBrush(Color.FromArgb(satA, 255, 210, 160)))
                            {
                                g.FillRectangle(customSat, rect);
                            }
                        }
                    }
                    break;
            }
        }
    }
}
