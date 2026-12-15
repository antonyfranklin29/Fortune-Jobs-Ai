# High-resolution homepage banners

The approved design-board crops were only527–546px wide and looked soft on high-density phones. Franklin approved the individually restored1933px resume sample, then asked to proceed with the full set. These are individual high-resolution restorations of the same approved design family, not new layouts and not pixel-identical copies of the tiny preview.

## Files and rendering
- Masters are1900–1989px wide and were visually checked for exact copy, text-only brand, gold AI, no logos and no photographed people/faces.
- Each has640px,1280px and full-native high-quality WebP variants, encoded at quality92. `retinaAssets.js` imports all variants; standard srcset/sizes chooses for screen width and density. The first banner is eager; the other nine are lazy.
- `retina-manifest.json` records native dimensions, original reference file, master SHA256 and every delivered variant's dimensions, encoded bytes and SHA256. Original preview files and design-board fixtures remain for reference; no claim of pixel identity to them is made.
- The component preserves the approved composition with contain and a stable527px maximum frame. Three-second idle navigation, no Pause/Resume button, focus/reduced-motion safeguards, links and accessible text are unchanged.

## Generation provenance and prompt set
OpenAI built-in image editing was used, one call per individual original tile. The already-approved resume restoration is reused. No CLI/API-key workflow, downloaded stock, paid research or new logo source was used. Full PNG masters are retained in the owner's project workspace.

Shared prompt: restore the attached single approved banner at1900+px width; preserve layout, wording, line breaks, proportions, typography style, navy/gold/cream palette and rounded frame; resolve sharp text and fine details; no added logos, human faces/people, numbers, controls or CTA.

Subjects:01 raised blue US map/gold pins/search bar;02 cream resume/Skills/Experience/pen;03 overlapping skill circles;04 four-stage tracker;05 four bookmark tabs;06 empty desk/window/laptop;07 graduation cap/diploma/circular still life/START;08 open doorway/eligibility caveat;09 listed-pay magnifier/no figures;10 AI Coach chat bubbles/gold path. Exact visible words follow their corresponding original preview.

## Validation
The hosted check covers50 states: ten banners at320px/3x,390px/3x,1440px/3x,390px/2x and390px/1x. It decodes the selected `currentSrc` separately because `img.naturalWidth` can be density-corrected; the delivered physical width must cover rendered CSS width times devicePixelRatio. Encoded variant hashes must match the reviewed manifest, with file budgets60KB/150KB/275KB for640/1280/full-native. UI checks cover loading, no cropping/overflow, clear mobile Saved tab, links and the existing three-second timing. Visual screenshot review remains necessary; resolution tests alone do not prove artistic fidelity or text quality.
