# Static SVG images

Use `prepareSvg` in the host that reads image files. The optional
`uxml-preview/svg` entry uses `saxes` for XML parsing. It does not need a
browser or a file system. The main renderer does not import the XML parser.

```ts
import { prepareSvg } from 'uxml-preview/svg';

const result = prepareSvg(svgText);
if (result.ok) {
  // Use result.url as an image source. Keep the original file for editing.
} else {
  // Show a placeholder. Report result.reason and result.detail as plain text.
}
```

Read only approved local assets. Limit the bytes before decoding the file.
Pass UTF-8 text to this function. Do not pass the original URL after a refusal.
Do not insert source markup into a document. This function processes one
image. It does not inspect other URLs that a host supplies to the renderer.

## Contract

- Success gives a new SVG image data URL. The output contains only the
  supported geometry, paint and local references. It omits comments and
  descriptive text. Keep accessible names separately.
- Width and height are optional CSS pixel values from positive unitless or
  pixel dimensions. A percentage needs an external viewport. If both
  dimensions are known, their ratio takes precedence over the viewBox ratio.
  A viewBox alone cannot determine a pixel size.
- `whiteOnly` is a conservative test for tinting white icons. It recognizes
  white, #fff, #ffffff and none, including inherited paint. It does not
  guarantee visible pixels. For example, a fully transparent path has no ink.
- Failure returns no URL. Reasons are `invalid` (XML or geometry error),
  `unsupported` (outside this subset), `unsafe` (forbidden content), or
  `limit`. Do not rely on the detail string for control flow. All failures
  require the same handling at the image boundary.

## Scope

The intended inputs are paths, basic shapes, groups, local linear or radial
gradients and local clips with simple shapes. References must resolve inside
the image to the expected type. The parser refuses external resources, DTDs,
processing instructions, event handlers, scripts, style sheets, inline CSS,
nested viewports, use elements, filters, text shapes, masks and animation.
One unsupported feature prevents display of the complete image. This avoids
exposing content that a missing mask would hide.

The limits are 1 MiB of UTF-8 input, 4,096 elements, 64 levels including
the root, 16,384 attributes, and 16,384 pixels per explicit viewport axis.
These are preview limits. This is a static subset check, not an SVG validator
or a simulation of the Unity importer. It does not certify every paint value,
import mode, path or tessellation result.

See [Unity 6.7 vector graphics](https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-ui-renderer/work-with-vector-graphics)
and [SVG coordinate systems](https://www.w3.org/TR/SVG11/coords.html).
