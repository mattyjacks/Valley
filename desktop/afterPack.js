// Remove electron-builder's elevate.exe helper: Valley Forever never
// elevates silently. Admin is opt-in via Settings consent + UAC only.
// Also make the bundled `valley` CLI executable on Linux/macOS so the
// .deb symlink (/usr/bin/valley) and the AppImage copy actually run.
const fs = require('fs');
const path = require('path');
exports.default = async (context) => {
  const p = path.join(context.appOutDir, 'resources', 'elevate.exe');
  if (fs.existsSync(p)) fs.unlinkSync(p);
  const cliFiles = [
    ['cli', 'valley'],
    ['cli', 'valley.py'],
    ['resources', 'cli', 'valley'],
    ['resources', 'cli', 'valley.py'],
  ];
  for (const parts of cliFiles) {
    try {
      fs.chmodSync(path.join(context.appOutDir, ...parts), 0o755);
    } catch (e) {
      // Windows / missing copy: nothing to chmod.
    }
  }
};
