export class FileScannerWeb {
  async scanDirectory(options) {
    try {
      const dirHandle = await window.showDirectoryPicker();
      const files = [];
      for await (const entry of dirHandle.values()) {
        if (entry.kind === 'file') {
          const file = await entry.getFile();
          files.push({
            name: file.name,
            size: file.size,
            type: file.type,
            path: entry.name
          });
        }
      }
      return { value: JSON.stringify(files) };
    } catch (e) {
      return { value: '[]', error: e.message };
    }
  }

  async scanRecentFiles(options) {
    try {
      const pickerOpts = {
        types: [
          { description: 'Documents', accept: { 'application/*': ['.pdf', '.docx', '.doc', '.txt'] } },
          { description: 'Images', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.gif'] } },
          { description: 'Videos', accept: { 'video/*': ['.mp4', '.3gp', '.webm'] } }
        ],
        multiple: true
      };
      const handles = await window.showOpenFilePicker(pickerOpts);
      const files = [];
      for (const handle of handles) {
        const file = await handle.getFile();
        files.push({
          name: file.name,
          size: file.size,
          type: file.type,
          path: file.name
        });
      }
      return { value: JSON.stringify(files) };
    } catch (e) {
      return { value: '[]', error: e.message };
    }
  }
}
