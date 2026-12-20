// Remove electron-builder's elevate.exe helper: Valley Forever never
// elevates silently. Admin is opt-in via Settings consent + UAC only.
const fs = require('fs');
const path = require('path');
exports.default = async (context) => {
  const p = path.join(context.appOutDir, 'resources', 'elevate.exe');
  if (fs.existsSync(p)) fs.unlinkSync(p);
};
