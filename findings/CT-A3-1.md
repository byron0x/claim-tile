# The desktop Claim button switches to a second row between 981 and 1079 pixels

Kind: quality
Severity: low
Rule: SPEC.md D3, D6 and D7
Target: CT-3

D3 places the button on the right of the amount, vertically centred. D6 gives it a width of 188 pixels with the kit
fonts. D7 puts the button below the amount at phone widths of 640 pixels and under.

## Steps

1. Open the repository's local `/site/claim/sample.html` in Brave at 100% zoom with the kit fonts loaded.
2. Set the viewport to 980 by 800 CSS pixels. Scroll to **Ready**. Its 540-pixel tile shows the 188-pixel
   Claim all button to the right of 100,250.
3. Widen the viewport by one pixel to 981. The tile stays 540 pixels wide. Its button becomes 504 pixels wide and
   drops to a second row, 12 pixels below the label. The tile grows from 82 to 142 pixels tall.
4. At 1024 and 1079 pixels the same second row remains. At 1080 pixels the button returns to the right at 188 pixels
   wide. The sample tile and amount have the same widths at all five points.
5. At 1024 by 800, open the local `/site/` demo with **Five rewards** selected. The 459-pixel tile shows the same
   second row with a 423-pixel button.

The interval comes from the 981–1079px viewport query in `site/claim/tile.css`. Even with ample room in the sample,
it puts the button in grid row three. Members see the tile jump in height when they resize across either boundary.
