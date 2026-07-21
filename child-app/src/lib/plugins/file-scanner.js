import { registerPlugin } from '@capacitor/core';

const FileScanner = registerPlugin('FileScanner', {
  web: () => import('./file-scanner.web').then(m => new m.FileScannerWeb()),
});

export default FileScanner;
