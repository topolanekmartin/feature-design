# elkjs 0.12.2 (Eclipse Layout Kernel for JavaScript)

The renderer uses this file to compute the "Advanced" architecture layout when it generates an
artifact. The artifact contains only the computed positions, never this code.

| | |
|---|---|
| File | `elk.bundled.js`, unmodified |
| Version | elkjs 0.12.2 |
| Origin | `package/lib/elk.bundled.js` of https://registry.npmjs.org/elkjs/-/elkjs-0.12.2.tgz |
| npm integrity | `sha512-YC42gyUwsOeKWB/EVTr1abEnNhDEoz+qeLshCBufNW0qrJPcxk+/s1lih4Sbke4BOgjficJGvJ2D9jL/QTC/ew==` |
| SHA-256 of the file | `f17e0d78eb2b7262907c4503376399f75a4c6e78cfbc6ad677c94a3def5cd54c` (also in `source.json`, checked by `tests/layout.test.mjs`) |
| License | Eclipse Public License 2.0, see `LICENSE.md` (elkjs is offered under EPL-2.0 or GPL-3.0-or-later; this project receives and redistributes it under EPL-2.0) |

## Source code

`elk.bundled.js` is compiled code (Java compiled with GWT, then bundled with browserify). Its
source code is available under EPL-2.0 at no charge:

- elkjs at the exact commit of this release:
  https://github.com/kieler/elkjs/tree/4ef2a1def157aab8a5ba6ae0807f888c982f8f7d
- Eclipse Layout Kernel (the Java layout algorithms that elkjs compiles; the elkjs release notes say
  "Based on ELK 0.12.2"):
  https://github.com/eclipse-elk/elk/tree/v0.12.2

The file also contains compiled parts of Guava 31.1 and GWT 2.13.0 (versions from `build.gradle` of
elkjs at that commit), under the Apache License 2.0, see `LICENSE-APACHE-2.0.txt`:
https://github.com/google/guava/tree/v31.1 and https://github.com/gwtproject/gwt/tree/2.13.0

To get a copy of the source code on a medium, open an issue in the repository of this plugin.

## Rules

- Do not edit `elk.bundled.js`. To update it, replace the file with the one of a new release,
  then update `source.json`, this table and the copyright notice in `THIRD-PARTY-NOTICES.md`.
- The MIT license of this plugin does not apply to this folder.
