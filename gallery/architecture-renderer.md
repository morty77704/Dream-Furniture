# Architecture renderer provenance

The house viewer executes only the public, immutable Dream-Workshop rendering
bundle from revision `ddab84628a6c67c6f866cbe981c5bdfcba088dbc`:
[graphics.js, models.json and Three license](https://github.com/morty77704/Dream-Workshop/tree/ddab84628a6c67c6f866cbe981c5bdfcba088dbc/sdk/architecture/renderer).

The browser verifies the architecture bundle and model asset SHA-256 against pinned digests in house3d.js when SubtleCrypto is available. The models.json digest is `2397b6e30dbf526c7dbea96434323a084e525bdaadde2077d8a4480345b6607b`. The deployed gallery uses same-origin pinned
assets copied into its deployment bundle, with GitHub raw and jsDelivr as
fallback sources when browsing directly from the repository. The original
assets are not duplicated in the furniture repository.
The gallery adds a single export to expose the bundled Three namespace for
picking; all architecture and builtin model geometry uses the original
public renderer. The supplied Three.js MIT license is in
`architecture-THREE-LICENSE.txt`.

The module uses the residence's original custom furniture objects, pinned model
versions, transforms, variant key, optional elevation, and room metadata indices.
Room filtering remaps support pairs and does not modify the downloadable save.
Built-in model payloads are explicitly read-only renderer meshes
(`dream-builtin-mesh/1`), not editable `dream-furniture/1` source.
