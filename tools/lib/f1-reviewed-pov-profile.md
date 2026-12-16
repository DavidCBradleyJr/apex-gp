# Narrow Ferrari LCD-profile contract

This capability does not install or approve V4. The live manifest, catalog, driver and LCD remain unchanged. A future explicit manifest declaration is required after the independent bounded art verdict.

`f1-reviewed-pov-profile.mjs` supports one policy only: original Ferrari driver `44cc20a1…` to frozen wheel V4 driver `8ae51049…`, flattening only the 63 live LCD vertices' X coordinates to −0.04105. Y/Z, UVs, indices, mirrors, eye, look, wheel hub, rake, FOV and every other profile field remain exact. This is deliberately not a general profile override API.

Both source-ledger and fallback paths validate their initially loaded catalog/model data before any override. The helper requires the preserved original driver and exact target bytes, then the existing nested derivative checks still enforce explicit mesh/triangle counts, rig/clip requirements, recipe/input hashes and companion parts before any writes. The target has five glTF meshes; its wheel's nine primitives become separate draw meshes in Three.

The runtime fallback previously compared a profile cloned from the manifest to that same manifest. It now checks a fixed canonical baseline identity even without an override, rejecting undeclared fallback drift. Declared transitions require two separate, bounded profile JSON artifacts: before and after. Their raw SHA256 pins must also occur in the driver's bounded derivative-input list. Fixed canonical identities independently prevent self-repinned changes to either snapshot. An exact X-only transform is compared again, and the active driver/profile pairing must be either original/before or V4/after. Other driver versions, unknown policies/fields and mismatched pairings fail closed.

The canonical profile is the entire POV object except `car`, `driver` and the declaration itself; object keys are sorted recursively, while array order and numeric values are retained. Source and target part metadata are validated separately. Canonical identities are:

- Before: `fe521bbef94245306ea891c15863e0f7ada2283b8d0ece359614d216bc7d73fc`
- After: `b3e73e2fbd6ad8c7e56eee97eb2eabbc2a8b3dc328b86b3b94155214812f4f9c`

Future declaration shape, under `cars.ferrari.pov.profileOverride`:

```json
{
  "schema": 1,
  "policy": "ferrari-wheel-v4-lcd-x-v1",
  "lcdX": -0.04105,
  "sourceDriverSha256": "44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e",
  "driverSha256": "8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70",
  "before": {"file": "profiles/ferrari-original.json", "sha256": "RAW_FILE_SHA256"},
  "after": {"file": "profiles/ferrari-wheel-v4-lcd.json", "sha256": "RAW_FILE_SHA256"}
}
```

The matching `pov.driver.localDerivative` must point to the exact target and preserved original driver, with source SHA44cc, target SHA8ae, recipe pin and both snapshot files in its root-relative `inputs`. Snapshot files contain plain profile JSON only, not the entire asset manifest. Each is limited to64KiB and must stay inside the asset root, including symlinks. No snapshots or live declarations are created by this change.

The helper applies the after-profile to an in-memory source-ledger catalog before nested car/driver equality checks, so recovered original profiles and already-reviewed profiles normalize to byte-identical output. Declared target profile objects and declaration metadata normalize recursively, retaining every array order/value. Re-keying raw snapshot files still changes their raw provenance pins as required; the routes produce identical catalogs for the same pins. Unmodified live profiles are not reordered. The override metadata is carried forward to retain the fallback contract. All validation completes before the packager writes any model, manifest or generated catalog.

`node test/f1-reviewed-pov-profile-test.mjs` uses the exact original/V4 driver bytes and synthetic cars in a temporary fixture. It checks the fallback, recovered original ledger and already-reviewed ledger routes, byte-identical catalogs, malformed/self-repinned snapshots, source/target corruption, driver-version mismatch, undeclared field drift and rejection atomicity. Existing 26 nested-POV fixtures remain applicable. New future driver/profile combinations require a separately reviewed policy rather than broadening this declaration.
