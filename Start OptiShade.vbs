' =============================================================================
' OptiShade — silent one-click launcher
'
' Double-click this file. No console window. The Electron app is all you see.
' Put this file in the same folder as "Start OptiShade.bat" and package.json.
' =============================================================================
Option Explicit

Dim shell, fso, scriptDir, batPath, rc

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
batPath = fso.BuildPath(scriptDir, "Start OptiShade.bat")

If Not fso.FileExists(batPath) Then
  MsgBox "Start OptiShade.bat was not found next to this launcher." & vbCrLf & vbCrLf & _
         "Expected:" & vbCrLf & batPath, vbCritical, "OptiShade"
  WScript.Quit 1
End If

' 0 = hidden window, True = wait until the bat (and Electron) exit
rc = shell.Run("""" & batPath & """ /silent", 0, True)

WScript.Quit rc
