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

Some attributes are dropped and do not refuse the image: `version`, `baseProfile`, `xml:space`, `data-*`, and
the rendering hints `shape-rendering`, `text-rendering`, `image-rendering` and `color-rendering` with any value.
Unity 6000.7.0f1 imports the same mesh with and without the hints, also for a value that SVG does not
define (`tests/layout/unity/6000.7.0f1/v0100/svg-import.json`). Unity also ignores an attribute that it does
not know, but this function still refuses it: it cannot tell a harmless name from one that changes the picture.

The limits are 1 MiB of UTF-8 input, 4,096 elements, 64 levels including
the root, 16,384 attributes, and 16,384 pixels per explicit viewport axis.
These are preview limits. This is a static subset check, not an SVG validator
or a simulation of the Unity importer. It does not certify every paint value,
import mode, path or tessellation result.

See [Unity 6.7 vector graphics](https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-ui-renderer/work-with-vector-graphics)
and [SVG coordinate systems](https://www.w3.org/TR/SVG11/coords.html).

## Connect the host to the renderer

Pass the result to the existing asset callback. The renderer does not read
files. Resolve a path and a resource name separately. For example, the host
can prepare the images before each render and keep a map for each form.

```ts
import { render } from 'uxml-preview';
import { prepareSvg } from 'uxml-preview/svg';

const icons = new Map([['Icons/Add', prepareSvg(svgText)]]);
const result = render(doc, container, {
  resolveAsset(path, form) {
    return form === 'resource' ? icons.get(path) ?? null : null;
  },
});
```

The callback still accepts two arguments. It can return a trusted URL,
`null`, an object with a URL and natural dimensions, or the full SVG result.
If a host calls a callback that another component supplies, it must check the
return type before it uses the value as a URL. Only the SVG entry checks XML.
The renderer cannot check the contents of a URL.

The Image foreground uses `source` or the winning `--unity-image` value.
The renderer resolves it before Yoga positions adjacent elements. The
background has a separate paint layer and does not supply an intrinsic size.
The preview uses a separate stretch URL when the SVG viewport would preserve
the aspect ratio. The fit and crop modes use the original prepared URL.

The preview uses the alpha channel of white icons for tint. It keeps the
original colors and a warning for other images. Elements with text keep their
regular background. The preview does not clip children to a vector outline.

### Unity 6000.7.0f1 runtime panel

Use `tests/render/image-6000.7.0f1.uxml` on an 800 by 600 panel with the
default runtime theme, constant pixel size and scale 1. Put three SVG files
beside the UXML. Each file has a white rectangle that fills its viewport.
Use a matching viewBox. Import icon.svg (32 by 16) and alt.svg (48 by 24)
as VectorImage. Import a copy of icon.svg as raster.svg (Texture2D, 32 by 16).

The panel used the UXML source, scale and tint in a conflict. This also
held for explicit ScaleToFit and white. The default mode was ScaleToFit.
Both imports kept a height of 16 at a width of 64. The Image with a 5 by 7
child measured 5 by 7. A background alone gave no intrinsic size.
The test checks all 12 Image boxes and the corresponding paint settings.
The host must supply the size of the imported texture if it differs from
the SVG size. These cases do not establish pixel accuracy for transparency.

Run `node tests/render/image-pixels.mjs` with `UXML_TEXT_CHROMIUM` set to a
Chromium executable. This check tests the browser output for all three modes.
It does not use Unity reference images.
