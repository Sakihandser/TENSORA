#ifndef Payload
  #error Supply the staged Windows application directory using --define=Payload=...
#endif
#define Version "1.3.0"
#define Home "https://github.com/Sakihandser/TENSORA"

[Setup]
AppId=TENSORA.{#Version}.x64
AppName=TENSORA
AppVersion={#Version}
AppVerName=TENSORA {#Version} (x64)
AppPublisher=Sakihandser
AppPublisherURL={#Home}
AppSupportURL={#Home}/issues
AppUpdatesURL={#Home}/releases
VersionInfoVersion={#Version}.0
VersionInfoProductName=TENSORA
VersionInfoDescription=TENSORA {#Version} Windows x64 Setup
SetupIconFile={#Payload}\assets\app.ico
UninstallDisplayIcon={app}\TENSORA.exe
UninstallDisplayName=TENSORA {#Version} (x64)
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\TENSORA\{#Version}
DefaultGroupName=TENSORA {#Version}
DisableProgramGroupPage=yes
DisableDirPage=no
UsePreviousAppDir=no
AllowRootDirectory=no
AllowUNCPath=no
WizardStyle=modern dynamic
ShowLanguageDialog=yes
LanguageDetectionMethod=uilanguage
OutputBaseFilename=TENSORA-v{#Version}-Setup-x64
Compression=lzma2/fast
SolidCompression=yes
CloseApplications=yes
RestartApplications=no
SetupMutex=TENSORA-Setup-{#Version}

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "zh_CN"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[CustomMessages]
en.Busy=Close TENSORA and stop its background services before continuing.
zh_CN.Busy=请先关闭 TENSORA 窗口并停止该版本的后台服务。
en.AlreadyInstalled=Uninstall TENSORA 1.3.0 through Windows Settings before reinstalling. Your libraries and results are retained.
zh_CN.AlreadyInstalled=请先在 Windows 设置中卸载已安装的 TENSORA 1.3.0，再重新安装。材料库和计算数据会保留。
en.UseNewDir=Choose a separate folder. This location contains another application or portable copy.
zh_CN.UseNewDir=请选择单独的安装目录。此位置已有其他程序或便携版文件。
en.LongPath=Choose a shorter path (at most 72 characters) for the bundled solvers.
zh_CN.LongPath=为保证随附求解器可用，请选择不超过 72 个字符的短路径。
en.HelpLink=Documentation and examples
zh_CN.HelpLink=使用说明与算例
en.KeepData=Uninstall removes the application and its shortcuts. Material libraries, settings and calculation data stay on disk.
zh_CN.KeepData=卸载会移除程序和快捷方式，保留材料库、设置与计算数据。

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
; Keep editable material data and offline mirrors across removal and reinstallation.
Source: "{#Payload}\*"; DestDir: "{app}"; Excludes: "\materials\materials.*,\dynamics\library.*,\thermals\library.*,\gases\library.json,\explosives\library.json,\fluids\library.json,\studies\materials\*"; Flags: ignoreversion recursesubdirs
Source: "{#Payload}\materials\materials.*"; DestDir: "{app}\materials"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\dynamics\library.*"; DestDir: "{app}\dynamics"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\thermals\library.*"; DestDir: "{app}\thermals"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\gases\library.json"; DestDir: "{app}\gases"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\explosives\library.json"; DestDir: "{app}\explosives"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\fluids\library.json"; DestDir: "{app}\fluids"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#Payload}\studies\materials\*"; DestDir: "{app}\studies\materials"; Flags: recursesubdirs onlyifdoesntexist uninsneveruninstall

[Icons]
Name: "{group}\TENSORA {#Version}"; Filename: "{app}\TENSORA.exe"; WorkingDir: "{app}"
Name: "{group}\{cm:HelpLink}"; Filename: "{#Home}/tree/v{#Version}#quick-start"
Name: "{group}\{cm:UninstallProgram,TENSORA {#Version}}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\TENSORA {#Version}"; Filename: "{app}\TENSORA.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\TENSORA.exe"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,TENSORA}"; Flags: postinstall nowait skipifsilent unchecked

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Target: String;
begin
  Result := '';
  Target := ExpandConstant('{app}');
  if RegKeyExists(HKCU64, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\TENSORA.{#Version}.x64_is1') then
    Result := CustomMessage('AlreadyInstalled')
  else if Length(Target) > 72 then
    Result := CustomMessage('LongPath')
  else if FileExists(Target + '\TENSORA.exe') or FileExists(Target + '\server.js') or
          FileExists(Target + '\unins000.exe') or DirExists(Target + '\third_party') or
          DirExists(Target + '\.git') then
    Result := CustomMessage('UseNewDir');
end;

function InitializeUninstall: Boolean;
begin
  Result := not CheckForMutexes('Local\TENSORA-Installed-{#Version}');
  if not Result then
    SuppressibleMsgBox(CustomMessage('Busy'), mbError, MB_OK, IDOK);
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo,
  MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  Result := MemoDirInfo + NewLine + NewLine + MemoTasksInfo + NewLine + NewLine + CustomMessage('KeepData');
end;
