Chromium 158.0.8127.88, CPU-Drosselung 4×, Median aus 7 Läufen (ms)

| Seite                 | Bundle min (KB) | Parse CSS | Style-Recalc | FCP | Fertig gestylt |
| --------------------- | --------------- | --------- | ------------ | --- | -------------- |
| A SSR + statusquo     | 1205.5          | 56.2      | 133.2        | 340 | 340            |
| A SSR + stufe1        | 710.7           | 35.3      | 57.7         | 212 | 212            |
| A SSR + tag-statusquo | 921.8           | 52.1      | 146.3        | 324 | 324            |
| A SSR + tag-stufe1    | 536.6           | 36.6      | 68.5         | 228 | 228            |
| B Client (Shadow DOM) | –               | 14.8      | 57.4         | 104 | 716            |
