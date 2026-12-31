# Draft issue for `anoma/anoma-app-sdk` (not filed)

**Title:** SDK docs examples do not type-check against 2.0.1

On 2026-12-31, 41 of the 85 TypeScript blocks on the SDK documentation pages did not type-check against
`@anomaorg/anoma-app-sdk` 2.0.1. Of the 51 names they import from the package, 26 are no longer exported and
5 are exported from a different path. The same counts hold for 1.0.0 and 2.0.0; on 0.18.1, 33 blocks fail.

Method: each block is compiled on its own with `tsc --strict`, counting only errors that come from the SDK.
Full list with page, block and line: https://dnxtech.github.io/snippet-surgeon/

Pull request 90 already updates the example app. Would a pass over the documentation pages against it be useful?
