# Fonts

The woff2 files Google Fonts served for the faces this site uses, kept here so
`next build` never has to reach fonts.googleapis.com. That fetch was failing
intermittently on CI runners (`next/font` threw `TypeError: Cannot read
properties of null (reading '1')` in its Google loader), which broke the
8-hourly Race update build.

Each file is the latin subset of the face at the weight the site asks for, as
next/font downloaded it. All are SIL Open Font License 1.1; the families are
Inter Tight, Bricolage Grotesque, Anton, Barlow Condensed, Big Shoulders,
JetBrains Mono, Instrument Serif and Unbounded.

To change a face or a weight: add the file here and point `localFont()` at it
in `app/layout.jsx`, `components/race/Finish.jsx` or `components/wrap/Wrap.jsx`.
