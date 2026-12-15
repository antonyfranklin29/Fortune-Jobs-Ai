# Exact approved homepage banners

These ten WebP files are lossless rectangular extractions from Franklin's approved December 15 design board (the text-only brand variant with AI gold, no human faces or people). They are NOT regenerated images or approximate HTML/SVG illustrations.

The source board is preserved as tests/fixtures/approved-hero-board.png. Its SHA256 and every extraction rectangle are recorded in tests/fixtures/approved-hero-crops.json. The hosted browser test decodes both the approved source and each delivered banner and requires every pixel to match. Each delivered image is below150KB; the first is123KB and the others load lazily.

The image is shown uncropped with object-fit:contain. Adjacent accessible headings/descriptions describe the same content; the whole image and its visible action link lead to the corresponding existing site feature. Only brand typography already present in the approved artwork is used; no added brand logos.

Original artwork generated with OpenAI image generation during the approved design process. Mechanical extraction and lossless encoding do not alter its wording, composition or pixels. No new generation was used for this correction.
