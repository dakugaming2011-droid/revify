[Setup]
AppName=Revify
AppVersion=1.0.0
AppPublisher=Revify
UninstallDisplayName=Revify
DefaultDirName={autopf}\Revify
DefaultGroupName=Revify
UninstallDisplayIcon={app}\Revify.exe
SetupIconFile=assets\revify-logo.ico
OutputDir=installer-out
OutputBaseFilename=RevifySetup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "dist-app\Revify-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Revify"; Filename: "{app}\Revify.exe"; IconFilename: "{app}\resources\app\assets\revify-logo.ico"
Name: "{autodesktop}\Revify"; Filename: "{app}\Revify.exe"; IconFilename: "{app}\resources\app\assets\revify-logo.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\Revify.exe"; Description: "{cm:LaunchProgram,Revify}"; Flags: nowait postinstall skipifsilent
