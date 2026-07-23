# Generated demo assets

The PNG files in this directory are screenshots of the real v0.1.0 browser application. They use
the synthetic Version storm fixture at the fixed analysis clock `2026-07-23T00:00:00.000Z`.

Regenerate them with:

```bash
npm run demo:capture
```

The capture script:

1. starts the repository's Vite application on loopback;
2. opens Chromium in dark mode;
3. selects Version storm;
4. waits for the measured 54.8 result;
5. rejects browser console or page errors; and
6. captures the live analyzer grid at desktop and mobile widths.

The screenshots contain no third-party image, personal data, private package name, or credential.
They are distributed under the repository's MIT license.
