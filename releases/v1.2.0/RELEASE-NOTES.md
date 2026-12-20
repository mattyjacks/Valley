# Valley Forever v1.2.0

## Ubuntu (recommended: the .deb file)

Simple install for Dad:

1. Download the file below whose name ends in `.deb`.
2. Open your Downloads folder and double-click that file.
3. Click **Install** and type your Ubuntu password when asked.
4. Click **Activities** (top-left), type `Valley Forever`, and click the app to open it.

That is it. The .deb also installs the `valley` command, so in a Terminal you can run:

```
valley status
valley start
valley stop
valley doctor
```

Prefer the Terminal? This does the same install:

```
sudo apt install ~/Downloads/*Valley*.deb
valley-forever
```

### AppImage (no install)

Download the file ending in `.AppImage`, right-click it, choose **Properties > Permissions**, tick **Allow executing file as program**, then double-click it. Or in a Terminal: `chmod +x ~/Downloads/*Valley*.AppImage` and then run that file.

## First time you open Valley Forever

1. Follow the on-screen GiveGigs login. Paste your GiveGigs API key once when asked; it is stored securely on your own computer and is never shown again. You can also do this later with `valley auth`.
2. Valley starts its local services for you. No Python setup is needed beyond the Python 3 that Ubuntu already includes.
3. To turn everything off, use the visible **Shut off** option in the app window or its tray/menu icon, or run `valley stop` in a Terminal. Nothing keeps running after that.

## Windows

Download the portable `.exe` to run without installing, or the Setup `.exe` to install. SmartScreen may warn because the app is not code-signed yet: choose **More info > Run anyway** only if you got the file from this release page.

## Verify your download

`SHA256SUMS.txt` lists a checksum for every file in this release.
