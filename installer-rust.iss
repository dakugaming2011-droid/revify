[Setup]
AppId={{8F4C2A1E-9B7D-4E3A-A12C-6D9E4F8B3C10}
AppName=Revify
AppVersion=1.0.0
AppPublisher=Revify
UninstallDisplayName=Revify
VersionInfoVersion=1.0.0.0
VersionInfoCompany=Revify
VersionInfoDescription=Revify Rust Desktop Setup
VersionInfoProductName=Revify
CloseApplications=force
DefaultDirName={autopf}\Revify
DefaultGroupName=Revify
UninstallDisplayIcon={app}\Revify.exe
SetupIconFile=assets\revify-logo.ico
OutputDir=installer-out
OutputBaseFilename=RevifyRustSetup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "src-tauri\target\release\revify.exe"; DestDir: "{app}"; DestName: "Revify.exe"; Flags: ignoreversion
Source: "assets\revify-logo.ico"; DestDir: "{app}\assets"; Flags: ignoreversion

[Icons]
Name: "{group}\Revify"; Filename: "{app}\Revify.exe"; IconFilename: "{app}\assets\revify-logo.ico"
Name: "{autodesktop}\Revify"; Filename: "{app}\Revify.exe"; IconFilename: "{app}\assets\revify-logo.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\Revify.exe"; Description: "{cm:LaunchProgram,Revify}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{userappdata}\revify"
