[Setup]
AppId=DungeonViewer
AppName=DungeonViewer
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\DungeonViewer
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\DungeonViewer.exe
SetupIconFile=..\branding\DungeonViewer.ico
OutputDir=..\output
OutputBaseFilename=DungeonViewer-{#AppVersion}-Windows-x64
Compression=lzma2
SolidCompression=yes

[Files]
Source: "..\dist\windows\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\DungeonViewer"; Filename: "{app}\DungeonViewer.exe"
