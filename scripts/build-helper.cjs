const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'native', 'WinContextHelper.cs');
const out = path.join(root, 'native', 'win-context-helper.exe');

const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const uiaClient =
  'C:\\WINDOWS\\Microsoft.Net\\assembly\\GAC_MSIL\\UIAutomationClient\\v4.0_4.0.0.0__31bf3856ad364e35\\UIAutomationClient.dll';
const uiaTypes =
  'C:\\WINDOWS\\Microsoft.Net\\assembly\\GAC_MSIL\\UIAutomationTypes\\v4.0_4.0.0.0__31bf3856ad364e35\\UIAutomationTypes.dll';

if (!fs.existsSync(csc)) {
  console.error('Missing .NET 4 csc.exe at:', csc);
  process.exit(1);
}
if (!fs.existsSync(uiaClient) || !fs.existsSync(uiaTypes)) {
  console.error('Missing UIAutomation assemblies in GAC.');
  process.exit(1);
}

console.log('Compiling WinContextHelper.cs -> win-context-helper.exe ...');
execFileSync(
  csc,
  [
    '/nologo',
    '/target:exe',
    '/optimize+',
    '/utf8output',
    '/codepage:65001',
    `/out:${out}`,
    `/reference:${uiaClient}`,
    `/reference:${uiaTypes}`,
    '/reference:System.dll',
    '/reference:System.Core.dll',
    src,
  ],
  { stdio: 'inherit' }
);
console.log('Built:', out);
