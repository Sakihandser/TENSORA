using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("TENSORA Uninstall")]
[assembly: AssemblyCompany("Sakihandser")]
[assembly: AssemblyProduct("TENSORA")]
[assembly: AssemblyVersion("1.3.0.0")]

internal static class Uninstall {
    const string Version = "1.3.0";
    const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\TENSORA." + Version + ".x64_is1";

    // Only launch this user's matching Inno removal wizard. Never execute
    // a registry command line or accept an arbitrary directory to remove.
    [STAThread]
    static int Main(string[] args) {
        bool quiet = args.Length == 1 && args[0] == "--silent";
        if (args.Length != 0 && !quiet) return 2;
        try {
            using (var key = Registry.CurrentUser.OpenSubKey(Key)) {
                if (key == null || (string)key.GetValue("DisplayVersion") != Version)
                    throw new InvalidOperationException("当前用户未安装 TENSORA 1.3.0。便携版无需卸载程序。\nTENSORA 1.3.0 is not installed for this user. Portable copies are unmanaged.");
                string dir = (string)key.GetValue("InstallLocation", "");
                string registered = ((string)key.GetValue("UninstallString", "")).Trim().Trim('"');
                string exe = Path.Combine(dir, "unins000.exe");
                if (!Path.IsPathRooted(dir) || !String.Equals(registered, exe, StringComparison.OrdinalIgnoreCase) ||
                    !File.Exists(exe) || !File.Exists(Path.ChangeExtension(exe, ".dat")) ||
                    (File.GetAttributes(exe) & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidOperationException("无法核对安装记录，请在 Windows 设置中检查应用。\nCannot verify installation. Check Installed apps in Windows Settings.");
                var start = new ProcessStartInfo(exe, quiet ? "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART" : "");
                start.UseShellExecute = false;
                start.WorkingDirectory = Path.GetTempPath();
                using (var child = Process.Start(start)) {
                    child.WaitForExit();
                    return child.ExitCode;
                }
            }
        } catch (Exception e) {
            if (!quiet) MessageBox.Show(e.Message, "TENSORA 1.3.0", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 1;
        }
    }
}
