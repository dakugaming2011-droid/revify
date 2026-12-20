[Setup]
AppId={{8F4C2A1E-9B7D-4E3A-A12C-6D9E4F8B3C10}
AppName=Revify
AppVersion=1.0.0
AppVerName=Revify 1.0.0
AppPublisher=Revify
AppPublisherURL=https://github.com/dakugaming2011-droid/revify
AppSupportURL=https://github.com/dakugaming2011-droid/revify/issues
AppUpdatesURL=https://github.com/dakugaming2011-droid/revify/releases
AppCopyright=Copyright (C) 2026 Revify
UninstallDisplayName=Revify
VersionInfoVersion=1.0.0.0
VersionInfoProductVersion=1.0.0.0
VersionInfoTextVersion=1.0.0
VersionInfoCompany=Revify
VersionInfoCopyright=Copyright (C) 2026 Revify
VersionInfoDescription=Revify Desktop Music Player Setup
VersionInfoProductName=Revify
CloseApplications=yes
DefaultDirName={autopf}\Revify
DefaultGroupName=Revify
UninstallDisplayIcon={app}\Revify.exe
SetupIconFile=assets\revify-logo.ico
OutputDir=installer-out
OutputBaseFilename=RevifyRustSetup
Compression=lzma2/normal
SolidCompression=no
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
